// Conector do iFood (API de parceiros, https://developer.ifood.com.br). Apps centralizados (client_credentials).
// Um app por categoria no Portal do Desenvolvedor, cada um com client_id/secret próprios (.env):
//   IFOOD_FINANCIAL_* (ou IFOOD_FIN_*) → Finanças: vendas, eventos financeiros, repasses, conciliação (+ Merchant)
//   IFOOD_REVIEW_*    → Avaliações (+ Merchant)
//   IFOOD_CATALOG_*   → Catálogo: envio do cardápio (+ Merchant)
//   IFOOD_BI_*        → BI: Analytics, KPIs agregados D-1
//   IFOOD_TEST_*      → app de teste ligado à loja de teste (só Merchant); IFOOD_TEST_MERCHANT_ID = a loja de teste
// IFOOD_CLIENT_ID/SECRET valem para todos os que não tiverem chave própria. IFOOD_BASE_URL só para teste local.
import { db } from "../db.js";

const BASE = (process.env.IFOOD_BASE_URL || "https://merchant-api.ifood.com.br").replace(/\/$/, "");
const APPS = { fin: "FIN", review: "REVIEW", catalog: "CATALOG", bi: "BI", test: "TEST" };
export const TEST_MERCHANT = () => process.env.IFOOD_TEST_MERCHANT_ID || "";
export const POLICY_URL = "https://portal.ifood.com.br/evaluation-policies";

export class MarketplaceError extends Error {
  constructor(message, status = 0, code = "") { super(message); this.status = status; this.code = code; }
}

function creds(app) {
  const p = APPS[app];
  if (!p) return null;
  const env = k => process.env[`IFOOD_${p}_${k}`] || (p === "FIN" ? process.env[`IFOOD_FINANCIAL_${k}`] : "") || (p === "TEST" ? "" : process.env[`IFOOD_${k}`]);
  const id = env("CLIENT_ID"), secret = env("CLIENT_SECRET");
  return id && secret ? { id, secret } : null;
}
export const configured = () => Object.fromEntries(Object.keys(APPS).map(a => [a, !!creds(a)]));

/* ---------- registro das chamadas (sem token/segredo) ---------- */
const logStmt = db.prepare("INSERT INTO mkt_logs (platform, app, method, path, status, ms, error) VALUES ('ifood',?,?,?,?,?,?)");
const log = (app, method, path, status, ms, error) => { try { logStmt.run(app, method, path.slice(0, 300), status, ms, error ? String(error).slice(0, 400) : null); } catch {} };
setInterval(() => { try { db.prepare("DELETE FROM mkt_logs WHERE at < datetime('now','-30 days')").run(); } catch {} }, 6 * 3600e3).unref();

/* ---------- token: um por app, renovado 10 min antes de vencer (não há refresh token) ---------- */
const getTok = db.prepare("SELECT token, expires_at FROM mkt_tokens WHERE app = ?");
const putTok = db.prepare("INSERT INTO mkt_tokens (app, token, expires_at) VALUES (?,?,?) ON CONFLICT(app) DO UPDATE SET token = excluded.token, expires_at = excluded.expires_at");
const delTok = db.prepare("DELETE FROM mkt_tokens WHERE app = ?");
const pending = new Map();
const tokKey = (app, c) => `ifood:${app}:${c.id}`;

