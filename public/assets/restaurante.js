import { api, boot, esc, $, $$, fmt, toast, busy, ICONS, brl, fmtPhone, fmtDate } from "/assets/common.js";
import { importDialog } from "/assets/menu-import.js";
import { CHANNELS } from "/assets/canais.js";
import { marketplacesView } from "/assets/marketplaces.js";

const id = Number(new URLSearchParams(location.search).get("id"));
const me = await boot("rests");
const staff = me.user.role !== "cliente";
const cat = await api("/api/catalog");
const TYPE = Object.fromEntries(cat.linkTypes.map(t => [t.type, t]));

let R, S, dirty = false, menu = null, selCat = null, prevTarget = "";
const TABS = [
  { id: "inicio", label: "Início" },
  { id: "dados", label: "Dados", staff: true, settings: true },
  { id: "visual", label: "Visual", staff: true, settings: true },
  { id: "links", label: "Links e pedidos", staff: true, settings: true },
  { id: "site", label: "Site", staff: true, settings: true },
  { id: "cardapio", label: "Cardápio", settings: "partial" },
  { id: "marmita", label: "Marmitas", settings: "partial" },
  { id: "reservas", label: "Reservas", settings: "partial" },
  { id: "avaliacoes", label: "Avaliações", settings: "partial" },
  { id: "wifi", label: "Wi-Fi", staff: true, settings: true },
  { id: "clientes", label: "Clientes" },
  { id: "relatorio", label: "Relatório" },
  { id: "marketplaces", label: "Marketplaces" },
  { id: "publicacao", label: "Publicação", staff: true, settings: true },
].filter(t => (staff || !t.staff) && (me.site === "marketplace" ? t.id === "marketplaces" : t.id !== "marketplaces"));
let tab = TABS.find(t => t.id === location.hash.slice(1))?.id || (me.site === "marketplace" ? "marketplaces" : staff ? "inicio" : "reservas");

/* ---------- carga e cabeçalho ---------- */
async function load() {
  R = await api(`/api/restaurants/${id}`);
  S = structuredClone(R.settings);
  head();
}
function head() {
  $("#r-name").textContent = R.name;
  document.title = `${R.name} · ${me.site === "marketplace" ? "Marketplaces" : "Food"} Sua Agência`;
  if (me.site === "marketplace") { $("#r-url")?.remove(); document.querySelector("a[href='/painel']")?.setAttribute("href", "/painel/marketplaces"); return; }
  const u = $("#r-url");
  u.textContent = R.url.replace(/^https:\/\//, "") + (R.published ? "" : " (rascunho: só você vê)");
  u.href = R.published ? R.url : R.preview;
  if (staff) {
    const pb = $("#pub-btn");
    pb.classList.remove("hidden");
    pb.textContent = R.published ? "Tirar do ar" : "Publicar";
    pb.className = `btn ${R.published ? "danger" : "ok"}`;
    pb.onclick = () => busy(pb, async () => { await save({ published: !R.published }); toast(R.published ? "Publicado." : "Tirado do ar."); });
  }
}
function setDirty(v) {
  dirty = v;
  $("#dirty").classList.toggle("hidden", !v);
  $("#save-btn").classList.toggle("hidden", !(staff && TABS.find(t => t.id === tab)?.settings === true) && !v);
}
async function save(extra = {}) {
  R = await api(`/api/restaurants/${id}`, { method: "PUT", body: { name: R.name, slug: R.slug, custom_domain: R.custom_domain, settings: S, ...extra } });
  S = structuredClone(R.settings);
  head(); setDirty(false); reloadPreview();
}
$("#save-btn").onclick = e => busy(e.currentTarget, async () => { try { if (tab === "marmita") await saveMarmita(); else await save(); toast("Salvo."); show(tab); } catch (x) { toast(x.message, true); } });
window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && e.key === "s" && dirty) { e.preventDefault(); $("#save-btn").click(); } });

/* ---------- abas ---------- */
function tabsBar() {
  $("#tabs").innerHTML = TABS.map(t => `<button data-t="${t.id}" class="${t.id === tab ? "on" : ""}">${t.label}</button>`).join("");
  $$("#tabs button").forEach(b => b.onclick = () => {
    if (dirty && !TABS.find(t => t.id === b.dataset.t)?.settings && !confirm("Há alterações não salvas. Sair da aba mesmo assim?")) return;
    if (dirty && !TABS.find(t => t.id === b.dataset.t)?.settings) { S = structuredClone(R.settings); setDirty(false); }
    show(b.dataset.t);
  });
}
function show(t) {
  tab = t;
  history.replaceState(null, "", `#${t}`);
  tabsBar();
  setDirty(dirty);
  VIEWS[t]();
}

/* ---------- ligação de campos ---------- */
const getPath = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
function setPath(o, p, v) { const ks = p.split("."); const last = ks.pop(); ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v; }
function bind(root) {
  $$("[data-k]", root).forEach(el => {
    const k = el.dataset.k;
    const src = k.startsWith("R.") ? R : S, path = k.replace(/^R\./, "");
    const v = getPath(src, path);
    if (el.type === "checkbox") el.checked = !!v; else el.value = v ?? "";
    el.addEventListener(el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input", () => {
      setPath(src, path, el.type === "checkbox" ? el.checked : el.value);
      setDirty(true);
      el.dispatchEvent(new CustomEvent("bound"));
    });
  });
}
const field = (label, k, opts = {}) => `<label class="f">${label}${opts.textarea
  ? `<textarea data-k="${k}" maxlength="${opts.max || 600}" placeholder="${esc(opts.ph || "")}"></textarea>`
  : `<input type="${opts.type || "text"}" data-k="${k}" maxlength="${opts.max || 200}" placeholder="${esc(opts.ph || "")}">`}${opts.hint ? `<span class="hint">${opts.hint}</span>` : ""}</label>`;
const sw = (label, k, hint = "") => `<label class="switch"><input type="checkbox" data-k="${k}"><span>${label}${hint ? `<br><span class="hint">${hint}</span>` : ""}</span></label>`;

/* ---------- prévia ---------- */
let prevDevice = "mob";
function previewCol(defTarget = "", devices = false) {
  prevTarget = prevTarget || defTarget;
  if (!devices) prevDevice = "mob";
  const opts = [...(S.modules.site ? [["", "Site"], ["links", "Links"]] : [["", "Links"]]), ["salao", "Salão"], ["cardapio", "Cardápio"], ["marmita", "Marmita"], ["wifi", "Wi-Fi"], ["reservas", "Reservas"], ["avaliar", "Avaliação"]];
  return `<div class="prev"><div class="seg" id="pv-seg">${opts.map(([v, l]) => `<button data-v="${v}" class="${v === prevTarget ? "on" : ""}">${l}</button>`).join("")}</div>
    ${devices ? `<div class="seg" id="pv-dev"><button data-d="mob" class="${prevDevice === "mob" ? "on" : ""}">📱 Celular</button><button data-d="desk" class="${prevDevice === "desk" ? "on" : ""}">💻 Computador</button></div>` : ""}
    <div class="phone ${prevDevice === "desk" ? "desk" : ""}" id="pv-frame"><iframe id="pv" title="Prévia"></iframe></div><span class="hint">A prévia atualiza ao salvar.</span></div>`;
}
function wirePreview() {
  $$("#pv-seg button").forEach(b => b.onclick = () => { prevTarget = b.dataset.v; $$("#pv-seg button").forEach(x => x.classList.toggle("on", x === b)); reloadPreview(); });
  $$("#pv-dev button").forEach(b => b.onclick = () => { prevDevice = b.dataset.d; $$("#pv-dev button").forEach(x => x.classList.toggle("on", x === b)); $("#pv-frame").classList.toggle("desk", prevDevice === "desk"); });
  reloadPreview();
}
function reloadPreview() {
  const f = $("#pv");
  if (f) f.src = `/${R.slug}${prevTarget ? "/" + prevTarget : ""}?nowifi=1&_=${Date.now()}`;
}

/* ---------- Início ---------- */
const VIEWS = {};
let utmCh = "compartilhado", utmCamp = "";
const utmSlug = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const utmLink = (url, page, ch = utmCh, camp = utmCamp) => {
  const c = CHANNELS.find(x => x[0] === ch) || CHANNELS[0];
  return `${url}?utm_source=${c[2]}&utm_medium=${c[3]}&utm_campaign=${utmSlug(camp) || c[4] || page}${c[5] || ""}`;
};
VIEWS.inicio = () => {
  const base = R.url;
  const lines = [["Salão", base + "/salao", true], ["Avaliação", base + "/avaliar", S.modules.avaliacao], ["Marmita do dia", base + "/marmita", S.modules.marmita], ["Reservas", base + "/reservas", S.modules.reservas], ["Site", base, S.modules.site], ["Links", S.modules.site ? base + "/links" : base, S.modules.hub], ["Cardápio", base + "/cardapio", S.modules.menu], ["Wi-Fi", base + "/wifi", S.modules.wifi], ["Privacidade", base + "/privacidade", true]];
  const qrs = [["salao", "Salão (QR da mesa)", "Cardápio, Wi-Fi e avaliações num só QR. O ideal para a mesa.", true], ["cardapio", "Cardápio de mesa", "Para a mesa, o balcão e o cardápio impresso.", S.modules.menu], ["wifi", "Wi-Fi grátis", "Plaquinha “Wi-Fi grátis”: cadastro e senha.", S.modules.wifi], ["hub", "Página de links", "Para a bio do Instagram, panfletos e a porta.", S.modules.hub], ["marmita", "Marmita do dia", "Para o status do WhatsApp, a sacola e os panfletos.", S.modules.marmita], ["reservas", "Reservas", "Para o balcão, a vitrine e os panfletos.", S.modules.reservas], ["avaliar", "Avalie sua experiência", "Para a mesa, a conta e a maquininha.", S.modules.avaliacao]];
  $("#view").innerHTML = `<div class="cols">
    ${!R.published ? `<p class="note warn">Este restaurante ainda está em rascunho: as páginas só aparecem para quem está logado no painel.${staff ? " Use “Publicar” no topo quando estiver pronto." : ""}</p>` : ""}
    <section class="card panel-sec"><div class="sec-title"><div><h2>Endereços com rastreio (UTM)</h2><p class="hint">Escolha onde vai divulgar e copie: o link já sai com a origem, que aparece no relatório.</p></div></div>
      <div class="grid2"><label class="f">Onde vai divulgar<select id="utm-ch">${CHANNELS.map(c => `<option value="${c[0]}"${c[0] === utmCh ? " selected" : ""}>${esc(c[1])}</option>`).join("")}</select></label>
      <label class="f">Campanha (opcional)<input type="text" id="utm-camp" maxlength="60" value="${esc(utmCamp)}" placeholder="Ex.: black friday"></label></div>
      <div id="utm-lines"></div>
    </section>
    ${staff ? `<section class="card panel-sec"><div class="sec-title"><div><h2>Acesso do restaurante</h2><p class="hint">Link para o dono ou a equipe entrar <b>sem senha</b> e cuidar de <b>reservas</b> (ver e aprovar) e do <b>cardápio</b> (preços, produtos, fotos), além de avaliações, clientes e relatório. Dados, visual e site ficam só com a agência.</p></div></div>
      <div class="row wrap"><input type="text" id="al-label" placeholder="Para quem é? Ex.: Gerente, Recepção, Dono" maxlength="60" style="max-width:320px"><button class="btn primary" id="al-new">${ICONS.plus} Gerar link de acesso</button></div>
      <div class="row wrap"><button class="btn" id="al-wa">📱 Gerar link para o restaurante conectar o WhatsApp</button><span class="hint">Abre direto a tela de conexão (código pelo número ou QR Code).</span></div>
      <div id="al-new-box"></div><div id="al-list" class="stack" style="gap:6px"></div></section>` : ""}
    <section class="cols"><div class="sec-title"><h2>QR Codes para imprimir</h2></div>
      <div class="qr-grid">${qrs.filter(q => q[3]).map(([t, n, d]) => `<div class="card qr-card"><img src="/api/restaurants/${id}/qr.svg?target=${t}&src=qrcode" alt="QR ${esc(n)}"><b>${n}</b><span class="hint">${d}</span>
        <div class="qr-utm" title="Gravado neste QR Code"><b>UTM no QR</b><span>origem <code>qrcode</code></span><span>meio <code>qr</code></span><span>campanha <code>${t === "hub" ? "links" : t}</code></span></div>
        <div class="row"><a class="btn sm" href="/api/restaurants/${id}/qr.svg?target=${t}&src=qrcode" download="qr-${R.slug}-${t}.svg">${ICONS.download} SVG</a><a class="btn sm primary" href="/painel/plaquinha?id=${id}&target=${t}" target="_blank">Display PDF / plaquinha</a></div></div>`).join("")}</div>
      <p class="hint">Os QR Codes usam o endereço ${R.custom_domain && !R.domain_ok ? "padrão (o domínio próprio ainda não foi verificado)" : "atual"}; todos já saem com UTM. No relatório, os acessos aparecem com a origem “qrcode” (QR baixado em SVG) ou “plaquinha” (display PDF).</p>
    </section></div>`;
  const drawUtm = () => {
    $("#utm-lines").innerHTML = lines.filter(l => l[2]).map(([n, u]) => {
      const full = n === "Privacidade" ? u : utmLink(u, utmSlug(n));
      return `<div class="link-line"><b>${n}</b><a href="${esc(R.published ? full : full.replace(R.url, R.preview))}" target="_blank" style="overflow-wrap:anywhere">${esc(u.replace(/^https:\/\//, ""))}<span class="hint" style="display:block">${esc(full.slice(u.length))}</span></a><button class="btn sm ghost" data-copy="${esc(full)}" title="Copiar com rastreio">${ICONS.copy}</button></div>`;
    }).join("");
    $$("#utm-lines [data-copy]").forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => toast("Link copiado com rastreio.")));
  };
  $("#utm-ch").onchange = e => { utmCh = e.target.value; drawUtm(); };
  $("#utm-camp").oninput = e => { utmCamp = e.target.value; drawUtm(); };
  drawUtm();
  if (staff) accessLinks();
};
const accessMsg = (url, wa) => wa
  ? `Olá! Para as confirmações de reserva do ${R.name} saírem do WhatsApp de vocês, abra este link no celular da casa e siga o passo a passo (leva 1 minuto, sem senha):\n${url}\n\nNão compartilhe este link.`
  : `Olá! Este é o seu acesso ao painel do ${R.name} (reservas e cardápio). É só abrir, não precisa de senha:\n${url}\n\nNão compartilhe este link: quem tiver ele entra no painel.`;
