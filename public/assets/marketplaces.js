// Aba Marketplaces do restaurante: vendas, taxas, repasses e avaliações do iFood (depois 99Food e Keeta).
import { api, esc, $, $$, fmt, toast, busy, brl } from "/assets/common.js";

const PAY = { CREDIT: "Crédito", DEBIT: "Débito", MEAL_VOUCHER: "Vale-refeição", FOOD_VOUCHER: "Vale-alimentação", PIX: "Pix", CASH: "Dinheiro", DIGITAL_WALLET: "Carteira digital", MIXED: "Mais de uma forma", OTHER: "Outro" };
const DELIV = { platform: "Entregador do marketplace", store: "Entrega própria", pickup: "Retirada", other: "Outro" };
const CHAN = { IFOOD: "App do iFood", DIGITAL_CATALOG: "Cardápio digital do iFood", POS: "PDV" };
const ORIGIN = { CUSTOMER: "cliente", MERCHANT: "loja", LOGISTICS: "entrega", SYSTEM: "sistema", SCHEDULER: "sistema", PARTNER: "parceiro", IFOOD: "iFood" };
const WD = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const PART = { orders: "Vendas", events: "Eventos financeiros", payouts: "Repasses", reviews: "Avaliações", customers: "Clientes" };
const pct = (a, b) => (b ? `${(a / b * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—");
const dmy = s => (s ? s.slice(0, 10).split("-").reverse().join("/") : "");
const dm = s => (s ? s.slice(5, 10).split("-").reverse().join("/") : "");
const ago = iso => { if (!iso) return "nunca"; const m = Math.round((Date.now() - Date.parse(iso)) / 60e3); return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`; };
const local = iso => new Date(Date.parse(iso)).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const stars = n => n == null ? "" : `<span class="mk-stars" aria-label="${n} de 5">${"★".repeat(Math.round(n))}<span>${"★".repeat(5 - Math.round(n))}</span></span>`;

let days = 30, platform = "", revFilter = "", timer = null, revShow = 15;