async function token(app, force = false) {
  const c = creds(app);
  if (!c) throw new MarketplaceError(`O app de ${LABEL[app] || app} do iFood não está configurado no servidor.`, 0, "NOT_CONFIGURED");
  const key = tokKey(app, c);
  const t = !force && getTok.get(key);
  if (t && t.expires_at - Date.now() > 10 * 60e3) return t.token;
  if (pending.has(key)) return pending.get(key); // um pedido de token por vez: o iFood bloqueia excesso
  const p = (async () => {
    const t0 = Date.now();
    const body = new URLSearchParams({ grantType: "client_credentials", clientId: c.id, clientSecret: c.secret });
    const res = await fetch(`${BASE}/authentication/v1.0/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", accept: "application/json" }, body, signal: AbortSignal.timeout(20e3) })
      .catch(e => ({ ok: false, status: 0, json: async () => ({}), netError: e }));
    const j = await res.json().catch(() => ({}));
    log(app, "POST", "/authentication/v1.0/oauth/token", res.status, Date.now() - t0, res.ok ? null : j?.error?.message || res.netError?.message || "erro");
    if (!res.ok || !j.accessToken) {
      const m = String(j?.error?.message || "");
      if (res.status === 403 && /no permissions granted/i.test(m))
        throw new MarketplaceError(`Nenhuma loja autorizou o app de ${LABEL[app]} ainda. O iFood só libera o acesso depois que pelo menos uma loja aprova o app no Portal do Parceiro.`, 403, "NO_PERMISSION");
      if (res.status === 401) throw new MarketplaceError(`O iFood recusou a chave do app de ${LABEL[app]} (client_id ou secret errado).`, 401, "BAD_CREDENTIALS");
      if (res.status === 403) throw new MarketplaceError(`O iFood bloqueou o pedido de acesso do app de ${LABEL[app]}${m ? `: ${m}` : ""}.`, 403, "FORBIDDEN");
      throw new MarketplaceError(`iFood: erro ao gerar o acesso do app de ${LABEL[app]} (${res.status || "sem resposta"}).`, res.status, "AUTH");
    }
    putTok.run(key, j.accessToken, Date.now() + (Number(j.expiresIn) || 10800) * 1000);
    return j.accessToken;
  })().finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}
/** Situação de cada app: chave configurada e se o iFood libera o acesso. Guardado 5 min (o iFood bloqueia excesso de pedidos de token). */
let appsCache = null;
export async function appsStatus({ refresh = false } = {}) {
  if (!refresh && appsCache && Date.now() - appsCache.at < 5 * 60e3) return appsCache.list;
  const list = [];
  for (const app of Object.keys(APPS)) {
    const c = creds(app);
    if (!c) { list.push({ app, label: LABEL[app], state: "missing", message: "Chave não configurada no servidor." }); continue; }
    try { await token(app, refresh); list.push({ app, label: LABEL[app], state: "ok", message: "Funcionando." }); }
    catch (e) { list.push({ app, label: LABEL[app], state: e.code === "NO_PERMISSION" ? "waiting" : e.code === "BAD_CREDENTIALS" ? "bad" : "error", message: e.message }); }
  }
  appsCache = { at: Date.now(), list };
  return list;
}
export const resetAppsStatus = () => { appsCache = null; };
/** Depois que uma loja nova aprova o app é preciso gerar outro token (a lista de lojas vem dentro dele). */
export function dropTokens() { appsCache = null; for (const app of Object.keys(APPS)) { const c = creds(app); if (c) delTok.run(tokKey(app, c)); } }
const LABEL = { fin: "Finanças", review: "Avaliações", catalog: "Catálogo", bi: "BI", test: "Teste" };

/* ---------- chamadas ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
const FRIENDLY = {
  400: "O iFood recusou os dados enviados", 403: "A loja não autorizou este app no Portal do Parceiro (ou a aprovação ainda está propagando — até 10 min)",
  404: "Não encontrado no iFood", 409: "Conflito no iFood", 422: "O iFood não aceitou a operação", 429: "Muitas chamadas ao iFood; tente em instantes",
};
async function call(app, method, path, { query, body, homolog = false, raw = false, allow404 = true } = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(query || {})) if (v != null && v !== "") url.searchParams.set(k, v);
  const logPath = url.pathname + (url.search || "");
  let refreshed = false;
  for (let attempt = 0; ; attempt++) {
    const wait = 120 - (Date.now() - last); // ritmo calmo
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const t0 = Date.now();
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${await token(app)}`, accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(homolog && (app === "fin" || app === "bi") ? { "x-request-homologation": "true" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30e3),
    }).catch(e => ({ ok: false, status: 0, headers: new Headers(), netError: e }));
    const ms = Date.now() - t0;
    if (res.status === 401 && !refreshed) { log(app, method, logPath, 401, ms, "token recusado, renovando"); refreshed = true; await token(app, true); continue; }
    if ((res.status === 429 || res.status >= 500 || res.status === 0) && attempt < 4) {
      log(app, method, logPath, res.status, ms, res.netError ? (res.netError.name === "TimeoutError" ? "tempo esgotado (30 s)" : res.netError.message) : "tentando de novo");
      const ra = Number(res.headers?.get?.("retry-after"));
      await sleep(ra > 0 ? Math.min(ra, 60) * 1000 : 1000 * 2 ** attempt + Math.random() * 400);
      continue;
    }
    if (res.ok) {
      log(app, method, logPath, res.status, ms, null);
      if (res.status === 204) return null;
      if (raw) return res;
      const txt = await res.text();
      return txt ? JSON.parse(txt) : null;
    }
    // Erro sem nova tentativa (4xx) ou tentativas esgotadas
    const j = res.json ? await res.json().catch(() => null) : null;
    const apiMsg = j?.error?.message || j?.message || j?.error?.code || "";
    const code = j?.error?.code || j?.code || "";
    log(app, method, logPath, res.status, ms, res.netError ? res.netError.message : `${code} ${apiMsg}`.trim() || "erro");
    if (res.status === 404 && allow404) return null;
    const base = res.status === 0 ? (res.netError?.name === "TimeoutError" ? "O iFood demorou mais de 30 s para responder" : "Sem resposta do iFood")
      : res.status >= 500 ? "O iFood está com instabilidade; tente de novo em instantes" : FRIENDLY[res.status] || `iFood respondeu ${res.status}`;
    throw new MarketplaceError(res.status >= 500 || !apiMsg ? `${base}.` : `${base}: ${apiMsg}`, res.status, String(code));
  }
}

/* ---------- Merchant (lojas) ---------- */
// O app de teste só enxerga a loja de teste; para as outras lojas usa o primeiro app com Merchant que estiver configurado.
export function merchantApp(merchantId) {
  if (merchantId && merchantId === TEST_MERCHANT() && creds("test")) return "test";
  return ["fin", "review", "catalog", "test"].find(a => creds(a)) || null;
}
/** Lojas que aprovaram cada app. Junta todos os apps: assim dá para ver quais apps cada loja autorizou. */
export async function listMerchants() {
  const map = new Map(), errors = [];
  for (const app of ["fin", "review", "catalog", "test"]) {
    if (!creds(app)) continue;
    try {
      for (let page = 1; page <= 20; page++) {
        const list = await call(app, "GET", "/merchant/v1.0/merchants", { query: { page, size: 100 } });
        if (!Array.isArray(list) || !list.length) break;
        for (const m of list) {
          const x = map.get(m.id) || { id: m.id, name: m.name, corporate: m.corporateName, apps: [] };
          x.apps.push(app); map.set(m.id, x);
        }
        if (list.length < 100) break;
      }
    } catch (e) { if (e.code !== "NO_PERMISSION") errors.push(`${LABEL[app]}: ${e.message}`); }
  }
  if (!map.size && errors.length) throw new MarketplaceError(errors.join(" · "));
  return [...map.values()].map(m => ({ ...m, test: m.id === TEST_MERCHANT() }));
}
const mApp = id => { const a = merchantApp(id); if (!a) throw new MarketplaceError("Nenhum app do iFood configurado.", 0, "NOT_CONFIGURED"); return a; };
export const merchantDetails = id => call(mApp(id), "GET", `/merchant/v1.0/merchants/${id}`);
export const merchantStatus = id => call(mApp(id), "GET", `/merchant/v1.0/merchants/${id}/status`);
export const interruptions = async id => (await call(mApp(id), "GET", `/merchant/v1.0/merchants/${id}/interruptions`)) || [];
export const createInterruption = (id, { description, start, end }) => call(mApp(id), "POST", `/merchant/v1.0/merchants/${id}/interruptions`, { body: { description, start, end } });
export const deleteInterruption = (id, iid) => call(mApp(id), "DELETE", `/merchant/v1.0/merchants/${id}/interruptions/${encodeURIComponent(iid)}`, { allow404: false });
export async function openingHours(id) {
  const r = await call(mApp(id), "GET", `/merchant/v1.0/merchants/${id}/opening-hours`);
  return (Array.isArray(r) ? r[0] : r)?.shifts || [];
}
export const setOpeningHours = (id, shifts) => call(mApp(id), "PUT", `/merchant/v1.0/merchants/${id}/opening-hours`, { body: { storeId: id, shifts: shifts.map(s => ({ dayOfWeek: s.dayOfWeek, start: s.start, duration: s.duration })) } });

/* ---------- tradução para o formato único ---------- */
const BRT = 3 * 3600e3; // horário de Brasília (sem horário de verão)
export function localParts(iso) {
  const d = new Date(Date.parse(iso) - BRT);
  return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours(), weekday: d.getUTCDay() };
}
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const round = v => Math.round(v * 100) / 100;
const STATUS = { CONCLUDED: "concluded", CANCELLED: "cancelled" };
const STORE_SPONSORS = new Set(["MERCHANT", "CHAIN"]);