async function accessLinks() {
  const list = await api(`/api/restaurants/${id}/access-links`).catch(() => []);
  $("#al-list").innerHTML = list.length ? list.map(l => {
    const wa = l.label === "WhatsApp", url = l.url && (wa ? l.url + "?to=whatsapp" : l.url);
    return `<div class="link-line al-row ${l.revoked ? "off" : ""}"><b>${esc(l.label)}</b><span class="hint" style="flex:1">${l.revoked ? "desativado" : `criado ${fmtDate(l.created_at)} · ${l.last_used_at ? `último acesso ${fmtDate(l.last_used_at)}` : "ainda não usado"}`}</span>
      ${l.revoked ? "" : url ? `<button class="btn sm" data-alcopy="${esc(url)}">${ICONS.copy} Copiar link</button><a class="btn sm ok" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(accessMsg(url, wa))}">Enviar no WhatsApp</a>`
        : `<span class="hint" title="Links criados antes de 01/12/2026 não ficaram guardados">link antigo: gere outro para copiar</span>`}
      ${l.revoked ? "" : `<button class="btn sm danger" data-alrev="${l.id}">Desativar</button>`}</div>`;
  }).join("") : `<p class="hint">Nenhum link criado ainda.</p>`;
  $$("[data-alcopy]").forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.alcopy).then(() => toast("Link copiado.")));
  $$("[data-alrev]").forEach(b => b.onclick = async () => { if (!confirm("Desativar este link? Quem estiver usando perde o acesso na hora.")) return; await api(`/api/restaurants/${id}/access-links/${b.dataset.alrev}`, { method: "DELETE", body: {} }); toast("Link desativado."); accessLinks(); });
  const newLink = (btn, forWa) => busy(btn, async () => {
    try {
      const label = forWa ? "WhatsApp" : ($("#al-label").value.trim() || "Restaurante");
      const r = await api(`/api/restaurants/${id}/access-links`, { method: "POST", body: { label } });
      if (forWa) r.url += "?to=whatsapp";
      $("#al-new-box").innerHTML = `<div class="note ok"><b>Link de “${esc(label)}” criado.</b> Ele também fica na lista abaixo para copiar depois.
        <div class="link-line" style="margin-top:8px"><a href="${esc(r.url)}" target="_blank">${esc(r.url)}</a><button class="btn sm" id="al-copy">${ICONS.copy} Copiar</button><a class="btn sm ok" target="_blank" href="https://wa.me/?text=${encodeURIComponent(accessMsg(r.url, forWa))}">Enviar no WhatsApp</a></div></div>`;
      $("#al-copy").onclick = () => navigator.clipboard.writeText(r.url).then(() => toast("Link copiado."));
      $("#al-new-box").scrollIntoView({ behavior: "smooth", block: "center" });
      $("#al-label").value = "";
      accessLinks();
    } catch (x) { toast(x.message, true); }
  });
  $("#al-new").onclick = e => newLink(e.currentTarget, false);
  $("#al-wa").onclick = e => newLink(e.currentTarget, true);
}


/* ---------- Bloco “Preencher com IA” (Dados, Visual, Site) ---------- */
function aiBox(html) {
  if (!me.ai) return "";
  return `<section class="card panel-sec ai-box"><div class="row" style="gap:8px"><span class="ai-badge">✨</span><h2>Preencher com IA</h2></div>${html}<div id="ai-res"></div></section>`;
}
const aiNote = (kind, html) => { const el = $("#ai-res"); if (el) el.innerHTML = `<p class="note ${kind}">${html}</p>`; };

/* ---------- Dados ---------- */
VIEWS.dados = () => {
  $("#view").innerHTML = `<div class="split"><div class="cols">
    ${aiBox(`<p class="hint">Cole links da casa (CardápioWeb, site, link do Google Maps; um por linha) e/ou escreva o que souber. A IA preenche os campos abaixo e você revisa antes de salvar. Contato, endereço e horário ela só usa se estiverem nas fontes.</p>
      <textarea id="ai-d-urls" style="min-height:64px" placeholder="https://app.cardapioweb.com/…&#10;https://www.restaurante.com.br"></textarea>
      <textarea id="ai-d-text" style="min-height:64px" placeholder="Informações extras (opcional). Ex.: Bar tradicional no centro desde 1998, aberto de segunda a sábado das 6h às 23h, WhatsApp (11) 90000-0000."></textarea>
      <div><button class="btn primary" id="ai-d-go">✨ Preencher dados com IA</button></div>`)}
    <section class="card panel-sec"><h2>Restaurante</h2>
      <div class="grid2">${field("Nome", "R.name", { max: 120 })}${field("Frase curta", "tagline", { max: 140, ph: "Ex.: Comida de boteco desde 1998" })}</div>
      ${field("Descrição", "description", { textarea: true, ph: "Aparece na página de links e no Google." })}
    </section>
    <section class="card panel-sec"><h2>Contato</h2>
      <div class="grid2">${field("WhatsApp", "whatsapp", { ph: "(11) 99999-9999" })}${field("Telefone", "phone")}</div>
      <div class="grid2">${field("Instagram", "instagram", { ph: "@restaurante" })}${field("E-mail", "email", { type: "email" })}</div>
    </section>
    <section class="card panel-sec"><h2>Endereço e Google</h2>
      ${field("Endereço", "address", { ph: "Rua, número — bairro, cidade/UF" })}
      ${field("Busca no Google Maps", "maps_query", { hint: "Opcional. Nome do restaurante + cidade costuma achar o ponto certo no mapa. Vazio = usa o endereço." })}
      ${field("Link para avaliar no Google", "google_review_url", { ph: "https://g.page/r/…/review", hint: "No Perfil da Empresa: “Pedir avaliações” → copiar link." })}
    </section>
    <section class="card panel-sec"><div class="sec-title"><h2>Horários</h2><button class="btn sm" id="h-add">${ICONS.plus} Linha</button></div>
      <div class="stack" id="hours"></div>${field("Observação", "hours_note", { ph: "Ex.: Fechado em feriados" })}
    </section>
    <section class="card panel-sec"><h2>Dados para a política de privacidade (LGPD)</h2>
      <div class="grid2">${field("Razão social", "legal.company")}${field("CNPJ", "legal.cnpj", { max: 20 })}</div>
      ${field("E-mail para pedidos sobre dados", "legal.contact_email", { type: "email", hint: "Aparece na política de privacidade. Vazio = usa o e-mail de contato." })}
    </section>
    <section class="card panel-sec"><h2>SEO e rastreamento</h2>
      ${field("Título no Google", "seo_title", { max: 120 })}${field("Descrição no Google", "seo_description", { textarea: true, max: 300 })}
      ${field("Google Tag Manager", "gtm_id", { max: 20, ph: "GTM-XXXXXXX", hint: "Eventos: food_click, wifi_lead, reserva_solicitada, marmita_pedido, menu_item_view, avaliacao_enviada. Guia completo: Ajuda → Rastreamento." })}
      ${sw("Enviar nome e WhatsApp criptografados (SHA-256) nos eventos de formulário", "track_contact", "Para a Correspondência Avançada da Meta e as Conversões Otimizadas do Google Ads. Os textos de aceite e a política de privacidade passam a avisar o cliente. Só funciona com o GTM preenchido.")}
    </section>
  </div>${previewCol()}</div>`;
  bind($("#view"));
  const hours = () => {
    $("#hours").innerHTML = S.hours.map((h, i) => `<div class="hours-row"><input type="text" data-h="${i}" data-f="days" value="${esc(h.days)}" placeholder="Segunda a sábado"><input type="text" data-h="${i}" data-f="time" value="${esc(h.time)}" placeholder="11h às 23h"><button class="btn icon ghost" data-hdel="${i}">${ICONS.trash}</button></div>`).join("") || `<p class="hint">Nenhum horário cadastrado.</p>`;
    $$("[data-h]").forEach(el => el.oninput = () => { S.hours[el.dataset.h][el.dataset.f] = el.value; setDirty(true); });
    $$("[data-hdel]").forEach(b => b.onclick = () => { S.hours.splice(b.dataset.hdel, 1); setDirty(true); hours(); });
  };
  $("#h-add").onclick = () => { S.hours.push({ days: "", time: "" }); setDirty(true); hours(); };
  const go = $("#ai-d-go");
  if (go) go.onclick = () => busy(go, async () => {
    try {
      const r = await api(`/api/restaurants/${id}/ai/dados`, { method: "POST", body: { urls: $("#ai-d-urls").value, text: $("#ai-d-text").value } });
      const filled = [];
      for (const k of ["tagline", "description", "phone", "whatsapp", "instagram", "email", "address", "maps_query", "hours_note", "seo_title", "seo_description"]) if (r[k]) { S[k] = r[k]; filled.push(k); }
      if (r.hours?.length) { S.hours = r.hours; filled.push("hours"); }
      if (r.company) S.legal.company = r.company; if (r.cnpj) S.legal.cnpj = r.cnpj;
      let added = 0;
      for (const l of r.links || []) {
        if (/g\.page\/r\/|writereview|\/review\b/i.test(l.url)) { if (!S.google_review_url) { S.google_review_url = l.url; filled.push("google_review_url"); } continue; }
        if (/google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\./i.test(l.url)) continue;
        if (l.url && !S.links.some(x => x.url.replace(/\/+$/, "") === l.url.replace(/\/+$/, ""))) { S.links.push({ id: Math.random().toString(16).slice(2, 10).padEnd(8, "0"), type: l.type, label: l.label, url: l.url, highlight: ["ifood", "delivery_proprio"].includes(l.type), hidden: false }); added++; }
      }
      setDirty(true);
      const keepUrls = $("#ai-d-urls").value, keepText = $("#ai-d-text").value;
      VIEWS.dados();
      $("#ai-d-urls").value = keepUrls; $("#ai-d-text").value = keepText;
      const imgs = [r.images?.logo && !R.logo ? `<button class="btn sm" data-useimg="logo" data-u="${esc(r.images.logo)}">Usar a logo encontrada</button>` : "", r.images?.cover && !R.cover ? `<button class="btn sm" data-useimg="cover" data-u="${esc(r.images.cover)}">Usar a capa encontrada</button>` : ""].join(" ");
      aiNote(r.notes || r.skipped?.length ? "warn" : "ok", `✨ Preenchi ${filled.length} campo(s)${added ? ` e adicionei ${added} link(s) em “Links e pedidos”` : ""}. <b>Revise e clique em Salvar.</b>${r.notes ? `<br>Falta: ${esc(r.notes)}` : ""}${r.skipped?.length ? `<br>Não li: ${esc(r.skipped.join("; "))}` : ""}${imgs.trim() ? `<div class="row wrap" style="margin-top:8px">${imgs}</div>` : ""}`);
      $$("[data-useimg]").forEach(b => b.onclick = () => busy(b, async () => {
        try { const r2 = await api(`/api/restaurants/${id}/image-from-url/${b.dataset.useimg}`, { method: "POST", body: { url: b.dataset.u } }); const keep = S; await load(); S = keep; if (r2.auto_theme) { S.theme = { ...r2.auto_theme.theme }; toast("Logo salva e cores montadas a partir dela (veja a aba Visual)."); } setDirty(true); b.replaceWith(Object.assign(document.createElement("span"), { className: "pill ok", textContent: "salva" })); reloadPreview(); }
        catch (x) { toast(x.message, true); } }));
    } catch (x) { toast(x.message, true); }
  }, "Lendo as fontes… ~30 s");
  hours();
  wirePreview();
};

/* ---------- Visual ---------- */
VIEWS.visual = () => {
  const colors = [["header_bg", "Topo (fundo)"], ["header_text", "Topo (texto)"], ["bg", "Fundo da página"], ["surface", "Cartões"], ["text", "Texto"], ["primary", "Botões / destaque"], ["primary_text", "Texto dos botões"], ["accent", "Cor de apoio"]];
  $("#view").innerHTML = `<div class="split"><div class="cols">
    ${aiBox(`<p class="hint">As cores <b>sempre partem da logo</b>: ao enviar ou trocar a logo, o visual é montado sozinho. Use o campo abaixo só se quiser um ajuste (opcional). O contraste é conferido automaticamente.</p>
      <textarea id="ai-v-p" style="min-height:56px" placeholder="Ajuste opcional. Ex.: mais escuro e elegante · fundo preto · mais alegre"></textarea>
      <div class="row wrap"><button class="btn primary" id="ai-v-go">✨ ${R.logo ? "Refazer cores a partir da logo" : "Montar visual com IA"}</button>${R.logo ? "" : `<span class="hint">Envie a logo abaixo para as cores saírem dela.</span>`}</div>`)}
    <section class="card panel-sec"><h2>Logo e capa</h2>
      <div class="logo-box">${R.logo ? `<img src="${esc(R.logo)}" alt="">` : `<span class="ph">sem logo</span>`}<div class="row wrap"><label class="btn sm">${ICONS.image} Enviar logo<input type="file" accept="image/*" hidden data-up="logo"></label>${R.logo ? `<button class="btn sm ghost danger" data-rm="logo">Remover</button>` : ""}</div></div>
      <div class="cover-box">${R.cover ? `<img src="${esc(R.cover)}" alt="">` : `<span class="ph">sem foto de capa</span>`}<div class="row wrap"><label class="btn sm">${ICONS.image} Enviar capa<input type="file" accept="image/*" hidden data-up="cover"></label>${R.cover ? `<button class="btn sm ghost danger" data-rm="cover">Remover</button>` : ""}</div></div>
      <div class="cover-box m">${R.cover_mobile ? `<img src="${esc(R.cover_mobile)}" alt="">` : `<span class="ph">sem capa<br>para celular</span>`}<div class="row wrap"><label class="btn sm">${ICONS.image} Enviar capa para celular<input type="file" accept="image/*" hidden data-up="cover_mobile"></label>${R.cover_mobile ? `<button class="btn sm ghost danger" data-rm="cover_mobile">Remover</button>` : ""}</div></div>
      <div class="sizes three">
        <div><b>Logo</b><span>Quadrada, <b>500 × 500 px</b> (mínimo 300 × 300). PNG ou JPG. Aparece em círculo, então deixe uma margem em volta do desenho.</span></div>
        <div><b>Capa (computador)</b><span>Horizontal, <b>1920 × 1080 px</b> (16:9; mínimo 1200 × 675). JPG, PNG ou WebP, até 12 MB. Aparece atrás do nome na página de links, no topo do site (sem fotos do espaço) e na prévia ao compartilhar o link.</span></div>
        <div><b>Capa para celular</b><span>Quadrada, <b>1080 × 1080 px</b> (1:1). Opcional, mas recomendada: no celular aparece <b>inteira</b>, sem corte. Use <b>foto sem texto</b> (a logo e o nome já vão por cima) e deixe o principal no centro.</span></div>
      </div>
    </section>
    <section class="card panel-sec"><h2>Estilos prontos</h2><div class="presets">${Object.entries(cat.presets).map(([k, p]) => `<button class="preset" data-pre="${k}"><div class="pv" style="background:${p.header_bg}"><i style="background:${p.primary}"></i><i style="background:${p.accent}"></i><i style="background:${p.bg}"></i></div><b>${esc(p.label)}</b></button>`).join("")}</div></section>
    <section class="card panel-sec"><h2>Cores</h2><div class="grid2">${colors.map(([k, l]) => `<div class="color-row"><span>${l}</span><input type="color" data-c="${k}"><input type="text" data-ct="${k}" maxlength="7"></div>`).join("")}</div></section>
    <section class="card panel-sec"><h2>Fontes</h2><div class="grid2">
      <label class="f">Títulos<select data-k="theme.heading_font">${cat.fonts.map(f => `<option>${f}</option>`).join("")}</select></label>
      <label class="f">Texto<select data-k="theme.body_font">${cat.fonts.map(f => `<option>${f}</option>`).join("")}</select></label></div></section>
  </div>${previewCol()}</div>`;
  bind($("#view"));
  const syncColors = () => colors.forEach(([k]) => { $(`[data-c="${k}"]`).value = S.theme[k]; $(`[data-ct="${k}"]`).value = S.theme[k]; });
  syncColors();
  $$("[data-c]").forEach(el => el.oninput = () => { S.theme[el.dataset.c] = el.value; $(`[data-ct="${el.dataset.c}"]`).value = el.value; setDirty(true); });
  $$("[data-ct]").forEach(el => el.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(el.value)) { S.theme[el.dataset.ct] = el.value.toLowerCase(); $(`[data-c="${el.dataset.ct}"]`).value = el.value; setDirty(true); } });
  const vgo = $("#ai-v-go");
  if (vgo) vgo.onclick = () => busy(vgo, async () => {
    try {
      const p = $("#ai-v-p").value;
      const r = await api(`/api/restaurants/${id}/ai/visual`, { method: "POST", body: { prompt: p } });
      S.theme = { ...S.theme, ...r.theme }; setDirty(true); VIEWS.visual(); $("#ai-v-p").value = p;
      aiNote("ok", `✨ ${esc(r.explanation || "Visual montado.")} Fontes: ${esc(r.theme.heading_font)} / ${esc(r.theme.body_font)}. <b>Clique em Salvar para ver na prévia.</b> Não gostou? Peça de novo ou ajuste as cores abaixo.`);
    } catch (x) { toast(x.message, true); }
  }, "Criando… ~15 s");
  $$("[data-pre]").forEach(b => b.onclick = () => { const p = { ...cat.presets[b.dataset.pre] }; delete p.label; S.theme = { ...S.theme, ...p }; setDirty(true); VIEWS.visual(); });
  $$("[data-up]").forEach(inp => inp.onchange = async () => {
    const fd = new FormData(); fd.append("file", inp.files[0]);
    const lab = inp.closest("label"); lab.style.opacity = .5;
    const tn = [...lab.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    if (inp.dataset.up === "logo" && tn) tn.textContent = " Enviando e montando as cores…";
    try {
      const r = await api(`/api/restaurants/${id}/image/${inp.dataset.up}`, { method: "POST", form: fd });
      const keep = S; await load(); S = keep;
      if (r.auto_theme) { S.theme = { ...r.auto_theme.theme }; R.settings.theme = { ...r.auto_theme.theme }; }
      VIEWS.visual();
      if (r.auto_theme) logoThemeNote(r.auto_theme); else toast("Imagem enviada.");
      const k = inp.dataset.up, W = r.width, H = r.height;
      const small = k === "logo" ? (W && Math.min(W, H) < 300) : k === "cover_mobile" ? (W && Math.min(W, H) < 800) : (W && (W < 1200 || H < 600));
      const shape = k === "cover" && W && H > W ? "A capa do computador deve ser horizontal (deitada)." : k === "cover_mobile" && W && Math.abs(W / H - 1) > 0.12 ? "A capa para celular deve ser quadrada; o que passar das bordas será cortado." : "";
      if (small || shape) setTimeout(() => toast(`Atenção: a imagem tem ${W} × ${H} px. ${shape || "Pode ficar borrada."} Recomendado: ${k === "logo" ? "500 × 500" : k === "cover_mobile" ? "1080 × 1080" : "1920 × 1080"} px.`, true), 600);
    } catch (x) { toast(x.message, true); lab.style.opacity = 1; }
  });
  $$("[data-rm]").forEach(b => b.onclick = async () => { await api(`/api/restaurants/${id}/image/${b.dataset.rm}`, { method: "DELETE", body: {} }); const keep = S; await load(); S = keep; VIEWS.visual(); });
  wirePreview();
};


/** Aviso “cores tiradas da logo” com Desfazer (volta ao tema anterior e salva). */
function logoThemeNote(a) {
  const box = $("#ai-res") || $("#view .cols");
  const html = `<p class="note ok" id="lt-note">🎨 Cores montadas a partir da logo${a.how === "ia" ? " pela IA" : ""} e já salvas.${a.explanation ? ` ${esc(a.explanation)}` : ""} <button class="btn sm" id="lt-undo">Desfazer</button></p>`;
  if ($("#ai-res")) $("#ai-res").innerHTML = html; else box.insertAdjacentHTML("afterbegin", html);
  reloadPreview();
  $("#lt-undo").onclick = e => busy(e.currentTarget, async () => {
    try { S.theme = { ...a.previous }; await save(); VIEWS.visual(); toast("Cores anteriores restauradas."); } catch (x) { toast(x.message, true); }
  });
}

/* ---------- Links ---------- */
VIEWS.links = () => {
  $("#view").innerHTML = `<div class="split"><div class="cols">
    <section class="card panel-sec"><h2>Modelo da página de links</h2>
      <div class="style-pick two">${[["classico", "Clássico", "Faixa com a capa, logo redonda, botões com ícone"], ["vitrine", "Vitrine", "Logo grande, fileira de 3 fotos, botões cheio/contorno, mapa no tom da página"]].map(([k, l, d]) => `<button type="button" class="sty ${S.hub.layout === k ? "on" : ""}" data-hlay="${k}"><span class="sty-pv hub-${k}"><i></i><i></i><i></i><i></i><i></i></span><b>${l}</b><small>${d}</small></button>`).join("")}</div>
      ${S.hub.layout === "vitrine" ? `${sw("Fileira de 3 fotos", "hub.show_photos", "Usa as 3 primeiras “Fotos do espaço” (aba Site); sem elas, fotos dos pratos do cardápio.")}<p class="hint">Dica: no Vitrine fica melhor com fundo escuro e logo em PNG sem fundo (aba Visual).</p>` : ""}
    </section>
    <section class="card panel-sec"><div class="sec-title"><div><h2>Botões da página de links</h2><p class="hint">Ligue ou desligue cada botão e use as setas para mudar a ordem. ★ = botão em destaque (cor forte).</p></div></div>
      <div class="stack" id="lks"></div>
      <div><span class="hint">Adicionar link:</span><div class="lk-quick">${cat.linkTypes.map(t => `<button class="btn sm" data-addlk="${t.type}">${t.svg} ${esc(t.label)}</button>`).join("")}</div></div>
    </section>
    <section class="card panel-sec"><div class="sec-title"><div><h2>Página do salão (QR da mesa)</h2><p class="hint">Link separado para quem está no restaurante: <code>${esc(R.url.replace(/^https:\/\//, ""))}/salao</code>. Imprima a plaquinha em Início.</p></div>${R.published ? `<a class="btn sm ghost" href="${esc(R.url)}/salao" target="_blank">${ICONS.ext} Abrir</a>` : ""}</div>
      ${field("Título", "salao.title", { max: 80, ph: `Bem-vindo ao ${R.name}` })}${field("Texto", "salao.text", { max: 200 })}
      ${sw("🍽️ Cardápio do salão", "salao.show_menu", S.modules.menu ? "" : "Cardápio de mesa desligado (aba Publicação).")}
      ${sw("📶 Wi-Fi grátis", "salao.show_wifi", S.modules.wifi ? "" : "Wi-Fi desligado (aba Wi-Fi).")}
      ${sw("💬 Avalie sua experiência (avaliação interna)", "salao.show_avaliar", S.modules.avaliacao ? "" : "Avaliação interna desligada (aba Avaliações).")}
      ${sw("⭐ Avaliar no Google", "salao.show_google", S.google_review_url ? "" : "Falta o link de avaliação do Google (aba Dados).")}
    </section>
    <section class="card panel-sec"><h2>Blocos abaixo dos botões</h2>
      ${sw("Horário de funcionamento", "hub.show_hours")}
      ${sw("Onde estamos (endereço, mapa e “Como chegar”)", "hub.show_map")}
    </section>
    <section class="card panel-sec"><h2>Botão de pedido no cardápio</h2>
      <label class="f">Link usado no botão “Pedir” do cardápio de mesa<select data-k="menu.order_link" id="order-sel"></select><span class="hint">Aparece no topo do cardápio, flutuando no canto e dentro de cada item. Bom para o cardápio próprio de delivery ou o iFood.</span></label>
    </section>
  </div>${previewCol()}</div>`;
  // Ordem completa (automáticos + links), igual à da página pública
  const lk = l => `link:${l.id}`;
  const fullOrder = () => {
    const def = ["menu", "marmita", ...S.links.filter(l => l.highlight).map(lk), "reservas", "wifi", ...S.links.filter(l => !l.highlight).map(lk), "avaliar", "google"];
    const saved = (S.hub.order || []).filter(k => def.includes(k));
    return [...saved, ...def.filter(k => !saved.includes(k))];
  };
  if (!S.hub.order.length && !S.hub.off.length) { S.hub.off = S.modules.avaliacao ? ["google"] : []; }
  S.hub.order = fullOrder();
  const AUTO = {
    menu: { ic: "🍽️", name: "Cardápio do salão", desc: "Abre o cardápio de mesa.", ok: S.modules.menu, fix: "Ligue em Publicação → Cardápio de mesa." },
    marmita: { ic: "🍱", name: "Pedir marmita do dia", desc: "Abre a página para montar a marmita e pedir no WhatsApp.", ok: S.modules.marmita, fix: "Ligue na aba Marmitas → Cardápios e preços." },
    reservas: { ic: "📅", name: "Reservar mesa", desc: "Abre a página de reservas.", ok: S.modules.reservas, fix: "Ligue as reservas na aba Reservas → Configurar." },
    wifi: { ic: "📶", name: S.wifi.title || "Wi-Fi grátis", desc: "Cadastro e senha do Wi-Fi.", ok: S.modules.wifi, fix: "Ligue na aba Wi-Fi." },
    avaliar: { ic: "💬", name: "Avalie sua experiência", desc: "Pesquisa interna (nota 0–10) que leva ao Google.", ok: S.modules.avaliacao, fix: "Ligue na aba Avaliações → Configurar." },
    google: { ic: "⭐", name: "Avaliar no Google", desc: "Abre direto a avaliação no Google.", ok: !!S.google_review_url, fix: "Cadastre o link de avaliação do Google na aba Dados." },
  };
  const draw = () => {
    S.hub.order = fullOrder();
    const ord = S.hub.order;
    $("#lks").innerHTML = ord.map((k, pos) => {
      const mv = `<div class="mv"><button class="btn ghost" data-omv="${pos},-1" ${pos ? "" : "disabled"}>${ICONS.up}</button><button class="btn ghost" data-omv="${pos},1" ${pos < ord.length - 1 ? "" : "disabled"}>${ICONS.down}</button></div>`;
      if (!k.startsWith("link:")) {
        const a = AUTO[k], on = !S.hub.off.includes(k);
        return `<div class="lk auto ${on && a.ok ? "" : "off"}">${mv}<span class="ico emo">${a.ic}</span>
          <div class="lk-auto"><b>${esc(a.name)}</b> <span class="pill nodot">automático</span><small>${a.ok ? esc(a.desc) : `<span style="color:#b54708">${esc(a.fix)}</span>`}</small>
          ${k === "menu" ? `<input type="text" data-k="menu.hub_label" maxlength="40" placeholder="Texto do botão (Cardápio do salão)">` : ""}</div>
          <div class="row" style="gap:6px"><select class="sty-sel" data-hsty="${k}" title="Estilo do botão"><option value="">Estilo automático</option><option value="cheio" ${S.hub.styles?.[k] === "cheio" ? "selected" : ""}>Cheio</option><option value="destaque" ${S.hub.styles?.[k] === "destaque" ? "selected" : ""}>Contorno colorido</option><option value="contorno" ${S.hub.styles?.[k] === "contorno" ? "selected" : ""}>Contorno</option></select><label class="switch" title="Mostrar na página de links"><input type="checkbox" data-aoff="${k}" ${on ? "checked" : ""}></label></div></div>`;
      }
      const i = S.links.findIndex(l => lk(l) === k), l = S.links[i];
      return `<div class="lk ${l.hidden ? "off" : ""}">${mv}
      <span class="ico" title="${esc(TYPE[l.type]?.label || l.type)}">${TYPE[l.type]?.svg || ""}</span><b class="small">${esc(TYPE[l.type]?.label || l.type)}</b>
      <input class="lk-label" type="text" value="${esc(l.label)}" data-l="${i}" data-f="label" placeholder="Texto do botão" maxlength="60">
      <input class="lk-url" type="text" value="${esc(l.url)}" data-l="${i}" data-f="url" placeholder="${esc(TYPE[l.type]?.hint || "https://…")}">
      <div class="acts"><select class="sty-sel" data-hsty="${k}" title="Estilo do botão"><option value="">Estilo automático</option><option value="cheio" ${S.hub.styles?.[k] === "cheio" ? "selected" : ""}>Cheio</option><option value="destaque" ${S.hub.styles?.[k] === "destaque" ? "selected" : ""}>Contorno colorido</option><option value="contorno" ${S.hub.styles?.[k] === "contorno" ? "selected" : ""}>Contorno</option></select><button class="btn icon ghost" title="Destaque" data-hi="${i}" style="${l.highlight ? "color:var(--accent)" : ""}">${l.highlight ? "★" : "☆"}</button>
        <label class="switch" title="Mostrar na página de links"><input type="checkbox" data-hid="${i}" ${l.hidden ? "" : "checked"}></label>
        <button class="btn icon ghost" data-del="${i}">${ICONS.trash}</button></div></div>`;
    }).join("");
    bind($("#lks"));
    $$("[data-l]").forEach(el => el.oninput = () => { S.links[el.dataset.l][el.dataset.f] = el.value; setDirty(true); if (el.dataset.f === "label") orderSel(); });
    $$("[data-hi]").forEach(b => b.onclick = () => { const l = S.links[b.dataset.hi]; l.highlight = !l.highlight; setDirty(true); draw(); });
    $$("[data-hid]").forEach(el => el.onchange = () => { S.links[el.dataset.hid].hidden = !el.checked; setDirty(true); draw(); });
    $$("[data-hsty]").forEach(el => el.onchange = () => { S.hub.styles = { ...(S.hub.styles || {}) }; if (el.value) S.hub.styles[el.dataset.hsty] = el.value; else delete S.hub.styles[el.dataset.hsty]; setDirty(true); });
    $$("[data-aoff]").forEach(el => el.onchange = () => { const k = el.dataset.aoff; S.hub.off = S.hub.off.filter(x => x !== k); if (!el.checked) S.hub.off.push(k); setDirty(true); draw(); });
    $$("[data-omv]").forEach(b => b.onclick = () => { const [p0, d] = b.dataset.omv.split(",").map(Number); const o = S.hub.order; [o[p0], o[p0 + d]] = [o[p0 + d], o[p0]]; setDirty(true); draw(); });
    $$("[data-del]").forEach(b => b.onclick = () => { const l = S.links[+b.dataset.del]; S.links.splice(+b.dataset.del, 1); S.hub.order = S.hub.order.filter(x => x !== lk(l)); setDirty(true); draw(); orderSel(); });
  };
  const orderSel = () => {
    const sel = $("#order-sel");
    sel.innerHTML = `<option value="">— sem botão de pedido —</option>` + S.links.filter(l => TYPE[l.type]?.group === "pedido" || l.type === "whatsapp").map(l => `<option value="${l.id}">${esc(l.label)} (${esc(TYPE[l.type]?.label)})</option>`).join("");
    sel.value = S.menu.order_link || "";
  };
  $$("[data-addlk]").forEach(b => b.onclick = () => {
    const t = TYPE[b.dataset.addlk];
    const nid = Math.random().toString(16).slice(2, 10).padEnd(8, "0");
    S.links.push({ id: nid, type: t.type, label: t.button, url: "", highlight: t.group === "pedido", hidden: false });
    if (!S.menu.order_link && t.group === "pedido") S.menu.order_link = nid; // 1º link de pedido vira o botão "Pedir" do cardápio de mesa
    setDirty(true); draw(); orderSel();
    $$(".lk-url").at(-1)?.focus();
  });
  $$("[data-hlay]").forEach(b => b.onclick = () => { S.hub.layout = b.dataset.hlay; setDirty(true); VIEWS.links(); });
  draw(); orderSel(); bind($("#view"));
  wirePreview();
};


/* ---------- Site ---------- */
const SEC_TYPES = [
  ["highlights", "Diferenciais", "✨", "Ícones com o que a casa oferece: delivery, reservas, Wi-Fi…"],
  ["cards", "Destaques com fotos", "🍣", "Cartões com foto e título (pratos, ambientes, eventos)."],
  ["featured", "Pratos do cardápio", "⭐", "Itens marcados com ★ “Destaque no site” no Cardápio, com preço."],
  ["about", "Nossa história", "📖", "Texto sobre a casa com duas fotos sobrepostas."],
  ["gallery", "Galeria do espaço", "📸", "Mosaico de fotos que abre em tela cheia."],
  ["banner", "Banner com foto", "🖼️", "Uma foto do espaço de ponta a ponta, com frase e botão."],
  ["order", "Onde pedir", "🛵", "Cartões com iFood, delivery próprio, WhatsApp…"],
  ["location", "Localização", "📍", "Endereço, horário de funcionamento e mapa."],
  ["review", "Avaliar no Google", "💬", "Convite para avaliar no Google, com estrelas."],
];
const SEC_LABEL = Object.fromEntries(SEC_TYPES.map(t => [t[0], t[1]]));
const SEC_HINT = Object.fromEntries(SEC_TYPES.map(t => [t[0], t[3]]));
SEC_HINT.featured += " Marque os pratos na aba Cardápio.";
SEC_HINT.gallery += " Sem fotos aqui, usa todas as fotos do espaço.";
SEC_HINT.about += " Sem fotos aqui, usa fotos do espaço.";
SEC_HINT.banner += " Sem foto aqui, usa uma das fotos do espaço.";
SEC_HINT.highlights += " Sem itens aqui, monta sozinho com o que estiver ligado.";
const HL_ICONS = [["bike", "Delivery"], ["calendar-check", "Reservas"], ["utensils", "Cardápio"], ["wifi", "Wi-Fi"], ["users", "Grupo / família"], ["baby", "Espaço kids"], ["music", "Música ao vivo"],
  ["car", "Estacionamento"], ["dog", "Pet friendly"], ["accessibility", "Acessível"], ["beer", "Chopp / bebidas"], ["wine", "Vinhos"], ["leaf", "Opções veganas"], ["party-popper", "Eventos"], ["tv", "Jogos na TV"], ["sun", "Área externa"], ["check", "Outro"]];
const SITE_STYLES = [["imersivo", "Imersivo", "Fotos grandes de ponta a ponta, títulos sobre as fotos"], ["classico", "Clássico", "Equilibrado, cartões com foto e texto embaixo"], ["editorial", "Editorial", "Elegante e claro, foto ao lado do título"]];
const rid8 = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, "0")).join("");
function targetOptions(cur) {
  const o = [["", "— sem botão —"], ["menu", "Cardápio"], ["reservas", "Reservar mesa"], ["avaliar", "Avaliar experiência (NPS)"], ["maps", "Como chegar (Google Maps)"], ["review", "Avaliar no Google"], ["wifi", "Wi-Fi"], ["links", "Página de links"],
    ...S.links.filter(l => l.url).map(l => [`link:${l.id}`, `Link: ${l.label}`]), ...S.site.sections.map(x => [`sec:${x.id}`, `Rolar até: ${x.title || SEC_LABEL[x.type]}`])];
  return o.map(([v, l]) => `<option value="${esc(v)}" ${v === (cur || "") ? "selected" : ""}>${esc(l)}</option>`).join("");
}
const ctaEditor = (path, cta) => `<div class="grid2"><label class="f">Texto do botão<input type="text" data-k="${path}.label" maxlength="50"></label><label class="f">Leva para<select data-k="${path}.target">${targetOptions(cta.target)}</select></label></div>`;
let openSec = null;
VIEWS.site = () => {
  const st = S.site;
  $("#view").innerHTML = `<div class="split"><div class="cols">
    ${aiBox(`<p class="hint">Descreva o site. A IA monta o topo, as seções, os textos e os botões, usando os dados, os links, as fotos do espaço e as fotos dos pratos. Ela substitui as seções atuais (as fotos ficam); revise antes de salvar.</p>
      <textarea id="ai-s-p" style="min-height:64px" placeholder="Ex.: site para atrair famílias no fim de semana, destaque o espaço e o delivery, tom acolhedor"></textarea>
      <div><button class="btn primary" id="ai-s-go">✨ Montar site com IA</button></div>`)}
    <section class="card panel-sec"><div class="sec-title"><h2>Site do restaurante</h2>${R.published && S.modules.site ? `<a class="btn sm ghost" href="${esc(R.url)}" target="_blank">${ICONS.ext} Abrir o site</a>` : ""}</div>
      ${sw("Site ligado", "modules.site", "O endereço principal passa a abrir o site. A página de links continua em <code>/links</code> (bom para a bio do Instagram).")}
      <div class="f"><span>Estilo</span><div class="style-pick">${SITE_STYLES.map(([k, l, d]) => `<button type="button" class="sty ${st.style === k ? "on" : ""}" data-sty="${k}"><span class="sty-pv sty-${k}"><i></i><i></i><i></i><i></i></span><b>${l}</b><small>${d}</small></button>`).join("")}</div></div>
    </section>
    <section class="card panel-sec"><div class="sec-title"><div><h2>Fotos do espaço</h2><p class="hint">Fachada, salão, área externa, bar, detalhes. A 1ª abre o site; elas passam em carrossel no topo e aparecem na galeria, no banner e em “Nossa história”. <b>Tamanho: horizontais, 1920 × 1080 px</b> (mínimo 1200 px de largura).</p></div></div>
      <div class="gal-ed lib" id="photos"></div>
    </section>
    <section class="card panel-sec"><h2>Topo (primeira tela)</h2>
      ${field("Texto pequeno acima do título", "site.eyebrow", { max: 80, ph: "Ex.: Serra Verde · Belo Horizonte" })}
      ${field("Título", "site.title", { max: 140, ph: "Ex.: Seu próximo encontro tem lugar aqui.", hint: "Vazio = nome do restaurante." })}
      ${field("Texto", "site.text", { textarea: true, max: 400, hint: "Vazio = frase curta da aba Dados." })}
      <div class="grid2"><div><b class="small">Botão principal</b>${ctaEditor("site.cta1", st.cta1)}</div><div><b class="small">Botão secundário</b>${ctaEditor("site.cta2", st.cta2)}</div></div>
      <details class="more"><summary>Foto fixa no topo (opcional)</summary><p class="hint">Use só se quiser uma foto específica sempre na primeira tela, antes do carrossel.</p><div class="img-pick" id="hero-img"></div></details>
      ${sw("Barra fixa no celular", "site.bottom_bar", "Botão de pedido + Como chegar sempre visíveis no rodapé da tela.")}
    </section>
    <section class="card panel-sec"><div class="sec-title"><h2>Seções</h2><span class="hint">Clique numa seção para editar. Use as setas para ordenar.</span></div>
      <div class="stack" id="secs"></div>
      <div class="f"><span>Adicionar seção</span><div class="sec-pick">${SEC_TYPES.map(([k, l, ic, d]) => `<button type="button" class="spk" data-addsec="${k}"><span class="spk-ic">${ic}</span><b>${l}</b><small>${d}</small></button>`).join("")}</div></div>
    </section>
  </div>${previewCol("", true)}</div>`;
  bind($("#view"));
  heroPicker();
  photoLib();
  drawSecs();
  $$("[data-sty]").forEach(b => b.onclick = () => { st.style = b.dataset.sty; $$("[data-sty]").forEach(x => x.classList.toggle("on", x === b)); setDirty(true); });
  const sgo = $("#ai-s-go");
  if (sgo) sgo.onclick = () => {
    if (S.site.sections.length && !confirm("A IA vai substituir o topo e as seções atuais do site (as fotos ficam). Nada é salvo até você clicar em Salvar. Continuar?")) return;
    busy(sgo, async () => {
      try {
        const p = $("#ai-s-p").value;
        const r = await api(`/api/restaurants/${id}/ai/site`, { method: "POST", body: { prompt: p } });
        S.site = { ...r.site, photos: S.site.photos, style: S.site.style }; S.modules.site = true;
        if (!S.seo_title && r.seo_title) S.seo_title = r.seo_title;
        if (!S.seo_description && r.seo_description) S.seo_description = r.seo_description;
        setDirty(true); openSec = null; VIEWS.site(); $("#ai-s-p").value = p;
        aiNote("ok", `✨ Site montado com ${r.site.sections.length} seções. <b>Clique em Salvar para ver na prévia.</b> Depois ajuste textos, fotos e a ordem à vontade.`);
      } catch (x) { toast(x.message, true); }
    }, "Montando o site… ~30 s");
  };
  $$("[data-addsec]").forEach(b => b.onclick = () => {
    const type = b.dataset.addsec, nid = rid8();
    const defs = { highlights: ["", ""], banner: ["Um lugar para voltar sempre", ""], gallery: ["Venha nos conhecer", "Nosso espaço"], about: ["Nossa história", "Sobre"], location: ["Onde estamos", "Localização"], review: ["Já esteve por aqui? Conte como foi!", ""], order: ["Peça do seu jeito", "Delivery"], featured: ["Os favoritos da casa", "Cardápio"], cards: ["Destaques", ""] }[type] || ["", ""];
    st.sections.push({ id: nid, type, on: true, nav: defs[1], title: defs[0], text: "", dark: false, cards: [], images: [], cta: { label: "", target: "" } });
    openSec = nid; setDirty(true); drawSecs();
    $(`[data-sid="${nid}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  wirePreview();
};
/** Biblioteca de fotos do espaço: envio múltiplo, ordenar, remover. */
function photoLib() {
  const st = S.site, root = $("#photos");
  const fromGallery = [...new Set(st.sections.filter(x => x.type === "gallery").flatMap(x => x.images))].filter(u => !st.photos.includes(u));
  root.innerHTML = st.photos.map((im, k) => `<figure class="${k ? "" : "first"}"><img src="${esc(im)}" alt="">${k ? "" : `<em>1ª do carrossel</em>`}<div><button type="button" class="btn icon sm" data-pmv="${k},-1" ${k ? "" : "disabled"} title="Mover para a esquerda">‹</button><button type="button" class="btn icon sm" data-pmv="${k},1" ${k < st.photos.length - 1 ? "" : "disabled"} title="Mover para a direita">›</button><button type="button" class="btn icon sm danger" data-pdel="${k}" title="Remover">${ICONS.trash}</button></div></figure>`).join("")
    + (st.photos.length < 40 ? `<label class="gal-add">${ICONS.plus}<span>Enviar fotos<br><small>pode escolher várias</small></span><input type="file" accept="image/*" multiple hidden></label>` : "")
    + (fromGallery.length ? `<button type="button" class="gal-add" id="p-from-gal">${ICONS.image}<span>Usar as ${fromGallery.length} fotos da galeria</span></button>` : "");
  const inp = root.querySelector("input[type=file]");
  if (inp) inp.onchange = async () => {
    const files = [...inp.files].slice(0, 40 - st.photos.length), lab = inp.closest("label");
    for (const [k, f] of files.entries()) {
      lab.querySelector("span").innerHTML = `Enviando ${k + 1} de ${files.length}…`;
      try { st.photos.push(await uploadMedia(f)); setDirty(true); } catch (e) { toast(`${f.name}: ${e.message}`, true); }
    }
    photoLib();
  };
  const fg = $("#p-from-gal"); if (fg) fg.onclick = () => { st.photos.push(...fromGallery); setDirty(true); photoLib(); };
  $$("[data-pdel]").forEach(b => b.onclick = () => { st.photos.splice(+b.dataset.pdel, 1); setDirty(true); photoLib(); });
  $$("[data-pmv]").forEach(b => b.onclick = () => { const [k, d] = b.dataset.pmv.split(",").map(Number); [st.photos[k], st.photos[k + d]] = [st.photos[k + d], st.photos[k]]; setDirty(true); photoLib(); });
}
function heroPicker() {
  const root = $("#hero-img"), st = S.site;
  root.innerHTML = `${st.hero_image ? `<img src="${esc(st.hero_image)}" alt="">` : R.cover ? `<img src="${esc(R.cover)}" alt="" style="opacity:.5">` : `<span class="ph">${ICONS.image}</span>`}<div class="row wrap"><label class="btn sm">${ICONS.image} ${st.hero_image ? "Trocar" : "Enviar"} foto<input type="file" accept="image/*" hidden></label>${st.hero_image ? `<button type="button" class="btn sm ghost danger">Usar a capa</button>` : ""}</div>`;
  root.querySelector("input").onchange = async e => { try { st.hero_image = await uploadMedia(e.target.files[0]); setDirty(true); heroPicker(); } catch (x) { toast(x.message, true); } };
  const rm = root.querySelector(".danger"); if (rm) rm.onclick = () => { st.hero_image = ""; setDirty(true); heroPicker(); };
}
function drawSecs() {
  const list = S.site.sections;
  $("#secs").innerHTML = list.map((x, i) => `<div class="b-item ${x.on ? "" : "off"}" data-sid="${x.id}">
    <div class="b-head"><div class="mv"><button class="btn ghost" data-smv="${i},-1" ${i ? "" : "disabled"}>${ICONS.up}</button><button class="btn ghost" data-smv="${i},1" ${i < list.length - 1 ? "" : "disabled"}>${ICONS.down}</button></div>
      <div class="lbl"><b>${esc(x.title || SEC_LABEL[x.type])}</b><small>${esc(SEC_LABEL[x.type])}${x.nav ? ` · no menu: ${esc(x.nav)}` : ""}${x.dark ? " · fundo escuro" : ""}</small></div>
      <label class="switch" title="Mostrar no site"><input type="checkbox" data-son="${i}" ${x.on ? "checked" : ""}></label>
      <button class="btn icon ghost" data-sdel="${i}">${ICONS.trash}</button></div>
    <div class="b-body ${openSec === x.id ? "" : "hidden"}">${openSec === x.id ? secBody(x, i) : ""}</div></div>`).join("") || `<p class="hint">Nenhuma seção. O site mostra só o topo.</p>`;
  $$("#secs .b-head").forEach(h => h.onclick = e => { if (e.target.closest("button,input,label")) return; const id = h.parentElement.dataset.sid; openSec = openSec === id ? null : id; drawSecs(); });
  $$("[data-smv]").forEach(b => b.onclick = () => { const [i, d] = b.dataset.smv.split(",").map(Number); [list[i], list[i + d]] = [list[i + d], list[i]]; setDirty(true); drawSecs(); });
  $$("[data-son]").forEach(el => el.onchange = () => { list[+el.dataset.son].on = el.checked; setDirty(true); drawSecs(); });
  $$("[data-sdel]").forEach(b => b.onclick = () => { if (!confirm("Remover esta seção?")) return; list.splice(+b.dataset.sdel, 1); setDirty(true); drawSecs(); });
  const open = list.findIndex(x => x.id === openSec);
  if (open >= 0) wireSecBody(list[open], open);
}
function secBody(x, i) {
  const p = `site.sections.${i}`;
  return `<p class="hint">${SEC_HINT[x.type]}</p>
    <div class="grid2">${field("Título", p + ".title", { max: 140 })}${field("Nome no menu do topo", p + ".nav", { max: 30, hint: "Vazio = não aparece no menu." })}</div>
    ${field(x.type === "about" ? "Texto" : "Texto de apoio", p + ".text", { textarea: true, max: 800 })}
    ${x.type === "cards" ? `<div class="f"><span>Cartões</span><div class="stack" id="cards" style="gap:10px"></div><div><button type="button" class="btn sm" id="card-add">${ICONS.plus} Cartão</button></div></div>` : ""}
    ${x.type === "highlights" ? `<div class="f"><span>Diferenciais</span><span class="hint">Vazio = automático (delivery, reservas, cardápio, Wi-Fi, grupo VIP).</span><div class="stack" id="hls" style="gap:8px"></div><div><button type="button" class="btn sm" id="hl-add">${ICONS.plus} Diferencial</button></div></div>` : ""}
    ${["gallery", "about", "banner"].includes(x.type) ? `<div class="f"><span>${x.type === "gallery" ? "Fotos desta galeria" : x.type === "about" ? "Fotos (até 2)" : "Foto do banner"}</span><span class="hint">Vazio = usa as fotos do espaço.</span><div class="gal-ed" id="gal"></div></div>` : ""}
    ${["highlights", "banner"].includes(x.type) ? "" : sw("Fundo escuro (cor do topo)", p + ".dark")}
    ${["cards", "featured", "about", "gallery", "banner"].includes(x.type) ? `<b class="small">${x.type === "banner" ? "Botão" : "Botão no fim da seção"}</b>${ctaEditor(p + ".cta", x.cta)}` : ""}`;
}
function wireSecBody(x, i) {
  const body = $(`[data-sid="${x.id}"] .b-body`);
  bind(body);
  $$("[data-k]", body).forEach(el => el.addEventListener("bound", () => { const h = $(`[data-sid="${x.id}"] .lbl`); h.querySelector("b").textContent = x.title || SEC_LABEL[x.type]; }));
  if (x.type === "cards") {
    const draw = () => {
      $("#cards").innerHTML = x.cards.map((c, k) => `<div class="card-ed"><div class="img-pick sm">${c.image ? `<img src="${esc(c.image)}" alt="">` : `<span class="ph">${ICONS.image}</span>`}<label class="btn sm">${c.image ? "Trocar" : "Foto"}<input type="file" accept="image/*" hidden data-ci="${k}"></label></div>
        <div class="stack" style="gap:6px;flex:1"><input type="text" placeholder="Título" maxlength="80" value="${esc(c.title)}" data-cf="${k}" data-f="title"><input type="text" placeholder="Texto curto (opcional)" maxlength="240" value="${esc(c.text)}" data-cf="${k}" data-f="text"></div>
        <div class="mv"><button type="button" class="btn ghost" data-cmv2="${k},-1" ${k ? "" : "disabled"}>${ICONS.up}</button><button type="button" class="btn ghost" data-cmv2="${k},1" ${k < x.cards.length - 1 ? "" : "disabled"}>${ICONS.down}</button></div>
        <button type="button" class="btn icon ghost" data-cdel="${k}">${ICONS.trash}</button></div>`).join("") || `<p class="hint">Nenhum cartão.</p>`;
      $$("[data-cf]").forEach(el => el.oninput = () => { x.cards[el.dataset.cf][el.dataset.f] = el.value; setDirty(true); });
      $$("[data-ci]").forEach(el => el.onchange = async () => { try { x.cards[el.dataset.ci].image = await uploadMedia(el.files[0]); setDirty(true); draw(); } catch (e) { toast(e.message, true); } });
      $$("[data-cdel]").forEach(b => b.onclick = () => { x.cards.splice(+b.dataset.cdel, 1); setDirty(true); draw(); });
      $$("[data-cmv2]").forEach(b => b.onclick = () => { const [k, d] = b.dataset.cmv2.split(",").map(Number); [x.cards[k], x.cards[k + d]] = [x.cards[k + d], x.cards[k]]; setDirty(true); draw(); });
    };
    $("#card-add").onclick = () => { x.cards.push({ image: "", title: "", text: "" }); setDirty(true); draw(); };
    draw();
  }
  if (x.type === "highlights") {
    const draw = () => {
      $("#hls").innerHTML = x.cards.map((c, k) => `<div class="hl-ed"><select data-hli="${k}">${HL_ICONS.map(([v, l]) => `<option value="${v}" ${c.icon === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        <input type="text" placeholder="Título (ex.: Música ao vivo)" maxlength="80" value="${esc(c.title)}" data-hlf="${k}" data-f="title"><input type="text" placeholder="Texto curto (ex.: Sextas e sábados)" maxlength="240" value="${esc(c.text)}" data-hlf="${k}" data-f="text">
        <button type="button" class="btn icon ghost" data-hldel="${k}">${ICONS.trash}</button></div>`).join("");
      $$("[data-hli]").forEach(el => el.onchange = () => { x.cards[el.dataset.hli].icon = el.value; setDirty(true); });
      $$("[data-hlf]").forEach(el => el.oninput = () => { x.cards[el.dataset.hlf][el.dataset.f] = el.value; setDirty(true); });
      $$("[data-hldel]").forEach(b => b.onclick = () => { x.cards.splice(+b.dataset.hldel, 1); setDirty(true); draw(); });
    };
    $("#hl-add").onclick = () => { const used = new Set(x.cards.map(c => c.icon)); x.cards.push({ icon: (HL_ICONS.find(([v]) => !used.has(v)) || ["check"])[0], title: "", text: "", image: "" }); setDirty(true); draw(); };
    draw();
  }
  if (x.type === "gallery" || x.type === "about" || x.type === "banner") {
    const max = x.type === "about" ? 2 : x.type === "banner" ? 1 : 24;
    const draw = () => {
      $("#gal").innerHTML = x.images.map((im, k) => `<figure><img src="${esc(im)}" alt=""><div><button type="button" class="btn icon sm" data-gmv="${k},-1" ${k ? "" : "disabled"}>‹</button><button type="button" class="btn icon sm" data-gmv="${k},1" ${k < x.images.length - 1 ? "" : "disabled"}>›</button><button type="button" class="btn icon sm danger" data-gdel="${k}">${ICONS.trash}</button></div></figure>`).join("")
        + (x.images.length < max ? `<label class="gal-add">${ICONS.plus}<span>${max > 1 ? "Adicionar fotos" : "Enviar foto"}</span><input type="file" accept="image/*" ${max > 1 ? "multiple" : ""} hidden></label>` : "");
      const inp = $("#gal input[type=file]");
      if (inp) inp.onchange = async () => {
        const lab = inp.closest("label"); lab.style.opacity = .5;
        try { for (const f of [...inp.files].slice(0, max - x.images.length)) x.images.push(await uploadMedia(f)); setDirty(true); } catch (e) { toast(e.message, true); }
        draw();
      };
      $$("[data-gdel]").forEach(b => b.onclick = () => { x.images.splice(+b.dataset.gdel, 1); setDirty(true); draw(); });
      $$("[data-gmv]").forEach(b => b.onclick = () => { const [k, d] = b.dataset.gmv.split(",").map(Number); [x.images[k], x.images[k + d]] = [x.images[k + d], x.images[k]]; setDirty(true); draw(); });
    };
    draw();
  }
}

/* ---------- Wi-Fi ---------- */
VIEWS.wifi = () => {
  $("#view").innerHTML = `<div class="split"><div class="cols">
    <section class="card panel-sec"><h2>Wi-Fi com cadastro (LGPD)</h2>
      ${sw("Wi-Fi ligado", "modules.wifi", "O cliente informa nome e WhatsApp, aceita a política de privacidade e recebe a senha.")}
      <div class="grid2">${field("Nome da rede (SSID)", "wifi.ssid", { max: 64 })}${field("Senha", "wifi.password", { max: 64, hint: "Fica guardada no servidor; não aparece no código da página." })}</div>
      ${sw("Abrir o cadastro sozinho ao entrar no cardápio", "wifi.popup", "Uma vez por visita. Quem já se cadastrou neste celular não vê de novo.")}
    </section>
    <section class="card panel-sec"><h2>Textos</h2>
      ${field("Título", "wifi.title", { max: 60 })}${field("Texto", "wifi.text", { max: 200 })}
      ${field("Opção de receber promoções (opcional para o cliente)", "wifi.marketing_text", { max: 200, hint: "Sempre desmarcada por padrão, como pede a LGPD. Só quem marcar entra na lista de marketing." })}
    </section>
    <p class="note info">Cada cadastro guarda a prova do aceite (data, versão da política, navegador). O cliente aparece em “Clientes”, sem duplicar quando volta outro dia.</p>
  </div>${previewCol("wifi")}</div>`;
  bind($("#view"));
  wirePreview();
};

/* ---------- Publicação ---------- */
VIEWS.publicacao = () => {
  $("#view").innerHTML = `<div class="cols" style="max-width:820px">
    <section class="card panel-sec"><h2>Módulos</h2>
      ${sw("Página de links", "modules.hub", "Endereço principal: logo, botões de pedido, Wi-Fi, avaliação e mapa. Desligada = o endereço abre direto o cardápio.")}
      ${sw("Cardápio de mesa", "modules.menu")}
      ${sw("Wi-Fi com cadastro", "modules.wifi")}
    </section>
    <section class="card panel-sec"><h2>Endereço</h2>
      <label class="f">Endereço padrão<div class="row"><span class="muted">${esc(me.domain)}/</span><input type="text" data-k="R.slug" maxlength="48"></div></label>
    </section>
    <section class="card panel-sec"><h2>Domínio próprio</h2>
      ${field("Domínio", "R.custom_domain", { ph: "cardapio.restaurante.com.br", hint: `Crie no DNS do cliente um registro <b>A</b> apontando para <code>${esc(me.serverIp)}</code>. O endereço passa a abrir a página de links; <code>/cardapio</code> e <code>/wifi</code> continuam iguais.` })}
      <div class="row"><button class="btn" id="dns-btn">Verificar DNS</button><span id="dns-st">${R.custom_domain ? (R.domain_ok ? `<span class="pill ok">Verificado</span>` : `<span class="pill warn">Não verificado</span>`) : ""}</span></div>
      <p class="hint">Depois de verificado, o certificado HTTPS sai em até 5 minutos.</p>
    </section>
    ${me.user.role === "admin" ? `<section class="card panel-sec"><h2>Excluir restaurante</h2><p class="hint">Apaga cardápio, clientes e relatórios. Não dá para desfazer.</p><div><button class="btn danger" id="del-btn">${ICONS.trash} Excluir</button></div></section>` : ""}
  </div>`;
  bind($("#view"));
  $("#dns-btn").onclick = e => busy(e.currentTarget, async () => {
    try {
      if (dirty) await save();
      const r = await api(`/api/restaurants/${id}/domain-check`, { method: "POST", body: {} });
      $("#dns-st").innerHTML = r.ok ? `<span class="pill ok">Verificado</span>` : `<span class="pill warn">Aponta para ${esc(r.ips.join(", ") || "nada")}</span>`;
      R.domain_ok = r.ok;
    } catch (x) { toast(x.message, true); }
  });
  $("#del-btn") && ($("#del-btn").onclick = async () => {
    const c = prompt(`Digite o nome do restaurante para confirmar: ${R.name}`);
    if (c == null) return;
    try { await api(`/api/restaurants/${id}`, { method: "DELETE", body: { confirm: c } }); location.href = "/painel"; } catch (x) { toast(x.message, true); }
  });
};

/* ---------- Cardápio ---------- */
const priceText = it => !it.prices.length ? "—" : it.prices.length === 1 && !it.prices[0].label ? brl(it.prices[0].price) : it.prices.map(p => `${p.label} ${brl(p.price)}`).join(" · ");
async function loadMenu() { menu = await api(`/api/restaurants/${id}/menu`); if (!menu.categories.find(c => c.id === selCat)) selCat = menu.categories[0]?.id ?? null; }
let menuCfgOpen = false;
VIEWS.cardapio = async () => {
  if (!menu) await loadMenu();
  menuCfgOpen = !!$(".menu-cfg[open]") || menuCfgOpen && !!$(".menu-cfg");
  const q = ($("#m-q")?.value || "").trim().toLowerCase();
  $("#view").innerHTML = `${staff ? `<details class="card menu-cfg" ${menuCfgOpen ? "open" : ""}><summary><b>Configurar o cardápio</b><span class="hint">título, texto, preços, convite para avaliar no Google</span></summary><div class="panel-sec">
      <div class="grid2">${field("Título", "menu.title", { max: 60 })}${field("Texto de abertura", "menu.intro", { max: 300, ph: "Ex.: Segunda a sábado, das 6h às 23h." })}</div>
      ${sw("Mostrar preços", "menu.show_prices")}
      <label class="f">Convite para avaliar<select data-k="menu.review"><option value="google">Avaliar no Google</option><option value="avaliar">Avaliação interna (nota 0–10; quem gosta é levado ao Google)</option><option value="off">Não mostrar</option></select>
        <span class="hint">${S.google_review_url ? "" : "<b>Cadastre o link de avaliação do Google na aba Dados.</b> "}O botão aparece no topo do cardápio.${S.modules.avaliacao ? "" : " A avaliação interna precisa estar ligada na aba Avaliações."}</span></label>
      ${sw("Botão de avaliar fixo na tela (acompanha a rolagem)", "menu.review_sticky", "No celular fica numa barra embaixo, ao lado do botão de pedir.")}
      ${sw("Cartão de destaque no fim do cardápio, com estrelas", "menu.review_card")}
      ${field("Frase do cartão", "menu.review_text", { max: 160 })}
      ${field("Observação no rodapé do cardápio", "menu.note", { max: 300, ph: "Ex.: Taxa de serviço de 10% não incluída. Fotos ilustrativas." })}
    </div></details>` : ""}<div class="menu-ed">
    <section class="card"><div class="panel-sec" style="padding-bottom:8px"><div class="sec-title"><h2>Categorias</h2><button class="btn sm" id="c-add">${ICONS.plus}</button></div></div>
      <div class="cat-list">${menu.categories.map((c, i) => `<div class="cat-row ${c.id === selCat ? "on" : ""} ${c.active ? "" : "off"}" data-c="${c.id}">
        <div class="mv"><button class="btn ghost" data-cmv="${i},-1" ${i ? "" : "disabled"}>${ICONS.up}</button><button class="btn ghost" data-cmv="${i},1" ${i < menu.categories.length - 1 ? "" : "disabled"}>${ICONS.down}</button></div>
        <span class="nm">${esc(c.name)}</span><span class="n">${menu.items.filter(it => it.category_id === c.id).length}</span></div>`).join("") || `<p class="hint" style="padding:8px">Crie a primeira categoria.</p>`}</div></section>
    <section class="cols">
      <div class="row wrap" style="justify-content:space-between"><input type="search" id="m-q" placeholder="Buscar item em todo o cardápio" style="max-width:320px" value="${esc(q)}">
        <div class="row">${me.ai && selCat && !q ? `<button class="btn sm" id="ai-bulk" title="Gera foto para os itens desta categoria que estão sem foto">✨ Fotos com IA</button>` : ""}${selCat ? `<button class="btn sm" id="c-edit">${ICONS.edit} Categoria</button>` : ""}<button class="btn sm" id="m-import">${ICONS.download} Importar</button><button class="btn sm primary" id="i-add" ${menu.categories.length ? "" : "disabled"}>${ICONS.plus} Novo item</button></div></div>
      <div class="card items" id="items"></div>
      <p class="hint">Itens desligados não aparecem no cardápio. Use as setas para ordenar.</p>
    </section></div>`;
  const list = q ? menu.items.filter(it => (it.name + " " + (it.description || "")).toLowerCase().includes(q)) : menu.items.filter(it => it.category_id === selCat);
  $("#items").innerHTML = list.map((it, i) => `<div class="item-row ${it.active ? "" : "off"}">
    ${q ? `<span></span>` : `<div class="mv"><button class="btn ghost" data-imv="${i},-1" ${i ? "" : "disabled"}>${ICONS.up}</button><button class="btn ghost" data-imv="${i},1" ${i < list.length - 1 ? "" : "disabled"}>${ICONS.down}</button></div>`}
    ${it.image ? `<img class="th" src="${esc(it.image)}" alt="" loading="lazy">` : `<span class="th">${ICONS.image}</span>`}
    <div class="nm"><b>${it.featured ? `<span title="Destaque no site" style="color:var(--accent)">★</span> ` : ""}${esc(it.name)}</b><small>${esc(q ? (menu.categories.find(c => c.id === it.category_id)?.name || "") + " · " : "")}${esc(it.subgroup ? it.subgroup + " · " : "")}${esc(it.description || "")}</small></div>
    <span class="pr">${esc(priceText(it))}</span>
    <div class="row" style="gap:4px"><label class="switch" title="Aparece no cardápio"><input type="checkbox" data-act="${it.id}" ${it.active ? "checked" : ""}></label><button class="btn sm" data-ied="${it.id}">${ICONS.edit}</button></div>
  </div>`).join("") || `<p class="hint" style="padding:18px">${q ? "Nenhum item encontrado." : "Nenhum item nesta categoria."}</p>`;

  $$("[data-c]").forEach(el => el.onclick = e => { if (e.target.closest("button")) return; selCat = +el.dataset.c; $("#m-q").value = ""; VIEWS.cardapio(); });
  $$("[data-cmv]").forEach(b => b.onclick = async () => {
    const [i, d] = b.dataset.cmv.split(",").map(Number); const a = menu.categories;
    [a[i], a[i + d]] = [a[i + d], a[i]];
    await api(`/api/restaurants/${id}/categories/order`, { method: "POST", body: { ids: a.map(c => c.id) } }); VIEWS.cardapio();
  });
  $$("[data-imv]").forEach(b => b.onclick = async () => {
    const [i, d] = b.dataset.imv.split(",").map(Number);
    [list[i], list[i + d]] = [list[i + d], list[i]];
    await api(`/api/restaurants/${id}/items/order`, { method: "POST", body: { ids: list.map(x => x.id) } });
    const pos = new Map(list.map((x, k) => [x.id, k])); menu.items.sort((a, b) => a.category_id - b.category_id || (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0)); VIEWS.cardapio();
  });
  $$("[data-act]").forEach(el => el.onchange = async () => {
    const it = menu.items.find(x => x.id === +el.dataset.act);
    try { Object.assign(it, await api(`/api/restaurants/${id}/items/${it.id}`, { method: "PUT", body: { active: el.checked } })); VIEWS.cardapio(); } catch (x) { toast(x.message, true); }
  });
  $$("[data-ied]").forEach(b => b.onclick = () => itemDialog(menu.items.find(x => x.id === +b.dataset.ied)));
  const cfg = $(".menu-cfg"); if (cfg) { bind(cfg); cfg.ontoggle = () => { menuCfgOpen = cfg.open; }; }
  $("#i-add").onclick = () => itemDialog(null);
  const bulk = $("#ai-bulk");
  if (bulk) bulk.onclick = async () => {
    const miss = menu.items.filter(it => it.category_id === selCat && !it.image);
    if (!miss.length) return toast("Todos os itens desta categoria já têm foto.");
    if (!confirm(`Gerar foto com IA para ${miss.length} item(ns) sem foto em “${menu.categories.find(c => c.id === selCat)?.name}”? Custo estimado: US$ ${(miss.length * 0.053).toFixed(2)}. Leva cerca de 30 s por foto.`)) return;
    const cat = menu.categories.find(c => c.id === selCat)?.name || "";
    let ok = 0;
    for (const [k, it] of miss.entries()) {
      bulk.disabled = true; bulk.innerHTML = `<span class="spin"></span> ${k + 1} de ${miss.length}`;
      try {
        const r = await api(`/api/restaurants/${id}/ai/photo`, { method: "POST", body: { name: it.name, category: cat, description: it.description || "" } });
        Object.assign(it, await api(`/api/restaurants/${id}/items/${it.id}`, { method: "PUT", body: { image: r.url } })); ok++;
      } catch (x) { toast(`${it.name}: ${x.message}`, true); if (/configurada|crédito/.test(x.message)) break; }
    }
    toast(`${ok} foto(s) gerada(s).`); VIEWS.cardapio();
  };
  $("#m-import").onclick = () => importDialog(id, async () => { await loadMenu(); VIEWS.cardapio(); }, me.ai);
  $("#c-add").onclick = () => catDialog(null);
  $("#c-edit") && ($("#c-edit").onclick = () => catDialog(menu.categories.find(c => c.id === selCat)));
  let t; $("#m-q").oninput = () => { clearTimeout(t); t = setTimeout(() => { VIEWS.cardapio().then(() => { const el = $("#m-q"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }); }, 200); };
};
async function uploadMedia(file) {
  const fd = new FormData(); fd.append("file", file);
  return (await api(`/api/restaurants/${id}/media`, { method: "POST", form: fd })).url;
}
function imgPicker(root, initial) {
  let url = initial || "";
  const draw = () => {
    root.innerHTML = `${url ? `<img src="${esc(url)}" alt="">` : `<span class="ph">${ICONS.image}</span>`}<div class="row wrap"><label class="btn sm">${ICONS.image} ${url ? "Trocar" : "Enviar"} foto<input type="file" accept="image/*" hidden></label>${url ? `<button type="button" class="btn sm ghost danger">Remover</button>` : ""}</div>`;
    root.querySelector("input").onchange = async e => { try { root.style.opacity = .5; url = await uploadMedia(e.target.files[0]); draw(); } catch (x) { toast(x.message, true); } finally { root.style.opacity = 1; } };
    const rm = root.querySelector(".danger"); if (rm) rm.onclick = () => { url = ""; draw(); };
  };
  draw();
  const get = () => url;
  get.set = v => { url = v; draw(); };
  return get;
}
function catDialog(c) {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog"><h2>${c ? "Editar categoria" : "Nova categoria"}</h2>
    <label class="f">Nome<input name="name" required maxlength="80" value="${esc(c?.name || "")}"></label>
    <label class="f">Descrição<input name="description" maxlength="300" value="${esc(c?.description || "")}"><span class="hint">Opcional. Ex.: “Acompanha arroz, feijão e fritas”.</span></label>
    ${c ? `<label class="f">Foto da categoria<span class="hint">Usada como “foto ilustrativa” nos itens sem foto.</span><div class="img-pick" id="cimg"></div></label>
    <label class="switch"><input type="checkbox" name="active" ${c.active ? "checked" : ""}>Aparece no cardápio</label>` : ""}
    <div class="actions">${c ? `<button type="button" class="btn danger" id="cdel" style="margin-right:auto">${ICONS.trash} Excluir</button>` : ""}<button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Salvar</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  const getImg = c ? imgPicker(d.querySelector("#cimg"), c.image) : null;
  d.querySelector("form").onsubmit = async e => {
    if (e.submitter?.value !== "ok") return;
    e.preventDefault();
    const f = e.target;
    try {
      if (c) await api(`/api/restaurants/${id}/categories/${c.id}`, { method: "PUT", body: { name: f.elements.name.value, description: f.description.value, image: getImg(), active: f.active.checked } });
      else selCat = (await api(`/api/restaurants/${id}/categories`, { method: "POST", body: { name: f.elements.name.value, description: f.description.value } })).id;
      d.close(); await loadMenu(); VIEWS.cardapio();
    } catch (x) { toast(x.message, true); }
  };
  const del = d.querySelector("#cdel");
  if (del) del.onclick = async () => {
    const n = menu.items.filter(it => it.category_id === c.id).length;
    if (!confirm(n ? `Excluir “${c.name}” e os ${n} itens dela?` : `Excluir “${c.name}”?`)) return;
    try { await api(`/api/restaurants/${id}/categories/${c.id}`, { method: "DELETE", body: { force: true } }); d.close(); await loadMenu(); VIEWS.cardapio(); } catch (x) { toast(x.message, true); }
  };
}
function itemDialog(it) {
  const d = document.createElement("dialog");
  d.className = "wide";
  const prices = it ? structuredClone(it.prices) : [{ label: "", price: "" }];
  d.innerHTML = `<form method="dialog"><h2>${it ? "Editar item" : "Novo item"}</h2>
    <div class="grid2"><label class="f">Nome<input name="iname" required maxlength="120" value="${esc(it?.name || "")}"></label>
      <label class="f">Categoria<select name="category">${menu.categories.map(c => `<option value="${c.id}" ${(it?.category_id ?? selCat) === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label></div>
    <div class="f"><div class="row" style="justify-content:space-between"><span>Descrição</span>${me.ai ? `<button type="button" class="btn sm ghost" id="ai-desc">✨ Escrever com IA</button>` : ""}</div><textarea name="description" maxlength="600">${esc(it?.description || "")}</textarea></div>
    <label class="f">Subgrupo<input name="subgroup" maxlength="60" value="${esc(it?.subgroup || "")}" list="sg-list"><span class="hint">Opcional. Agrupa itens dentro da categoria (ex.: “Cervejas long neck”).</span></label>
    <datalist id="sg-list">${[...new Set(menu.items.map(x => x.subgroup).filter(Boolean))].map(s => `<option value="${esc(s)}">`).join("")}</datalist>
    <div class="f"><span>Preços</span><span class="hint">Um preço sem nome = preço único. Para tamanhos, dê nome a cada um (P, M, G / Meia, Inteira / 1 pessoa, 2 pessoas).</span><div class="stack" id="prices" style="gap:8px"></div><div><button type="button" class="btn sm" id="p-add">${ICONS.plus} Preço</button></div></div>
    <div class="f"><span>Etiquetas</span><div class="tag-pick">${cat.tags.map(t => `<label><input type="checkbox" value="${t.id}" ${it?.tags.includes(t.id) ? "checked" : ""}>${esc(t.label)}</label>`).join("")}</div></div>
    <div class="f"><div class="row" style="justify-content:space-between"><span>Foto</span>${me.ai ? `<button type="button" class="btn sm ghost" id="ai-photo">✨ Gerar foto com IA</button>` : ""}</div><div class="img-pick" id="iimg"></div>${me.ai ? `<span class="hint">A foto gerada é ilustrativa. Confira se parece com o prato servido antes de salvar.</span>` : ""}</div>
    <div class="row wrap" style="gap:18px"><label class="switch"><input type="checkbox" name="active" ${!it || it.active ? "checked" : ""}>Aparece no cardápio</label>
    <label class="switch"><input type="checkbox" name="featured" ${it?.featured ? "checked" : ""}>Destaque no site</label></div>
    <div class="actions">${it ? `<button type="button" class="btn danger" id="idel" style="margin-right:auto">${ICONS.trash} Excluir</button>` : ""}<button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Salvar</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  const getImg = imgPicker(d.querySelector("#iimg"), it?.image);
  const aiBody = () => { const f = d.querySelector("form"); return { name: f.iname.value, category: menu.categories.find(c => c.id === +f.category.value)?.name || "", description: f.description.value }; };
  const aiD = d.querySelector("#ai-desc"), aiP = d.querySelector("#ai-photo");
  if (aiD) aiD.onclick = () => { if (!aiBody().name.trim()) return toast("Escreva o nome do item primeiro.", true); busy(aiD, async () => {
    try { const r = await api(`/api/restaurants/${id}/ai/description`, { method: "POST", body: aiBody() }); d.querySelector("form").description.value = r.description; toast("Descrição escrita pela IA. Revise antes de salvar."); }
    catch (x) { toast(x.message, true); } }, "Escrevendo…"); };
  if (aiP) aiP.onclick = () => { if (!aiBody().name.trim()) return toast("Escreva o nome do item primeiro.", true); if (getImg() && !confirm("Trocar a foto atual por uma gerada pela IA?")) return; busy(aiP, async () => {
    try { const r = await api(`/api/restaurants/${id}/ai/photo`, { method: "POST", body: aiBody() }); getImg.set(r.url); toast("Foto gerada. Salve o item para manter."); }
    catch (x) { toast(x.message, true); } }, "Gerando foto… ~30 s"); };
  const drawPrices = () => {
    d.querySelector("#prices").innerHTML = prices.map((p, i) => `<div class="price-row"><input type="text" placeholder="Nome (opcional)" value="${esc(p.label)}" data-pl="${i}" maxlength="40"><input type="text" inputmode="decimal" placeholder="0,00" value="${p.price === "" ? "" : typeof p.price === "number" ? p.price.toFixed(2).replace(".", ",") : esc(p.price)}" data-pp="${i}"><button type="button" class="btn icon ghost" data-pd="${i}">${ICONS.trash}</button></div>`).join("");
    d.querySelectorAll("[data-pl]").forEach(el => el.oninput = () => { prices[el.dataset.pl].label = el.value; });
    d.querySelectorAll("[data-pp]").forEach(el => el.oninput = () => { prices[el.dataset.pp].price = el.value; });
    d.querySelectorAll("[data-pd]").forEach(b => b.onclick = () => { prices.splice(+b.dataset.pd, 1); drawPrices(); });
  };
  drawPrices();
  d.querySelector("#p-add").onclick = () => { prices.push({ label: "", price: "" }); drawPrices(); };
  d.querySelector("form").onsubmit = async e => {
    if (e.submitter?.value !== "ok") return;
    e.preventDefault();
    const f = e.target;
    const body = { name: f.iname.value, category_id: +f.category.value, description: f.description.value, subgroup: f.subgroup.value,
      prices: prices.filter(p => String(p.price).trim() !== ""), tags: [...d.querySelectorAll(".tag-pick input:checked")].map(x => x.value), image: getImg(), active: f.active.checked, featured: f.featured.checked };
    try {
      if (it) await api(`/api/restaurants/${id}/items/${it.id}`, { method: "PUT", body });
      else await api(`/api/restaurants/${id}/items`, { method: "POST", body });
      d.close(); selCat = body.category_id; await loadMenu(); VIEWS.cardapio(); toast("Item salvo.");
    } catch (x) { toast(x.message, true); }
  };
  const del = d.querySelector("#idel");
  if (del) del.onclick = async () => {
    if (!confirm(`Excluir “${it.name}”?`)) return;
    try { await api(`/api/restaurants/${id}/items/${it.id}`, { method: "DELETE", body: {} }); d.close(); await loadMenu(); VIEWS.cardapio(); } catch (x) { toast(x.message, true); }
  };
}


/* ---------- Reservas ---------- */
/** Resumo dos dias de reserva: etiqueta verde (aberto, com horário) ou cinza (fechado). */
const WD_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const hh = t => t === "00:00" ? "00h" : t.replace(/^0/, "").replace(":00", "h").replace(":", "h");
function schedSummary(sched) {
  const ord = [1, 2, 3, 4, 5, 6, 0];
  const open = ord.filter(d => sched.find(x => x.day === d)?.shifts.length);
  return `<div class="sched-sum">${ord.map(dn => { const d = sched.find(x => x.day === dn); const o = d?.shifts.length;
    return `<span class="sday ${o ? "on" : ""}" title="${o ? d.shifts.map(sh => `${sh.start}–${sh.end}`).join(" e ") : "Fechado para reservas"}"><b>${WD_SHORT[dn]}</b><small>${o ? d.shifts.map(sh => `${hh(sh.start)}–${hh(sh.end)}`).join(" · ") : "fechado"}</small></span>`; }).join("")}</div>
    <p class="hint" style="margin-top:6px">${open.length ? `Aceitando reservas em <b>${open.length} dia(s)</b> da semana.` : `<b style="color:#b42318">Nenhum dia aberto: ninguém consegue reservar.</b>`}</p>`;
}

const RS = { pending: ["Aguardando", "warn"], confirmed: ["Confirmada", "ok"], declined: ["Recusada", ""], cancelled: ["Cancelada", ""], seated: ["Chegou", "ok"], no_show: ["Não veio", ""] };
const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
let resMode = "agenda", resFilter = "next", resTimer = null;
const isoAdd = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const dayLabel = (iso, today) => { const wd = WD[new Date(iso + "T12:00:00Z").getUTCDay()]; const br = iso.split("-").reverse().slice(0, 2).join("/"); return iso === today ? `Hoje · ${wd} ${br}` : iso === isoAdd(today, 1) ? `Amanhã · ${wd} ${br}` : `${wd} ${br}`; };
VIEWS.reservas = async () => {
  clearInterval(resTimer);
  $("#view").innerHTML = `<div class="cols"><div class="row wrap" style="justify-content:space-between">
    <div class="seg" id="res-mode"><button data-m="agenda" class="${resMode === "agenda" ? "on" : ""}">Agenda</button>${staff ? `<button data-m="config" class="${resMode === "config" ? "on" : ""}">Configurar</button>` : ""}</div>
    <div class="row">${R.published && S.modules.reservas ? `<a class="btn sm ghost" href="${esc(R.url)}/reservas" target="_blank">${ICONS.ext} Página de reservas</a>` : ""}</div></div><div id="res-body"></div></div>`;
  $$("#res-mode button").forEach(b => b.onclick = () => { if (dirty && resMode === "config" && b.dataset.m !== "config" && !confirm("Há alterações não salvas. Sair mesmo assim?")) return; if (resMode === "config" && b.dataset.m !== "config") { S = structuredClone(R.settings); setDirty(false); } resMode = b.dataset.m; VIEWS.reservas(); });
  $("#res-body").insertAdjacentHTML("beforebegin", `<section class="card panel-sec wa-card" id="wa-card"><span class="hint">Verificando o WhatsApp…</span></section>`);
  waCard();
  if (new URLSearchParams(location.search).get("wa") === "1") { history.replaceState(null, "", location.pathname + `?id=${id}#reservas`); setTimeout(() => waQrDialog(), 400); }
  if (resMode === "config") return resConfig();
  if (!S.modules.reservas) $("#res-body").insertAdjacentHTML("beforebegin", `<p class="note warn">Reservas desligadas para este restaurante.${staff ? " Ligue em “Configurar”." : ""}</p>`);
  await resAgenda();
  resTimer = setInterval(() => { if (tab === "reservas" && resMode === "agenda" && !document.querySelector("dialog[open]")) resAgenda(true); }, 60000);
};
async function resAgenda(silent) {
  const box = $("#res-body"); if (!box) return;
  const t0 = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const F = { today: [t0, t0, ""], next: [t0, isoAdd(t0, 30), ""], pending: [t0, "9999-12-31", "pending"], past: [isoAdd(t0, -30), isoAdd(t0, -1), ""] };
  const [from, to, st] = F[resFilter];
  let d;
  try { d = await api(`/api/restaurants/${id}/reservations?from=${from}&to=${to}${st ? "&status=" + st : ""}`); } catch (x) { if (!silent) toast(x.message, true); return; }
  const rows = resFilter === "past" ? d.rows.reverse() : d.rows;
  const byDay = {}; rows.forEach(x => (byDay[x.date] ||= []).push(x));
  const tot = rows.filter(x => ["pending", "confirmed", "seated"].includes(x.status));
  box.innerHTML = `${S.modules.reservas ? `<section class="card panel-sec" style="margin-bottom:12px"><div class="sec-title"><h3>Dias e horários de reserva</h3>${staff ? `<button class="btn sm ghost" id="sched-edit">Alterar</button>` : ""}</div>${schedSummary(S.reservas.schedule)}</section>` : ""}
    ${S.modules.reservas ? closedCard() : ""}
    <div class="row wrap" style="justify-content:space-between;margin-bottom:12px">
      <div class="seg" id="res-f">${[["today", "Hoje"], ["next", "Próximos 30 dias"], ["pending", `Aguardando${d.pending ? ` (${d.pending})` : ""}`], ["past", "Passadas"]].map(([k, l]) => `<button data-f="${k}" class="${k === resFilter ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="row"><span class="hint">${fmt(tot.length)} reserva(s) · ${fmt(tot.reduce((a, x) => a + x.people, 0))} pessoas</span><button class="btn sm primary" id="res-new">${ICONS.plus} Nova reserva</button></div></div>
    ${d.whatsapp ? "" : `<p class="note info" style="margin-bottom:12px">O envio automático pelo WhatsApp ainda não está ligado no servidor. Ao confirmar ou recusar, o painel abre o WhatsApp com a mensagem pronta para você enviar.</p>`}
    ${Object.keys(byDay).length ? Object.entries(byDay).map(([day, list]) => `<section class="card" style="margin-bottom:14px"><div class="panel-sec" style="padding-bottom:6px"><div class="sec-title"><h3>${dayLabel(day, d.today)}</h3><span class="hint">${list.filter(x => ["pending", "confirmed", "seated"].includes(x.status)).reduce((a, x) => a + x.people, 0)} pessoas</span></div></div>
      ${list.map(x => `<div class="res-row ${["declined", "cancelled", "no_show"].includes(x.status) ? "off" : ""}">
        <b class="tm">${esc(x.time)}</b>
        <div class="who"><b>${esc(x.name)}</b> <span class="pill nodot">${x.people} ${x.people > 1 ? "pessoas" : "pessoa"}</span><small><a href="https://wa.me/${esc(x.phone)}" target="_blank">${esc(fmtPhone(x.phone))}</a> · ${esc(x.code)}${x.notes ? ` · <i>${esc(x.notes)}</i>` : ""}${x.reason ? ` · motivo: ${esc(x.reason)}` : ""}</small></div>
        <span class="pill ${RS[x.status][1]}">${RS[x.status][0]}</span>
        <div class="row" style="gap:4px;flex-wrap:wrap;justify-content:flex-end">${x.status === "pending" ? `<button class="btn sm ok" data-rs="${x.id}:confirmed">Confirmar</button><button class="btn sm danger" data-rs="${x.id}:declined">Recusar</button>`
          : x.status === "confirmed" ? `<button class="btn sm" data-rs="${x.id}:seated">Chegou</button><button class="btn sm" data-rs="${x.id}:no_show">Não veio</button><button class="btn sm ghost danger" data-rs="${x.id}:cancelled">Cancelar</button>`
          : `<button class="btn sm ghost" data-rs="${x.id}:pending">Reabrir</button>`}</div></div>`).join("")}</section>`).join("")
      : `<div class="card empty"><h2>Nenhuma reserva</h2><p class="muted">${resFilter === "pending" ? "Nada aguardando confirmação." : "Nenhuma reserva neste período."}</p></div>`}`;
  $$("#res-f button").forEach(b => b.onclick = () => { resFilter = b.dataset.f; resAgenda(); });
  const se = $("#sched-edit"); if (se) se.onclick = () => { resMode = "config"; VIEWS.reservas(); };
  $("#res-new").onclick = () => resNewDialog();
  wireClosed();
  $$("[data-close-day]").forEach(b => b.onclick = () => closedDialog(b.dataset.closeDay));
  $$("[data-rs]").forEach(b => b.onclick = () => { const [rid, stt] = b.dataset.rs.split(":"); resSetStatus(rows.find(x => x.id === +rid), stt, b); });
}
async function resSetStatus(x, status, btn) {
  let reason = "";
  if (status === "declined") { reason = prompt("Motivo (vai na mensagem para o cliente). Ex.: Estamos com a casa cheia nesse horário.", "Estamos com a casa cheia nesse horário."); if (reason === null) return; }
  if (status === "cancelled" && !confirm(`Cancelar a reserva de ${x.name}? O cliente não é avisado automaticamente.`)) return;
  try {
    const r = await busy(btn, () => api(`/api/restaurants/${id}/reservations/${x.id}/status`, { method: "POST", body: { status, reason } }));
    if (r.whatsapp) {
      if (r.whatsapp.sent) toast(status === "confirmed" ? "Confirmada. O cliente recebeu a mensagem no WhatsApp." : "Recusada. O cliente recebeu a mensagem no WhatsApp.");
      else waDialog(status === "confirmed" ? "Reserva confirmada" : "Reserva recusada", r.whatsapp.link, r.whatsapp.error);
    } else toast("Atualizado.");
    resAgenda(true);
  } catch (e) { toast(e.message, true); }
}
/** Cartão “WhatsApp das mensagens”: estado, conectar por QR, testar, desconectar. */
async function waCard() {
  const box = $("#wa-card"); if (!box) return;
  let st; try { st = await api(`/api/restaurants/${id}/whatsapp`); } catch { box.innerHTML = `<span class="hint">Não consegui verificar o WhatsApp agora.</span>`; return; }
  if (!st.available) { box.remove(); return; }
  box.innerHTML = st.connected
    ? `<div class="row wrap" style="justify-content:space-between;gap:10px"><div class="row" style="gap:10px"><span class="wa-dot on"></span><div><b>WhatsApp do restaurante conectado</b><br><span class="hint">As confirmações saem do número ${esc(fmtPhone(st.number || ""))}.</span></div></div>
        <div class="row" style="gap:6px"><button class="btn sm" id="wa-test">Enviar teste</button><button class="btn sm ghost danger" id="wa-off">Desconectar</button></div></div>`
    : `<div class="row wrap" style="justify-content:space-between;gap:10px"><div class="row" style="gap:10px"><span class="wa-dot"></span><div><b>Conecte o WhatsApp do restaurante</b><br><span class="hint">Assim as confirmações de reserva saem do número da casa. Enquanto isso, saem pelo número da Sua Agência.</span></div></div>
        <button class="btn sm ok" id="wa-on">Conectar WhatsApp</button></div>`;
  const on = $("#wa-on"), off = $("#wa-off"), test = $("#wa-test");
  if (on) on.onclick = () => waQrDialog();
  if (off) off.onclick = async () => { if (!confirm("Desconectar o WhatsApp do restaurante? As mensagens voltam a sair pelo número da Sua Agência.")) return; await api(`/api/restaurants/${id}/whatsapp/disconnect`, { method: "POST", body: {} }).catch(x => toast(x.message, true)); waCard(); };
  if (test) test.onclick = async () => { const ph = prompt("Mandar uma mensagem de teste para qual WhatsApp? (com DDD)"); if (!ph) return; try { await api(`/api/restaurants/${id}/whatsapp/test`, { method: "POST", body: { phone: ph } }); toast("Mensagem de teste enviada."); } catch (x) { toast(x.message, true); } };
}
function waQrDialog() {
  const d = document.createElement("dialog");
  d.className = "wide";
  d.innerHTML = `<div class="dlg" style="align-items:center;text-align:center"><h2>Conectar o WhatsApp do restaurante</h2>
    <div class="seg" id="wa-mode"><button data-m="code" class="on">📱 Estou no celular da casa</button><button data-m="qr">💻 Estou em outro aparelho</button></div>
    <div id="wa-body" style="display:flex;flex-direction:column;align-items:center;gap:12px;width:100%"></div>
    <p class="hint" id="wa-st"></p>
    <div class="actions" style="align-self:stretch"><button class="btn" data-x>Fechar</button></div></div>`;
  document.body.append(d); d.showModal();
  let alive = true, tick = 0, ok = false, mode = "code", polling = false;
  // Fechou sem conectar: apaga a conexão incompleta (senão ela fica pendurada na Evolution e gera alerta de "instância desconectada")
  d.addEventListener("close", async () => { alive = false; d.remove(); if (!ok) await api(`/api/restaurants/${id}/whatsapp/disconnect`, { method: "POST", body: {} }).catch(() => {}); waCard(); });
  d.querySelector("[data-x]").onclick = () => d.close();
  const st = t => { $("#wa-st", d).textContent = t; };
  const done = () => { alive = false; ok = true; $("#wa-body", d).innerHTML = `<div style="font-size:54px">✅</div>`; st("Conectado! As confirmações de reserva já saem por este número."); setTimeout(() => d.open && d.close(), 2000); };
  const loop = async () => {
    if (polling) return; polling = true;
    while (alive) {
      await new Promise(r => setTimeout(r, 3000)); if (!alive) break;
      const s0 = await api(`/api/restaurants/${id}/whatsapp`).catch(() => null);
      if (s0?.connected) return done();
      if (mode === "qr" && ++tick % 8 === 0) loadQr(); // QR do WhatsApp expira: renova a cada ~25 s
    }
  };
  const loadQr = async () => {
    try {
      const r = await api(`/api/restaurants/${id}/whatsapp/connect`, { method: "POST", body: {} });
      if (r.connected) return done();
      if (mode !== "qr") return;
      $("#wa-qr", d).innerHTML = r.qrcode ? `<img src="${esc(r.qrcode)}" alt="QR Code do WhatsApp">` : `<span class="hint">Não veio o código. Tentando de novo…</span>`;
      st("Aguardando a leitura… o código se renova sozinho.");
    } catch (x) { st(x.message); }
  };
  const draw = () => {
    $$("#wa-mode button", d).forEach(b => b.classList.toggle("on", b.dataset.m === mode));
    if (mode === "qr") {
      $("#wa-body", d).innerHTML = `<ol class="wa-steps"><li>Abra este painel no <b>computador</b> (ou em outro celular).</li><li>No <b>celular da casa</b>, abra o WhatsApp → <b>⋮ / Configurações → Aparelhos conectados → Conectar aparelho</b>.</li><li>Aponte a câmera para o código abaixo.</li></ol>
        <div class="wa-qr" id="wa-qr"><span class="spin"></span></div>`;
      st("Gerando o código…"); loadQr();
    } else {
      $("#wa-body", d).innerHTML = `<p class="hint" style="max-width:440px">Use quando estiver com o painel aberto <b>no próprio celular da casa</b>: em vez de ler um QR, você digita um código no WhatsApp.</p>
        <div class="row" style="gap:8px;width:100%;max-width:420px"><input type="tel" id="wa-num" placeholder="WhatsApp da casa com DDD" style="flex:1"><button class="btn primary" id="wa-gen">Gerar código</button></div>
        <div id="wa-code"></div>`;
      st("");
      $("#wa-gen", d).onclick = e => busy(e.currentTarget, async () => {
        try {
          const r = await api(`/api/restaurants/${id}/whatsapp/connect`, { method: "POST", body: { number: $("#wa-num", d).value } });
          if (r.connected) return done();
          const c = String(r.pairingCode || "");
          $("#wa-code", d).innerHTML = `<div class="wa-code">${esc(c.slice(0, 4))}-${esc(c.slice(4))}</div>
            <ol class="wa-steps"><li>Abra o <b>WhatsApp</b> da casa → <b>⋮ / Configurações → Aparelhos conectados → Conectar aparelho</b>.</li><li>Toque em <b>“Conectar com número de telefone”</b> (embaixo da câmera).</li><li>Digite o código acima. Ele vale por poucos minutos; se expirar, gere outro.</li></ol>`;
          st("Aguardando você digitar o código no WhatsApp…");
          loop();
        } catch (x) { toast(x.message, true); }
      }, "Gerando…");
    }
  };
  $$("#wa-mode button", d).forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); if (mode === "qr") loop(); });
  // No computador, começa pelo QR; no celular, pelo código
  mode = matchMedia("(max-width: 820px), (pointer: coarse)").matches ? "code" : "qr";
  draw(); if (mode === "qr") loop();
}
function waDialog(title, link, error) {
  const d = document.createElement("dialog");
  d.innerHTML = `<div class="dlg"><h2>${esc(title)}</h2><p class="muted">Avise o cliente pelo WhatsApp: a mensagem já vai escrita, é só tocar em enviar.</p>${error && !/não configurado|desligado/.test(error) ? `<p class="note warn">O envio automático falhou: ${esc(error)}</p>` : ""}
    <div class="actions"><button class="btn" data-x>Fechar</button><a class="btn ok" href="${esc(link)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a></div></div>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  d.querySelector("[data-x]").onclick = () => d.close();
  d.querySelector("a").addEventListener("click", () => setTimeout(() => d.close(), 300));
}
/* ---------- Datas fechadas (agenda cheia, evento, feriado) ---------- */
const brDate = iso => { const [y, m, d] = iso.split("-"); return `${WD[new Date(iso + "T12:00:00Z").getUTCDay()]} ${d}/${m}${y !== String(new Date().getFullYear()) ? "/" + y : ""}`; };
function slotsOf(day) { // mesma conta do servidor (settings.js → slotsFor)
  const c = S.reservas, toMin = t => +t.slice(0, 2) * 60 + +t.slice(3), out = new Set();
  for (const sh of c.schedule.find(d => d.day === day)?.shifts || [])
    for (let m = toMin(sh.start), e = toMin(sh.end) <= toMin(sh.start) ? 23 * 60 + 59 : toMin(sh.end); m <= e; m += c.step) out.add(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return [...out].sort();
}
function closedCard() {
  const list = S.reservas.closed || [];
  return `<section class="card panel-sec" style="margin-bottom:12px" id="closed-card"><div class="sec-title"><div><h3>Datas fechadas</h3><p class="hint">Agenda cheia, evento ou feriado: feche a data (ou só alguns horários) e ninguém consegue pedir reserva nela.</p></div>
    <button class="btn sm primary" id="closed-add">${ICONS.plus} Fechar uma data</button></div>
    ${list.length ? `<div class="closed-list">${list.map(c => `<div class="closed-row"><b>${esc(brDate(c.date))}</b><span class="pill ${c.times.length ? "warn" : "nodot"}">${c.times.length ? `${c.times.length} horário(s): ${esc(c.times.join(", "))}` : "Dia inteiro"}</span>${c.note ? `<span class="hint">“${esc(c.note)}”</span>` : ""}
      <span style="flex:1"></span><button class="btn sm ghost" data-closed-edit="${c.date}">${ICONS.edit}</button><button class="btn sm" data-closed-open="${c.date}">Reabrir</button></div>`).join("")}</div>`
      : `<p class="hint">Nenhuma data fechada.</p>`}</section>`;
}
async function saveClosed(list, msg) {
  R = await api(`/api/restaurants/${id}/reservas/fechadas`, { method: "PUT", body: { closed: list } });
  const keep = S; S = structuredClone(R.settings); if (dirty) { keep.reservas.closed = S.reservas.closed; S = keep; }
  toast(msg); resAgenda(true);
}
function wireClosed() {
  const add = $("#closed-add"); if (add) add.onclick = () => closedDialog();
  $$("[data-closed-edit]").forEach(b => b.onclick = () => closedDialog(b.dataset.closedEdit));
  $$("[data-closed-open]").forEach(b => b.onclick = () => busy(b, async () => {
    if (!confirm(`Reabrir ${brDate(b.dataset.closedOpen)} para reservas?`)) return;
    try { await saveClosed(S.reservas.closed.filter(c => c.date !== b.dataset.closedOpen), "Data reaberta para reservas."); } catch (x) { toast(x.message, true); }
  }));
}
function closedDialog(date = "") {
  const cur = (S.reservas.closed || []).find(c => c.date === date);
  const t0 = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog"><h2>${cur ? "Data fechada" : "Fechar uma data"}</h2>
    <label class="f">Data<input type="date" name="cdate" required min="${t0}" value="${esc(date || t0)}"></label>
    <div class="seg" id="cl-mode"><button type="button" data-m="all" class="${cur?.times.length ? "" : "on"}">Dia inteiro</button><button type="button" data-m="some" class="${cur?.times.length ? "on" : ""}">Só alguns horários</button></div>
    <div id="cl-times"></div>
    <label class="f">Aviso para o cliente (opcional)<input name="cnote" maxlength="120" value="${esc(cur?.note || "")}" placeholder="Ex.: Agenda cheia nesta data. Fale com a gente no WhatsApp."><span class="hint">Em branco: “A agenda dessa data já está cheia. Escolha outra data.”</span></label>
    <p class="hint" id="cl-res"></p>
    <div class="actions"><button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Fechar data</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  let mode = cur?.times.length ? "some" : "all", sel = new Set(cur?.times || []);
  const f = d.querySelector("form");
  const draw = async () => {
    $$("#cl-mode button", d).forEach(b => b.classList.toggle("on", b.dataset.m === mode));
    const iso = f.elements.cdate.value, box = $("#cl-times", d);
    const sl = iso ? slotsOf(new Date(iso + "T12:00:00Z").getUTCDay()) : [];
    box.innerHTML = mode === "all" ? "" : sl.length ? `<div class="tag-pick" style="margin-top:4px">${sl.map(t => `<label><input type="checkbox" value="${t}" ${sel.has(t) ? "checked" : ""}>${t}</label>`).join("")}</div><span class="hint">Marque os horários que já estão lotados.</span>`
      : `<p class="note warn">Nesse dia da semana a casa não abre para reservas.</p>`;
    $$("#cl-times input", d).forEach(c => c.onchange = () => { c.checked ? sel.add(c.value) : sel.delete(c.value); });
    const res = $("#cl-res", d); res.textContent = "";
    if (iso) try { const r = await api(`/api/restaurants/${id}/reservations?from=${iso}&to=${iso}`); const n = r.rows.filter(x => ["pending", "confirmed"].includes(x.status)); res.textContent = n.length ? `Já existem ${n.length} reserva(s) nessa data (${n.reduce((a, x) => a + x.people, 0)} pessoas). Elas continuam valendo; fechar só impede pedidos novos.` : ""; } catch { /* sem aviso */ }
  };
  $$("#cl-mode button", d).forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
  f.elements.cdate.onchange = () => { sel = new Set(); draw(); };
  draw();
  f.onsubmit = async e => {
    if (e.submitter?.value !== "ok") return;
    e.preventDefault();
    const iso = f.elements.cdate.value;
    if (!iso) return toast("Escolha a data.", true);
    const times = mode === "some" ? [...sel] : [];
    if (mode === "some" && !times.length) return toast("Marque pelo menos um horário, ou escolha Dia inteiro.", true);
    const list = (S.reservas.closed || []).filter(c => c.date !== iso && c.date !== date).concat({ date: iso, times, note: f.elements.cnote.value.trim() });
    try { await saveClosed(list, times.length ? "Horários fechados para reserva." : `${brDate(iso)} fechado para reservas.`); d.close(); } catch (x) { toast(x.message, true); }
  };
}
function resNewDialog() {
  const d = document.createElement("dialog");
  const t0 = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  d.innerHTML = `<form method="dialog"><h2>Nova reserva</h2><p class="hint">Para reservas feitas por telefone ou no balcão. Já entra confirmada e sem mensagem automática.</p>
    <div class="grid2"><label class="f">Nome<input name="rname" required maxlength="80"></label><label class="f">WhatsApp<input name="phone" required placeholder="(00) 00000-0000"></label></div>
    <div class="grid3"><label class="f">Data<input type="date" name="date" required value="${t0}" min="${t0}"></label><label class="f">Horário<input type="time" name="time" required value="20:00"></label><label class="f">Pessoas<input type="number" name="people" min="1" max="${S.reservas.max_people}" value="2" required></label></div>
    <label class="f">Observações<input name="notes" maxlength="400"></label>
    <div class="actions"><button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Salvar</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  d.querySelector("form").onsubmit = async e => {
    if (e.submitter?.value !== "ok") return;
    e.preventDefault();
    const f = e.target.elements;
    try { await api(`/api/restaurants/${id}/reservations`, { method: "POST", body: { name: f.rname.value, phone: f.phone.value, date: f.date.value, time: f.time.value, people: +f.people.value, notes: f.notes.value } }); d.close(); toast("Reserva lançada."); resAgenda(); }
    catch (x) { toast(x.message, true); }
  };
}
function resConfig() {
  const c = S.reservas;
  $("#res-body").innerHTML = `<div class="split"><div class="cols">
    <section class="card panel-sec"><h2>Reservas</h2>${sw("Reservas ligadas", "modules.reservas", "Cria a página <code>/reservas</code> e o botão “Reservar mesa” na página de links. No site, use o destino “Reservar mesa” nos botões.")}</section>
    <section class="card panel-sec"><h2>Quando aceitar</h2>
      <div class="f"><span>Horários por dia da semana</span><span class="hint">Do primeiro ao último horário em que a mesa pode ser marcada. Use o 2º turno para almoço e jantar. Dia sem turno = fechado para reservas.</span>
        <div id="sched-sum"></div><div class="sched" id="res-sched"></div></div>
      <div class="grid3"><label class="f">Intervalo entre horários<select data-k="reservas.step"><option value="15">15 min</option><option value="30">30 min</option><option value="60">1 hora</option></select></label></div>
      <div class="grid3">${field("Antecedência mínima (horas)", "reservas.min_hours", { type: "number" })}${field("Até quantos dias à frente", "reservas.max_days", { type: "number" })}${field("Máximo de pessoas", "reservas.max_people", { type: "number" })}</div>
    </section>
    <section class="card panel-sec"><h2>Página</h2>${field("Título", "reservas.title", { max: 80 })}${field("Texto", "reservas.text", { textarea: true, max: 300 })}
      ${field("Regras (opcional)", "reservas.rules", { textarea: true, max: 600, ph: "Ex.: Tolerância de 15 minutos. Mesas para mais de 10 pessoas: fale no WhatsApp." })}</section>
    <section class="card panel-sec"><h2>Avisos no WhatsApp</h2>
      ${field("WhatsApp do gerente (recebe cada pedido novo)", "reservas.alert_phones", { max: 200, ph: "(11) 99999-9999, (11) 98888-8888", hint: "Pode colocar mais de um, separados por vírgula." })}
      ${sw("Se o WhatsApp do restaurante estiver desconectado, enviar pelo número da Sua Agência", "reservas.wa_fallback")}
      ${sw("Mandar mensagens automáticas para o cliente", "reservas.send_whatsapp", "Pedido recebido, confirmação e recusa. Precisa da Evolution configurada no servidor; sem ela, o painel abre o WhatsApp com a mensagem pronta.")}
      <p class="hint">Variáveis: ${["nome", "data", "hora", "pessoas", "restaurante", "codigo", "motivo", "observacoes"].map(v => `<code>{${v}}</code>`).join(" ")}</p>
      ${field("Pedido recebido", "reservas.msg_received", { textarea: true, max: 600 })}${field("Reserva confirmada", "reservas.msg_confirmed", { textarea: true, max: 600 })}${field("Reserva recusada", "reservas.msg_declined", { textarea: true, max: 600 })}
    </section></div>${previewCol("reservas")}</div>`;
  bind($("#res-body"));
  $$("[data-k^='reservas.'][type=number], [data-k='reservas.step']").forEach(el => el.addEventListener("bound", () => setPath(S, el.dataset.k, Number(el.value))));
  const WDL = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const order = [1, 2, 3, 4, 5, 6, 0]; // segunda primeiro
  const drawSched = () => {
    $("#sched-sum").innerHTML = schedSummary(c.schedule);
    $("#res-sched").innerHTML = order.map(dn => { const d = c.schedule.find(x => x.day === dn); const open = d.shifts.length > 0;
      return `<div class="sched-row ${open ? "on" : "off"}"><label class="switch"><input type="checkbox" data-sopen="${dn}" ${open ? "checked" : ""}><b>${WDL[dn]}</b><span class="pill ${open ? "ok" : "nodot"}">${open ? "Aberto" : "Fechado"}</span></label>
        <div class="shifts">${open ? d.shifts.map((sh, k) => `<span class="shift"><input type="time" value="${sh.start}" data-st="${dn}:${k}:start"> às <input type="time" value="${sh.end}" data-st="${dn}:${k}:end"><small class="mn" title="As reservas vão até 23h30 desse dia" ${sh.end < sh.start ? "" : "hidden"}>passa da meia-noite</small>${d.shifts.length > 1 ? `<button type="button" class="btn icon ghost" data-sdel="${dn}:${k}" title="Tirar turno">${ICONS.trash}</button>` : ""}</span>`).join("")
          + (d.shifts.length < 2 ? `<button type="button" class="btn sm ghost" data-sadd="${dn}">+ 2º turno</button>` : "") : `<span class="hint">—</span>`}</div>
        ${open ? `<button type="button" class="btn sm ghost" data-scopy="${dn}" title="Usar este horário em todos os dias abertos">Copiar p/ todos</button>` : "<span></span>"}</div>`; }).join("");
    $$("[data-sopen]").forEach(el => el.onchange = () => { const d = c.schedule.find(x => x.day === +el.dataset.sopen); d.shifts = el.checked ? [{ start: "18:00", end: "22:00" }] : []; setDirty(true); drawSched(); });
    $$("[data-st]").forEach(el => el.onchange = () => { const [dn, k, f] = el.dataset.st.split(":"); const sh = c.schedule.find(x => x.day === +dn).shifts[+k]; sh[f] = el.value; setDirty(true);
      $("#sched-sum").innerHTML = schedSummary(c.schedule);
      if (sh.start === sh.end) toast("O primeiro e o último horário não podem ser iguais.", true);
      const tag = el.closest(".shift")?.querySelector(".mn"); if (tag) tag.hidden = !(sh.end < sh.start); });
    $$("[data-sadd]").forEach(b => b.onclick = () => { const d = c.schedule.find(x => x.day === +b.dataset.sadd); const last = d.shifts[d.shifts.length - 1]; d.shifts.push(last.end < "18:00" ? { start: "19:00", end: "23:00" } : { start: "12:00", end: "15:00" }); d.shifts.sort((a, b) => a.start.localeCompare(b.start)); setDirty(true); drawSched(); });
    $$("[data-sdel]").forEach(b => b.onclick = () => { const [dn, k] = b.dataset.sdel.split(":").map(Number); c.schedule.find(x => x.day === dn).shifts.splice(k, 1); setDirty(true); drawSched(); });
    $$("[data-scopy]").forEach(b => b.onclick = () => { const src = c.schedule.find(x => x.day === +b.dataset.scopy).shifts; for (const d of c.schedule) if (d.shifts.length) d.shifts = src.map(sh => ({ ...sh })); setDirty(true); drawSched(); toast("Horário copiado para os outros dias abertos."); });
  };
  drawSched();
  wirePreview();
}

/* ---------- Marmita do dia ---------- */
let mmMode = "pedidos", mmDay = "", mmTimer = null;
const WDN = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"], WDO = [1, 2, 3, 4, 5, 6, 0];
const todayBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
function mmMenuFor(m, iso) {
  if (m.today?.date === iso && m.today.items?.length) return { items: m.today.items, special: true };
  const wd = new Date(iso + "T12:00:00Z").getUTCDay();
  const x = m.menus.find(k => k.days.includes(wd) && k.items.length);
  return x ? { items: x.items, name: x.name, special: false } : null;
}
async function saveMarmita() {
  R = await api(`/api/restaurants/${id}/marmita`, { method: "PUT", body: { marmita: S.marmita, ...(staff ? { on: !!S.modules.marmita } : {}) } });
  S = structuredClone(R.settings); head(); setDirty(false); reloadPreview();
}
VIEWS.marmita = async () => {
  clearInterval(mmTimer);
  $("#view").innerHTML = `<div class="cols"><div class="row wrap" style="justify-content:space-between">
    <div class="seg" id="mm-mode"><button data-m="pedidos" class="${mmMode === "pedidos" ? "on" : ""}">Pedidos</button><button data-m="config" class="${mmMode === "config" ? "on" : ""}">Cardápios e preços</button></div>
    <div class="row">${S.modules.marmita ? `<a class="btn sm ghost" href="${esc(R.published ? R.url : R.preview)}/marmita" target="_blank">${ICONS.ext} Página da marmita</a><button class="btn sm ghost" id="mm-copy">${ICONS.copy} Copiar link</button>` : ""}</div></div><div id="mm-body"></div></div>`;
  $$("#mm-mode button").forEach(b => b.onclick = () => { if (dirty && mmMode === "config" && b.dataset.m !== "config" && !confirm("Há alterações não salvas. Sair mesmo assim?")) return; if (mmMode === "config" && b.dataset.m !== "config") { S = structuredClone(R.settings); setDirty(false); } mmMode = b.dataset.m; VIEWS.marmita(); });
  const cp = $("#mm-copy"); if (cp) cp.onclick = () => { navigator.clipboard.writeText(utmLink(`${R.url}/marmita`, "marmita_do_dia", "wa", "")); toast("Link copiado. Mande para os clientes no WhatsApp."); };
  if (!S.modules.marmita) $("#mm-body").insertAdjacentHTML("beforebegin", `<p class="note warn">A marmita do dia está desligada.${staff ? " Ligue em “Cardápios e preços”." : " Peça para a agência ligar."}</p>`);
  if (mmMode === "config") return mmConfig();
  await mmOrders();
  mmTimer = setInterval(() => { if (tab === "marmita" && mmMode === "pedidos" && !document.querySelector("dialog[open]")) mmOrders(true); }, 60000);
};
const MMS = { novo: ["Novo", "warn"], feito: ["Feito", "ok"], cancelado: ["Cancelado", ""] };
async function mmOrders(silent) {
  const box = $("#mm-body"); if (!box) return;
  let d;
  try { d = await api(`/api/restaurants/${id}/marmita/orders${mmDay ? "?day=" + mmDay : ""}`); } catch (x) { if (!silent) toast(x.message, true); return; }
  const live = d.rows.filter(x => x.status !== "cancelado");
  const qty = live.reduce((a, x) => a + x.qty, 0);
  const total = live.reduce((a, x) => a + (x.total || 0), 0);
  // Produção: quantas marmitas levam cada item (contando a quantidade de cada marmita)
  const prod = {}, extras = {}, sizes = {};
  for (const o of live) for (const x of o.items) {
    for (const t of x.items) prod[t] = (prod[t] || 0) + x.qty;
    for (const e of x.extras) extras[e.name] = (extras[e.name] || 0) + x.qty;
    if (x.size) sizes[x.size] = (sizes[x.size] || 0) + x.qty;
  }
  const chips = list => Object.entries(list).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="pill nodot" style="height:auto;padding:5px 10px;font-size:13px"><b>${n}</b>&nbsp;${esc(k)}</span>`).join(" ");
  const st = d.state, menu = st.menu;
  const dayOpts = [...new Set([d.today, ...d.days.map(x => x.day)])];
  box.innerHTML = `<section class="card panel-sec" style="margin-bottom:12px"><div class="sec-title"><h3>${d.day === d.today ? "Cardápio de hoje" : "Cardápio do dia " + d.day.split("-").reverse().join("/")}</h3><button class="btn sm ghost" id="mm-edit">Alterar</button></div>
      ${menu ? `<p>${menu.items.map(esc).join(" · ")}</p>${menu.special ? `<p class="hint">Cardápio trocado só para este dia.</p>` : menu.name ? `<p class="hint">Cardápio da semana: ${esc(menu.name)}</p>` : ""}${d.day === d.today && !st.open ? `<p class="note warn" style="margin-top:8px">Pedidos encerrados por hoje (até ${esc(S.marmita.order_until)}).</p>` : ""}`
        : `<p class="note warn">Sem cardápio para este dia: a página mostra “Hoje não tem marmita”.</p>`}</section>
    <div class="row wrap" style="justify-content:space-between;margin-bottom:12px">
      <label class="row" style="gap:8px"><span class="hint">Dia</span><select id="mm-day">${dayOpts.map(x => `<option value="${x}" ${x === d.day ? "selected" : ""}>${x === d.today ? "Hoje" : x.split("-").reverse().join("/")}${(n => n ? ` (${n} marmitas)` : "")(d.days.find(y => y.day === x)?.qty)}</option>`).join("")}</select></label>
      <span class="hint">${fmt(live.length)} pedido(s) · <b>${fmt(qty)} marmita(s)</b>${total ? ` · ${brl(total)}` : ""}</span></div>
    ${live.length ? `<section class="card panel-sec" style="margin-bottom:12px"><h3>Produção do dia</h3><p class="hint">Quantas marmitas levam cada item.</p>
      <div class="row wrap" style="gap:6px">${chips(prod)}</div>${Object.keys(extras).length ? `<p class="hint" style="margin-top:6px">Adicionais</p><div class="row wrap" style="gap:6px">${chips(extras)}</div>` : ""}${Object.keys(sizes).length ? `<p class="hint" style="margin-top:6px">Tamanhos</p><div class="row wrap" style="gap:6px">${chips(sizes)}</div>` : ""}</section>` : ""}
    ${d.rows.length ? `<section class="card">${d.rows.map(o => `<div class="res-row ${o.status === "cancelado" ? "off" : ""}" style="grid-template-columns:70px minmax(0,1fr) auto auto">
        <b class="tm">${esc(o.created_at.slice(11, 16) ? new Date(o.created_at.replace(" ", "T") + "Z").toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "")}</b>
        <div class="who"><b>${esc(o.name)}</b> <span class="pill nodot">${o.qty} marmita${o.qty > 1 ? "s" : ""}</span>${o.total ? ` <span class="pill nodot">${brl(o.total)}</span>` : ""}
          <small><a href="https://wa.me/${esc(o.phone)}" target="_blank">${esc(fmtPhone(o.phone))}</a> · ${esc(o.code)} · ${o.mode === "entrega" ? "🛵 " + esc(o.address || "") : "🏪 Retirada"}${o.payment ? ` · ${esc(o.payment)}${o.change_for ? ` (troco p/ ${brl(o.change_for)})` : ""}` : ""}</small>
          ${o.items.map(x => `<small>• ${x.qty}x ${x.size ? esc(x.size) + ": " : ""}${esc(x.items.join(", "))}${x.extras.length ? ` <b>+ ${esc(x.extras.map(e => e.name).join(", "))}</b>` : ""}${x.notes ? ` <i>(${esc(x.notes)})</i>` : ""}</small>`).join("")}</div>
        <span class="pill ${MMS[o.status][1]}">${MMS[o.status][0]}</span>
        <div class="row" style="gap:4px">${o.status === "novo" ? `<button class="btn sm ok" data-ms="${o.id}:feito">Feito</button><button class="btn sm ghost danger" data-ms="${o.id}:cancelado">Cancelar</button>` : `<button class="btn sm ghost" data-ms="${o.id}:novo">Reabrir</button>`}</div></div>`).join("")}</section>`
      : `<div class="card empty"><h2>Nenhum pedido</h2><p class="muted">Os pedidos feitos pela página aparecem aqui (e chegam também no WhatsApp do restaurante).</p></div>`}`;
  $("#mm-day").onchange = e => { mmDay = e.target.value === d.today ? "" : e.target.value; mmOrders(); };
  $("#mm-edit").onclick = () => { mmMode = "config"; VIEWS.marmita(); };
  $$("[data-ms]").forEach(b => b.onclick = () => busy(b, async () => { const [oid, stt] = b.dataset.ms.split(":"); try { await api(`/api/restaurants/${id}/marmita/orders/${oid}/status`, { method: "POST", body: { status: stt } }); mmOrders(); } catch (x) { toast(x.message, true); } }));
}
function mmConfig() {
  const m = S.marmita, t0 = todayBR();
  const changed = () => { setDirty(true); };
  $("#mm-body").innerHTML = `<div class="split"><div class="cols">
    ${staff ? `<section class="card panel-sec"><h2>Marmita do dia</h2>${sw("Pedidos de marmita ligados", "modules.marmita", "Cria a página <code>/marmita</code> e o botão “Pedir marmita do dia” na página de links. O cliente monta a marmita, informa nome, WhatsApp e endereço, e o pedido abre pronto no WhatsApp do restaurante.")}</section>` : ""}
    <section class="card panel-sec"><div class="sec-title"><h2>Cardápio de hoje</h2></div><div id="mm-today"></div></section>
    <section class="card panel-sec"><div class="sec-title"><div><h2>Cardápios da semana</h2><p class="hint">Um prato por linha. Marque os dias em que cada cardápio vale; ele entra sozinho no dia certo. Dia sem cardápio = “Hoje não tem marmita”.</p></div></div>
      <div id="mm-week"></div><div id="mm-menus" class="stack"></div><div><button class="btn sm" id="mm-add">${ICONS.plus} Novo cardápio</button></div></section>
    <section class="card panel-sec"><h2>Tamanhos e preços</h2><p class="hint">Ex.: P, M, G. Sem tamanho cadastrado, o pedido vai sem preço e o restaurante combina o valor no WhatsApp.</p><div id="mm-sizes" class="stack" style="gap:8px"></div><div><button class="btn sm" id="mm-size-add">${ICONS.plus} Tamanho</button></div></section>
    <section class="card panel-sec"><h2>Adicionais</h2><p class="hint">Itens cobrados à parte (o cliente marca se quiser).</p><div id="mm-extras" class="stack" style="gap:8px"></div><div><button class="btn sm" id="mm-extra-add">${ICONS.plus} Adicional</button></div></section>
    <section class="card panel-sec"><h2>Entrega, pagamento e horário</h2>
      ${sw("Fazemos entrega", "marmita.delivery")}${sw("Cliente pode retirar no local", "marmita.pickup")}
      <div class="grid3"><label class="f">Taxa de entrega (R$)<input type="text" inputmode="decimal" id="mm-fee" placeholder="vazio = não mostrar"></label>
        <label class="f">Pedidos até<input type="time" data-k="marmita.order_until"><span class="hint">Vazio = sem limite.</span></label>
        <label class="f">Máx. de opções por marmita<input type="number" min="0" max="40" id="mm-max"><span class="hint">0 = sem limite.</span></label></div>
      ${field("Aviso da entrega (opcional)", "marmita.delivery_note", { max: 160, ph: "Ex.: Entregamos em Confins e Lagoa Santa." })}
      <label class="f">Formas de pagamento<input type="text" id="mm-pays" placeholder="Pix, Dinheiro, Cartão"><span class="hint">Separadas por vírgula. Vazio = não perguntar.</span></label>
      ${field("WhatsApp que recebe os pedidos", "marmita.whatsapp", { max: 30, ph: S.whatsapp || "(00) 00000-0000", hint: `Vazio = o WhatsApp da aba Dados${S.whatsapp ? ` (${esc(S.whatsapp)})` : ""}.` })}</section>
    <section class="card panel-sec"><h2>Página</h2>${field("Título", "marmita.title", { max: 80 })}${field("Texto", "marmita.text", { textarea: true, max: 300 })}</section>
    <div><button class="btn primary" id="mm-save">Salvar</button></div>
  </div>${previewCol("marmita")}</div>`;
  bind($("#mm-body"));
  const money = v => v == null ? "" : String(v).replace(".", ",");
  const parseMoney = v => { const s = String(v || "").trim(); if (!s) return null; const n = Number(s.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  $("#mm-fee").value = money(m.delivery_fee); $("#mm-fee").oninput = e => { m.delivery_fee = parseMoney(e.target.value); changed(); };
  $("#mm-max").value = m.max_items; $("#mm-max").oninput = e => { m.max_items = Number(e.target.value) || 0; changed(); };
  $("#mm-pays").value = m.payments.join(", "); $("#mm-pays").oninput = e => { m.payments = e.target.value.split(",").map(x => x.trim()).filter(Boolean); changed(); };
  $("#mm-save").onclick = e => busy(e.currentTarget, async () => { try { await saveMarmita(); toast("Salvo."); mmConfig(); } catch (x) { toast(x.message, true); } });

  const drawToday = () => {
    const cur = mmMenuFor(m, t0), wd = WDN[new Date(t0 + "T12:00:00Z").getUTCDay()];
    const editing = m.today.date === t0;
    $("#mm-today").innerHTML = editing
      ? `<p class="hint">Só para hoje (${wd} ${t0.split("-").reverse().slice(0, 2).join("/")}). Amanhã volta o cardápio da semana. Um prato por linha.</p>
         <textarea id="mm-today-txt" rows="10" style="width:100%">${esc(m.today.items.join("\n"))}</textarea>
         <div class="row wrap"><button class="btn sm ghost" id="mm-today-off">Voltar ao cardápio da semana</button></div>`
      : `${cur ? `<p>${cur.items.map(esc).join(" · ")}</p><p class="hint">${wd} · ${cur.name ? "cardápio “" + esc(cur.name) + "”" : ""}</p>` : `<p class="note warn">Hoje (${wd}) não tem cardápio: a página mostra “Hoje não tem marmita”.</p>`}
         <div class="row wrap"><button class="btn sm" id="mm-today-on">✏️ Trocar o cardápio só de hoje</button>${m.menus.length ? `<select id="mm-today-pick"><option value="">Usar hoje um cardápio salvo…</option>${m.menus.map((x, i) => `<option value="${i}">${esc(x.name || "Cardápio " + (i + 1))}</option>`).join("")}</select>` : ""}</div>`;
    const ta = $("#mm-today-txt"); if (ta) ta.oninput = () => { m.today.items = ta.value.split("\n").map(x => x.trim()).filter(Boolean); changed(); };
    const off = $("#mm-today-off"); if (off) off.onclick = () => { m.today = { date: "", items: [] }; changed(); drawToday(); };
    const on = $("#mm-today-on"); if (on) on.onclick = () => { m.today = { date: t0, items: [...(cur?.items || [])] }; changed(); drawToday(); $("#mm-today-txt").focus(); };
    const pick = $("#mm-today-pick"); if (pick) pick.onchange = () => { if (pick.value === "") return; m.today = { date: t0, items: [...m.menus[+pick.value].items] }; changed(); drawToday(); };
  };
  const drawWeek = () => {
    $("#mm-week").innerHTML = `<div class="sdays" style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:12px">${WDO.map(dn => { const x = m.menus.filter(k => k.days.includes(dn));
      return `<span class="sday ${x.length ? "on" : ""}" title="${x.length > 1 ? "Mais de um cardápio neste dia: vale o primeiro da lista" : ""}"><b>${WDN[dn]}</b><small>${x.length ? esc(x[0].name || "sem nome") + (x.length > 1 ? " ⚠️" : "") : "sem marmita"}</small></span>`; }).join("")}</div>`;
  };
  const drawMenus = () => {
    $("#mm-menus").innerHTML = m.menus.map((x, i) => `<div class="card" style="padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:none">
      <div class="row"><input type="text" value="${esc(x.name)}" data-mn="${i}" placeholder="Nome (ex.: Feijoada)" maxlength="60" style="flex:1"><button class="btn icon ghost" data-mdel="${i}" title="Apagar cardápio">${ICONS.trash}</button></div>
      <div class="row wrap" style="gap:6px">${WDO.map(dn => `<label class="pill ${x.days.includes(dn) ? "ok" : "nodot"}" style="cursor:pointer;height:30px;padding:0 12px"><input type="checkbox" data-md="${i}:${dn}" ${x.days.includes(dn) ? "checked" : ""} style="display:none">${WDN[dn]}</label>`).join("")}</div>
      <textarea data-mi="${i}" rows="${Math.max(6, x.items.length + 1)}" placeholder="Arroz&#10;Feijão&#10;Frango assado…">${esc(x.items.join("\n"))}</textarea></div>`).join("") || `<p class="hint">Nenhum cardápio ainda.</p>`;
    $$("[data-mn]").forEach(el => el.oninput = () => { m.menus[+el.dataset.mn].name = el.value; changed(); drawWeek(); });
    $$("[data-mi]").forEach(el => el.oninput = () => { m.menus[+el.dataset.mi].items = el.value.split("\n").map(x => x.trim()).filter(Boolean); changed(); });
    $$("[data-md]").forEach(el => el.onchange = () => { const [i, dn] = el.dataset.md.split(":").map(Number); const ds = m.menus[i].days; el.checked ? ds.push(dn) : ds.splice(ds.indexOf(dn), 1); changed(); drawMenus(); drawWeek(); });
    $$("[data-mdel]").forEach(b => b.onclick = () => { if (!confirm("Apagar este cardápio?")) return; m.menus.splice(+b.dataset.mdel, 1); changed(); drawMenus(); drawWeek(); drawToday(); });
  };
  const listEditor = (box, list, key, ph) => {
    const draw = () => {
      $(box).innerHTML = list.map((x, i) => `<div class="row"><input type="text" value="${esc(x[key])}" data-lk="${i}" placeholder="${ph}" maxlength="60" style="flex:1"><input type="text" inputmode="decimal" value="${money(x.price)}" data-lp="${i}" placeholder="R$" style="width:110px"><button class="btn icon ghost" data-ldel="${i}">${ICONS.trash}</button></div>`).join("") || `<p class="hint">Nenhum.</p>`;
      $$("[data-lk]", $(box)).forEach(el => el.oninput = () => { list[+el.dataset.lk][key] = el.value; changed(); });
      $$("[data-lp]", $(box)).forEach(el => el.oninput = () => { list[+el.dataset.lp].price = parseMoney(el.value); changed(); });
      $$("[data-ldel]", $(box)).forEach(b => b.onclick = () => { list.splice(+b.dataset.ldel, 1); changed(); draw(); });
    };
    draw(); return draw;
  };
  const drawSizes = listEditor("#mm-sizes", m.sizes, "label", "Ex.: Grande");
  const drawExtras = listEditor("#mm-extras", m.extras, "name", "Ex.: Ovo frito");
  $("#mm-size-add").onclick = () => { m.sizes.push({ label: "", price: null }); changed(); drawSizes(); };
  $("#mm-extra-add").onclick = () => { m.extras.push({ name: "", price: null }); changed(); drawExtras(); };
  $("#mm-add").onclick = () => { m.menus.push({ id: rid8(), name: "", days: [], items: [] }); changed(); drawMenus(); drawWeek(); $$("[data-mn]").pop()?.focus(); };
  drawToday(); drawWeek(); drawMenus();
  wirePreview();
}


/* ---------- Avaliações (NPS) ---------- */
const FBQ = [["comida", "Comida"], ["atendimento", "Atendimento"], ["ambiente", "Ambiente"], ["tempo", "Tempo de espera"], ["limpeza", "Limpeza"], ["preco", "Preço"], ["bebidas", "Bebidas"]];
let fbMode = "painel", fbF = { days: 30, type: "", status: "" };
const npsCls = n => n <= 6 ? "bad" : n <= 8 ? "mid" : "good";
VIEWS.avaliacoes = async () => {
  $("#view").innerHTML = `<div class="cols"><div class="row wrap" style="justify-content:space-between">
    <div class="seg" id="fb-mode"><button data-m="painel" class="${fbMode === "painel" ? "on" : ""}">Respostas</button>${staff ? `<button data-m="config" class="${fbMode === "config" ? "on" : ""}">Configurar</button>` : ""}</div>
    ${R.published && S.modules.avaliacao ? `<a class="btn sm ghost" href="${esc(R.url)}/avaliar" target="_blank">${ICONS.ext} Página de avaliação</a>` : ""}</div><div id="fb-body"></div></div>`;
  $$("#fb-mode button").forEach(b => b.onclick = () => { if (fbMode === "config" && b.dataset.m !== "config") { if (dirty && !confirm("Há alterações não salvas. Sair mesmo assim?")) return; S = structuredClone(R.settings); setDirty(false); } fbMode = b.dataset.m; VIEWS.avaliacoes(); });
  if (fbMode === "config") return fbConfig();
  if (!S.modules.avaliacao) $("#fb-body").insertAdjacentHTML("beforebegin", `<p class="note warn">Avaliação interna desligada.${staff ? " Ligue em “Configurar”." : ""}</p>`);
  fbList();
};
async function fbList() {
  const q = new URLSearchParams(Object.entries(fbF).filter(([, v]) => v)).toString();
  let d; try { d = await api(`/api/restaurants/${id}/feedback?${q}`); } catch (x) { return toast(x.message, true); }
  const st = d.stats;
  const npsColor = st.nps === null ? "" : st.nps >= 50 ? "#12b76a" : st.nps >= 0 ? "#f79009" : "#d92d20";
  const pct = n => st.total ? Math.round(n / st.total * 100) : 0;
  $("#fb-body").innerHTML = `
    <div class="kpis"><div class="card kpi"><span class="muted small">NPS (${fbF.days} dias)</span><div class="v" style="color:${npsColor}">${st.nps ?? "—"}</div><span class="d flat">de −100 a 100</span></div>
      <div class="card kpi"><span class="muted small">Respostas</span><div class="v">${fmt(st.total)}</div><span class="d flat">${pct(st.promoters)}% promotores · ${pct(st.detractors)}% detratores</span></div>
      <div class="card kpi"><span class="muted small">Foram ao Google</span><div class="v">${fmt(st.google)}</div><span class="d flat">clicaram em avaliar no Google</span></div>
      <div class="card kpi"><span class="muted small">Notas baixas sem resposta</span><div class="v" style="color:${d.pending ? "#d92d20" : ""}">${fmt(d.pending)}</div><span class="d flat">nota 0 a 6, ainda “nova”</span></div></div>
    <div class="rep-grid" style="margin-top:0">
      <section class="card panel-sec"><h3>Promotores, neutros e detratores</h3>
        <div class="npsbar">${st.total ? `<i style="width:${pct(st.detractors)}%;background:#d92d20"></i><i style="width:${pct(st.passives)}%;background:#f79009"></i><i style="width:${pct(st.promoters)}%;background:#12b76a"></i>` : ""}</div>
        <div class="legend"><span><i style="background:#d92d20"></i>0–6: ${st.detractors}</span><span><i style="background:#f79009"></i>7–8: ${st.passives}</span><span><i style="background:#12b76a"></i>9–10: ${st.promoters}</span></div>
        ${d.weeks.length > 1 ? `<p class="hint">NPS por semana: ${d.weeks.map(w => `<b>${w.nps}</b> <span class="muted">(${w.d.split("-").reverse().slice(0, 2).join("/")})</span>`).join(" · ")}</p>` : ""}</section>
      <section class="card panel-sec"><h3>Nota média por tema (1 a 5)</h3>${Object.keys(st.avg).length ? `<div class="bars">${Object.values(st.avg).map(a => `<div class="bar-row"><span class="lab">${esc(a.label)}</span><span class="num">${a.avg.toFixed(1)}</span><div class="track"><div class="fill" style="width:${a.avg / 5 * 100}%;background:${a.avg >= 4.3 ? "#12b76a" : a.avg >= 3.5 ? "#f79009" : "#d92d20"}"></div></div></div>`).join("")}</div>` : `<p class="hint">Sem dados no período.</p>`}</section>
    </div>
    <section class="card" style="margin-top:16px"><div class="panel-sec" style="padding-bottom:10px"><div class="ct-tools">
      <div class="seg" id="fb-days">${[7, 30, 90, 365].map(n => `<button data-v="${n}" class="${fbF.days === n ? "on" : ""}">${n === 365 ? "1 ano" : n + " dias"}</button>`).join("")}</div>
      <select id="fb-type" style="width:auto"><option value="">Todas as notas</option><option value="detratores">Detratores (0–6)</option><option value="neutros">Neutros (7–8)</option><option value="promotores">Promotores (9–10)</option></select>
      <select id="fb-status" style="width:auto"><option value="">Todas</option><option value="new">Novas</option><option value="seen">Vistas</option><option value="resolved">Resolvidas</option></select></div></div>
      <div id="fb-rows">${d.rows.map(f => `<div class="fb-row">
        <span class="npsb ${npsCls(f.nps)}">${f.nps}</span>
        <div class="fb-main"><div class="row wrap" style="gap:6px">${Object.entries(f.ratings).map(([k, n]) => `<span class="pill nodot ${n <= 2 ? "warn" : ""}">${esc((FBQ.find(q => q[0] === k) || [k, k])[1])} ${"★".repeat(n)}</span>`).join("")}${f.google_clicked ? `<span class="pill ok">foi ao Google</span>` : ""}${S.avaliacao.gift_on ? `<span class="pill nodot" title="Código do brinde que o cliente mostra">🎁 ${esc(f.code)}</span>` : ""}</div>
          ${f.comment ? `<p class="fb-c">“${esc(f.comment)}”</p>` : `<p class="hint">Sem comentário.</p>`}
          <small class="muted">${fmtDate(f.created_at)}${f.source ? ` · ${esc(f.source)}` : ""} · ${f.phone ? `${esc(f.name || "Cliente")} · <a href="https://wa.me/${esc(f.phone)}" target="_blank">${esc(fmtPhone(f.phone))}</a>` : "anônimo"}</small>
          ${f.note ? `<p class="note" style="margin-top:6px">Anotação: ${esc(f.note)}</p>` : ""}</div>
        <div class="fb-act"><select data-fst="${f.id}">${[["new", "Nova"], ["seen", "Vista"], ["resolved", "Resolvida"]].map(([v, l]) => `<option value="${v}" ${f.status === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          <button class="btn sm ghost" data-fnote="${f.id}">${ICONS.edit} Anotar</button></div></div>`).join("") || `<p class="hint" style="padding:18px">Nenhuma avaliação com esses filtros.</p>`}</div></section>`;
  $("#fb-type").value = fbF.type; $("#fb-status").value = fbF.status;
  $$("#fb-days button").forEach(b => b.onclick = () => { fbF.days = +b.dataset.v; fbList(); });
  $("#fb-type").onchange = e => { fbF.type = e.target.value; fbList(); };
  $("#fb-status").onchange = e => { fbF.status = e.target.value; fbList(); };
  $$("[data-fst]").forEach(el => el.onchange = async () => { try { await api(`/api/restaurants/${id}/feedback/${el.dataset.fst}`, { method: "PATCH", body: { status: el.value } }); toast("Atualizado."); } catch (x) { toast(x.message, true); } });
  $$("[data-fnote]").forEach(b => b.onclick = async () => {
    const f = d.rows.find(x => x.id === +b.dataset.fnote);
    const note = prompt("Anotação interna (ex.: liguei para o cliente, ofereci sobremesa na próxima visita):", f.note || "");
    if (note === null) return;
    try { await api(`/api/restaurants/${id}/feedback/${f.id}`, { method: "PATCH", body: { note, status: f.status === "new" ? "seen" : f.status } }); fbList(); } catch (x) { toast(x.message, true); }
  });
}
function fbConfig() {
  const c = S.avaliacao;
  $("#fb-body").innerHTML = `<div class="split"><div class="cols">
    <section class="card panel-sec"><h2>Avaliação interna</h2>${sw("Avaliação ligada", "modules.avaliacao", "Cria a página <code>/avaliar</code>. Na página de links, “Avaliar no Google” vira “Avalie sua experiência”. Imprima o QR em Início → plaquinha.")}
      ${S.google_review_url ? "" : `<p class="note warn">Cadastre o link de avaliação do Google na aba Dados: é ele que aparece para quem dá nota 9 ou 10.</p>`}</section>
    <section class="card panel-sec"><h2>Perguntas</h2><p class="hint">A nota de 0 a 10 é sempre a primeira. Depois, estrelas (1 a 5) para os temas marcados.</p>
      <div class="tag-pick" id="fb-q">${FBQ.map(([k, l]) => `<label><input type="checkbox" value="${k}" ${c.questions.includes(k) ? "checked" : ""}>${l}</label>`).join("")}</div>
      ${sw("Pedir contato (opcional para o cliente)", "avaliacao.ask_contact", "Nome e WhatsApp, para o gerente poder responder. Quem deixa o contato entra na base de clientes.")}</section>
    <section class="card panel-sec"><h2>Textos</h2>${field("Título", "avaliacao.title", { max: 80 })}${field("Texto", "avaliacao.text", { max: 300 })}
      ${field("Agradecimento para nota 9 ou 10 (aparece com o botão grande do Google)", "avaliacao.thanks_promoter", { textarea: true, max: 300 })}
      ${field("Agradecimento para as outras notas", "avaliacao.thanks_other", { textarea: true, max: 300 })}
      <p class="note info">Política do Google: o link de avaliação aparece para todo mundo. Para quem dá 9 ou 10 ele vem em destaque, com o comentário já copiado; para os demais, aparece discreto. Esconder o link de quem não gostou (“review gating”) pode derrubar avaliações do perfil.</p></section>
    <section class="card panel-sec"><h2>🎁 Brinde para quem avaliar</h2>
      ${sw("Oferecer brinde", "avaliacao.gift_on", "Aparece em destaque no topo da avaliação, na página do salão e no convite do cardápio. No fim, o cliente vê o brinde e um código para mostrar ao garçom.")}
      ${field("Destaque (chamada)", "avaliacao.gift_teaser", { max: 80, ph: "Avalie e ganhe uma sobremesa!" })}
      ${field("Texto do brinde (aparece no fim)", "avaliacao.gift_text", { max: 200, ph: "Você ganhou um brigadeiro! Mostre esta tela ao garçom." })}
      ${field("Regras (opcional)", "avaliacao.gift_rules", { max: 200, ph: "Válido hoje, 1 por mesa, no consumo no salão." })}
      <p class="note warn">O brinde vale para a <b>avaliação interna</b>, para <b>qualquer nota</b>. Não ofereça brinde em troca de avaliação no Google: é proibido pelo Google e pode derrubar avaliações do perfil.</p>
    </section>
    <section class="card panel-sec"><h2>Alerta de nota baixa</h2>
      ${field("WhatsApp do gerente", "avaliacao.alert_phones", { max: 200, ph: "(11) 99999-9999", hint: "Mais de um: separe por vírgula." })}
      <label class="f">Avisar quando a nota for até<select data-k="avaliacao.alert_max">${[[-1, "Nunca avisar"], ...[3, 4, 5, 6, 7, 8].map(n => [n, String(n)])].map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label></section>
  </div>${previewCol("avaliar")}</div>`;
  bind($("#fb-body"));
  $("[data-k='avaliacao.alert_max']").addEventListener("bound", e => { S.avaliacao.alert_max = Number(e.target.value); });
  $("#fb-q").onchange = () => { c.questions = $$("#fb-q input:checked").map(i => i.value); setDirty(true); };
  wirePreview();
}

/* ---------- Clientes (base unificada) ---------- */
const SRC = { wifi: "Wi-Fi", reserva: "Reserva", avaliacao: "Avaliação", marmita: "Marmita" };
const ct = { q: "", seg: "", order: "recentes", offset: 0 };
VIEWS.clientes = async () => {
  $("#view").innerHTML = `<div class="cols">
    <div class="kpis" id="ct-kpis"></div>
    <div class="seg-chips" id="ct-seg"></div>
    <section class="card"><div class="panel-sec" style="padding-bottom:10px"><div class="ct-tools">
      <input type="search" id="ct-q" placeholder="Buscar nome ou WhatsApp" value="${esc(ct.q)}">
      <select id="ct-order" style="width:auto"><option value="recentes">Contato mais recente</option><option value="visitas">Mais visitas</option><option value="antigos">Clientes mais antigos</option><option value="nome">Nome (A–Z)</option></select>
      <span style="flex:1"></span><button class="btn sm" id="ct-copy" title="Copia os WhatsApps de quem aceita promoções, dentro do filtro atual">${ICONS.copy} Copiar WhatsApps</button><a class="btn sm" id="ct-csv">${ICONS.download} Planilha</a></div></div>
      <div style="overflow-x:auto"><table class="ct-table"><thead><tr><th>Cliente</th><th>Origem</th><th title="Acessos ao Wi-Fi em dias diferentes">Visitas</th><th>Reservas</th><th>Última nota</th><th>Promoções</th><th>Último contato</th></tr></thead><tbody id="ct-rows"></tbody></table></div>
      <div class="panel-sec row" style="justify-content:space-between"><span class="hint" id="ct-count"></span><div class="row"><button class="btn sm" id="ct-prev">Anteriores</button><button class="btn sm" id="ct-next">Próximos</button></div></div>
    </section>
    <p class="hint">Os dados vêm do Wi-Fi, das marmitas, das reservas e das avaliações, ligados pelo WhatsApp. Só quem marcou “aceito receber promoções” pode receber campanhas.</p></div>`;
  $("#ct-order").value = ct.order;
  const qs = (extra = {}) => new URLSearchParams({ q: ct.q, seg: ct.seg, order: ct.order, offset: ct.offset, limit: 100, ...extra }).toString();
  const load = async () => {
    let r; try { r = await api(`/api/restaurants/${id}/contacts?${qs()}`); } catch (x) { return toast(x.message, true); }
    const s = r.summary;
    $("#ct-kpis").innerHTML = [["Clientes na base", s.total], ["Aceitam promoções", s.marketing || 0], ["Novos (30 dias)", s.new30 || 0], ["Fiéis (3+ visitas)", r.segments.fieis.n]].map(([l, v]) => `<div class="card kpi"><span class="muted small">${l}</span><div class="v">${fmt(v)}</div></div>`).join("");
    const sel = new Set(ct.seg.split(",").filter(Boolean));
    $("#ct-seg").innerHTML = Object.entries(r.segments).map(([k, v]) => `<button class="${sel.has(k) ? "on" : ""}" data-sg="${k}">${esc(v.label)} <b>${fmt(v.n)}</b></button>`).join("") + (sel.size ? `<button class="clear" data-sg="">Limpar filtros</button>` : "");
    $$("#ct-seg button").forEach(b => b.onclick = () => { const k = b.dataset.sg; if (!k) sel.clear(); else sel.has(k) ? sel.delete(k) : sel.add(k); ct.seg = [...sel].join(","); ct.offset = 0; load(); });
    $("#ct-rows").innerHTML = r.rows.map(c => `<tr data-cid="${c.id}" class="clk">
      <td><b>${esc(c.name)}</b><small class="muted" style="display:block">${esc(fmtPhone(c.phone))}${c.notes ? " · 📝" : ""}</small></td>
      <td>${c.sources.map(x => `<span class="pill nodot">${esc(SRC[x] || x)}</span>`).join(" ")}</td>
      <td>${fmt(c.visits)}</td>
      <td>${c.res_n || c.res_noshow ? `${fmt(c.res_n)}${c.res_noshow ? ` <span class="pill warn nodot" title="Não veio">${c.res_noshow} falta</span>` : ""}` : `<span class="muted">—</span>`}</td>
      <td>${c.fb_last != null ? `<span class="npsb sm ${c.fb_last <= 6 ? "bad" : c.fb_last <= 8 ? "mid" : "good"}">${c.fb_last}</span>` : `<span class="muted">—</span>`}</td>
      <td>${c.marketing ? `<span class="pill ok">sim</span>` : `<span class="pill nodot">não</span>`}</td>
      <td class="small">${fmtDate(c.last_seen)}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">Nenhum cliente com esses filtros.</td></tr>`;
    $("#ct-count").textContent = `${fmt(r.total)} cliente(s)${r.total > 100 ? ` · mostrando ${ct.offset + 1}–${Math.min(ct.offset + 100, r.total)}` : ""}`;
    $("#ct-prev").disabled = ct.offset === 0; $("#ct-next").disabled = ct.offset + 100 >= r.total;
    $("#ct-csv").href = `/api/restaurants/${id}/contacts.csv?${qs()}`;
    $$("#ct-rows tr[data-cid]").forEach(tr => tr.onclick = () => contactDialog(+tr.dataset.cid, load));
  };
  let t; $("#ct-q").oninput = e => { clearTimeout(t); t = setTimeout(() => { ct.q = e.target.value; ct.offset = 0; load(); }, 250); };
  $("#ct-order").onchange = e => { ct.order = e.target.value; load(); };
  $("#ct-prev").onclick = () => { ct.offset = Math.max(0, ct.offset - 100); load(); };
  $("#ct-next").onclick = () => { ct.offset += 100; load(); };
  $("#ct-copy").onclick = async e => {
    const segs = [...new Set([...ct.seg.split(",").filter(Boolean), "marketing"])].join(",");
    const r = await api(`/api/restaurants/${id}/contacts?${new URLSearchParams({ q: ct.q, seg: segs, limit: 500 })}`);
    if (!r.rows.length) return toast("Ninguém neste filtro aceitou receber promoções.", true);
    await navigator.clipboard.writeText(r.rows.map(c => "+" + c.phone).join("\n"));
    toast(`${r.rows.length} WhatsApp(s) copiados (só quem aceita promoções)${r.total > 500 ? ", primeiros 500" : ""}.`);
  };
  load();
};
async function contactDialog(cid, reload) {
  let d0; try { d0 = await api(`/api/restaurants/${id}/contacts/${cid}`); } catch (x) { return toast(x.message, true); }
  const c = d0.contact;
  const ev = [
    ...d0.consents.map(x => ({ t: x.created_at, ic: x.source === "revogacao" ? "🚫" : x.source === "wifi" ? "📶" : x.source === "reserva" ? "📅" : x.source === "avaliacao" ? "⭐" : x.source === "marmita" ? "🍱" : "•",
      txt: x.source === "revogacao" ? "Promoções desativadas pela equipe" : `Cadastro via ${SRC[x.source] || x.source}${x.marketing ? " · aceitou promoções" : ""}` })),
    ...d0.reservations.map(x => ({ t: x.created_at, ic: "📅", txt: `Reserva ${x.date.split("-").reverse().join("/")} ${x.time} · ${x.people} pessoa(s) · <b>${RS[x.status][0]}</b>${x.notes ? ` · <i>${esc(x.notes)}</i>` : ""}` })),
    ...d0.feedback.map(x => ({ t: x.created_at, ic: "⭐", txt: `Avaliação: nota <b>${x.nps}</b>${x.comment ? ` · “${esc(x.comment)}”` : ""}` })),
    ...(d0.marmitas || []).map(x => ({ t: x.created_at, ic: "🍱", txt: `Marmita ${x.day.split("-").reverse().join("/")} · ${x.qty}x${x.total ? ` · ${brl(x.total)}` : ""} · ${x.mode === "entrega" ? "entrega" : "retirada"}${x.status === "cancelado" ? " · <b>cancelado</b>" : ""}<br><span class="hint">${esc(x.items.map(i => i.items.join(", ")).join(" | "))}</span>` })),
  ].sort((a, b) => b.t.localeCompare(a.t));
  const d = document.createElement("dialog"); d.className = "wide";
  d.innerHTML = `<form method="dialog"><div class="row" style="justify-content:space-between"><h2>${esc(c.name)}</h2><a class="btn sm ok" href="https://wa.me/${esc(c.phone)}" target="_blank">WhatsApp ${esc(fmtPhone(c.phone))}</a></div>
    <div class="kpis mini"><div><b>${fmt(c.visits)}</b><span>visitas (Wi-Fi)</span></div><div><b>${fmt(c.res_n)}</b><span>reservas</span></div><div><b>${fmt(c.res_seated)}</b><span>veio</span></div><div><b>${fmt(c.res_noshow)}</b><span>não veio</span></div><div><b>${c.fb_last ?? "—"}</b><span>última nota</span></div>${c.mm_n ? `<div><b>${fmt(c.mm_n)}</b><span>marmitas</span></div>` : ""}</div>
    ${c.address ? `<p>📍 <b>Endereço de entrega:</b> ${esc(c.address)}</p>` : ""}
    <p class="hint">Cliente desde ${fmtDate(c.first_seen)} · último contato ${fmtDate(c.last_seen)} · promoções: <b>${c.marketing ? `sim, desde ${fmtDate(c.marketing_at)}` : "não"}</b></p>
    <div class="grid2"><label class="f">Nome<input name="cname" maxlength="80" value="${esc(c.name)}"></label><div></div></div>
    <label class="f">Anotação interna<textarea name="notes" maxlength="600" placeholder="Ex.: prefere mesa na área externa; aniversário em março.">${esc(c.notes || "")}</textarea></label>
    <div class="f"><span>Histórico</span><div class="timeline">${ev.map(e => `<div><span>${e.ic}</span><div>${e.txt}<small>${fmtDate(e.t)}</small></div></div>`).join("") || `<p class="hint">Sem histórico.</p>`}</div></div>
    <div class="actions"><button type="button" class="btn danger" id="c-del" style="margin-right:auto">${ICONS.trash} Excluir (LGPD)</button>
      ${c.marketing ? `<button type="button" class="btn" id="c-optout">Parar promoções</button>` : ""}<button class="btn" value="cancel" formnovalidate>Fechar</button><button class="btn primary" value="ok">Salvar</button></div></form>`;
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
  const patch = body => api(`/api/restaurants/${id}/contacts/${cid}`, { method: "PATCH", body });
  d.querySelector("form").onsubmit = async e => {
    if (e.submitter?.value !== "ok") return;
    e.preventDefault();
    try { await patch({ name: e.target.elements.cname.value, notes: e.target.elements.notes.value }); d.close(); toast("Salvo."); reload(); } catch (x) { toast(x.message, true); }
  };
  const oo = d.querySelector("#c-optout");
  if (oo) oo.onclick = async () => { if (!confirm(`${c.name} deixa de receber promoções. Use quando o cliente pedir para sair.`)) return; try { await patch({ marketing: false }); d.close(); toast("Promoções desativadas."); reload(); } catch (x) { toast(x.message, true); } };
  d.querySelector("#c-del").onclick = async () => {
    if (!confirm(`Excluir ${c.name} da base? Use quando o cliente pedir a exclusão dos dados (LGPD). Reservas e avaliações ficam anônimas.`)) return;
    try { await api(`/api/restaurants/${id}/contacts/${cid}`, { method: "DELETE", body: {} }); d.close(); toast("Cliente excluído."); reload(); } catch (x) { toast(x.message, true); }
  };
}

/* ---------- Relatório ---------- */
let repDays = 30;
const PAGE_NAMES = { hub: "Página de links", menu: "Cardápio", wifi: "Wi-Fi" };
const utmTable = rows => !rows.length ? `<p class="hint">Sem dados no período.</p>` : `<div style="overflow-x:auto"><table class="utm-t"><thead><tr><th>Origem</th><th>Meio</th><th>Campanha</th><th>Visitas</th><th>Pessoas</th><th>Cliques</th><th>Wi-Fi</th><th>Reservas</th><th>Marmitas</th><th>Avaliações</th></tr></thead><tbody>${rows.map(x => `<tr><td>${x.source ? `<b>${esc(x.source)}</b>` : "Sem UTM"}</td><td>${esc(x.medium || "—")}</td><td>${esc(x.campaign || "—")}</td>${["views", "visitors", "clicks", "wifi", "reservas", "marmitas", "avaliacoes"].map(k => `<td class="n">${fmt(x[k] || 0)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
VIEWS.relatorio = async () => {
  const r = await api(`/api/restaurants/${id}/report?days=${repDays}`);
  const delta = (a, b) => { a = a || 0; b = b || 0; if (!b) return a ? `<span class="d up">novo</span>` : `<span class="d flat">—</span>`; const p = Math.round((a - b) / b * 100); return `<span class="d ${p > 0 ? "up" : p < 0 ? "down" : "flat"}">${p > 0 ? "+" : ""}${p}% vs. período anterior</span>`; };
  const T = r.totals, P = r.previous;
  const kpi = (l, a, b) => `<div class="card kpi"><span class="muted small">${l}</span><div class="v">${fmt(a)}</div>${delta(a, b)}</div>`;
  const bars = (rows, lab, max = Math.max(1, ...rows.map(x => x.n))) => rows.length ? `<div class="bars">${rows.map(x => `<div class="bar-row"><span class="lab">${esc(lab(x))}</span><span class="num">${fmt(x.n)}</span><div class="track"><div class="fill" style="width:${x.n / max * 100}%"></div></div></div>`).join("")}</div>` : `<p class="hint">Sem dados no período.</p>`;
  const W = 720, H = 180, maxV = Math.max(1, ...r.series.map(x => x.views)), bw = W / r.series.length;
  const chart = `<svg viewBox="0 0 ${W} ${H + 20}" class="chart" role="img" aria-label="Visitas por dia">${r.series.map((x, i) => `<rect x="${i * bw + 1}" y="${H - x.views / maxV * H}" width="${Math.max(bw - 2, 1)}" height="${x.views / maxV * H}" rx="2" fill="var(--accent)" opacity=".85"><title>${x.day.split("-").reverse().join("/")}: ${x.views} visitas, ${x.wifi} cadastros Wi-Fi</title></rect>${x.wifi ? `<circle cx="${i * bw + bw / 2}" cy="${H - x.views / maxV * H - 6}" r="3" fill="#12b76a"/>` : ""}`).join("")}
    <text x="0" y="${H + 16}" font-size="11" fill="#667085">${r.start.split("-").reverse().join("/")}</text><text x="${W}" y="${H + 16}" font-size="11" fill="#667085" text-anchor="end">${r.end.split("-").reverse().join("/")}</text></svg>`;
  $("#view").innerHTML = `<div class="cols">
    <div class="row" style="justify-content:space-between"><h2>Últimos ${r.days} dias</h2><div class="seg" id="rd">${[7, 30, 90].map(d => `<button data-d="${d}" class="${d === repDays ? "on" : ""}">${d} dias</button>`).join("")}</div></div>
    <div class="kpis">${kpi("Visitas", T.views, P.views)}${kpi("Pessoas (por dia)", T.visitors, P.visitors)}${kpi("Visitas ao cardápio", T.menu_views, P.menu_views)}${kpi("Cadastros no Wi-Fi", r.leads.n, null)}</div>
    <section class="card panel-sec"><div class="sec-title"><h3>Visitas por dia</h3><div class="legend"><span><i style="background:var(--accent)"></i>visitas</span><span><i style="background:#12b76a;border-radius:50%"></i>houve cadastro no Wi-Fi</span></div></div>${chart}</section>
    <section class="card panel-sec"><h3>Origem das visitas (UTM)</h3>${utmTable(r.sources)}
      ${r.referrers.length ? `<details><summary class="hint" style="cursor:pointer">Visitas sem UTM: de qual site vieram</summary>${bars(r.referrers, x => x.ref || "Acesso direto / app sem identificação")}</details>` : ""}</section>
    <div class="rep-grid">
      <section class="card panel-sec"><h3>Cliques nos botões</h3>${bars(r.links, x => x.label || x.target)}</section>
      <section class="card panel-sec"><h3>Itens mais abertos no cardápio</h3>${bars(r.items, x => x.label)}</section>
      <section class="card panel-sec"><h3>Páginas</h3>${bars(r.pages, x => PAGE_NAMES[x.page] || x.page)}</section>
      <section class="card panel-sec"><h3>Aparelhos</h3>${bars(r.devices, x => x.device || "—")}<p class="hint">Cadastros no Wi-Fi que aceitaram promoções: <b>${fmt(r.leads.mk || 0)}</b> de ${fmt(r.leads.n)}.</p></section>
    </div></div>`;
  $$("#rd button").forEach(b => b.onclick = () => { repDays = +b.dataset.d; VIEWS.relatorio(); });
};

VIEWS.marketplaces = () => marketplacesView({ id, staff });

window.addEventListener("hashchange", () => { const t = location.hash.slice(1); if (t !== tab && TABS.find(x => x.id === t)) show(t); });

/* ---------- início ---------- */
try { await load(); show(tab); }
catch (x) { $("#view").innerHTML = `<p class="note warn">${esc(x.message)}</p>`; }