async function resumo({ id, staff, again }) {
  const view = $("#mk-body");
  let r;
  try { r = await api(`/api/restaurants/${id}/marketplaces/report?days=${days}&platform=${platform}`); }
  catch (x) { view.innerHTML = `<p class="note warn">${esc(x.message)}</p>`; return; }
  const acc = r.accounts;
  if (acc.some(a => a.running)) timer = setTimeout(() => { if (location.hash === "#marketplaces") again(); }, 8000);

  const T = r.totals, P = r.previous;
  const gross = T.gross || 0, fees = (T.fee_commission || 0) + (T.fee_payment || 0) + (T.fee_delivery || 0) + (T.fee_other || 0);
  const pFees = (P.fee_commission || 0) + (P.fee_payment || 0) + (P.fee_delivery || 0) + (P.fee_other || 0);
  const delta = (a, b, invert = false) => {
    a = a || 0; b = b || 0;
    if (!b) return a ? `<span class="d flat">sem base anterior</span>` : `<span class="d flat">—</span>`;
    const p = Math.round((a - b) / b * 100), good = invert ? p < 0 : p > 0;
    return `<span class="d ${p === 0 ? "flat" : good ? "up" : "down"}">${p > 0 ? "+" : ""}${p}% vs. ${r.days} dias antes</span>`;
  };
  const kpi = (l, v, d, hint = "") => `<div class="card kpi"><span class="muted small">${l}</span><div class="v">${v}</div>${d}${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
  const bars = (rows, lab, val = x => x.n, show = x => fmt(x.n)) => {
    const max = Math.max(1, ...rows.map(val));
    return rows.length ? `<div class="bars">${rows.map(x => `<div class="bar-row"><span class="lab">${lab(x)}</span><span class="num">${show(x)}</span><div class="track"><div class="fill" style="width:${val(x) / max * 100}%"></div></div></div>`).join("")}</div>` : `<p class="hint">Sem pedidos no período.</p>`;
  };

  // Faturamento por dia: barra = bruto, parte escura = líquido
  const byDay = {};
  for (const s of r.series) { const d = (byDay[s.day] ??= { gross: 0, net: 0, orders: 0 }); d.gross += s.gross || 0; d.net += s.net || 0; d.orders += s.orders || 0; }
  const dayList = Array.from({ length: r.days }, (_, i) => new Date(Date.parse(r.start) + i * 864e5).toISOString().slice(0, 10));
  const W = 720, H = 170, maxV = Math.max(1, ...dayList.map(d => byDay[d]?.gross || 0)), bw = W / dayList.length;
  const chart = `<svg viewBox="0 0 ${W} ${H + 20}" class="chart" role="img" aria-label="Faturamento por dia">${dayList.map((d, i) => {
    const x = byDay[d] || { gross: 0, net: 0, orders: 0 }, hg = x.gross / maxV * H, hn = Math.max(0, Math.min(x.net, x.gross)) / maxV * H;
    return `<g><title>${dmy(d)}: ${x.orders} pedidos · bruto ${brl(x.gross)} · líquido ${brl(x.net)}</title>
      <rect x="${i * bw + 1}" y="${H - hg}" width="${Math.max(bw - 2, 1)}" height="${hg}" rx="2" fill="var(--accent)" opacity=".35"/>
      <rect x="${i * bw + 1}" y="${H - hn}" width="${Math.max(bw - 2, 1)}" height="${hn}" rx="2" fill="var(--accent)"/></g>`;
  }).join("")}<text x="0" y="${H + 16}" font-size="11" fill="#667085">${dmy(r.start)}</text><text x="${W}" y="${H + 16}" font-size="11" fill="#667085" text-anchor="end">${dmy(r.end)}</text></svg>`;

  // Pedidos por hora (0–23)
  const hours = Array.from({ length: 24 }, (_, h) => r.hours.find(x => x.k === h)?.n || 0), maxH = Math.max(1, ...hours);
  const hourChart = `<svg viewBox="0 0 480 120" class="chart" style="height:130px" role="img" aria-label="Pedidos por hora">${hours.map((n, h) =>
    `<g><title>${h}h: ${n} pedidos</title><rect x="${h * 20 + 2}" y="${100 - n / maxH * 100}" width="16" height="${n / maxH * 100}" rx="2" fill="var(--accent)"/>${h % 3 === 0 ? `<text x="${h * 20 + 10}" y="115" font-size="10" fill="#667085" text-anchor="middle">${h}h</text>` : ""}</g>`).join("")}</svg>`;

  // Para onde vai o dinheiro
  const money = [
    ["Desconto bancado pela loja", T.discount_store], ["Comissão do marketplace", T.fee_commission], ["Taxa de pagamento", T.fee_payment],
    ["Entrega do marketplace", T.fee_delivery], ["Outras taxas", T.fee_other],
  ].filter(x => x[1] > 0.004);

  const platTabs = [...new Set(acc.map(a => a.platform))];
  const empty = !acc.length;
  const lastSync = acc.map(a => a.sync.last).filter(Boolean).sort().at(-1);

  view.innerHTML = `<div class="cols">
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px">
      <div><h2>Marketplaces</h2><span class="hint">${empty ? "Nenhuma loja conectada ainda." : `Atualizado ${ago(lastSync)} · ${dmy(r.start)} a ${dmy(r.end)}`}</span></div>
      ${empty ? "" : `<div class="row" style="gap:8px;flex-wrap:wrap">
        ${platTabs.length > 1 ? `<div class="seg" id="mk-pf"><button data-p="" class="${!platform ? "on" : ""}">Todos</button>${platTabs.map(p => `<button data-p="${p}" class="${p === platform ? "on" : ""}">${esc(acc.find(a => a.platform === p).label)}</button>`).join("")}</div>` : ""}
        <div class="seg" id="mk-d">${[7, 30, 90].map(d => `<button data-d="${d}" class="${d === days ? "on" : ""}">${d} dias</button>`).join("")}</div>
        <a class="btn sm ghost" href="/api/restaurants/${id}/marketplaces/orders.csv?days=${days}">Planilha</a></div>`}
    </div>
    ${accountsCard(r, staff)}
    ${empty ? "" : `
    <div class="kpis mk-kpis">
      ${kpi("Faturamento bruto", brl(gross), delta(gross, P.gross), "Pedidos concluídos, com entrega e taxa de serviço")}
      ${kpi("A loja recebe", brl(T.net), delta(T.net, P.net), "Valor líquido, depois das taxas")}
      ${kpi("Taxas do marketplace", brl(fees), delta(fees, pFees, true), `${pct(fees, gross)} do faturamento`)}
      ${kpi("Pedidos", fmt(T.orders), delta(T.orders, P.orders))}
      ${kpi("Ticket médio", brl(T.orders ? gross / T.orders : 0), delta(T.orders ? gross / T.orders : 0, P.orders ? P.gross / P.orders : 0))}
      ${kpi("Cancelados", fmt(T.cancelled), delta(T.cancelled, P.cancelled, true), `${pct(T.cancelled, T.orders_all)} dos pedidos · ${brl(T.lost)} perdidos`)}
    </div>
    <section class="card panel-sec"><div class="sec-title"><h3>Faturamento por dia</h3><div class="legend"><span><i style="background:var(--accent);opacity:.35"></i>bruto</span><span><i style="background:var(--accent)"></i>a loja recebe</span></div></div>${chart}</section>
    ${r.byPlatform.length > 1 ? `<section class="card panel-sec"><h3>Comparando os marketplaces</h3><div class="tbl-wrap"><table class="mk-table"><thead><tr><th>Marketplace</th><th>Pedidos</th><th>Bruto</th><th>Recebe</th><th>Taxas</th><th>Ticket médio</th></tr></thead><tbody>
      ${r.byPlatform.map(x => `<tr><td>${esc(acc.find(a => a.platform === x.k)?.label || x.k)}</td><td>${fmt(x.n)}</td><td>${brl(x.gross)}</td><td>${brl(x.net)}</td><td>${pct(x.fees, x.gross)}</td><td>${brl(x.n ? x.gross / x.n : 0)}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
    <div class="rep-grid">
      <section class="card panel-sec"><h3>Para onde vai o dinheiro</h3>
        ${gross ? `<div class="bars">${money.map(([l, v]) => `<div class="bar-row"><span class="lab">${l}</span><span class="num">${brl(v)} · ${pct(v, gross)}</span><div class="track"><div class="fill" style="width:${v / gross * 100}%;background:var(--bad)"></div></div></div>`).join("")}
          <div class="bar-row"><span class="lab"><b>A loja recebe</b></span><span class="num">${brl(T.net)} · ${pct(T.net, gross)}</span><div class="track"><div class="fill" style="width:${Math.max(0, T.net) / gross * 100}%;background:var(--ok)"></div></div></div></div>
          <p class="hint">De cada ${brl(100)} vendidos, a loja fica com ${brl(gross ? T.net / gross * 100 : 0)}. Inclui reembolsos e ajustes de pedidos cancelados.</p>` : `<p class="hint">Sem vendas no período.</p>`}
      </section>
      <section class="card panel-sec"><h3>Descontos e cupons</h3>
        ${(T.discount_store || T.discount_platform || T.discount_other) ? bars([
          { l: "Pagos pela loja", n: T.discount_store || 0 }, { l: "Pagos pelo marketplace", n: T.discount_platform || 0 }, ...(T.discount_other ? [{ l: "Outros (parceiros)", n: T.discount_other }] : []),
        ], x => x.l, x => x.n, x => brl(x.n)) + `<p class="hint">Descontos pagos pela loja somam ${pct(T.discount_store, gross)} do faturamento.</p>` : `<p class="hint">Nenhum desconto no período.</p>`}
      </section>
    </div>
    <div class="rep-grid">
      <section class="card panel-sec"><h3>Pedidos por hora</h3>${hourChart}</section>
      <section class="card panel-sec"><h3>Pedidos por dia da semana</h3>${bars([1, 2, 3, 4, 5, 6, 0].map(w => r.weekdays.find(x => x.k === w) || { k: w, n: 0, gross: 0 }), x => WD[x.k], x => x.n, x => `${fmt(x.n)} · ${brl(x.gross)}`)}</section>
    </div>
    <div class="rep-grid">
      <section class="card panel-sec"><h3>Entrega</h3>${bars(r.delivery, x => DELIV[x.k] || x.k || "Não informado", x => x.n, x => `${fmt(x.n)} · ticket ${brl(x.n ? x.gross / x.n : 0)}`)}</section>
      <section class="card panel-sec"><h3>Pagamento</h3>${bars(r.payment, x => PAY[x.k] || x.k || "Não informado")}</section>
    </div>
    ${r.channel.length > 1 ? `<section class="card panel-sec"><h3>Canal de venda</h3>${bars(r.channel, x => CHAN[x.k] || x.k || "Não informado", x => x.n, x => `${fmt(x.n)} · ${brl(x.gross)}`)}</section>` : ""}
    ${r.customers ? customersCard(r.customers) : ""}
    <div class="rep-grid">
      <section class="card panel-sec"><h3>Motivos de cancelamento</h3>${r.cancels.length ? `<div class="bars">${r.cancels.map(x => `<div class="bar-row"><span class="lab">${esc(x.k)}${x.origin ? ` <span class="muted small">(${ORIGIN[x.origin] || esc(x.origin.toLowerCase())})</span>` : ""}</span><span class="num">${fmt(x.n)}</span><div class="track"><div class="fill" style="width:${x.n / r.cancels[0].n * 100}%;background:var(--bad)"></div></div></div>`).join("")}</div>` : `<p class="hint">Nenhum cancelamento no período.</p>`}</section>
      ${payoutsCard(r.payouts)}
    </div>
`}
  </div>`;

  $$("#mk-d button").forEach(b => b.onclick = () => { days = +b.dataset.d; again(); });
  $$("#mk-pf button").forEach(b => b.onclick = () => { platform = b.dataset.p; again(); });
  wireAccounts(id, staff, r, again);
}

/* ---------- contas ligadas ---------- */
function accountsCard(r, staff) {
  const acc = r.accounts, conf = r.platforms;
  const anyConf = conf.some(p => Object.values(p.apps).some(Boolean));
  if (!acc.length && !staff) return `<div class="card empty"><h3>Os dados dos marketplaces ainda não foram ligados</h3><p class="muted">Quando a agência ligar sua loja do iFood, as vendas, taxas, repasses e avaliações aparecem aqui.</p></div>`;
  const row = a => {
    const parts = Object.entries(PART).filter(([k]) => a.sync[k]).map(([k, l]) => {
      const s = a.sync[k];
      return s.error && (!s.at || s.error_at > s.at) ? (s.code === "NO_PERMISSION" ? `<span class="pill warn" title="${esc(s.error)}">${l}: aguardando autorização</span>` : `<span class="pill warn" title="${esc(s.error)}">${l}: erro</span>`) : `<span class="pill ok">${l} ${ago(s.at)}</span>`;
    }).join(" ");
    return `<div class="mk-acc"><div><b>${esc(a.label)}</b> · ${esc(a.name || "Loja")} <span class="muted small">${esc(a.external_id.slice(0, 8))}…</span>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${a.running ? `<span class="pill ai">${a.backfilled ? "Atualizando…" : "Baixando os últimos 90 dias…"}</span>` : parts || `<span class="pill">Aguardando a primeira leitura</span>`}</div>
      ${(e => e ? `<p class="hint" style="color:${e.code === "NO_PERMISSION" ? "#b54708" : "#b42318"};margin-top:4px">${esc(e.error)}</p>` : "")(Object.values(a.sync).find(s => s?.error && (!s.at || s.error_at > s.at)))}</div>
      ${staff ? `<div class="row" style="gap:6px;flex-wrap:wrap"><label class="hint row" style="gap:4px" title="Finanças e BI respondem com dados de exemplo (header x-request-homologation). Ligado sozinho na loja de teste."><input type="checkbox" data-hom="${a.id}" ${a.homolog ? "checked" : ""}> homologação</label><button class="btn sm" data-sync="${a.id}" ${a.running ? "disabled" : ""}>Atualizar agora</button><button class="btn sm ghost danger" data-del="${a.id}">Desligar</button></div>` : ""}</div>`;
  };
  return `<section class="card panel-sec"><div class="sec-title"><h3>Lojas conectadas</h3>${staff ? `<button class="btn sm primary" id="mk-add">+ Conectar loja</button>` : ""}</div>
    ${acc.length ? acc.map(row).join("") : `<p class="hint">Nenhuma loja conectada a este cliente.</p>`}
    ${staff && !anyConf ? `<p class="note warn">O app do iFood ainda não está configurado no servidor. Depois de criar o app no Portal do Desenvolvedor do iFood, rode <code>./deploy/ifood-credenciais.sh</code> para gravar as chaves dos apps no servidor.</p>` : ""}
    ${staff && anyConf ? `<p class="hint">Apps configurados: ${conf.map(p => `${p.label} — ${[["fin", "vendas e repasses"], ["review", "avaliações"], ["bi", "clientes novos"]].filter(([k]) => p.apps[k]).map(([, l]) => l).join(", ") || "nenhum"}`).join(" · ")}.</p>` : ""}
  </section>`;
}
function wireAccounts(id, staff, r, again) {
  if (!staff) return;
  $$("[data-sync]").forEach(b => b.onclick = () => busy(b, async () => { try { await api(`/api/restaurants/${id}/marketplaces/${b.dataset.sync}/sync`, { method: "POST", body: {} }); toast("Atualização iniciada."); setTimeout(again, 1500); } catch (x) { toast(x.message, true); } }));
  $$("[data-del]").forEach(b => b.onclick = async () => {
    if (!confirm("Desligar esta loja? Os dados já baixados dela são apagados deste painel (no marketplace nada muda).")) return;
    try { await api(`/api/restaurants/${id}/marketplaces/${b.dataset.del}`, { method: "DELETE", body: {} }); toast("Loja desligada."); dispatchEvent(new CustomEvent("mk:changed")); again(); } catch (x) { toast(x.message, true); }
  });
  const add = $("#mk-add"); if (add) add.onclick = async () => (await import("/assets/mk-connect.js")).connectDialog({ rid: id, onDone: () => again() });
  $$("[data-hom]").forEach(c => c.onchange = async () => { try { await api(`/api/restaurants/${id}/marketplaces/${c.dataset.hom}`, { method: "PATCH", body: { homolog: c.checked } }); toast(c.checked ? "Modo homologação ligado." : "Modo homologação desligado."); again(); } catch (x) { toast(x.message, true); } });
}
/* ---------- clientes novos x recorrentes (iFood Analytics) ---------- */
function customersCard(c) {
  const tot = c.new.orders + c.returning.orders;
  return `<section class="card panel-sec"><h3>Clientes novos e recorrentes</h3>
    <div class="kpis mini"><div><b>${pct(c.new.orders, tot)}</b><span>pedidos de clientes novos</span></div><div><b>${fmt(c.new.orders)}</b><span>pedidos de novos</span></div><div><b>${fmt(c.returning.orders)}</b><span>pedidos de quem já comprou</span></div>
    <div><b>${brl(c.new.orders ? c.new.gmv / c.new.orders : 0)}</b><span>ticket dos novos</span></div><div><b>${brl(c.returning.orders ? c.returning.gmv / c.returning.orders : 0)}</b><span>ticket dos recorrentes</span></div></div>
    <p class="hint">Dados do iFood Analytics, com um dia de atraso (${c.days} dias com dados no período).</p></section>`;
}

/* ---------- repasses ---------- */
function payoutsCard(p) {
  const line = x => `<tr><td>${dmy(x.payment_date)}</td><td>${esc((x.type || "").replace(/_/g, " ").toLowerCase())}${x.period_start ? `<div class="muted small">vendas de ${dm(x.period_start)} a ${dm(x.period_end)}</div>` : ""}</td><td style="text-align:right;${x.amount < 0 ? "color:#b42318" : ""}">${brl(x.amount)}</td></tr>`;
  return `<section class="card panel-sec"><h3>Repasses</h3>
    ${p.next.length ? `<div><span class="muted small">Próximos</span><table class="mk-table">${p.next.map(line).join("")}</table></div>` : ""}
    ${p.recent.length ? `<div><span class="muted small">Últimos pagos</span><table class="mk-table">${p.recent.slice(0, 6).map(line).join("")}</table></div>` : ""}
    ${!p.next.length && !p.recent.length ? `<p class="hint">Nenhum repasse encontrado.</p>` : `<p class="hint">No período: ${fmt(p.period.n || 0)} repasse(s), ${brl(p.period.total)}.</p>`}</section>`;
}

/* ---------- avaliações ---------- */
function reviewsHead(rv) {
  const n = rv.now, pv = rv.prev;
  if (!n.n && !pv.n) return `<section class="card panel-sec"><h3>Avaliações</h3><p class="hint">Nenhuma avaliação no período.</p></section>`;
  const dist = [5, 4, 3, 2, 1].map(k => ({ k, n: rv.dist.find(x => x.k === k)?.n || 0 })), max = Math.max(1, ...dist.map(x => x.n));
  return `<section class="card panel-sec"><div class="sec-title"><h3>Avaliações</h3><div class="seg" id="mk-rf">${[["", "Todas"], ["comment", "Com comentário"], ["unreplied", "Sem resposta"], ["low", "Notas 1–2"]].map(([v, l]) => `<button data-f="${v}" class="${v === revFilter ? "on" : ""}">${l}</button>`).join("")}</div></div>
    <div class="mk-revsum"><div><div class="v">${n.avg != null ? n.avg.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "—"}</div>${stars(n.avg)}<div class="muted small">${fmt(n.n)} avaliações${pv.avg != null ? ` · antes ${pv.avg.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}` : ""}</div></div>
      <div class="bars" style="flex:1">${dist.map(x => `<div class="bar-row"><span class="lab">${x.k} ★</span><span class="num">${fmt(x.n)}</span><div class="track"><div class="fill" style="width:${x.n / max * 100}%;${x.k <= 2 ? "background:var(--bad)" : ""}"></div></div></div>`).join("")}</div></div>
    <p class="hint">${fmt(n.low || 0)} nota(s) 1–2 · ${fmt(n.replied || 0)} respondida(s).</p></section>`;
}
async function loadReviews(id) {
  const box = $("#mk-rev"); if (!box) return;
  $$("#mk-rf button").forEach(b => b.onclick = () => { revFilter = b.dataset.f; revShow = 15; $$("#mk-rf button").forEach(x => x.classList.toggle("on", x === b)); loadReviews(id); });
  const { reviews } = await api(`/api/restaurants/${id}/marketplaces/reviews?days=${days}&platform=${platform}&filter=${revFilter}`);
  box.innerHTML = reviews.length ? `<div class="mk-revs">${reviews.slice(0, revShow).map(v => `<div class="card mk-rv" data-rv="${v.id}" style="cursor:pointer" title="Ver detalhes">
      <div class="row" style="justify-content:space-between"><div>${stars(v.score)} <b>${esc(v.customer || "Cliente")}</b> <span class="muted small">${esc(v.label)} · ${local(v.created_at)}${v.order_short_id ? ` · pedido ${esc(v.order_short_id)}` : ""}</span></div>
      ${v.reply ? `<span class="pill ok">Respondida</span>` : v.comment ? `<button class="btn sm" data-rp="${v.id}">Responder</button>` : ""}</div>
      ${v.comment ? `<p style="margin-top:6px">${esc(v.comment)}</p>` : `<p class="hint" style="margin-top:6px">Sem comentário.</p>`}
      ${v.reply ? `<p class="mk-reply">↳ ${esc(v.reply)}</p>` : ""}</div>`).join("")}</div>${reviews.length > revShow ? `<div class="row" style="justify-content:center;margin-top:10px"><button class="btn sm" id="mk-more">Ver mais (${fmt(reviews.length - revShow)})</button></div>` : ""}` : `<p class="hint">Nenhuma avaliação com esse filtro.</p>`;
  const more = $("#mk-more"); if (more) more.onclick = () => { revShow += 30; loadReviews(id); };
  $$("[data-rv]", box).forEach(c => c.onclick = e => { if (e.target.closest("button")) return; reviewDetail(id, reviews.find(x => x.id === +c.dataset.rv)); });
  $$("[data-rp]", box).forEach(b => b.onclick = () => replyDialog(id, reviews.find(x => x.id === +b.dataset.rp), () => loadReviews(id)));
}
function replyDialog(id, v, done) {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog" style="min-width:min(520px,90vw)"><h2>Responder avaliação</h2>
    <p class="muted" style="margin:8px 0">${stars(v.score)} ${esc(v.comment || "")}</p>
    <label class="f">Resposta (aparece para o cliente no ${esc(v.label)})<textarea id="mk-rt" minlength="10" maxlength="300" rows="4" placeholder="Olá, ${esc(v.customer || "")}! Obrigado pelo retorno…"></textarea><span class="hint" id="mk-rc">0/300 · mínimo 10</span></label>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" value="x">Cancelar</button><button class="btn primary" id="mk-rs" type="button">Enviar resposta</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  const t = d.querySelector("#mk-rt");
  t.oninput = () => { d.querySelector("#mk-rc").textContent = `${t.value.length}/300 · mínimo 10`; };
  d.querySelector("#mk-rs").onclick = e => busy(e.currentTarget, async () => {
    try { await api(`/api/restaurants/${id}/marketplaces/reviews/${v.id}/reply`, { method: "POST", body: { text: t.value } }); d.close(); toast("Resposta enviada."); done(); }
    catch (x) { toast(x.message, true); }
  });
}

/* ======================= Navegação entre as seções ======================= */
const SECTIONS = [["resumo", "Resumo"], ["loja", "Loja"], ["vendas", "Vendas"], ["financeiro", "Financeiro"], ["bi", "BI (iFood)"], ["avaliacoes", "Avaliações"]];
let section = "resumo", accId = null, ctxCache = null;

export async function marketplacesView({ id, staff }) {
  clearTimeout(timer);
  const again = () => marketplacesView({ id, staff });
  let info;
  try { info = await api(`/api/restaurants/${id}/marketplaces`); } catch (x) { $("#view").innerHTML = `<p class="note warn">${esc(x.message)}</p>`; return; }
  const accs = info.accounts;
  if (!accs.find(a => a.id === accId)) accId = accs[0]?.id ?? null;
  const acc = accs.find(a => a.id === accId) || null;
  const apps = info.platforms.find(p => p.id === (acc?.platform || "ifood"))?.apps || {};
  ctxCache = { id, staff, again, acc, accs, apps };
  const secs = accs.length ? SECTIONS : SECTIONS.slice(0, 1);
  if (!secs.find(s => s[0] === section)) section = "resumo";
  $("#view").innerHTML = `<div class="cols">
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px">
      <div class="seg mk-secs" id="mk-sec">${secs.map(([k, l]) => `<button data-s="${k}" class="${k === section ? "on" : ""}">${l}</button>`).join("")}</div>
      ${accs.length > 1 && section !== "resumo" ? `<select id="mk-acc">${accs.map(a => `<option value="${a.id}" ${a.id === accId ? "selected" : ""}>${esc(a.label)} · ${esc(a.name || a.external_id)}</option>`).join("")}</select>` : ""}
      ${acc?.homolog && section !== "resumo" ? `<span class="pill warn" title="Finanças e BI respondem com dados de exemplo do iFood (header x-request-homologation)">Loja de teste · modo homologação</span>` : ""}
    </div>
    <div id="mk-body"><p class="hint"><span class="spin"></span> Carregando…</p></div></div>`;
  $$("#mk-sec button").forEach(b => b.onclick = () => { section = b.dataset.s; again(); });
  const sel = $("#mk-acc"); if (sel) sel.onchange = () => { accId = +sel.value; again(); };
  try { await VIEWS_MK[section](ctxCache); }
  catch (x) { $("#mk-body").innerHTML = `<p class="note warn">${esc(x.message)}</p>`; }
}
const VIEWS_MK = { resumo };
const needApp = (ok, what) => ok ? "" : `<p class="note warn">O app de ${what} do iFood ainda não está configurado no servidor.</p>`;

/* ======================= Loja (Merchant) ======================= */
const DAY_PT = { MONDAY: "Segunda", TUESDAY: "Terça", WEDNESDAY: "Quarta", THURSDAY: "Quinta", FRIDAY: "Sexta", SATURDAY: "Sábado", SUNDAY: "Domingo" };
const STATE = { OK: ["ok", "Aberta"], WARNING: ["warn", "Aberta com alerta"], CLOSED: ["", "Fechada"], ERROR: ["warn", "Com erro"] };
const hm = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
VIEWS_MK.loja = async ({ id, acc }) => {
  const box = $("#mk-body");
  const d = await api(`/api/restaurants/${id}/marketplaces/${acc.id}/store`);
  const det = d.details || {}, ad = det.address || {};
  const statusHtml = st => (st || []).map(s => { const [cls, txt] = STATE[s.state] || ["", s.state];
    return `<div class="mk-acc"><div><b>${esc(s.operation || "")}</b> ${s.salesChannel ? `· ${esc(s.salesChannel)}` : ""} <span class="pill ${cls}">${txt}</span>
      ${(s.validations || []).filter(v => v.state !== "OK").map(v => `<div class="hint">${esc(v.message?.title || v.code)}${v.message?.subtitle ? ` — ${esc(v.message.subtitle)}` : ""}</div>`).join("")}</div></div>`; }).join("") || `<p class="hint">Sem informação de status.</p>`;
  box.innerHTML = `<div class="rep-grid">
    <section class="card panel-sec"><h3>Loja no iFood</h3>${d.details_error ? `<p class="note warn">${esc(d.details_error)}</p>` : `
      <div><b>${esc(det.name || acc.name || "")}</b><div class="muted small">${esc(det.corporateName || "")}</div>
      <p class="hint" style="margin-top:6px">${esc([ad.street, ad.number].filter(Boolean).join(", "))}${ad.district ? ` · ${esc(ad.district)}` : ""}${ad.city ? ` · ${esc(ad.city)}/${esc(ad.state || "")}` : ""}${ad.postalCode ? ` · CEP ${esc(ad.postalCode)}` : ""}</p>
      ${(det.operations || []).length ? `<p class="hint">Operações: ${(det.operations || []).map(o => esc(o.name)).join(", ")}</p>` : ""}<p class="hint">ID ${esc(acc.external_id)}</p></div>`}</section>
    <section class="card panel-sec"><div class="sec-title"><h3>Status agora</h3><span class="hint" id="mk-st-at">atualiza a cada 30 s</span></div><div id="mk-st">${d.status_error ? `<p class="note warn">${esc(d.status_error)}</p>` : statusHtml(d.status)}</div></section>
  </div>
  <div class="rep-grid">
    <section class="card panel-sec"><div class="sec-title"><h3>Pausas programadas</h3><button class="btn sm primary" id="mk-int-add">+ Pausar a loja</button></div>
      ${d.interruptions_error ? `<p class="note warn">${esc(d.interruptions_error)}</p>` : (d.interruptions || []).length ? (d.interruptions || []).map(i => `<div class="mk-acc"><div><b>${esc(i.description || "Pausa")}</b><div class="hint">${local(i.start)} até ${local(i.end)}</div></div><button class="btn sm ghost danger" data-int="${esc(i.id)}">Remover</button></div>`).join("") : `<p class="hint">Nenhuma pausa ativa ou programada.</p>`}</section>
    <section class="card panel-sec"><div class="sec-title"><h3>Horário de funcionamento</h3><button class="btn sm" id="mk-hours-ed">Editar</button></div>
      ${d.hours_error ? `<p class="note warn">${esc(d.hours_error)}</p>` : hoursTable(d.hours || [])}</section>
  </div>`;
  // status a cada 30 s enquanto a seção estiver aberta (mínimo pedido pelo iFood)
  const poll = async () => {
    if (section !== "loja" || location.hash !== "#marketplaces" || !$("#mk-st")) return;
    try { const r = await api(`/api/restaurants/${id}/marketplaces/${acc.id}/store/status`); $("#mk-st").innerHTML = statusHtml(r.status); $("#mk-st-at").textContent = `conferido às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`; } catch {}
    timer = setTimeout(poll, 30e3);
  };
  timer = setTimeout(poll, 30e3);
  $$("[data-int]").forEach(b => b.onclick = () => { if (confirm("Remover esta pausa? A loja volta a receber pedidos no horário normal.")) busy(b, async () => { try { await api(`/api/restaurants/${id}/marketplaces/${acc.id}/interruptions/${encodeURIComponent(b.dataset.int)}`, { method: "DELETE", body: {} }); toast("Pausa removida."); VIEWS_MK.loja(ctxCache); } catch (x) { toast(x.message, true); } }); });
  $("#mk-int-add").onclick = () => pauseDialog(id, acc);
  $("#mk-hours-ed").onclick = () => hoursDialog(id, acc, d.hours || []);
};
function hoursTable(shifts) {
  if (!shifts.length) return `<p class="hint">Sem horários cadastrados no iFood.</p>`;
  return `<table class="mk-table">${Object.keys(DAY_PT).map(dw => { const l = shifts.filter(s => s.dayOfWeek === dw).sort((a, b) => a.start.localeCompare(b.start));
    return `<tr><td>${DAY_PT[dw]}</td><td>${l.length ? l.map(s => { const st = +s.start.slice(0, 2) * 60 + +s.start.slice(3, 5); return `${s.start.slice(0, 5)}–${hm(st + s.duration)}`; }).join(" · ") : `<span class="muted">fechado</span>`}</td></tr>`; }).join("")}</table>`;
}
function pauseDialog(id, acc) {
  const d = document.createElement("dialog");
  const pad = n => String(n).padStart(2, "0"), fmtLocal = t => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
  const now = new Date(Date.now() + 60e3);
  d.innerHTML = `<form method="dialog" style="min-width:min(480px,90vw)"><h2>Pausar a loja no iFood</h2>
    <label class="f">Motivo<input id="ip-desc" maxlength="200" value="Pausa programada"></label>
    <div class="grid2"><label class="f">Início<input type="datetime-local" id="ip-s" value="${fmtLocal(now)}"></label><label class="f">Fim<input type="datetime-local" id="ip-e" value="${fmtLocal(new Date(now.getTime() + 3600e3))}"></label></div>
    <div class="row" style="gap:6px;flex-wrap:wrap">${[30, 60, 120, 240].map(m => `<button type="button" class="btn sm ghost" data-m="${m}">${m < 60 ? m + " min" : m / 60 + " h"}</button>`).join("")}</div>
    <p class="hint">Durante a pausa a loja não recebe pedidos pelo iFood. Pausas não podem se sobrepor.</p>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" value="x">Cancelar</button><button class="btn primary" type="button" id="ip-ok">Pausar</button></div></form>`;
  document.body.append(d); d.showModal(); d.addEventListener("close", () => d.remove());
  $$("[data-m]", d).forEach(b => b.onclick = () => { const s = new Date(d.querySelector("#ip-s").value); d.querySelector("#ip-e").value = fmtLocal(new Date(s.getTime() + +b.dataset.m * 60e3)); });
  d.querySelector("#ip-ok").onclick = e => busy(e.currentTarget, async () => {
    try {
      await api(`/api/restaurants/${id}/marketplaces/${acc.id}/interruptions`, { method: "POST", body: { description: d.querySelector("#ip-desc").value, start: new Date(d.querySelector("#ip-s").value).toISOString(), end: new Date(d.querySelector("#ip-e").value).toISOString() } });
      d.close(); toast("Pausa criada."); VIEWS_MK.loja(ctxCache);
    } catch (x) { toast(x.message, true); }
  });
}
function hoursDialog(id, acc, shifts) {
  const d = document.createElement("dialog");
  const rows = Object.keys(DAY_PT).map(dw => { const l = shifts.filter(s => s.dayOfWeek === dw).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
    const f = i => { const s = l[i]; if (!s) return ["", ""]; const st = +s.start.slice(0, 2) * 60 + +s.start.slice(3, 5); return [s.start.slice(0, 5), hm(st + s.duration)]; };
    return `<tr data-dw="${dw}"><td>${DAY_PT[dw]}</td>${[0, 1].map(i => `<td><input type="time" value="${f(i)[0]}" data-k="s${i}"> – <input type="time" value="${f(i)[1]}" data-k="e${i}"></td>`).join("")}</tr>`; }).join("");
  d.innerHTML = `<form method="dialog" style="min-width:min(640px,94vw)"><h2>Horário no iFood</h2><p class="hint">Até 2 turnos por dia. Deixe em branco para fechado. Turno que passa da meia-noite: fim menor que o início.</p>
    <div class="tbl-wrap"><table class="mk-table"><thead><tr><th>Dia</th><th>1º turno</th><th>2º turno</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" value="x">Cancelar</button><button class="btn primary" type="button" id="h-ok">Salvar no iFood</button></div></form>`;
  document.body.append(d); d.showModal(); d.addEventListener("close", () => d.remove());
  d.querySelector("#h-ok").onclick = e => busy(e.currentTarget, async () => {
    const out = [], m = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    for (const tr of $$("tr[data-dw]", d)) for (const i of [0, 1]) {
      const s = tr.querySelector(`[data-k=s${i}]`).value, en = tr.querySelector(`[data-k=e${i}]`).value;
      if (!s && !en) continue;
      if (!s || !en) return toast(`${DAY_PT[tr.dataset.dw]}: preencha início e fim do turno.`, true);
      let dur = m(en) - m(s); if (dur <= 0) dur += 1440;
      out.push({ dayOfWeek: tr.dataset.dw, start: s, duration: dur });
    }
    try { await api(`/api/restaurants/${id}/marketplaces/${acc.id}/hours`, { method: "PUT", body: { shifts: out } }); d.close(); toast("Horário salvo no iFood."); VIEWS_MK.loja(ctxCache); }
    catch (x) { toast(x.message, true); }
  });
}

/* ======================= Vendas (lista) ======================= */
let salesPage = 1, salesStatus = "", salesQ = "";
const ST_PT = { concluded: ["ok", "Concluído"], cancelled: ["warn", "Cancelado"], open: ["", "Em andamento"] };
const LIAB = { IFOOD: "iFood", MERCHANT: "loja" };
VIEWS_MK.vendas = async ({ id }) => {
  const box = $("#mk-body");
  const d = await api(`/api/restaurants/${id}/marketplaces/sales?days=${days}&page=${salesPage}&status=${salesStatus}&q=${encodeURIComponent(salesQ)}`);
  box.innerHTML = `<section class="card panel-sec">
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
      <div class="row" style="gap:8px;flex-wrap:wrap"><div class="seg" id="sv-d">${[7, 30, 90].map(x => `<button data-d="${x}" class="${x === days ? "on" : ""}">${x} dias</button>`).join("")}</div>
      <div class="seg" id="sv-s">${[["", "Todos"], ["concluded", "Concluídos"], ["cancelled", "Cancelados"]].map(([v, l]) => `<button data-v="${v}" class="${v === salesStatus ? "on" : ""}">${l}</button>`).join("")}</div>
      <input id="sv-q" placeholder="Nº do pedido" value="${esc(salesQ)}" style="width:130px"></div>
      <a class="btn sm ghost" href="/api/restaurants/${id}/marketplaces/orders.csv?days=${days}">Planilha</a></div>
    <p class="hint">${fmt(d.total)} pedido(s). Valores do iFood Finanças; o fechamento é semanal e pode levar semanas para ficar completo.</p>
    <div class="tbl-wrap"><table class="mk-table mk-sales"><thead><tr><th>Pedido</th><th>Data</th><th>Situação</th><th>Pagamento</th><th style="text-align:right">Bruto</th><th style="text-align:right">Comissão</th><th style="text-align:right">Taxas</th><th style="text-align:right">Desc. loja</th><th style="text-align:right">Líquido</th></tr></thead><tbody>
    ${d.sales.map(s => { const [c, t] = ST_PT[s.status] || ["", s.status]; const g = s.gross_items + s.delivery_fee + s.service_fee;
      return `<tr><td><b>${esc(s.short_id || "")}</b></td><td>${local(s.created_at)}</td><td><span class="pill ${c}">${t}</span>${s.cancel_reason ? `<div class="hint">${esc(s.cancel_reason)}</div>` : ""}</td>
        <td>${esc(PAY[s.payment] || s.payment || "—")}${s.payment_liability ? `<div class="hint">recebe: ${esc(s.payment_liability.split("+").map(x => LIAB[x] || x).join(" + "))}</div>` : ""}</td>
        <td style="text-align:right">${brl(g)}</td><td style="text-align:right">${brl(-s.fee_commission)}</td><td style="text-align:right">${brl(-(s.fee_payment + s.fee_delivery + s.fee_other))}</td><td style="text-align:right">${brl(-s.discount_store)}</td><td style="text-align:right"><b>${brl(s.net)}</b></td></tr>`; }).join("") || `<tr><td colspan="9" class="hint">Nenhum pedido.</td></tr>`}
    </tbody></table></div>
    ${d.pages > 1 ? `<div class="row" style="justify-content:center;gap:8px"><button class="btn sm" id="sv-prev" ${salesPage <= 1 ? "disabled" : ""}>‹ Anterior</button><span class="hint">página ${salesPage} de ${d.pages}</span><button class="btn sm" id="sv-next" ${salesPage >= d.pages ? "disabled" : ""}>Próxima ›</button></div>` : ""}
  </section>`;
  const go = () => VIEWS_MK.vendas(ctxCache);
  $$("#sv-d button").forEach(b => b.onclick = () => { days = +b.dataset.d; salesPage = 1; go(); });
  $$("#sv-s button").forEach(b => b.onclick = () => { salesStatus = b.dataset.v; salesPage = 1; go(); });
  $("#sv-q").onchange = e => { salesQ = e.target.value.trim(); salesPage = 1; go(); };
  if ($("#sv-prev")) { $("#sv-prev").onclick = () => { salesPage--; go(); }; $("#sv-next").onclick = () => { salesPage++; go(); }; }
};

/* ======================= Financeiro: eventos, repasses e conciliação ======================= */
let evImpact = "", evPage = 1;
const EV_PT = { ORDER_PAYMENT: "Pagamento do pedido", ORDER_COMMISSION: "Comissão", PAYMENT_TRANSACTION_FEE: "Taxa de pagamento", DELIVERY_FEE_IFOOD: "Entrega do iFood", SERVICE_FEE: "Taxa de serviço", DELIVERY_OFFER: "Oferta de entrega" };
const RC_PT = { requested: ["", "Solicitado"], created: ["", "Solicitado"], enqueue: ["ai", "Processando"], processed: ["ok", "Pronto"], error: ["warn", "Erro"] };
VIEWS_MK.financeiro = async ({ id, acc, apps }) => {
  const box = $("#mk-body");
  const [ev, rec, rep] = await Promise.all([
    api(`/api/restaurants/${id}/marketplaces/events?days=${days}&page=${evPage}&impact=${evImpact}`),
    api(`/api/restaurants/${id}/marketplaces/${acc.id}/reconciliations`),
    api(`/api/restaurants/${id}/marketplaces/report?days=${days}`),
  ]);
  const months = Array.from({ length: 6 }, (_, i) => { const t = new Date(); t.setDate(1); t.setMonth(t.getMonth() - i); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`; });
  box.innerHTML = `${needApp(apps.fin, "Finanças")}
  <div class="row" style="gap:8px;flex-wrap:wrap"><div class="seg" id="fv-d">${[7, 30, 90].map(x => `<button data-d="${x}" class="${x === days ? "on" : ""}">${x} dias</button>`).join("")}</div>
    <span class="hint">Os dados financeiros do iFood fecham semanalmente e podem levar semanas para ficar completos.</span></div>
  <div class="kpis mk-kpis" style="margin-top:12px">
    <div class="card kpi"><span class="muted small">Créditos (entra para a loja)</span><div class="v" style="color:#027a48">${brl(ev.credit)}</div></div>
    <div class="card kpi"><span class="muted small">Débitos (cobranças do iFood)</span><div class="v" style="color:#b42318">${brl(ev.debit)}</div></div>
    <div class="card kpi"><span class="muted small">Saldo dos eventos</span><div class="v">${brl(ev.credit + ev.debit)}</div><span class="hint">${evImpact === "all" ? "todos os eventos" : "só o que impacta o repasse"}</span></div>
  </div>
  <div class="rep-grid">
    <section class="card panel-sec"><div class="sec-title"><h3>Eventos financeiros</h3><div class="seg" id="fv-i"><button data-v="" class="${evImpact !== "all" ? "on" : ""}">Impactam o repasse</button><button data-v="all" class="${evImpact === "all" ? "on" : ""}">Todos</button></div></div>
      <div class="tbl-wrap"><table class="mk-table"><thead><tr><th>Data</th><th>Evento</th><th>Pedido</th><th>Previsto</th><th style="text-align:right">Valor</th></tr></thead><tbody>
      ${ev.events.map(e => `<tr><td>${e.at ? local(e.at) : ""}</td><td>${esc(EV_PT[e.name] || e.description || e.name)}${e.transfer_impact ? "" : ` <span class="pill nodot">não impacta o repasse</span>`}</td><td>${esc(e.order || (e.ref_id || "").slice(0, 8))}</td><td>${dmy(e.expected_date)}</td><td style="text-align:right;color:${e.value < 0 ? "#b42318" : "#027a48"}">${e.value > 0 ? "+" : ""}${brl(e.value)}</td></tr>`).join("") || `<tr><td colspan="5" class="hint">Nenhum evento no período.</td></tr>`}
      </tbody></table></div>
      ${ev.pages > 1 ? `<div class="row" style="justify-content:center;gap:8px"><button class="btn sm" id="fv-prev" ${evPage <= 1 ? "disabled" : ""}>‹</button><span class="hint">${evPage}/${ev.pages}</span><button class="btn sm" id="fv-next" ${evPage >= ev.pages ? "disabled" : ""}>›</button></div>` : ""}</section>
    <div class="cols">
      <section class="card panel-sec"><h3>Por tipo de evento</h3>${ev.byName.length ? `<table class="mk-table">${ev.byName.map(x => `<tr><td>${esc(EV_PT[x.name] || x.name)}</td><td>${fmt(x.n)}</td><td style="text-align:right;color:${x.total < 0 ? "#b42318" : "#027a48"}">${brl(x.total)}</td></tr>`).join("")}</table>` : `<p class="hint">—</p>`}</section>
      ${payoutsCard(rep.payouts)}
      <section class="card panel-sec"><h3>Relatório de conciliação</h3>
        <div class="row" style="gap:8px"><select id="rc-m">${months.map(m => `<option value="${m}">${m.slice(5)}/${m.slice(0, 4)}</option>`).join("")}</select><button class="btn sm primary" id="rc-go">Gerar relatório</button></div>
        <p class="hint">O iFood monta o arquivo do mês (CSV) e avisa quando fica pronto; esta lista confere sozinha.</p>
        ${rec.list.length ? `<table class="mk-table">${rec.list.map(r => { const [c, t] = RC_PT[r.status] || ["", r.status]; return `<tr><td>${r.competence.slice(5)}/${r.competence.slice(0, 4)}</td><td><span class="pill ${c}">${t}</span>${r.error ? `<div class="hint">${esc(r.error)}</div>` : ""}</td><td style="text-align:right">${r.ready ? `<a class="btn sm" href="/api/restaurants/${id}/marketplaces/${acc.id}/reconciliations/${r.id}/file">Baixar</a>` : ""}</td></tr>`; }).join("")}</table>` : ""}
      </section>
    </div>
  </div>`;
  const go = () => VIEWS_MK.financeiro(ctxCache);
  $$("#fv-d button").forEach(b => b.onclick = () => { days = +b.dataset.d; evPage = 1; go(); });
  $$("#fv-i button").forEach(b => b.onclick = () => { evImpact = b.dataset.v; evPage = 1; go(); });
  if ($("#fv-prev")) { $("#fv-prev").onclick = () => { evPage--; go(); }; $("#fv-next").onclick = () => { evPage++; go(); }; }
  $("#rc-go").onclick = e => busy(e.currentTarget, async () => { try { await api(`/api/restaurants/${id}/marketplaces/${acc.id}/reconciliations`, { method: "POST", body: { competence: $("#rc-m").value } }); toast("Relatório solicitado ao iFood."); go(); } catch (x) { toast(x.message, true); } });
  if (rec.list.some(r => ["requested", "created", "enqueue"].includes(r.status))) timer = setTimeout(() => { if (section === "financeiro" && location.hash === "#marketplaces") go(); }, 20e3);
};

/* ======================= BI (iFood Analytics, D-1) ======================= */
const STATUS_PT = { CONCLUDED: "Concluídos", CANCELLED: "Cancelados" };
const LOG_PT = { IFOOD_DELIVERY: "Entrega iFood", MERCHANT_DELIVERY: "Entrega própria", DINE_IN: "No salão" };
let biFrom = "", biTo = "";
VIEWS_MK.bi = async ({ id, acc, apps }) => {
  const box = $("#mk-body");
  if (!apps.bi) { box.innerHTML = needApp(false, "BI"); return; }
  const d = await api(`/api/restaurants/${id}/marketplaces/${acc.id}/bi?from=${biFrom}&to=${biTo}`);
  biFrom = d.from; biTo = d.to;
  const T = d.totals, list = (rows, lab) => { const max = Math.max(1, ...rows.map(x => x.orders)); return rows.length ? `<div class="bars">${rows.map(x => `<div class="bar-row"><span class="lab">${esc(lab[x.key] || CHAN[x.key] || PAY[x.key] || x.key)}</span><span class="num">${fmt(x.orders)} · ${brl(x.gmv)}</span><div class="track"><div class="fill" style="width:${x.orders / max * 100}%"></div></div></div>`).join("")}</div>` : `<p class="hint">Sem dados.</p>`; };
  box.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
      <label class="row" style="gap:6px"><span class="hint">De</span><input type="date" id="bi-f" value="${d.from}" max="${d.upTo}"></label>
      <label class="row" style="gap:6px"><span class="hint">até</span><input type="date" id="bi-t" value="${d.to}" max="${d.upTo}"></label>
      <button class="btn sm" id="bi-go">Aplicar</button>
      <span class="pill warn nodot">Dados até ontem (D-1): o iFood atualiza uma vez por dia, até 9h</span></div>
    <div class="kpis mk-kpis" style="margin-top:12px">
      <div class="card kpi"><span class="muted small">GMV (concluídos)</span><div class="v">${brl(T.gmv)}</div></div>
      <div class="card kpi"><span class="muted small">GMV sem entrega</span><div class="v">${brl(T.gmvNoDelivery)}</div></div>
      <div class="card kpi"><span class="muted small">Ticket médio</span><div class="v">${brl(T.ticket)}</div></div>
      <div class="card kpi"><span class="muted small">Pedidos concluídos</span><div class="v">${fmt(T.concluded)}</div></div>
      <div class="card kpi"><span class="muted small">Pedidos cancelados</span><div class="v">${fmt(T.cancelled)}</div><span class="hint">${brl(T.cancelledGmv)} em pedidos cancelados</span></div>
      <div class="card kpi"><span class="muted small">Taxa de cancelamento</span><div class="v">${T.cancelRate.toLocaleString("pt-BR")}%</div></div>
    </div>
    <div class="rep-grid"><section class="card panel-sec"><h3>Por canal</h3>${list(d.salesChannel, CHAN)}</section><section class="card panel-sec"><h3>Por situação</h3>${list(d.orderStatus, STATUS_PT)}</section></div>
    <div class="rep-grid"><section class="card panel-sec"><h3>Por forma de pagamento</h3>${list(d.paymentMethod, PAY)}</section><section class="card panel-sec"><h3>Por logística</h3>${list(d.deliveredBy, LOG_PT)}</section></div>
    <p class="hint">Fonte: iFood Analytics (dados agregados por loja e dia, sem detalhe de pedido). Ticket médio = GMV ÷ pedidos concluídos.</p>`;
  $("#bi-go").onclick = () => { biFrom = $("#bi-f").value; biTo = $("#bi-t").value; if (biFrom > biTo) return toast("A data inicial precisa ser antes da final.", true); VIEWS_MK.bi(ctxCache); };
};

/* ======================= Avaliações ======================= */
VIEWS_MK.avaliacoes = async ({ id, apps }) => {
  const box = $("#mk-body");
  const r = await api(`/api/restaurants/${id}/marketplaces/report?days=${days}`);
  box.innerHTML = `${needApp(apps.review, "Avaliações")}
    <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div class="seg" id="av-d">${[7, 30, 90].map(x => `<button data-d="${x}" class="${x === days ? "on" : ""}">${x} dias</button>`).join("")}</div>
    <a class="btn sm ghost" href="https://portal.ifood.com.br/evaluation-policies" target="_blank" rel="noopener">Política de Avaliações do iFood ↗</a></div>
    <div style="margin-top:12px">${reviewsHead(r.reviews)}</div><div id="mk-rev" style="margin-top:12px"></div>`;
  $$("#av-d button").forEach(b => b.onclick = () => { days = +b.dataset.d; revShow = 15; VIEWS_MK.avaliacoes(ctxCache); });
  await loadReviews(id);
};
async function reviewDetail(id, v) {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog" style="min-width:min(560px,92vw)"><h2>Avaliação</h2><div id="rd-b"><p class="hint"><span class="spin"></span> Buscando no iFood…</p></div>
    <p class="hint" style="margin-top:10px"><a href="https://portal.ifood.com.br/evaluation-policies" target="_blank" rel="noopener">Política de Avaliações do iFood ↗</a></p>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" value="x">Fechar</button>${!v.reply && v.comment ? `<button class="btn primary" type="button" id="rd-rp">Responder</button>` : ""}</div></form>`;
  document.body.append(d); d.showModal(); d.addEventListener("close", () => d.remove());
  const rp = d.querySelector("#rd-rp"); if (rp) rp.onclick = () => { d.close(); replyDialog(id, v, () => loadReviews(id)); };
  try {
    const { review: x } = await api(`/api/restaurants/${id}/marketplaces/reviews/${v.id}`);
    d.querySelector("#rd-b").innerHTML = `<p>${stars(x.score)} <b>${esc(x.customerName || v.customer || "Cliente")}</b> <span class="muted small">${local(x.createdAt)}${x.order?.shortId ? ` · pedido ${esc(x.order.shortId)}` : ""} · ${esc(x.status || "")}</span></p>
      ${x.comment ? `<p style="margin-top:8px">${esc(x.comment)}</p>` : `<p class="hint">Sem comentário.</p>`}
      ${(x.questions || []).length ? `<table class="mk-table" style="margin-top:10px">${x.questions.map(q => `<tr><td>${esc(q.title)}</td><td>${(q.answers || []).map(a => esc(a.title)).join(", ")}</td></tr>`).join("")}</table>` : ""}
      ${(x.replies || []).map(r => `<p class="mk-reply">↳ ${esc(r.text)}</p>`).join("")}`;
  } catch (e) { d.querySelector("#rd-b").innerHTML = `<p class="note warn">${esc(e.message)}</p>`; }
}