export function normalizeSale(s) {
  const gross = s.saleGrossValue || {};
  const disc = { store: 0, platform: 0, other: 0 };
  for (const b of s.benefits?.benefits || []) {
    for (const sp of b.sponsorships || []) {
      const v = num(sp.value), who = String(sp.name || "").toUpperCase();
      if (STORE_SPONSORS.has(who)) disc.store += v; else if (who === "IFOOD") disc.platform += v; else disc.other += v;
    }
  }
  // Lançamentos financeiros: o pagamento do pedido entra positivo, as cobranças do iFood entram negativas.
  const entries = {};
  for (const e of s.billingSummary?.billingEntries || []) entries[e.name] = round((entries[e.name] || 0) + num(e.value));
  const fee = n => Math.abs(Math.min(0, entries[n] || 0));
  const known = ["ORDER_COMMISSION", "PAYMENT_TRANSACTION_FEE", "DELIVERY_FEE_IFOOD"];
  const otherFees = Object.entries(entries).filter(([k, v]) => !known.includes(k) && v < 0).reduce((a, [, v]) => a - v, 0);

  const dp = s.delivery?.deliveryParameters || {};
  const dtype = String(s.delivery?.type || "").toUpperCase();
  const delivery_by = /TAKEOUT|PICKUP|INDOOR|DINE/.test(dtype) ? "pickup"
    : dp.logisticProvider === "IFOOD_LOGISTICS" || /IFOOD/.test(dp.deliveryProduct || "") ? "platform"
    : dp.logisticProvider === "MERCHANT" ? "store" : dtype ? "other" : null;

  const methods = s.payments?.methods || [];
  const payment = methods.length > 1 ? "MIXED" : methods[0] ? (methods[0].method || methods[0].type) : null;
  const liab = [...new Set(methods.map(m => m.liability).filter(Boolean))].join("+") || null;
  const cancel = (s.orderStatusHistory || []).find(h => h.value === "CANCELLED")?.metadata || {};
  const st = String(s.currentStatus || "").toUpperCase();
  return {
    external_id: s.id, short_id: s.shortId != null ? String(s.shortId) : null, created_at: s.createdAt,
    ...localParts(s.createdAt),
    status: STATUS[st] || "open", raw_status: st, channel: s.salesChannel || null, delivery_by, payment, payment_liability: liab,
    gross_items: num(gross.bag), delivery_fee: num(gross.deliveryFee), service_fee: num(gross.serviceFee),
    discount_store: round(disc.store), discount_platform: round(disc.platform), discount_other: round(disc.other),
    fee_commission: fee("ORDER_COMMISSION"), fee_payment: fee("PAYMENT_TRANSACTION_FEE"), fee_delivery: fee("DELIVERY_FEE_IFOOD"), fee_other: round(otherFees),
    net: num(s.billingSummary?.saleBalance),
    cancel_reason: cancel.cancelCodeDescription || null, cancel_origin: cancel.cancelOrigin || null,
    entries,
  };
}

