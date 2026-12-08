// Chamada de homologação do iFood Analytics (BI): POST /orders/kpis com x-request-homologation: true,
// agrupado por orderStatus com gmv.sum e gmvWithoutDelivery.sum. Usa o token do app BI (chaves do .env)
// e o merchantId da loja de teste. Salva o payload inteiro e mostra o resumo. Nunca imprime token nem secret.
// Uso (no container): node scripts/ifood-bi-homologacao.mjs [AAAA-MM-DD início] [AAAA-MM-DD fim] [merchantId]
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.IFOOD_BASE_URL || "https://merchant-api.ifood.com.br").replace(/\/$/, "");
const id = process.env.IFOOD_BI_CLIENT_ID, secret = process.env.IFOOD_BI_CLIENT_SECRET;
const merchant = process.argv[4] || process.env.IFOOD_TEST_MERCHANT_ID;
const day = n => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const from = process.argv[2] || day(-30), to = process.argv[3] || day(-1);
const fail = m => { console.error("ERRO:", m); process.exit(1); };
if (!id || !secret) fail("IFOOD_BI_CLIENT_ID / IFOOD_BI_CLIENT_SECRET não configurados no .env.");
if (!merchant) fail("merchantId da loja de teste não informado (IFOOD_TEST_MERCHANT_ID ou 3º argumento).");

const tr = await fetch(`${BASE}/authentication/v1.0/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", accept: "application/json" },
  body: new URLSearchParams({ grantType: "client_credentials", clientId: id, clientSecret: secret }) });
const tj = await tr.json().catch(() => ({}));
if (!tr.ok || !tj.accessToken) fail(`token do app BI: HTTP ${tr.status} ${tj?.error?.code || ""} ${tj?.error?.message || ""}`.trim());

const body = {
  agg: { metrics: { gmv: ["sum"], gmvWithoutDelivery: ["sum"] }, groupBy: { fields: ["orderStatus"] } },
  filter: { referenceDate: { gte: `${from} 00:00:00`, lte: `${to} 23:59:59` } },
  page: 1, size: 100, sort: { groupByKey: "desc" },
};
const url = `${BASE}/analytics/v1.0/merchants/${merchant}/orders/kpis`;
const call = async page => {
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tj.accessToken}`, "Content-Type": "application/json", accept: "application/json", "x-request-homologation": "true" }, body: JSON.stringify({ ...body, page }) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  return { status: r.status, data: j };
};
const pages = [await call(1)];
if (pages[0].status === 200) for (let p = 2; p <= Math.min(Number(pages[0].data.totalPages) || 1, 1000); p++) pages.push(await call(p));
const dir = path.join(process.env.DATA_DIR || "data", "homologacao");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `ifood-bi-kpis-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
fs.writeFileSync(file, JSON.stringify({ request: { method: "POST", url, headers: { "x-request-homologation": "true" }, body }, pages: pages.map((x, i) => ({ page: i + 1, status: x.status, response: x.data })) }, null, 2));
console.log(`HTTP ${pages.map(x => x.status).join(",")} · ${pages.length} página(s) · payload salvo em ${file}`);
if (pages.some(x => x.status !== 200)) fail(`resposta do Analytics: ${JSON.stringify(pages.find(x => x.status !== 200).data).slice(0, 300)}`);

const first = pages[0].data, rows1 = first.data || [], all = pages.flatMap(x => x.data.data || []);
const sum = (r, k) => Number(r?.[k]?.sum || 0);
const agg = l => ({ pedidos: l.reduce((a, r) => a + Number(r.groupByKey?.count || 0), 0), gmv: l.reduce((a, r) => a + sum(r, "gmv"), 0), gmvSemEntrega: l.reduce((a, r) => a + sum(r, "gmvWithoutDelivery"), 0) });
const by = (l, s) => agg(l.filter(r => r.groupByKey?.value?.orderStatus === s));
const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
const linha = (rot, l) => { const c = by(l, "CONCLUDED"), x = by(l, "CANCELLED"), t = agg(l);
  console.log(`${rot}\n  CONCLUDED: ${c.pedidos} pedidos · GMV ${brl(c.gmv)} · GMV sem entrega ${brl(c.gmvSemEntrega)}\n  CANCELLED: ${x.pedidos} pedidos · GMV ${brl(x.gmv)}\n  Consolidado: ${t.pedidos} pedidos · GMV ${brl(t.gmv)} · GMV sem entrega ${brl(t.gmvSemEntrega)}`); };
console.log(`Período: ${from} a ${to} · loja ${merchant}`);
console.log(`totalItems: ${first.totalItems} · totalPages: ${first.totalPages} · registros na 1ª página: ${rows1.length} (size ${first.size}) · registros somando todas as páginas: ${all.length}`);
linha("Só a 1ª página:", rows1);
linha("Todas as páginas:", all);