/* ---------- Finanças ---------- */
/** Vendas de um intervalo (datas YYYY-MM-DD no fuso da loja). Gera páginas já traduzidas. */
export async function* sales(merchantId, from, to, { homolog = false } = {}) {
  for (let page = 1; page <= 500; page++) {
    const r = await call("fin", "GET", `/financial/v3.0/merchants/${merchantId}/sales`, { query: { beginSalesDate: from, endSalesDate: to, page }, homolog });
    const body = Array.isArray(r) ? r[0] : r;
    const list = body?.sales || [];
    if (list.length) yield list.map(normalizeSale);
    const pages = Number(body?.pageCount);
    if (!list.length || (pages && page >= pages)) break;
  }
}

/** Repasses: itens soltos e fechamentos semanais (closingItems) viram uma lista só. */
export async function payouts(merchantId, from, to, { homolog = false } = {}) {
  const r = await call("fin", "GET", `/financial/v3.0/merchants/${merchantId}/settlements`, { query: { beginPaymentDate: from, endPaymentDate: to }, homolog });
  const out = [];
  for (const body of Array.isArray(r) ? r : r ? [r] : []) {
    const push = (x, ps = null, pe = null) => x?.id && out.push({
      external_id: String(x.id), type: x.type || null, status: x.status || null, amount: num(x.amount), payment_date: x.paymentDate || null,
      period_start: ps, period_end: pe, bank: x.accountDetails?.bankName || null,
    });
    for (const x of body.settlements || []) {
      if (Array.isArray(x.closingItems)) for (const c of x.closingItems) push(c, x.startDateCalculation, x.endDateCalculation);
      else push(x);
    }
  }
  return out;
}

/** Eventos financeiros: no máximo 33 dias por consulta, paginado (hasNextPage). */
export function normalizeFinEvent(e) {
  const at = e.dateTime || e.reference?.date || null;
  const value = num(e.amount?.value);
  const ukey = [e.name, e.reference?.type, e.reference?.id, at, value, e.trigger, e.period?.beginDate].join("|");
  return {
    ukey, name: e.name || null, description: e.description || null, trigger: e.trigger || null, product: e.product || null,
    at, day: at ? localParts(at).day : null, competence: e.competence || null, period_start: e.period?.beginDate || null, period_end: e.period?.endDate || null,
    ref_type: e.reference?.type || null, ref_id: e.reference?.id || null, ref_date: e.reference?.date || null,
    transfer_impact: e.hasTransferImpact ? 1 : 0, value, base_value: e.billing?.baseValue != null ? num(e.billing.baseValue) : null,
    expected_date: e.settlement?.expectedDate || null, payment_method: e.payment?.method || null, liability: e.payment?.liability || null,
  };
}
export async function* financialEvents(merchantId, from, to, { homolog = false } = {}) {
  const addD = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  for (let start = from; start <= to; start = addD(start, 33)) {
    const end = [addD(start, 32), to].sort()[0];
    for (let page = 1; page <= 1000; page++) {
      const r = await call("fin", "GET", `/financial/v3.0/merchants/${merchantId}/financial-events`, { query: { beginDate: start, endDate: end, page, size: 100 }, homolog });
      const body = Array.isArray(r) ? r[0] : r;
      const list = body?.financialEvents || [];
      if (list.length) yield list.map(normalizeFinEvent);
      if (!list.length || !body?.hasNextPage) break;
    }
  }
}
export const anticipations = (merchantId, from, to, { homolog = false } = {}) =>
  call("fin", "GET", `/financial/v3.0/merchants/${merchantId}/anticipations`, { query: { beginCalculationDate: from, endCalculationDate: to }, homolog });

/** Conciliação sob demanda: pede o arquivo do mês; 409 = já existe pedido recente (reaproveitar o requestId salvo). */
export const requestReconciliation = (merchantId, competence, { homolog = false } = {}) =>
  call("fin", "POST", `/financial/v3.0/merchants/${merchantId}/reconciliation/on-demand`, { body: { competence }, homolog });
export const getReconciliation = (merchantId, requestId, { homolog = false } = {}) =>
  call("fin", "GET", `/financial/v3.0/merchants/${merchantId}/reconciliation/on-demand/${requestId}`, { homolog, allow404: false });

/* ---------- Avaliações ---------- */
export function normalizeReview(r) {
  const rep = (r.replies || []).at(-1);
  return {
    external_id: r.id, created_at: r.createdAt, day: localParts(r.createdAt).day, score: r.score ?? null, comment: r.comment || null,
    customer: r.customerName || null, order_short_id: r.order?.shortId || null, status: r.status || null,
    reply: rep?.text || null, replied_at: rep?.createdAt || null,
  };
}
export async function reviews(merchantId, from, to) {
  const out = [];
  for (let page = 1; page <= 200; page++) {
    const r = await call("review", "GET", `/review/v2.0/merchants/${merchantId}/reviews`, { query: { page, pageSize: 50, addCount: true, dateFrom: `${from}T00:00:00Z`, dateTo: `${to}T23:59:59Z`, sort: "DESC", sortBy: "CREATED_AT" } });
    const list = r?.reviews || [];
    out.push(...list.map(normalizeReview));
    if (!list.length || (r.pageCount && page >= r.pageCount) || list.length < 50) break;
  }
  return out;
}
export const reviewDetail = (merchantId, reviewId) => call("review", "GET", `/review/v2.0/merchants/${merchantId}/reviews/${reviewId}`);
export const reviewSummary = merchantId => call("review", "GET", `/review/v2.0/merchants/${merchantId}/summary`);
export const replyReview = (merchantId, reviewId, text) => call("review", "POST", `/review/v2.0/merchants/${merchantId}/reviews/${reviewId}/answers`, { body: { text } });

/* ---------- BI / Analytics (D-1, agregados) ---------- */
export const kpis = (merchantId, body, { homolog = false } = {}) => call("bi", "POST", `/analytics/v1.0/merchants/${merchantId}/orders/kpis`, { body, homolog });

/** Clientes novos x recorrentes de um dia (para a série guardada no banco). */
export async function customersDay(merchantId, day, { homolog = false } = {}) {
  const r = await kpis(merchantId, {
    agg: { metrics: { gmv: ["sum"] }, groupBy: { fields: ["customerFirstOrderInMerchant"] } },
    filter: { orderStatus: ["CONCLUDED"], referenceDate: { gte: `${day} 00:00:00`, lte: `${day} 23:59:59` } },
    page: 1, size: 10,
  }, { homolog });
  const data = { new: { orders: 0, gmv: 0 }, returning: { orders: 0, gmv: 0 } };
  for (const x of r?.data || []) {
    const first = x.groupByKey?.value?.customerFirstOrderInMerchant;
    const k = first === true || first === "true" ? "new" : "returning";
    data[k].orders += num(x.groupByKey?.count);
    data[k].gmv = round(data[k].gmv + num(x.gmv?.sum));
  }
  return data;
}

/** Painel do Analytics: totais e distribuição por canal, status, pagamento e logística num período. */
export async function biDashboard(merchantId, from, to, { homolog = false } = {}) {
  const filter = { referenceDate: { gte: `${from} 00:00:00`, lte: `${to} 23:59:59` } };
  const metrics = { gmv: ["sum"], gmvWithoutDelivery: ["sum", "avg"] };
  const all = async field => {
    const rows = [];
    for (let page = 1; page <= 50; page++) {
      const r = await kpis(merchantId, { agg: { metrics, groupBy: { fields: [field] } }, filter, page, size: 100, sort: { groupByKey: "desc" } }, { homolog });
      rows.push(...(r?.data || []));
      if (!r || page >= (r.totalPages || 1)) break;
    }
    return rows.map(x => ({ key: x.groupByKey?.value?.[field] ?? "—", orders: num(x.groupByKey?.count), gmv: round(num(x.gmv?.sum)), gmvNoDelivery: round(num(x.gmvWithoutDelivery?.sum)) }));
  };
  const out = {};
  for (const f of ["orderStatus", "salesChannel", "paymentMethod", "deliveredBy"]) out[f] = await all(f);
  const conc = out.orderStatus.find(x => x.key === "CONCLUDED") || { orders: 0, gmv: 0, gmvNoDelivery: 0 };
  const canc = out.orderStatus.find(x => x.key === "CANCELLED") || { orders: 0, gmv: 0 };
  const total = out.orderStatus.reduce((a, x) => a + x.orders, 0);
  return {
    from, to, ...out,
    totals: { gmv: conc.gmv, gmvNoDelivery: conc.gmvNoDelivery, concluded: conc.orders, cancelled: canc.orders, cancelledGmv: canc.gmv,
      ticket: conc.orders ? round(conc.gmv / conc.orders) : 0, cancelRate: total ? round(canc.orders / total * 100) : 0 },
  };
}
