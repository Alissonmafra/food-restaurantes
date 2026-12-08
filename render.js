// Páginas públicas do restaurante (renderizadas no servidor, sem framework).
import { iconSvg, LINK_MAP, brl, MENU_TAGS, slotsFor, FB_QUESTIONS, hubOrder, hubOff } from "./settings.js";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TAG_LABEL = Object.fromEntries(MENU_TAGS.map(t => [t.id, t.label]));
export const jsonForScript = v => JSON.stringify(v).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, "");

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export const isDark = h => { const [r, g, b] = hexToRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) < 140; };

export function mapsUrl(s) {
  const q = s.maps_query || s.address;
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "";
}
export function mapsEmbed(s) {
  const q = s.maps_query || s.address;
  return q ? `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${encodeURIComponent(q)}!6i16!3m1!1spt-BR!5m1!1spt-BR` : "";
}
export function whatsappUrl(n) {
  let d = String(n || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.length <= 11) d = "55" + d;
  return `https://wa.me/${d}`;
}

/* ---------- Estrutura comum ---------- */
// Logo transparente: sem disco branco (logo clara sumiria nele), proporção livre e sombra para não sumir no fundo
const LOGO_SHADOW = "drop-shadow(0 1px 2px rgba(0,0,0,.6)) drop-shadow(0 0 8px rgba(0,0,0,.35))";
const LOGO_ALPHA_CSS = `.logo-alpha .top .brand img,.logo-alpha .hero img.logo,.logo-alpha .flogo{border-radius:0!important;background:none!important;border:0!important;box-shadow:none!important;object-fit:contain!important;filter:${LOGO_SHADOW}}
.logo-alpha .top .brand img{width:auto!important;max-width:120px;height:44px!important}
.logo-alpha .hero img.logo{width:auto!important;max-width:min(280px,72%);height:auto!important;max-height:140px}
.logo-alpha .flogo{width:auto!important;max-width:170px;height:auto!important;max-height:72px}
.logo-alpha .vt-logo img,.logo-alpha .sl-top img{filter:${LOGO_SHADOW}}`;
/** "Rua X, 47 — Vila Nova, São Paulo/SP" → "Vila Nova, São Paulo". */
export const placeOf = addr => {
  const a = String(addr || "").split(/\s[—–-]\s/).slice(1).join(", ").replace(/\s*[/-]\s*[A-Z]{2}\b.*$/, "").replace(/,?\s*\d{5}-?\d{3}.*$/, "").replace(/,\s*[A-Z]{2}$/, "").trim();
  return a.length > 2 && a.length < 70 ? a : "";
};
export function head(r, s, { title, description, canonical, page }) {
  const t = s.theme;
  const fonts = [...new Set([t.heading_font, t.body_font])].map(f => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&");
  const dark = isDark(t.bg);
  return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ""}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ""}
<meta property="og:title" content="${esc(title)}">${description ? `<meta property="og:description" content="${esc(description)}">` : ""}
<meta property="og:type" content="website">${r.cover ? `<meta property="og:image" content="${esc(r.origin + "/u/" + r.cover)}">` : r.logo ? `<meta property="og:image" content="${esc(r.origin + "/u/" + r.logo)}">` : ""}
<meta name="theme-color" content="${t.header_bg}">
${r.logo ? `<link rel="icon" href="/u/${esc(r.logo)}">` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">
<script>window.__CT=${s.gtm_id && s.track_contact ? 1 : 0};window.dataLayer=window.dataLayer||[];dataLayer.push(${jsonForScript({ food_restaurante: r.slug, food_restaurante_nome: r.name, food_pagina: { hub: "links", menu: "cardapio" }[page] || page || "" })});</script>
${s.gtm_id ? `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${s.gtm_id}');</script>` : ""}
<style>
:root{--bg:${t.bg};--surface:${t.surface};--text:${t.text};--primary:${t.primary};--on-primary:${t.primary_text};--accent:${t.accent};--on-accent:${isDark(t.accent) ? "#ffffff" : "#111111"};--hbg:${t.header_bg};--htext:${t.header_text};
--line:color-mix(in srgb,var(--text) 13%,transparent);--muted:color-mix(in srgb,var(--text) 64%,transparent);--soft:color-mix(in srgb,var(--text) 6%,transparent);
--hf:"${t.heading_font}",system-ui,sans-serif;--bf:"${t.body_font}",system-ui,sans-serif;color-scheme:${dark ? "dark" : "light"}}
${BASE_CSS}
${r.logo_alpha ? LOGO_ALPHA_CSS : ""}
</style></head>
<body data-page="${page}"${r.logo_alpha ? ' class="logo-alpha"' : ""}>${s.gtm_id ? `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${s.gtm_id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>` : ""}`;
}

const BASE_CSS = `
*{box-sizing:border-box}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 var(--bf);-webkit-font-smoothing:antialiased}
a{color:inherit}img{max-width:100%;display:block}
h1,h2,h3{font-family:var(--hf);line-height:1.1;margin:0;font-weight:700}
p{margin:0}button{font:inherit;color:inherit}
.wrap{max-width:1080px;margin:0 auto;padding:0 16px}
.top{position:sticky;top:0;z-index:30;background:var(--hbg);color:var(--htext);border-bottom:1px solid color-mix(in srgb,var(--htext) 12%,transparent)}
.top .wrap{display:flex;align-items:center;gap:12px;height:60px}
.top .brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-family:var(--hf);font-size:20px;font-weight:700;min-width:0}
.top .brand img{width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none;background:#fff}
.top .brand span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.top .sp{flex:1}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;border-radius:999px;border:1px solid transparent;font-weight:600;font-size:15px;text-decoration:none;cursor:pointer;transition:transform .15s,filter .15s;text-align:center;line-height:1.2}
.btn:hover{filter:brightness(1.06)}.btn:active{transform:scale(.98)}
.btn.pri{background:var(--primary);color:var(--on-primary)}
.btn.acc{background:var(--accent);color:var(--on-accent)}
.btn.out{border-color:var(--line);background:var(--surface);color:var(--text)}
.btn.sm{min-height:38px;padding:0 14px;font-size:14px}
.btn.block{width:100%}
.btn svg{flex:none}
.card{background:var(--surface);border:1px solid var(--line);border-radius:18px}
.muted{color:var(--muted)}
.foot{padding:36px 0 48px;border-top:1px solid var(--line);margin-top:40px;font-size:14px;color:var(--muted)}
.foot .wrap{display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center}
.foot a{color:var(--muted)}
.foot .credit{font-size:12px;opacity:.75}
dialog{border:0;padding:0;border-radius:22px;width:min(460px,calc(100vw - 24px));max-height:calc(100dvh - 24px);background:var(--surface);color:var(--text);box-shadow:0 30px 60px rgba(0,0,0,.35)}
dialog::backdrop{background:rgba(0,0,0,.55)}
.dlg{padding:24px;display:flex;flex-direction:column;gap:14px}
.x{position:absolute;top:10px;right:10px;width:38px;height:38px;border-radius:50%;border:0;background:var(--soft);cursor:pointer;display:grid;place-items:center;color:var(--text)}
.field{display:flex;flex-direction:column;gap:6px;font-weight:600;font-size:14px}
.field input{height:48px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:0 14px;font:16px var(--bf)}
.field input:focus{outline:2px solid var(--primary);outline-offset:1px}
.check{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;line-height:1.45;color:var(--muted);cursor:pointer}
.check input{width:20px;height:20px;margin:1px 0 0;accent-color:var(--primary);flex:none}
.check a{color:var(--text)}
.err{color:#d92d20;font-size:14px;font-weight:600}
.ico-circle{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);margin:0 auto}
.cred{display:grid;gap:10px}
.cred div{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.cred small{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:700}
.cred b{font-family:ui-monospace,Menlo,monospace;font-size:17px;word-break:break-all;display:flex;align-items:center;justify-content:space-between;gap:8px}
.cred button{border:0;background:var(--soft);border-radius:10px;height:34px;padding:0 10px;cursor:pointer;font-size:13px;font-family:var(--bf);font-weight:600;flex:none}
.center{text-align:center}
.hrs{display:flex;flex-direction:column}
.hr{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding:10px 0;border-bottom:1px solid var(--line)}
.hr:last-of-type{border-bottom:0}
.hd{font-weight:700;flex:none;max-width:48%}
.ht{display:flex;flex-direction:column;align-items:flex-end;text-align:right;color:var(--muted)}
.hn{margin-top:8px;font-size:13.5px;color:var(--muted)}
`;

/** Tabela de horários: dias à esquerda, horário à direita; partes separadas por ";" viram linhas. */
export function hoursTable(s) {
  if (!s.hours.length) return "";
  return `<div class="hrs">${s.hours.map(h => `<div class="hr"><span class="hd">${esc(h.days)}</span><span class="ht">${String(h.time || "").split(/\s*;\s*/).filter(Boolean).map(t => `<span>${esc(t.charAt(0).toUpperCase() + t.slice(1))}</span>`).join("")}</span></div>`).join("")}${s.hours_note ? `<p class="hn">${esc(s.hours_note)}</p>` : ""}</div>`;
}
function header(r, s, base, right = "") {
  return `<header class="top"><div class="wrap">
<a class="brand" href="${base || "/"}">${r.logo ? `<img src="/u/${esc(r.logo)}" alt="" width="40" height="40">` : ""}<span>${esc(r.name)}</span></a>
<div class="sp"></div>${right}</div></header>`;
}
function footer(r, s, base) {
  return `<footer class="foot"><div class="wrap">
<b style="color:var(--text)">${esc(r.name)}</b>
${s.address ? `<span>${esc(s.address)}</span>` : ""}
<a href="${base}/privacidade">Política de privacidade</a>
<span class="credit">Feito por <a href="https://example.com" target="_blank" rel="noopener">Sua Agência</a></span>
</div></footer>`;
}

export function trackScript(r, page) {
  return `<script>
(function(){var R=${r.id},P=${jsonForScript(page)};
function send(o){o.r=R;o.p=P;try{var b=JSON.stringify(o);navigator.sendBeacon?navigator.sendBeacon("/e",new Blob([b],{type:"text/plain"})):fetch("/e",{method:"POST",body:b,keepalive:true})}catch(e){}}
/* UTM: a origem da visita vale para toda a navegação (guardada por aba) e vai nos eventos e nos links que saem */
var KEY="food_utm_"+R,q=new URLSearchParams(location.search),U=null,UK=["source","medium","campaign","content","term"];
if(q.get("utm_source")){U={};UK.forEach(function(k){var v=q.get("utm_"+k);if(v)U[k]=v.slice(0,80)});try{sessionStorage.setItem(KEY,JSON.stringify(U))}catch(e){}}
else{try{U=JSON.parse(sessionStorage.getItem(KEY)||"null")}catch(e){}}
function ev(o){if(U){o.us=U.source||"";o.um=U.medium||"";o.uc=U.campaign||"";o.ut=U.content||""}send(o)}
ev({k:"v",rf:document.referrer});
var PG={menu:"cardapio",hub:"links"}[P]||P,RF=U?null:(function(){var h="";try{h=new URL(document.referrer).hostname}catch(e){}
return /(^|\\.)instagram\\.com$/.test(h)?["instagram","social"]:/(^|\\.)facebook\\.com$/.test(h)?["facebook","social"]:/(^|\\.)tiktok\\.com$/.test(h)?["tiktok","social"]:/(^|\\.)google\\.[a-z.]+$/.test(h)?["google","organic"]:/(^|\\.)bing\\.com$/.test(h)?["bing","organic"]:null})();
if(RF){try{var sr=sessionStorage.getItem(KEY+"_r");if(!sr)sessionStorage.setItem(KEY+"_r",JSON.stringify(RF))}catch(e){}}
else if(!U){try{RF=JSON.parse(sessionStorage.getItem(KEY+"_r")||"null")}catch(e){}}
function slug(x){return String(x||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"").slice(0,60)}
/* WhatsApp, Google Maps e avaliação do Google não leem UTM (e parâmetros a mais podem quebrar o link) */
var SKIP=/(^|\\.)(wa\\.me|whatsapp\\.com|google\\.com(\\.br)?|goo\\.gl|g\\.page|g\\.co)$/;
function utm(a){if(!a||a.__u||!/^https?:$/.test(a.protocol)||a.host===location.host||SKIP.test(a.hostname))return;a.__u=1;
var h=a.getAttribute("href"),i=h.indexOf("#"),f=i<0?"":h.slice(i),b=i<0?h:h.slice(0,i),c=a.getAttribute("data-l")||a.textContent.trim();
var v=U?{source:U.source,medium:U.medium||PG,campaign:U.campaign||${jsonForScript(r.slug)},content:U.content||slug(c),term:U.term}:{source:RF?RF[0]:"food_agenciaads",medium:RF?RF[1]:PG,campaign:${jsonForScript(r.slug)},content:slug(c)};
UK.forEach(function(k){if(v[k]&&!new RegExp("[?&]utm_"+k+"=","i").test(b))b+=(b.indexOf("?")<0?"?":/[?&]$/.test(b)?"":"&")+"utm_"+k+"="+encodeURIComponent(v[k])});
a.setAttribute("href",b+f)}
function utmAll(){document.querySelectorAll("a[href^=http]").forEach(utm)}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",utmAll):utmAll();
["pointerdown","click"].forEach(function(n){document.addEventListener(n,function(e){utm(e.target.closest&&e.target.closest("a[href]"))},true)});
window.dataLayer=window.dataLayer||[];
document.addEventListener("click",function(e){var a=e.target.closest("[data-t]");if(!a)return;var t=a.getAttribute("data-t"),l=a.getAttribute("data-l")||a.textContent.trim().slice(0,60);
ev({k:"c",t:t,l:l});dataLayer.push({event:"food_click",click_target:t,click_label:l,click_url:a.href||""});});
window.__track=ev;
/* Contato criptografado (SHA-256) para a Correspondência Avançada da Meta e as Conversões Otimizadas do Google Ads.
   Só sai com GTM configurado e depois do aceite; nome e WhatsApp nunca vão em texto. */
window.__ud=function(nome,fone){try{if(!window.__CT||!window.crypto||!crypto.subtle)return Promise.resolve({});
var d=String(fone||"").replace(/\\D/g,"");if(d.length<10)return Promise.resolve({});if(d.length<=11)d="55"+d;
var p=String(nome||"").trim().toLowerCase().split(/\\s+/).filter(Boolean),fn=p[0]||"",ln=p.length>1?p[p.length-1]:"";
var h=function(s){return s?crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)).then(function(b){return Array.prototype.map.call(new Uint8Array(b),function(x){return(x<16?"0":"")+x.toString(16)}).join("")}):Promise.resolve(undefined)};
return Promise.all([h("+"+d),h(d),h(fn),h(ln),h("br")]).then(function(r){return{user_data:{sha256_phone_number:r[0],address:{sha256_first_name:r[2],sha256_last_name:r[3],country:"BR"}},meta_user_data:{ph:r[1],fn:r[2],ln:r[3],country:r[4]}}}).catch(function(){return{}})}catch(e){return Promise.resolve({})}};
window.__push=function(o,nome,fone){window.dataLayer=window.dataLayer||[];return window.__ud(nome,fone).then(function(u){var x={};for(var k in u)x[k]=u[k];for(var k2 in o)x[k2]=o[k2];dataLayer.push(x)})};
})();
</script>`;
}

/* ---------- Wi-Fi (formulário reutilizado no popup e na página própria) ---------- */
function wifiForm(r, s, base) {
  const w = s.wifi;
  return `<form class="dlg wifi-form" novalidate>
<div class="ico-circle">${iconSvg("wifi", 28)}</div>
<div class="center"><h2 style="font-size:28px">${esc(w.title)}</h2><p class="muted wf-sub" style="margin-top:6px">${esc(w.text)}</p></div>
<div class="wf-step">
  <div style="display:flex;flex-direction:column;gap:12px">
  <label class="field">Seu nome<input name="name" autocomplete="name" maxlength="80" required></label>
  <label class="field">WhatsApp<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" maxlength="16" required></label>
  <label class="check"><input type="checkbox" name="terms" required><span>Li e aceito a <a href="${base}/privacidade" target="_blank">política de privacidade</a>. Meus dados serão usados pelo ${esc(r.name)} para liberar o Wi-Fi e conhecer melhor seus clientes${s.gtm_id && s.track_contact ? " e, de forma criptografada, para medir os anúncios do restaurante" : ""}.</span></label>
  <label class="check"><input type="checkbox" name="marketing"><span>${esc(w.marketing_text)} <i>(opcional)</i></span></label>
  <p class="err" hidden></p>
  <button class="btn pri block">${iconSvg("wifi", 18)} Liberar Wi-Fi</button>
  </div>
</div>
<div class="wf-done" hidden>
  <div class="cred"><div><small>Rede</small><b class="wf-ssid"></b></div><div><small>Senha</small><b><span class="wf-pass"></span><button type="button" class="wf-copy">Copiar</button></b></div></div>
  <p class="muted center" style="font-size:14px;margin-top:10px">Abra as configurações de Wi-Fi do celular, escolha a rede e cole a senha.</p>
  ${s.google_review_url ? `<a class="btn acc block" style="margin-top:12px" href="${esc(s.google_review_url)}" target="_blank" rel="noopener" data-t="google_review" data-l="Avaliar no Google (Wi-Fi)">${iconSvg("star", 18)} Gostou? Avalie no Google</a>` : ""}
</div>
</form>`;
}
function wifiScript(r) {
  return `<script>
(function(){
var mask=function(v){var d=v.replace(/\\D/g,"").slice(0,11);if(d.length<3)return d;if(d.length<7)return"("+d.slice(0,2)+") "+d.slice(2);if(d.length<11)return"("+d.slice(0,2)+") "+d.slice(2,6)+"-"+d.slice(6);return"("+d.slice(0,2)+") "+d.slice(2,7)+"-"+d.slice(7)};
document.querySelectorAll(".wifi-form").forEach(function(f){
  var E=f.elements;E.phone.addEventListener("input",function(){E.phone.value=mask(E.phone.value)});
  f.querySelector(".wf-copy").onclick=function(){var b=this,t=f.querySelector(".wf-pass").textContent;
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){b.textContent="Copiada!";setTimeout(function(){b.textContent="Copiar"},2000)}).catch(function(){})};
  f.onsubmit=function(e){e.preventDefault();var er=f.querySelector(".err"),btn=f.querySelector(".btn.pri");er.hidden=true;
    var name=E["name"].value.trim(),phone=E.phone.value.replace(/\\D/g,"");
    if(name.length<2){er.textContent="Informe seu nome.";er.hidden=false;return}
    if(!/^\\d{10,11}$/.test(phone)){er.textContent="Informe um WhatsApp válido com DDD.";er.hidden=false;return}
    if(!E.terms.checked){er.textContent="Para liberar o Wi-Fi, aceite a política de privacidade.";er.hidden=false;return}
    btn.disabled=true;
    fetch("/api/public/wifi",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({r:${r.id},name:name,phone:phone,terms:true,marketing:E.marketing.checked})})
    .then(function(x){return x.json().then(function(j){if(!x.ok)throw new Error(j.error||"Erro");return j})})
    .then(function(j){f.querySelector(".wf-ssid").textContent=j.ssid;f.querySelector(".wf-pass").textContent=j.password||"(rede aberta, sem senha)";
      f.querySelector(".wf-step").hidden=true;f.querySelector(".wf-done").hidden=false;f.querySelector(".wf-sub").textContent="Pronto! Aqui está a senha. Bom proveito!";
      try{localStorage.setItem("wifi_ok_${r.id}","1")}catch(e){}
      window.__push({event:"wifi_lead",marketing_optin:E.marketing.checked},E["name"].value,E.phone.value);
      window.__track&&window.__track({k:"c",t:"wifi_lead",l:"Cadastro Wi-Fi"})})
    .catch(function(x){er.textContent=x.message;er.hidden=false}).finally(function(){btn.disabled=false})};
});})();
</script>`;
}

/* ---------- Página de links (hub) ---------- */
export function renderHub(r, s, ctx, photos = []) {
  const base = ctx.base, vit = s.hub.layout === "vitrine";
  const links = s.links.filter(l => l.url && !l.hidden);
  const map = s.hub.show_map ? mapsEmbed(s) : "";
  const title = s.seo_title || `${r.name}${s.tagline ? " · " + s.tagline : ""}`;
  // Botões na ordem, visibilidade e estilo escolhidos no painel
  const btn = (href, ext, t, label, icon) => ({ href, ext, t, label, icon });
  const auto = {
    menu: s.modules.menu && btn(`${base}/cardapio`, false, "menu", s.menu.hub_label, "utensils"),
    marmita: s.modules.marmita && btn(`${base}/marmita`, false, "marmita", "Pedir marmita do dia", "soup"),
    reservas: s.modules.reservas && btn(`${base}/reservas`, false, "reservas", "Reservar mesa", "calendar-check"),
    wifi: s.modules.wifi && btn(`${base}/wifi`, false, "wifi", s.wifi.title, "wifi"),
    avaliar: s.modules.avaliacao && btn(`${base}/avaliar`, false, "avaliar", "Avalie sua experiência", "message-square-heart"),
    google: s.google_review_url && btn(s.google_review_url, true, "google_review", "Avaliar no Google", "star"),
  };
  const byId = Object.fromEntries(links.map(l => [`link:${l.id}`, l]));
  const shown = hubOrder(s).map(k => {
    if (k.startsWith("link:")) { const l = byId[k]; return l ? { k, b: btn(l.url, true, l.type, l.label, LINK_MAP[l.type]?.icon), hi: l.highlight } : null; }
    return !hubOff(s, k) && auto[k] ? { k, b: auto[k], hi: k === "menu" || k === "marmita" } : null;
  }).filter(Boolean);
  // Estilo: o escolhido no painel; senão, no Vitrine 1º cheio / 2º contorno colorido / resto contorno; no Clássico destaque = cheio
  const STY = { cheio: "pri", destaque: "acc-o", contorno: "out" };
  const hubButtons = shown.map((x, n) => {
    const st = s.hub.styles[x.k] || (vit ? (n === 0 ? "cheio" : n === 1 ? "destaque" : "contorno") : (x.hi ? "cheio" : "contorno"));
    const b = x.b;
    return `<a class="btn ${STY[st]} block" href="${esc(b.href)}"${b.ext ? ` target="_blank" rel="noopener"` : ""} data-t="${esc(b.t)}" data-l="${esc(b.label)}">${vit ? "" : iconSvg(b.icon, 20) + " "}${esc(b.label)}</a>`;
  }).join("");
  const darkBg = isDark(s.theme.bg);
  const css = vit ? `
.vt{max-width:520px;margin:0 auto;padding:40px 20px 0;display:flex;flex-direction:column;gap:14px}
.vt-logo{display:flex;flex-direction:column;align-items:center;gap:8px;margin-bottom:12px;text-align:center}
.vt-logo img{max-width:min(280px,80%);max-height:170px;object-fit:contain}
.vt-logo h1{font-size:clamp(30px,8vw,44px)}.vt-logo p{color:var(--muted);letter-spacing:.24em;text-transform:uppercase;font-size:12.5px}
.vt-pics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
.vt-pics img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:14px;background:var(--soft)}
.vt .btn{min-height:56px;font-size:17px;font-weight:500;letter-spacing:.02em}
.btn.out{background:transparent;color:var(--text);border:2px solid var(--text)}
.btn.acc-o{background:transparent;color:var(--accent);border:2px solid var(--accent)}
.vt-h{margin:26px 0 4px;text-align:center;font:500 18px/1 var(--bf);letter-spacing:.32em;text-transform:uppercase;padding-bottom:14px;border-bottom:1px solid var(--line)}
.vt-map{border:0;width:100%;height:260px;border-radius:16px;display:block;${darkBg ? "filter:invert(.9) hue-rotate(180deg) saturate(.6) brightness(.95);" : ""}}
.vt-addr{text-align:center;font-size:16px;line-height:1.5}.vt-addr a{color:var(--accent);display:inline-block;margin-top:6px}
.vt .hrs{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:6px 16px}
.vt-desc{text-align:center;color:var(--muted);margin-top:6px}
.foot{border-top:0}.foot .wrap>b,.foot .wrap>span:not(.credit){display:none}` : `
.hero{position:relative;background:var(--hbg);color:var(--htext);overflow:hidden}
.hero .cv{position:absolute;inset:-12px;background-size:cover;background-position:center;filter:blur(3px) brightness(.5) saturate(1.05)}
.hero:has(.cv){color:#fff}
.hero:has(.cv)::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 75% 70% at 50% 55%,rgba(0,0,0,.5),rgba(0,0,0,.25))}
.hero:has(.cv) .in{z-index:1}
.hero:has(.cv) h1,.hero:has(.cv) p{color:#fff;opacity:1;text-shadow:0 2px 14px rgba(0,0,0,.75),0 1px 3px rgba(0,0,0,.6)}
.hero:has(.cv) img.logo{border-color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.45)}
@media (max-width:600px){.hero.has-m .cv{background-image:var(--cvm)!important}.hero.has-m{min-height:100vw;display:flex;align-items:center}.hero.has-m .in{width:100%}}
.hero .in{position:relative;max-width:560px;margin:0 auto;padding:48px 16px 40px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px}
.hero img.logo{width:104px;height:104px;border-radius:50%;object-fit:cover;border:4px solid var(--htext);background:#fff}
.hero h1{font-size:clamp(32px,8vw,48px)}
.hero p{opacity:.88;max-width:440px}
.main{max-width:560px;margin:0 auto;padding:24px 16px 0;display:flex;flex-direction:column;gap:12px}
.sec-t{font-family:var(--hf);font-size:22px;margin:16px 0 2px}
.info{padding:16px;display:flex;flex-direction:column;gap:10px;font-size:15px}
.info .row{display:flex;gap:10px;align-items:flex-start}.info .row svg{color:var(--primary);margin-top:2px;flex:none}
.map{border:0;width:100%;height:240px;border-radius:14px;display:block}
.btn.acc-o{background:var(--surface);color:var(--accent);border-color:var(--accent)}`;
  const body = vit ? `<main class="vt">
<div class="vt-logo">${r.logo ? `<img src="/u/${esc(r.logo)}" alt="${esc(r.name)}">` : `<h1>${esc(r.name)}</h1>`}${s.tagline ? `<p>${esc(s.tagline)}</p>` : ""}</div>
${s.hub.show_photos && photos.length >= 3 ? `<div class="vt-pics">${photos.slice(0, 3).map(u => `<img src="${esc(u)}" alt="" loading="lazy">`).join("")}</div>` : ""}
${hubButtons}
${s.description ? `<p class="vt-desc">${esc(s.description)}</p>` : ""}
${s.hours.length && s.hub.show_hours ? `<h2 class="vt-h">Horário</h2>${hoursTable(s)}` : ""}
${s.hub.show_map && (s.address || map) ? `<h2 class="vt-h">Localização</h2>
${map ? `<iframe class="vt-map" src="${esc(map)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe>` : ""}
<p class="vt-addr">${s.address ? `📍 ${esc(s.address)}<br>` : ""}${mapsUrl(s) ? `<a href="${esc(mapsUrl(s))}" target="_blank" rel="noopener" data-t="maps" data-l="Abrir no Google Maps">Abrir no Google Maps</a>` : ""}</p>` : ""}
</main>` : `<section class="hero${r.cover_mobile ? " has-m" : ""}">${r.cover || r.cover_mobile ? `<div class="cv" style="background-image:url('/u/${esc(r.cover || r.cover_mobile)}')${r.cover_mobile ? `;--cvm:url('/u/${esc(r.cover_mobile)}')` : ""}"></div>` : ""}<div class="in">
${r.logo ? `<img class="logo" src="/u/${esc(r.logo)}" alt="${esc(r.name)}" width="104" height="104">` : ""}
<h1>${esc(r.name)}</h1>${s.tagline ? `<p>${esc(s.tagline)}</p>` : ""}
</div></section>
<main class="main">
${hubButtons}
${s.description ? `<p class="muted center" style="margin-top:12px">${esc(s.description)}</p>` : ""}
${s.hours.length && s.hub.show_hours ? `<h2 class="sec-t">Horário de funcionamento</h2><div class="card info">${hoursTable(s)}</div>` : ""}
${s.hub.show_map && (s.address || map) ? `<h2 class="sec-t">Onde estamos</h2><div class="card info">
${s.address ? `<div class="row">${iconSvg("map-pin", 18)}<span>${esc(s.address)}</span></div>` : ""}
${map ? `<iframe class="map" src="${esc(map)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe>
<a class="btn out sm" href="${esc(mapsUrl(s))}" target="_blank" rel="noopener" data-t="maps" data-l="Como chegar">${iconSvg("navigation", 16)} Como chegar</a>` : ""}
</div>` : ""}
</main>`;
  return `${head(r, s, { title, description: s.seo_description || s.description || s.tagline, canonical: ctx.canonical, page: "hub" })}
<style>${css}</style>
${body}
${footer(r, s, base)}
${trackScript(r, "hub")}
</body></html>`;
}

/* ---------- Cardápio de mesa ---------- */
function priceHtml(it, s) {
  if (!s.menu.show_prices || !it.prices.length) return "";
  if (it.prices.length === 1 && !it.prices[0].label) return `<span class="pr">${brl(it.prices[0].price)}</span>`;
  return `<span class="pr">${it.prices.map(p => `${p.label ? `<small>${esc(p.label)}</small> ` : ""}${brl(p.price)}`).join(" · ")}</span>`;
}
export function renderMenu(r, s, cats, ctx) {
  const base = ctx.base;
  const rv = s.menu.review === "avaliar" && s.modules.avaliacao ? { url: `${base}/avaliar?src=cardapio`, ext: false, label: "Avalie sua experiência", t: "avaliar", icon: "message-square-heart" }
    : s.menu.review !== "off" && s.google_review_url ? { url: s.google_review_url, ext: true, label: "Avaliar no Google", t: "google_review", icon: "star" } : null;
  const rvBtn = (cls, where) => rv ? `<a class="btn ${cls}" href="${esc(rv.url)}"${rv.ext ? ` target="_blank" rel="noopener"` : ""} data-t="${rv.t}" data-l="${rv.label} (${where})">${iconSvg(rv.icon, 16)} ${rv.label}</a>` : "";
  const order = s.links.find(l => l.id === s.menu.order_link && l.url) || null;
  const visible = cats.filter(c => c.items.length);
  const itemsJson = {};
  for (const c of visible) for (const it of c.items) itemsJson[it.id] = { g: it.tags, n: it.name, d: it.description || "", c: c.name, i: it.image || c.image || "",
    il: !it.image && !!c.image, p: s.menu.show_prices ? it.prices : [], t: it.tags.map(t => TAG_LABEL[t]).filter(Boolean) };
  const card = (it, c) => {
    const img = it.image || c.image;
    return `<button class="it${img ? "" : " noimg"}" data-id="${it.id}">
${img ? `<span class="ph"><img src="/u/${esc(img)}" alt="${esc(it.name)}" loading="lazy">${!it.image ? `<em>foto ilustrativa</em>` : ""}</span>` : ""}
<span class="tx"><b>${esc(it.name)}</b>${it.description ? `<span class="ds">${esc(it.description)}</span>` : ""}
${it.tags.length ? `<span class="tg">${it.tags.map(t => `<i>${esc(TAG_LABEL[t] || t)}</i>`).join("")}</span>` : ""}${priceHtml(it, s)}</span></button>`;
  };
  const section = c => {
    const groups = [];
    for (const it of c.items) { const g = it.subgroup || ""; let x = groups.find(y => y.g === g); if (!x) groups.push(x = { g, items: [] }); x.items.push(it); }
    return `<section class="cat" id="c${c.id}"><div class="ch"><h2>${esc(c.name)}</h2>${c.description ? `<p class="muted">${esc(c.description)}</p>` : ""}</div>
${groups.map(g => `${g.g ? `<h3 class="sg">${esc(g.g)}</h3>` : ""}<div class="grid">${g.items.map(it => card(it, c)).join("")}</div>`).join("")}</section>`;
  };
  const tagsUsed = MENU_TAGS.map(t => t.id).filter(t => visible.some(c => c.items.some(it => it.tags.includes(t))));
  // SEO: "Cardápio <restaurante> – <bairro, cidade>" + descrição com pratos + dados estruturados (schema.org Menu)
  const place = placeOf(s.address);
  const title = `${s.menu.title === "Cardápio" ? "Cardápio" : s.menu.title + " ·"} ${r.name}${place ? ` – ${place}` : ""}`;
  const dishes = visible.flatMap(c => c.items.map(it => it.name)).slice(0, 5);
  const description = (s.menu.intro ? `${s.menu.intro} ` : "") + `Cardápio do ${r.name}${place ? ` em ${place}` : ""}${dishes.length ? `: ${dishes.join(", ")} e mais` : ""}. Veja pratos, ${s.menu.show_prices ? "preços, " : ""}fotos e peça.`;
  const menuUrl = ctx.canonical ? ctx.canonical + "/cardapio" : "";
  const org = ctx.canonical ? new URL(ctx.canonical).origin : r.origin, abs = f => (f ? `${org}/u/${f}` : undefined);
  let n = 0;
  const jsonld = { "@context": "https://schema.org", "@type": "Restaurant", name: r.name, url: ctx.canonical || undefined, image: abs(r.cover || r.logo),
    telephone: s.phone || undefined, address: s.address ? { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "BR" } : undefined,
    hasMenu: { "@type": "Menu", name: `Cardápio ${r.name}`, url: menuUrl || undefined, inLanguage: "pt-BR",
      hasMenuSection: visible.map(c => ({ "@type": "MenuSection", name: c.name, description: c.description || undefined,
        hasMenuItem: c.items.filter(() => n++ < 400).map(it => ({ "@type": "MenuItem", name: it.name, description: it.description || undefined, image: abs(it.image),
          offers: s.menu.show_prices && it.prices.length ? it.prices.map(p => ({ "@type": "Offer", price: Number(p.price).toFixed(2), priceCurrency: "BRL", name: p.label || undefined })) : undefined })) })).filter(x => x.hasMenuItem.length) } };
  return `${head(r, s, { title, description: description.slice(0, 300), canonical: menuUrl, page: "menu" })}
<script type="application/ld+json">${jsonForScript(jsonld)}</script>
<style>
.mh{background:var(--hbg);color:var(--htext);padding:28px 0 24px}
.mh h1{font-size:clamp(34px,8vw,56px)}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.mh p{opacity:.85;margin-top:8px;max-width:620px}
.mh .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.mh .btn.out{background:transparent;color:var(--htext);border-color:color-mix(in srgb,var(--htext) 35%,transparent)}
.bar{position:sticky;top:60px;z-index:20;background:var(--bg);border-bottom:1px solid var(--line);padding:10px 0}
.bar .wrap{display:flex;flex-direction:column;gap:10px}
.srch{position:relative}.srch svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--muted)}
.srch input{width:100%;height:44px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--text);padding:0 16px 0 42px;font:15px var(--bf)}
.srch input:focus{outline:2px solid var(--primary)}
.chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px}.chips::-webkit-scrollbar{display:none}
.chips a{flex:none;white-space:nowrap;height:36px;display:inline-flex;align-items:center;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);text-decoration:none;font-size:14px;font-weight:600}
.chips a.on{background:var(--primary);color:var(--on-primary);border-color:var(--primary)}
.cat{padding-top:28px;scroll-margin-top:170px}
.ch{border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:16px}
.ch h2{font-size:clamp(28px,6vw,40px);color:var(--primary)}
${isDark(s.theme.bg) ? ".ch h2{color:var(--accent)}" : ""}
.ch p{margin-top:4px;font-size:14px}
.sg{font-size:20px;margin:18px 0 10px;text-transform:uppercase;letter-spacing:.03em}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
.it{display:flex;gap:12px;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:10px;cursor:pointer;width:100%;transition:transform .15s,box-shadow .15s}
.it:hover{transform:translateY(-1px);box-shadow:0 8px 20px rgba(0,0,0,.08)}
.it .ph{position:relative;width:104px;height:104px;flex:none;border-radius:12px;overflow:hidden;background:var(--soft)}
.it .ph img{width:100%;height:100%;object-fit:cover}
.it .ph em{position:absolute;left:4px;bottom:4px;font-size:9px;font-style:normal;background:rgba(0,0,0,.6);color:#fff;padding:1px 6px;border-radius:99px;text-transform:uppercase;letter-spacing:.04em}
.it .tx{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1;padding:2px 0}
.it b{font-size:16px;line-height:1.25}
.it .ds{font-size:13.5px;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.it.noimg{padding:14px}
.pr{font-weight:700;color:var(--primary);font-size:15px;margin-top:auto}
${isDark(s.theme.bg) ? ".pr{color:var(--accent)}" : ""}
.pr small{font-weight:600;color:var(--muted);font-size:12px}
.tg{display:flex;flex-wrap:wrap;gap:4px}.tg i{font-style:normal;font-size:11px;font-weight:600;padding:1px 8px;border-radius:99px;background:var(--soft);color:var(--muted)}
.flt{display:flex;gap:6px;flex-wrap:wrap}
.flt button{height:30px;padding:0 12px;border-radius:999px;border:1px solid var(--line);background:transparent;font-size:12.5px;font-weight:600;cursor:pointer;color:var(--muted)}
.flt button.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.none{padding:48px 0;text-align:center;color:var(--muted)}
.cta-band{margin-top:40px;padding:22px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.cta-band .t{flex:1;min-width:200px}.cta-band h2{font-size:24px}
.rv-band{background:color-mix(in srgb,var(--accent) 12%,var(--surface))}.rv-stars{display:flex;gap:2px;color:#f5b301;flex-basis:100%}.rv-stars svg{fill:currentColor}
.md-img{aspect-ratio:4/3;background:var(--soft);position:relative;border-radius:22px 22px 0 0;overflow:hidden}
.md-img img{width:100%;height:100%;object-fit:cover}
.md-img em{position:absolute;left:12px;top:12px;font-size:10px;font-style:normal;background:rgba(0,0,0,.6);color:#fff;padding:2px 8px;border-radius:99px;text-transform:uppercase}
.md-pr{display:flex;flex-direction:column;gap:6px}
.md-pr div{display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:12px;background:var(--bg);font-weight:600}
.md-pr div span:last-child{color:var(--primary)}
.fabs{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:25;display:flex;flex-direction:column;align-items:flex-end;gap:10px}
.fab-b{box-shadow:0 10px 24px rgba(0,0,0,.25)}
@media (max-width:560px){.fabs{left:0;right:0;bottom:0;flex-direction:row;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);border-top:1px solid var(--line)}
.fabs .btn{flex:1;min-height:46px;padding:0 10px;font-size:14px}.fabs .fab-b{box-shadow:none}body:has(.fabs){padding-bottom:72px}}
@media (max-width:560px){.grid{grid-template-columns:1fr}.it .ph{width:92px;height:92px}}
</style>
${header(r, s, base, s.modules.wifi ? `<button class="btn sm acc" data-wifi data-t="wifi_open" data-l="Wi-Fi (topo)">${iconSvg("wifi", 16)} Wi-Fi</button>` : "")}
<section class="mh"><div class="wrap">
<h1>${esc(s.menu.title)}<span class="vh"> – ${esc(r.name)}</span></h1>${s.menu.intro ? `<p>${esc(s.menu.intro)}</p>` : ""}
<div class="acts">
${order ? `<a class="btn acc sm" href="${esc(order.url)}" target="_blank" rel="noopener" data-t="${esc(order.type)}" data-l="${esc(order.label)} (cardápio)">${iconSvg(LINK_MAP[order.type]?.icon, 16)} ${esc(order.label)}</a>` : ""}
${rvBtn("out sm", "cardápio topo")}
</div></div></section>
<div class="bar"><div class="wrap">
<div class="srch">${iconSvg("search", 18)}<input type="search" id="q" placeholder="Buscar no cardápio" aria-label="Buscar no cardápio"></div>
${tagsUsed.length > 1 ? `<div class="flt" id="flt">${tagsUsed.map(t => `<button data-tag="${esc(t)}">${esc(TAG_LABEL[t])}</button>`).join("")}</div>` : ""}
<nav class="chips" id="chips">${visible.map((c, i) => `<a href="#c${c.id}" class="${i ? "" : "on"}">${esc(c.name)}</a>`).join("")}</nav>
</div></div>
<main class="wrap">
${visible.length ? visible.map(section).join("") : `<p class="none">O cardápio ainda não foi publicado.</p>`}
<p class="none" id="nores" hidden>Nada encontrado. Tente outra palavra.</p>
${s.menu.note ? `<p class="muted" style="margin-top:28px;font-size:14px">${esc(s.menu.note)}</p>` : ""}
${rv && s.menu.review_card ? `<div class="card cta-band rv-band"><div class="rv-stars">${iconSvg("star", 22).repeat(5)}</div><div class="t"><h2>${esc(rv.t === "avaliar" && s.avaliacao.gift_on ? "🎁 " + s.avaliacao.gift_teaser : s.menu.review_text)}</h2><p class="muted">${rv.t === "avaliar" ? "Leva 30 segundos." : "Leva menos de um minuto e ajuda outras pessoas a nos conhecer."}</p></div>${rvBtn("acc", "cardápio fim")}</div>` : ""}
${s.modules.wifi ? `<div class="card cta-band"><div class="ico-circle" style="margin:0">${iconSvg("wifi", 26)}</div><div class="t"><h2>${esc(s.wifi.title)}</h2><p class="muted">Cadastre nome e WhatsApp e receba a senha na hora.</p></div><button class="btn pri" data-wifi data-t="wifi_open" data-l="Wi-Fi (rodapé)">Acessar Wi-Fi</button></div>` : ""}
</main>
${(order || (rv && s.menu.review_sticky)) ? `<div class="fabs">${rv && s.menu.review_sticky ? rvBtn("acc fab-b", "fixo") : ""}${order ? `<a class="btn pri fab-b" href="${esc(order.url)}" target="_blank" rel="noopener" data-t="${esc(order.type)}" data-l="${esc(order.label)} (botão flutuante)">${iconSvg(LINK_MAP[order.type]?.icon, 18)} ${esc(order.label)}</a>` : ""}</div>` : ""}
${footer(r, s, base)}
<dialog id="md"><button class="x" aria-label="Fechar" data-close>${iconSvg("x", 20)}</button><div id="mdc"></div></dialog>
${s.modules.wifi ? `<dialog id="wd"><button class="x" aria-label="Fechar" data-close>${iconSvg("x", 20)}</button>${wifiForm(r, s, base)}</dialog>` : ""}
${trackScript(r, "menu")}
${s.modules.wifi ? wifiScript(r) : ""}
<script>
(function(){
var ITEMS=${jsonForScript(itemsJson)},ORDER=${jsonForScript(order ? { url: order.url, label: order.label, type: order.type } : null)};
var fmt=function(n){return n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})};
var esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var md=document.getElementById("md"),mdc=document.getElementById("mdc");
document.querySelectorAll("dialog").forEach(function(d){d.addEventListener("click",function(e){if(e.target===d||e.target.closest("[data-close]"))d.close()})});
document.addEventListener("click",function(e){var b=e.target.closest(".it");if(!b)return;var it=ITEMS[b.dataset.id];if(!it)return;
  mdc.innerHTML=(it.i?'<div class="md-img"><img src="/u/'+esc(it.i)+'" alt="">'+(it.il?'<em>foto ilustrativa</em>':'')+'</div>':'')+
  '<div class="dlg"><small class="muted" style="text-transform:uppercase;letter-spacing:.08em;font-weight:700;font-size:11px">'+esc(it.c)+'</small><h2 style="font-size:28px">'+esc(it.n)+'</h2>'+
  (it.d?'<p class="muted">'+esc(it.d)+'</p>':'')+
  (it.t.length?'<div class="tg">'+it.t.map(function(t){return"<i>"+esc(t)+"</i>"}).join("")+'</div>':'')+
  (it.p.length?'<div class="md-pr">'+it.p.map(function(p){return"<div><span>"+esc(p.label||"Preço")+"</span><span>"+fmt(p.price)+"</span></div>"}).join("")+'</div>':'')+
  (ORDER?'<a class="btn pri block" href="'+esc(ORDER.url)+'" target="_blank" rel="noopener" data-t="'+esc(ORDER.type)+'" data-l="'+esc(ORDER.label)+' (item)">'+esc(ORDER.label)+'</a>':'')+'</div>';
  md.showModal();window.dataLayer=window.dataLayer||[];dataLayer.push({event:"menu_item_view",item_name:it.n,item_category:it.c});
  window.__track&&window.__track({k:"c",t:"item",l:it.n});});
/* busca */
var q=document.getElementById("q"),cats=[].slice.call(document.querySelectorAll(".cat")),nores=document.getElementById("nores");
var norm=function(s){return s.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")};
var tags=[];
function filter(){var v=norm(q.value.trim()),any=false;
  cats.forEach(function(c){var n=0;c.querySelectorAll(".it").forEach(function(b){var it=ITEMS[b.dataset.id],ok=(!v||norm(it.n+" "+it.d).indexOf(v)>=0)&&(!tags.length||tags.some(function(t){return it.g.indexOf(t)>=0}));b.hidden=!ok;if(ok)n++});
    c.querySelectorAll(".sg").forEach(function(h){var g=h.nextElementSibling;h.hidden=!g.querySelector(".it:not([hidden])")});c.hidden=!n;if(n)any=true});
  nores.hidden=any||!cats.length}
q.addEventListener("input",filter);
document.querySelectorAll("#flt button").forEach(function(b){b.onclick=function(){var t=b.dataset.tag,i=tags.indexOf(t);if(i<0)tags.push(t);else tags.splice(i,1);b.classList.toggle("on",i<0);filter()}});
/* categoria ativa */
var chips=[].slice.call(document.querySelectorAll("#chips a"));
if("IntersectionObserver" in window&&chips.length){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){chips.forEach(function(a){var on=a.getAttribute("href")==="#"+e.target.id;a.classList.toggle("on",on);if(on)a.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"})})}})},{rootMargin:"-180px 0px -65% 0px"});cats.forEach(function(c){io.observe(c)})}
/* Wi-Fi */
var wd=document.getElementById("wd");
document.querySelectorAll("[data-wifi]").forEach(function(b){b.onclick=function(){wd&&wd.showModal()}});
${s.modules.wifi && s.wifi.popup ? `try{if(wd&&!localStorage.getItem("wifi_ok_${r.id}")&&!sessionStorage.getItem("wifi_pop_${r.id}")&&!/[?&]nowifi/.test(location.search)){setTimeout(function(){if(!document.querySelector("dialog[open]")){wd.showModal();sessionStorage.setItem("wifi_pop_${r.id}","1")}},1500)}}catch(e){}` : ""}
})();
</script>
</body></html>`;
}

/* ---------- Página do Wi-Fi (QR na mesa) ---------- */
export function renderWifi(r, s, ctx) {
  const base = ctx.base;
  return `${head(r, s, { title: `${s.wifi.title} · ${r.name}`, description: s.wifi.text, page: "wifi" })}
<meta name="robots" content="noindex">
<style>.wpage{max-width:480px;margin:24px auto 0;padding:0 12px}.wpage .card{position:relative}.links{display:flex;flex-direction:column;gap:10px;margin-top:16px}</style>
${header(r, s, base)}
<main class="wpage"><div class="card">${wifiForm(r, s, base)}</div>
<div class="links">${s.modules.menu ? `<a class="btn out block" href="${base}/cardapio?nowifi=1" data-t="menu" data-l="Ver cardápio (Wi-Fi)">${iconSvg("utensils", 18)} Ver cardápio</a>` : ""}</div></main>
${footer(r, s, base)}
${trackScript(r, "wifi")}
${wifiScript(r)}
</body></html>`;
}

/* ---------- Política de privacidade (LGPD) ---------- */
export function renderPrivacy(r, s, ctx) {
  const l = s.legal;
  const who = esc(l.company || r.name) + (l.cnpj ? `, CNPJ ${esc(l.cnpj)}` : "");
  const contact = l.contact_email || s.email;
  return `${head(r, s, { title: `Política de privacidade · ${r.name}`, page: "privacy" })}
<meta name="robots" content="noindex">
<style>.doc{max-width:760px;margin:0 auto;padding:32px 16px}.doc h1{font-size:34px;margin-bottom:6px}.doc h2{font-size:21px;margin:26px 0 8px}.doc p,.doc li{color:var(--muted);margin:0 0 8px}.doc ul{padding-left:20px}</style>
${header(r, s, ctx.base)}
<main class="doc">
<h1>Política de privacidade</h1><p>Versão de ${CONSENT_LABEL}.</p>
<h2>Quem cuida dos seus dados</h2>
<p>O controlador dos dados é ${who}${s.address ? `, com endereço em ${esc(s.address)}` : ""}. A plataforma é operada pela Sua Agência, que trata os dados apenas para prestar o serviço ao restaurante.</p>
<h2>Quais dados coletamos e para quê</h2>
<ul>
<li><b>Wi-Fi:</b> nome e WhatsApp, para liberar o acesso à internet e registrar quem usou a rede (Marco Civil da Internet).</li>
<li><b>Comunicações (opcional):</b> se você marcar a opção, usamos o seu WhatsApp para enviar novidades e promoções. Você pode cancelar a qualquer momento respondendo "SAIR".</li>
<li><b>Navegação:</b> dados técnicos de acesso (páginas vistas, tipo de aparelho), sem identificar você, para melhorar o cardápio e o site.</li>
${s.gtm_id && s.track_contact ? `<li><b>Medição de anúncios:</b> quando você envia um formulário (Wi-Fi, reserva, pedido ou avaliação com contato), seu nome e WhatsApp são transformados num código criptografado (SHA-256) e enviados ao Google e à Meta apenas para saber se os anúncios do restaurante funcionaram. Eles não recebem seu nome nem seu número em texto.</li>` : ""}
</ul>
<h2>Base legal</h2>
<p>Consentimento (art. 7º, I, da LGPD), que você dá ao marcar a caixa de aceite, e cumprimento de obrigação legal quanto aos registros de conexão.</p>
<h2>Compartilhamento</h2>
<p>Não vendemos seus dados. Eles ficam guardados em servidor no Brasil e só são acessados pelo restaurante e pela Sua Agência, operadora da plataforma.${s.gtm_id && s.track_contact ? " O código criptografado usado na medição de anúncios é enviado ao Google e à Meta." : ""}</p>
<h2>Por quanto tempo</h2>
<p>Enquanto houver relacionamento com o restaurante ou até você pedir a exclusão. Registros exigidos por lei são guardados pelo prazo legal.</p>
<h2>Seus direitos</h2>
<p>Você pode pedir acesso, correção, exclusão dos seus dados ou revogar o consentimento a qualquer momento${contact ? ` pelo e-mail <a href="mailto:${esc(contact)}">${esc(contact)}</a>` : ""}${s.whatsapp ? `${contact ? " ou" : ""} pelo WhatsApp <a href="${esc(whatsappUrl(s.whatsapp))}">${esc(s.whatsapp)}</a>` : ""}.</p>
</main>
${footer(r, s, ctx.base)}
</body></html>`;
}
const CONSENT_LABEL = "02/12/2026";

/* ---------- Reservas ---------- */
export function renderReservas(r, s, ctx) {
  const base = ctx.base, c = s.reservas;
  const cfg = { slots: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, slotsFor(c, d)])), min_hours: c.min_hours, max_days: c.max_days, max_people: c.max_people, closed: Object.fromEntries((c.closed || []).map(x => [x.date, { t: x.times, n: x.note }])) };
  const wa = s.whatsapp ? whatsappUrl(s.whatsapp) : "";
  return `${head(r, s, { title: `${c.title} · ${r.name}`, description: c.text || `Reserve sua mesa no ${r.name}.`, canonical: ctx.canonical ? ctx.canonical + "/reservas" : "", page: "reservas" })}
<style>
.rpage{max-width:560px;margin:24px auto 0;padding:0 12px}
.rpage .card{padding:22px;display:flex;flex-direction:column;gap:14px}
.rpage h1{font-size:clamp(30px,7vw,40px)}
.g2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.field select,.field textarea{border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:0 14px;font:16px var(--bf)}
.field select{height:48px}.field textarea{min-height:84px;padding:12px 14px;resize:vertical}
.field input[type=date]{appearance:none;-webkit-appearance:none;min-width:0;width:100%}
.times{display:flex;flex-wrap:wrap;gap:8px}
.times button{height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);font-weight:600;cursor:pointer;font-family:var(--bf)}
.times button.on{background:var(--primary);color:var(--on-primary);border-color:var(--primary)}
.times button:disabled{opacity:.35;cursor:not-allowed;text-decoration:line-through}
.rules{font-size:14px;color:var(--muted);background:var(--soft);border-radius:12px;padding:12px 14px;white-space:pre-line}
.done{text-align:center;display:flex;flex-direction:column;gap:12px;align-items:center}
.done .code{font-family:ui-monospace,Menlo,monospace;font-size:22px;font-weight:700;letter-spacing:.12em;background:var(--soft);padding:8px 16px;border-radius:12px}
@media (max-width:420px){.g2{grid-template-columns:1fr}}
</style>
${header(r, s, base)}
<main class="rpage"><form class="card" id="rf" novalidate>
<div><h1>${esc(c.title)}</h1>${c.text ? `<p class="muted" style="margin-top:6px">${esc(c.text)}</p>` : ""}</div>
<div class="g2"><label class="field">Data<input type="date" name="date" required></label>
<label class="field">Pessoas<select name="people">${Array.from({ length: cfg.max_people }, (_, i) => `<option ${i === 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label></div>
<div class="field"><span>Horário</span><div class="times" id="times"><span class="muted" style="font-weight:400">Escolha a data primeiro.</span></div></div>
<label class="field">Seu nome<input name="name" autocomplete="name" maxlength="80" required></label>
<label class="field">WhatsApp<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" maxlength="16" required></label>
<label class="field">Observações <span class="muted" style="font-weight:400">(opcional)</span><textarea name="notes" maxlength="400" placeholder="Aniversário, cadeirinha de bebê, área externa…"></textarea></label>
${c.rules ? `<p class="rules">${esc(c.rules)}</p>` : ""}
<label class="check"><input type="checkbox" name="terms" required><span>Li e aceito a <a href="${base}/privacidade" target="_blank">política de privacidade</a>. Meus dados serão usados pelo ${esc(r.name)} para gerenciar a reserva e falar comigo pelo WhatsApp sobre ela${s.gtm_id && s.track_contact ? " e, de forma criptografada, para medir os anúncios do restaurante" : ""}.</span></label>
<label class="check"><input type="checkbox" name="marketing"><span>${esc(s.wifi.marketing_text)} <i>(opcional)</i></span></label>
<p class="err" hidden></p>
<button class="btn pri block">${iconSvg("calendar-check", 18)} Solicitar reserva</button>
<p class="muted center" style="font-size:13px">A reserva só vale depois da confirmação pelo WhatsApp.</p>
</form>
<div class="card done" id="ok" hidden><div class="ico-circle">${iconSvg("check", 28)}</div><h1 style="font-size:32px">Pedido enviado!</h1>
<p class="muted" id="ok-txt"></p><span class="code" id="ok-code"></span><p class="muted" style="font-size:14px">Guarde o código. A confirmação chega no seu WhatsApp.</p>
${wa ? `<a class="btn out" href="${esc(wa)}" target="_blank" rel="noopener" data-t="whatsapp" data-l="WhatsApp (reserva)">${iconSvg("si:Whatsapp", 18)} Falar com o restaurante</a>` : ""}
${s.modules.menu ? `<a class="btn pri" href="${base}/cardapio?nowifi=1" data-t="menu" data-l="Ver cardápio (reserva)">${iconSvg("utensils", 18)} Ver cardápio</a>` : ""}</div>
</main>
${footer(r, s, base)}
${trackScript(r, "reservas")}
<script>
(function(){
var C=${jsonForScript(cfg)},f=document.getElementById("rf"),E=f.elements,times=document.getElementById("times"),sel="";
var pad=function(n){return(n<10?"0":"")+n};
var brNow=function(){return new Date(Date.now()-3*3600e3)};
var iso=function(d){return d.getUTCFullYear()+"-"+pad(d.getUTCMonth()+1)+"-"+pad(d.getUTCDate())};
var min=brNow(),max=new Date(min.getTime()+C.max_days*864e5);E.date.min=iso(min);E.date.max=iso(max);
var mask=function(v){var d=v.replace(/\\D/g,"").slice(0,11);if(d.length<3)return d;if(d.length<7)return"("+d.slice(0,2)+") "+d.slice(2);if(d.length<11)return"("+d.slice(0,2)+") "+d.slice(2,6)+"-"+d.slice(6);return"("+d.slice(0,2)+") "+d.slice(2,7)+"-"+d.slice(7)};
E.phone.addEventListener("input",function(){E.phone.value=mask(E.phone.value)});
function draw(){var d=E.date.value;sel="";if(!d){times.innerHTML='<span class="muted" style="font-weight:400">Escolha a data primeiro.</span>';return}
  var wd=new Date(d+"T12:00:00Z").getUTCDay();
  var sl=C.slots[wd]||[];
  if(!sl.length){times.innerHTML='<span class="err">Não abrimos para reservas nesse dia. Escolha outra data.</span>';return}
  var fx=C.closed[d],cheio=function(t){return fx&&(!fx.t.length||fx.t.indexOf(t)>=0)};
  if(fx&&!fx.t.length){times.innerHTML='<span class="err"></span>';times.firstChild.textContent=fx.n||"A agenda dessa data já está cheia. Escolha outra data.";return}
  var any=false;times.innerHTML=sl.map(function(t){var ok=Date.parse(d+"T"+t+":00-03:00")-Date.now()>=C.min_hours*3600e3&&!cheio(t);if(ok)any=true;return'<button type="button" data-t="'+t+'"'+(ok?"":" disabled")+(cheio(t)?' title="Lotado"':"")+'>'+t+'</button>'}).join("");
  if(!any){times.innerHTML='<span class="err"></span>';times.firstChild.textContent=fx&&fx.n?fx.n:"Não há mais horários para essa data."}}
E.date.addEventListener("change",draw);
times.addEventListener("click",function(e){var b=e.target.closest("button[data-t]");if(!b||b.disabled)return;sel=b.getAttribute("data-t");times.querySelectorAll("button").forEach(function(x){x.classList.toggle("on",x===b)})});
f.onsubmit=function(e){e.preventDefault();var er=f.querySelector("p.err"),btn=f.querySelector(".btn.pri");er.hidden=true;
  var fail=function(m){er.textContent=m;er.hidden=false};
  if(!E.date.value)return fail("Escolha a data.");if(!sel)return fail("Escolha o horário.");
  if(E["name"].value.trim().length<2)return fail("Informe seu nome.");
  var ph=E.phone.value.replace(/\\D/g,"");if(!/^\\d{10,11}$/.test(ph))return fail("Informe um WhatsApp válido com DDD.");
  if(!E.terms.checked)return fail("Para reservar, aceite a política de privacidade.");
  btn.disabled=true;
  fetch("/api/public/reserva",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({r:${r.id},date:E.date.value,time:sel,people:+E.people.value,name:E["name"].value.trim(),phone:ph,notes:E.notes.value.trim(),terms:true,marketing:E.marketing.checked})})
  .then(function(x){return x.json().then(function(j){if(!x.ok)throw new Error(j.error||"Erro");return j})})
  .then(function(j){f.hidden=true;var ok=document.getElementById("ok");ok.hidden=false;
    document.getElementById("ok-txt").textContent=j.date.split("-").reverse().join("/")+" às "+j.time+", "+j.people+" pessoa(s). O restaurante vai confirmar pelo WhatsApp.";
    document.getElementById("ok-code").textContent=j.code;window.scrollTo(0,0);
    window.__push({event:"reserva_solicitada",reserva_pessoas:j.people},E["name"].value,E.phone.value);
    window.__track&&window.__track({k:"c",t:"reserva",l:"Reserva solicitada"})})
  .catch(function(x){fail(x.message)}).finally(function(){btn.disabled=false})};
})();
</script>
</body></html>`;
}

/* ---------- Marmita do dia: o cliente monta, informa os dados e o pedido vai pronto para o WhatsApp ---------- */
const WD_LONG = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dayBR = iso => `${WD_LONG[new Date(iso + "T12:00:00Z").getUTCDay()]}, ${iso.split("-").reverse().slice(0, 2).join("/")}`;
export function renderMarmita(r, s, ctx, st) {
  const base = ctx.base, m = s.marmita;
  const wa = whatsappUrl(m.whatsapp || s.whatsapp || s.phone);
  const cfg = { r: r.id, day: st.day, items: st.menu?.items || [], sizes: m.sizes, extras: m.extras, max: m.max_items, delivery: m.delivery, pickup: m.pickup,
    fee: m.delivery_fee, payments: m.payments, slug: r.slug };
  const closed = !st.open;
  const nextBox = st.next ? `<div class="mm-next"><b>Próximo cardápio · ${esc(dayBR(st.next.date))}</b><p>${st.next.items.map(esc).join(" · ")}</p></div>` : "";
  return `${head(r, s, { title: `${m.title} · ${r.name}`, description: m.text || `Peça sua marmita do dia no ${r.name}.`, canonical: ctx.canonical ? ctx.canonical + "/marmita" : "", page: "marmita" })}
<style>
.mm{max-width:560px;margin:20px auto 0;padding:0 12px 120px;display:flex;flex-direction:column;gap:14px}
.mm .card{padding:20px;display:flex;flex-direction:column;gap:14px}
.mm h1{font-size:clamp(28px,7vw,38px)}
.mm h2{font-size:21px;display:flex;align-items:center;gap:10px}
.mm h2 .n{width:28px;height:28px;border-radius:50%;background:var(--primary);color:var(--on-primary);display:grid;place-items:center;font:700 15px var(--bf);flex:none}
.chip{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;background:color-mix(in srgb,var(--primary) 13%,transparent);color:var(--text);border-radius:999px;padding:6px 12px;font-weight:700;font-size:14px}
.dish{display:grid;gap:8px}
.opt{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 14px;border:1.5px solid var(--line);border-radius:14px;background:var(--bg);cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;font-size:16px}
.opt .bx{width:24px;height:24px;border-radius:8px;border:2px solid var(--line);display:grid;place-items:center;flex:none;color:transparent;transition:.12s}
.opt.radio .bx{border-radius:50%}
.opt .pr{margin-left:auto;font-weight:700;white-space:nowrap}
.opt.on{border-color:var(--primary);background:color-mix(in srgb,var(--primary) 9%,var(--bg))}
.opt.on .bx{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.opt input{position:absolute;opacity:0;pointer-events:none}
.mm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.lnk{border:0;background:none;color:var(--primary);font-weight:700;cursor:pointer;padding:6px 0;font-size:14.5px;text-decoration:underline;text-underline-offset:3px}
.qty{display:flex;align-items:center;gap:4px;border:1.5px solid var(--line);border-radius:999px;padding:3px}
.qty button{width:40px;height:40px;border-radius:50%;border:0;background:var(--soft);cursor:pointer;display:grid;place-items:center}
.qty b{min-width:34px;text-align:center;font-size:18px}
.field textarea{border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:12px 14px;font:16px var(--bf);min-height:70px;resize:vertical}
.seg2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.seg2 .opt{justify-content:center;font-weight:700}
.pays{display:flex;flex-wrap:wrap;gap:8px}.pays .opt{min-height:44px;padding:6px 14px}
.cart-it{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line)}.cart-it:last-child{border-bottom:0}
.cart-it div{flex:1;min-width:0}.cart-it small{display:block;color:var(--muted);font-size:13.5px}
.cart-it button{border:0;background:var(--soft);border-radius:10px;width:38px;height:38px;display:grid;place-items:center;cursor:pointer;flex:none}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:40;background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -8px 24px rgba(0,0,0,.12);padding:10px 12px calc(10px + env(safe-area-inset-bottom))}
.bar .in{max-width:560px;margin:0 auto;display:flex;align-items:center;gap:12px}
.bar .tt{display:flex;flex-direction:column;line-height:1.2;min-width:0}.bar .tt small{color:var(--muted);font-size:12.5px}.bar .tt b{font-size:19px}
.bar .btn{flex:1;min-height:52px;font-size:16px;background:#25d366;color:#fff}
.note{font-size:14px;color:var(--muted);background:var(--soft);border-radius:12px;padding:12px 14px}
.mm-next{background:var(--soft);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:6px;text-align:left}.mm-next b{text-transform:capitalize}.mm-next p{color:var(--muted);font-size:14.5px}
.done{text-align:center;align-items:center}
</style>
${header(r, s, base)}
<main class="mm">
<section class="card"><span class="chip">${iconSvg("soup", 16)} ${closed && !st.closedByTime ? "Hoje sem marmita" : `Cardápio de ${esc(dayBR(st.day))}`}</span>
<h1>${esc(m.title)}</h1>${m.text ? `<p class="muted">${esc(m.text)}</p>` : ""}
${m.order_until && !closed ? `<p class="note">${iconSvg("clock-3", 15)} Pedidos para hoje até as <b>${esc(m.order_until.replace(":", "h"))}</b>.</p>` : ""}</section>
${closed ? `<section class="card done">
<div class="ico-circle">${iconSvg("clock-3", 28)}</div>
<h2 style="justify-content:center">${st.closedByTime ? `Os pedidos de hoje encerraram às ${esc(m.order_until.replace(":", "h"))}` : "Hoje não tem marmita"}</h2>
${nextBox}
${wa ? `<a class="btn out block" href="${esc(wa)}" target="_blank" rel="noopener" data-t="whatsapp" data-l="WhatsApp (marmita fechada)">${iconSvg("si:Whatsapp", 18)} Falar no WhatsApp</a>` : ""}
</section>` : `
<form id="mf" novalidate class="mm" style="padding:0;margin:0">
<section class="card" id="build">
<h2><span class="n">1</span> Monte sua marmita</h2>
${m.sizes.length ? `<div class="field"><span>Tamanho</span><div class="dish" id="sizes">${m.sizes.map((z, i) => `<label class="opt radio${m.sizes.length === 1 ? " on" : ""}" data-size="${i}"><span class="bx">${iconSvg("check", 15)}</span>Marmita ${esc(z.label)}${z.price != null ? `<span class="pr">${esc(brl(z.price))}</span>` : ""}</label>`).join("")}</div></div>` : ""}
<div class="field"><div class="mm-row"><span>O que vai na marmita?${m.max_items ? ` <span class="muted" style="font-weight:400">(até ${m.max_items})</span>` : ""}</span>${m.max_items ? "" : `<button type="button" class="lnk" id="all">Marcar tudo</button>`}</div>
<div class="dish" id="dishes">${cfg.items.map((t, i) => `<label class="opt" data-dish="${i}"><span class="bx">${iconSvg("check", 15)}</span>${esc(t)}</label>`).join("")}</div></div>
${m.extras.length ? `<div class="field"><span>Quer adicionar? <span class="muted" style="font-weight:400">(opcional)</span></span><div class="dish" id="extras">${m.extras.map((e, i) => `<label class="opt" data-extra="${i}"><span class="bx">${iconSvg("check", 15)}</span>${esc(e.name)}${e.price != null ? `<span class="pr">+ ${esc(brl(e.price))}</span>` : ""}</label>`).join("")}</div></div>` : ""}
<label class="field">Observação <span class="muted" style="font-weight:400">(opcional)</span><textarea id="obs" maxlength="200" placeholder="Ex.: pouco arroz, sem cebola, carne bem passada…"></textarea></label>
<div class="mm-row"><b>Quantidade desta marmita</b><div class="qty"><button type="button" id="qminus" aria-label="Menos">${iconSvg("minus", 18)}</button><b id="qn">1</b><button type="button" id="qplus" aria-label="Mais">${iconSvg("plus", 18)}</button></div></div>
<button type="button" class="btn out block" id="another">${iconSvg("plus", 18)} Pedir outra marmita diferente</button>
</section>
<section class="card" id="cartbox" hidden><h2>Seu pedido</h2><div id="cart"></div></section>
<section class="card">
<h2><span class="n">2</span> Seus dados</h2>
<label class="field">Seu nome<input name="name" autocomplete="name" maxlength="80" required></label>
<label class="field">WhatsApp<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" maxlength="16" required></label>
${m.delivery && m.pickup ? `<div class="seg2" id="mode"><label class="opt radio on" data-mode="entrega"><span class="bx">${iconSvg("check", 15)}</span>${iconSvg("bike", 18)} Entrega</label><label class="opt radio" data-mode="retirada"><span class="bx">${iconSvg("check", 15)}</span>${iconSvg("store", 18)} Retirar</label></div>` : ""}
<div id="addr" ${m.delivery ? "" : "hidden"} style="display:flex;flex-direction:column;gap:14px">
<label class="field">Rua e número<input name="street" autocomplete="address-line1" maxlength="140" placeholder="Ex.: Rua das Flores, 120"></label>
<label class="field">Bairro<input name="district" maxlength="80"></label>
<label class="field">Complemento ou ponto de referência <span class="muted" style="font-weight:400">(opcional)</span><input name="ref" autocomplete="address-line2" maxlength="120" placeholder="Ex.: casa azul, apto 12, perto da padaria"></label>
${m.delivery_fee != null || m.delivery_note ? `<p class="note">${m.delivery_fee != null ? `Taxa de entrega: <b>${m.delivery_fee ? esc(brl(m.delivery_fee)) : "grátis"}</b>. ` : ""}${esc(m.delivery_note)}</p>` : ""}
</div>
${!m.delivery ? `<p class="note">${iconSvg("store", 15)} Retirada no local${s.address ? `: ${esc(s.address)}` : ""}.</p>` : ""}
${m.payments.length ? `<div class="field"><span>Pagamento</span><div class="pays" id="pays">${m.payments.map((p, i) => `<label class="opt radio" data-pay="${i}"><span class="bx">${iconSvg("check", 15)}</span>${esc(p)}</label>`).join("")}</div></div>
<label class="field" id="chg" hidden>Troco para quanto? <span class="muted" style="font-weight:400">(opcional)</span><input name="change" inputmode="decimal" maxlength="10" placeholder="Ex.: 50"></label>` : ""}
<label class="check"><input type="checkbox" name="remember" checked><span>Lembrar meus dados neste celular para o próximo pedido.</span></label>
<label class="check"><input type="checkbox" name="marketing"><span>${esc(s.wifi.marketing_text)} <i>(opcional)</i></span></label>
<p class="muted" style="font-size:13px">Seus dados são usados pelo ${esc(r.name)} para preparar e entregar o pedido${s.gtm_id && s.track_contact ? " e, de forma criptografada, para medir os anúncios do restaurante" : ""}. <a href="${base}/privacidade" target="_blank">Política de privacidade</a>.</p>
<p class="err" id="err" hidden></p>
</section>
</form>
<div class="bar"><div class="in"><div class="tt"><small id="tq">1 marmita</small><b id="tv">—</b></div><button class="btn" id="send" type="button">${iconSvg("si:Whatsapp", 20)} Enviar pedido</button></div></div>
<section class="card done" id="ok" hidden><div class="ico-circle">${iconSvg("check", 28)}</div><h2 style="justify-content:center">Pedido pronto!</h2>
<p class="muted">Abrimos o WhatsApp do ${esc(r.name)} com o seu pedido. <b>É só tocar em enviar</b> lá na conversa.</p>
<a class="btn block" id="ok-wa" style="background:#25d366;color:#fff" href="#">${iconSvg("si:Whatsapp", 20)} Abrir o WhatsApp de novo</a>
<button type="button" class="lnk" onclick="location.reload()">Fazer outro pedido</button></section>
<script type="application/json" id="mm-cfg">${jsonForScript(cfg)}</script>
<script src="/assets/marmita.js?v=2" defer></script>`}
</main>
${footer(r, s, base)}
${trackScript(r, "marmita")}
</body></html>`;
}

/* ---------- Avaliação interna (NPS) ---------- */
/* ---------- Página do salão (QR da mesa): cardápio, Wi-Fi, avaliação interna e Google ---------- */
export function renderSalao(r, s, ctx) {
  const base = ctx.base, c = s.salao;
  const tiles = [
    c.show_menu && s.modules.menu && { href: `${base}/cardapio?nowifi=1`, t: "menu", icon: "utensils", title: s.menu.hub_label || "Cardápio", sub: "Pratos, bebidas e preços" },
    c.show_wifi && s.modules.wifi && { href: `${base}/wifi`, t: "wifi", icon: "wifi", title: s.wifi.title || "Wi-Fi grátis", sub: "Conecte-se em segundos" },
    c.show_avaliar && s.modules.avaliacao && { href: `${base}/avaliar?src=salao`, t: "avaliar", icon: "message-square-heart", title: "Avalie sua experiência", sub: "Conte como foi · 30 segundos", gift: s.avaliacao.gift_on ? s.avaliacao.gift_teaser : "" },
    c.show_google && s.google_review_url && { href: s.google_review_url, ext: true, t: "google_review", icon: "star", title: "Avaliar no Google", sub: "Ajude outras pessoas a nos conhecer" },
  ].filter(Boolean);
  return `${head(r, s, { title: `${r.name} · Bem-vindo`, description: c.text || `Cardápio, Wi-Fi e avaliação do ${r.name}.`, page: "salao" })}
<meta name="robots" content="noindex">
<style>
.sl{max-width:560px;margin:0 auto;padding:36px 18px 0;display:flex;flex-direction:column;gap:18px}
.sl-top{text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px}
.sl-top img{max-width:min(220px,62%);max-height:150px;object-fit:contain}
.sl-top h1{font-size:clamp(28px,7.5vw,40px)}.sl-top p{color:var(--muted);max-width:420px}
.sl-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.sl-t{display:flex;flex-direction:column;gap:10px;padding:20px 16px;border-radius:20px;background:var(--surface);border:1px solid var(--line);text-decoration:none;min-height:150px;transition:transform .15s,box-shadow .15s}
.sl-t:active{transform:scale(.98)}.sl-t:hover{box-shadow:0 12px 28px rgba(0,0,0,.12)}
.sl-t .ic{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:color-mix(in srgb,var(--primary) 15%,transparent);color:var(--primary)}
.sl-t b{font-family:var(--hf);font-size:19px;line-height:1.15}.sl-t span{font-size:13.5px;color:var(--muted);margin-top:auto}
.sl-t.first{grid-column:1/-1;flex-direction:row;align-items:center;min-height:0;background:var(--primary);color:var(--on-primary);border-color:var(--primary)}
.sl-t.first .ic{background:color-mix(in srgb,var(--on-primary) 18%,transparent);color:var(--on-primary)}.sl-t.first span{color:color-mix(in srgb,var(--on-primary) 80%,transparent);margin-top:2px}
.sl-t div{display:flex;flex-direction:column;gap:4px}.sl-t:not(.first) div{margin-top:auto}
.sl-grid>.sl-t:last-child:nth-child(even){grid-column:1/-1}
.sl-gift{font-style:normal;display:inline-block;align-self:flex-start;margin-top:6px;font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;background:var(--accent);color:var(--on-accent)}
.sl-t.google .ic{color:#f5b301;background:color-mix(in srgb,#f5b301 16%,transparent)}
${isDark(s.theme.bg) ? "" : ".sl-t:not(.first){box-shadow:0 2px 10px rgba(0,0,0,.04)}"}
.sl-none{text-align:center;color:var(--muted);padding:30px 0}
</style>
<main class="sl">
<div class="sl-top">${r.logo ? `<img src="/u/${esc(r.logo)}" alt="${esc(r.name)}">` : ""}<h1>${esc(c.title || `Bem-vindo ao ${r.name}`)}</h1>${c.text ? `<p>${esc(c.text)}</p>` : ""}</div>
${tiles.length ? `<div class="sl-grid">${tiles.map((x, i) => `<a class="sl-t${i === 0 ? " first" : ""}${x.t === "google_review" ? " google" : ""}" href="${esc(x.href)}"${x.ext ? ` target="_blank" rel="noopener"` : ""} data-t="${x.t}" data-l="${esc(x.title)} (salão)"><span class="ic">${iconSvg(x.icon, 26)}</span><div><b>${esc(x.title)}</b><span>${esc(x.sub)}</span>${x.gift ? `<em class="sl-gift">🎁 ${esc(x.gift)}</em>` : ""}</div></a>`).join("")}</div>` : `<p class="sl-none">Nenhuma opção ligada para o salão.</p>`}
</main>
${footer(r, s, base)}
${trackScript(r, "salao")}
</body></html>`;
}

export function renderAvaliar(r, s, ctx) {
  const base = ctx.base, c = s.avaliacao;
  const qs = FB_QUESTIONS.filter(q => c.questions.includes(q.id));
  const star = iconSvg("star", 30);
  return `${head(r, s, { title: `${c.title} · ${r.name}`, description: c.text, page: "avaliar" })}
<meta name="robots" content="noindex">
<style>
.fpage{max-width:560px;margin:20px auto 0;padding:0 12px}
.fpage .card{padding:22px;display:flex;flex-direction:column;gap:18px}
.fpage h1{font-size:clamp(28px,7vw,38px)}
.nps{display:grid;grid-template-columns:repeat(11,1fr);gap:4px}
.nps button{aspect-ratio:1;min-width:0;border-radius:10px;border:1px solid var(--line);background:var(--surface);font-weight:700;font-size:15px;cursor:pointer;padding:0;font-family:var(--bf)}
.nps button.on{color:#fff;border-color:transparent}
.nps button.on.d{background:#d92d20}.nps button.on.n{background:#f79009}.nps button.on.p{background:#12b76a}
.nps-l{display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted);margin-top:6px}
.q{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.q b{font-size:15px}
.stars{display:flex;gap:2px}
.stars button{border:0;background:none;padding:2px;cursor:pointer;color:color-mix(in srgb,var(--text) 22%,transparent)}
.stars button.on{color:#f5b301}.stars button.on svg{fill:currentColor}
.step2[hidden],.step3[hidden]{display:none}
.field textarea{border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--text);padding:12px 14px;font:16px var(--bf);min-height:96px;resize:vertical}
.thanks{text-align:center;align-items:center}
.gbox{width:100%;background:color-mix(in srgb,var(--accent) 14%,var(--surface));border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px;align-items:center}
.gbox .btn{width:100%}
.small-g{font-size:14px;color:var(--muted)}
.gift-band{display:flex;flex-direction:column;gap:2px;align-items:center;text-align:center;margin-bottom:12px;padding:14px;border-radius:16px;background:color-mix(in srgb,var(--accent) 18%,var(--surface));border:2px dashed color-mix(in srgb,var(--accent) 60%,transparent)}
.gift-band b{font-size:18px;font-family:var(--hf)}.gift-band span{font-size:13px;color:var(--muted)}
.gift-card{width:100%;display:flex;flex-direction:column;align-items:center;gap:8px;padding:20px 16px;border-radius:18px;background:color-mix(in srgb,var(--accent) 16%,var(--surface));border:2px dashed var(--accent)}
.gift-ic{font-size:44px;line-height:1}.gift-card b{font-size:19px;font-family:var(--hf)}.gift-card small{color:var(--muted)}
.gift-code{display:flex;flex-direction:column;align-items:center;margin-top:6px}.gift-code span{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted)}
.gift-code strong{font:700 28px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.18em}.gift-code em{font-style:normal;font-size:12.5px;color:var(--muted)}
@media (max-width:380px){.nps{grid-template-columns:repeat(6,1fr)}}
</style>
${header(r, s, base)}
<main class="fpage">${c.gift_on ? `<div class="gift-band">🎁 <b>${esc(c.gift_teaser)}</b><span>Responda e receba no final, qualquer que seja a sua nota.</span></div>` : ""}<form class="card" id="ff" novalidate>
<div><h1>${esc(c.title)}</h1>${c.text ? `<p class="muted" style="margin-top:6px">${esc(c.text)}</p>` : ""}</div>
<div><b>De 0 a 10, quanto você recomendaria o ${esc(r.name)} a um amigo?</b>
<div class="nps" id="nps" style="margin-top:10px">${Array.from({ length: 11 }, (_, i) => `<button type="button" data-v="${i}" class="${i <= 6 ? "d" : i <= 8 ? "n" : "p"}">${i}</button>`).join("")}</div>
<div class="nps-l"><span>Nada provável</span><span>Muito provável</span></div></div>
<div class="step2" hidden>
${qs.length ? `<div style="display:flex;flex-direction:column;gap:12px">${qs.map(q => `<div class="q"><b>${esc(q.label)}</b><div class="stars" data-q="${q.id}">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} estrela(s)">${star}</button>`).join("")}</div></div>`).join("")}</div>` : ""}
<label class="field" style="margin-top:16px"><span id="c-lab">Quer contar mais? <span class="muted" style="font-weight:400">(opcional)</span></span><textarea name="comment" maxlength="1000"></textarea></label>
</div>
${c.ask_contact ? `<div class="step3" hidden style="display:flex;flex-direction:column;gap:12px">
<p class="muted" style="font-size:14px">Se quiser que a gente te responda, deixe seu contato <i>(opcional)</i>:</p>
<label class="field">Nome<input name="name" autocomplete="name" maxlength="80"></label>
<label class="field">WhatsApp<input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(00) 00000-0000" maxlength="16"></label>
<label class="check"><input type="checkbox" name="terms"><span>Autorizo o ${esc(r.name)} a usar meu contato para responder esta avaliação${s.gtm_id && s.track_contact ? " e, de forma criptografada, para medir os anúncios do restaurante" : ""}, conforme a <a href="${base}/privacidade" target="_blank">política de privacidade</a>.</span></label>
<label class="check"><input type="checkbox" name="marketing"><span>${esc(s.wifi.marketing_text)}</span></label>
</div>` : ""}
<p class="err" hidden></p>
<button class="btn pri block step2" hidden>Enviar avaliação</button>
</form>
<div class="card thanks" id="ty" hidden><div class="ico-circle">${iconSvg("heart", 28)}</div><h1 style="font-size:32px">Obrigado!</h1><p class="muted" id="ty-t"></p>
${c.gift_on ? `<div class="gift-card" id="gift" hidden><div class="gift-ic">🎁</div><b>${esc(c.gift_text)}</b>${c.gift_rules ? `<small>${esc(c.gift_rules)}</small>` : ""}<div class="gift-code"><span>Código</span><strong id="gift-code"></strong><em id="gift-when"></em></div></div>` : ""}
${s.google_review_url ? `<div class="gbox" id="gbox" hidden><p id="gcopy" class="small-g" hidden>Copiamos seu comentário: é só colar no Google.</p>
<a class="btn pri" id="gbtn" href="${esc(s.google_review_url)}" target="_blank" rel="noopener" data-t="google_review" data-l="Avaliar no Google (pós-NPS)">${iconSvg("star", 18)} Avaliar no Google</a></div>
<a class="small-g" id="gsmall" hidden href="${esc(s.google_review_url)}" target="_blank" rel="noopener" data-t="google_review" data-l="Avaliar no Google (pós-NPS, discreto)">Também pode avaliar no Google</a>` : ""}
${s.modules.menu ? `<a class="btn out" href="${base}/cardapio?nowifi=1">${iconSvg("utensils", 18)} Ver cardápio</a>` : ""}
</div></main>
${footer(r, s, base)}
${trackScript(r, "avaliar")}
<script>
(function(){
var f=document.getElementById("ff"),E=f.elements,nps=null,rt={},TH=${jsonForScript({ p: c.thanks_promoter, o: c.thanks_other })},src=new URLSearchParams(location.search).get("src")||"";
var show=function(sel){f.querySelectorAll(sel).forEach(function(x){x.hidden=false})};
document.getElementById("nps").onclick=function(e){var b=e.target.closest("button");if(!b)return;nps=+b.dataset.v;
  this.querySelectorAll("button").forEach(function(x){x.classList.toggle("on",x===b)});
  document.getElementById("c-lab").firstChild.textContent=nps<=6?"O que podemos melhorar? ":nps<=8?"O que faltou para ser nota 10? ":"O que você mais gostou? ";
  show(".step2");show(".step3")};
f.querySelectorAll(".stars").forEach(function(g){g.onclick=function(e){var b=e.target.closest("button");if(!b)return;var n=+b.dataset.n;rt[g.dataset.q]=n;
  g.querySelectorAll("button").forEach(function(x){x.classList.toggle("on",+x.dataset.n<=n)})}});
if(E.phone)E.phone.addEventListener("input",function(){var d=E.phone.value.replace(/\\D/g,"").slice(0,11);E.phone.value=d.length<3?d:d.length<7?"("+d.slice(0,2)+") "+d.slice(2):d.length<11?"("+d.slice(0,2)+") "+d.slice(2,6)+"-"+d.slice(6):"("+d.slice(0,2)+") "+d.slice(2,7)+"-"+d.slice(7)});
var fid=null,tok=null;
f.onsubmit=function(e){e.preventDefault();var er=f.querySelector("p.err"),btn=f.querySelector("button.btn.pri");er.hidden=true;
  var fail=function(m){er.textContent=m;er.hidden=false};
  if(nps===null)return fail("Escolha uma nota de 0 a 10.");
  var ph=E.phone?E.phone.value.replace(/\\D/g,""):"";
  if(ph&&!/^\\d{10,11}$/.test(ph))return fail("WhatsApp inválido. Corrija ou deixe em branco.");
  if(ph&&!E.terms.checked)return fail("Para deixar seu contato, marque a autorização.");
  btn.disabled=true;
  fetch("/api/public/avaliar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({r:${r.id},nps:nps,ratings:rt,comment:E.comment.value.trim(),name:E["name"]?E["name"].value.trim():"",phone:ph,terms:!!(E.terms&&E.terms.checked),marketing:!!(E.marketing&&E.marketing.checked),src:src})})
  .then(function(x){return x.json().then(function(j){if(!x.ok)throw new Error(j.error||"Erro");return j})})
  .then(function(j){fid=j.id;tok=j.token;f.hidden=true;document.getElementById("ty").hidden=false;window.scrollTo(0,0);
    var gc=document.getElementById("gift");if(gc&&j.code){gc.hidden=false;document.getElementById("gift-code").textContent=j.code;document.getElementById("gift-when").textContent=new Date().toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});var gb=document.querySelector(".gift-band");if(gb)gb.hidden=true}
    var prom=nps>=9;document.getElementById("ty-t").textContent=prom?TH.p:TH.o;
    var gb=document.getElementById("gbox"),gs=document.getElementById("gsmall");
    if(prom&&gb){gb.hidden=false;var c=E.comment.value.trim();if(c&&navigator.clipboard){navigator.clipboard.writeText(c).then(function(){document.getElementById("gcopy").hidden=false}).catch(function(){})}}
    else if(gs){gs.hidden=false}
    window.__push({event:"avaliacao_enviada",nps:nps},E.terms&&E.terms.checked&&E["name"]?E["name"].value:"",E.terms&&E.terms.checked&&E.phone?E.phone.value:"");
    window.__track&&window.__track({k:"c",t:"avaliacao",l:"NPS "+nps})})
  .catch(function(x){fail(x.message)}).finally(function(){btn.disabled=false})};
document.addEventListener("click",function(e){var a=e.target.closest("#gbtn,#gsmall");if(a&&fid)fetch("/api/public/avaliar/"+fid+"/google",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:tok}),keepalive:true})});
})();
</script>
</body></html>`;
}

export function notFoundHtml() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Página não encontrada</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#111827;color:#e5e7eb;text-align:center;padding:24px}</style></head>
<body><div><h1 style="font-size:1.4rem">Página não encontrada</h1><p style="opacity:.7">Confira o endereço e tente de novo.</p></div></body></html>`;
}

/* ---------- Site do restaurante ---------- */
export function resolveTarget(target, r, s, base) {
  if (!target) return null;
  const order = s.links.find(l => l.id === s.menu.order_link && l.url);
  if (target === "menu") return s.modules.menu ? { url: `${base}/cardapio`, ext: false } : order ? { url: order.url, ext: true } : null;
  if (target === "links") return { url: `${base}/links`, ext: false };
  if (target === "maps") return mapsUrl(s) ? { url: mapsUrl(s), ext: true } : null;
  if (target === "review") return s.google_review_url ? { url: s.google_review_url, ext: true } : null;
  if (target === "wifi") return s.modules.wifi ? { url: `${base}/wifi`, ext: false } : null;
  if (target === "reservas") return s.modules.reservas ? { url: `${base}/reservas`, ext: false } : null;
  if (target === "marmita") return s.modules.marmita ? { url: `${base}/marmita`, ext: false } : null;
  if (target === "avaliar") return s.modules.avaliacao ? { url: `${base}/avaliar`, ext: false } : null;
  if (target.startsWith("link:")) { const l = s.links.find(x => x.id === target.slice(5) && x.url && !x.hidden); return l ? { url: l.url, ext: true, type: l.type } : null; }
  if (target.startsWith("sec:")) return { url: `#s-${target.slice(4)}`, ext: false };
  return null;
}
export function ctaBtn(cta, cls, r, s, base) {
  const t = cta && cta.label ? resolveTarget(cta.target, r, s, base) : null;
  if (!t) return "";
  return `<a class="btn ${cls}" href="${esc(t.url)}"${t.ext ? ` target="_blank" rel="noopener"` : ""} data-t="${esc(t.type || { review: "google_review", sec: "secao", link: "link" }[cta.target.split(":")[0]] || cta.target)}" data-l="${esc(cta.label)}">${esc(cta.label)}</a>`;
}

export function renderSite(r, s, featured, ctx) {
  const base = ctx.base, st = s.site;
  const secs = st.sections.filter(x => x.on);
  const orderLinks = s.links.filter(l => l.url && !l.hidden && LINK_MAP[l.type]?.group === "pedido");
  const mainOrder = s.links.find(l => l.id === s.menu.order_link && l.url) || orderLinks[0] || null;
  const hero = st.hero_image ? st.hero_image : r.cover ? `/u/${r.cover}` : "";
  const title = s.seo_title || `${r.name}${s.tagline ? " · " + s.tagline : ""}`;
  const map = mapsEmbed(s);
  let navItems = [];
  const h2 = (x) => x.title ? `<h2>${esc(x.title)}</h2>` : "";
  const head2 = (x) => (x.title || x.text) ? `<header class="sh">${h2(x)}${x.text ? `<p>${esc(x.text)}</p>` : ""}</header>` : "";
  const sec = x => {
    const cls = `sec${x.dark ? " dark" : ""}`;
    const cta = x.cta?.label ? `<div class="scta">${ctaBtn(x.cta, "pri", r, s, base)}</div>` : "";
    if (x.type === "cards") {
      if (!x.cards.length) return "";
      return `<section class="${cls}" id="s-${x.id}"><div class="wrap">${head2(x)}<div class="cards n${Math.min(x.cards.length, 4)}">${x.cards.map(c => `<article class="cd">${c.image ? `<div class="cm"><img src="${esc(c.image)}" alt="${esc(c.title)}" loading="lazy"></div>` : ""}<div class="cb">${c.title ? `<h3>${esc(c.title)}</h3>` : ""}${c.text ? `<p>${esc(c.text)}</p>` : ""}</div></article>`).join("")}</div>${cta}</div></section>`;
    }
    if (x.type === "featured") {
      if (!featured.length) return "";
      return `<section class="${cls}" id="s-${x.id}"><div class="wrap">${head2(x)}<div class="cards n${Math.min(featured.length, 4)}">${featured.slice(0, 8).map(it => `<article class="cd">${it.image ? `<div class="cm"><img src="/u/${esc(it.image)}" alt="${esc(it.name)}" loading="lazy"></div>` : ""}<div class="cb"><h3>${esc(it.name)}</h3>${it.description ? `<p>${esc(it.description)}</p>` : ""}${s.menu.show_prices && it.prices.length ? `<b class="pr">${it.prices.length === 1 && !it.prices[0].label ? brl(it.prices[0].price) : it.prices.map(p => `${esc(p.label)} ${brl(p.price)}`).join(" · ")}</b>` : ""}</div></article>`).join("")}</div>${cta}</div></section>`;
    }
    if (x.type === "about") {
      const img = x.images[0];
      return `<section class="${cls}" id="s-${x.id}"><div class="wrap about${img ? "" : " noimg"}"><div>${h2(x)}${x.text ? x.text.split(/\n{2,}/).map(p => `<p>${esc(p)}</p>`).join("") : ""}${cta}</div>${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}</div></section>`;
    }
    if (x.type === "gallery") {
      if (!x.images.length) return "";
      return `<section class="${cls}" id="s-${x.id}"><div class="wrap">${head2(x)}<div class="gal">${x.images.map(i => `<figure><img src="${esc(i)}" alt="" loading="lazy"></figure>`).join("")}</div>${cta}</div></section>`;
    }
    if (x.type === "order") {
      if (!orderLinks.length) return "";
      return `<section class="${cls}" id="s-${x.id}"><div class="wrap">${head2(x)}<div class="cards n${Math.min(orderLinks.length, 3)} ord">${orderLinks.map((l, i) => `<article class="cd oc${i ? "" : " main"}"><span class="oi">${iconSvg(LINK_MAP[l.type]?.icon, 26)}</span><h3>${esc(LINK_MAP[l.type]?.short || LINK_MAP[l.type]?.label)}</h3><a class="btn ${i ? "out" : "pri"} block" href="${esc(l.url)}" target="_blank" rel="noopener" data-t="${esc(l.type)}" data-l="${esc(l.label)} (site)">${esc(l.label)}</a></article>`).join("")}</div>${cta}</div></section>`;
    }
    if (x.type === "location") {
      const vip = s.links.find(l => l.type === "grupo_vip" && l.url && !l.hidden);
      return `<section class="${cls}" id="s-${x.id}"><div class="wrap loc"><div class="li">${h2(x)}${x.text ? `<p>${esc(x.text)}</p>` : ""}
${s.address ? `<p class="row">${iconSvg("map-pin", 20)}<span>${esc(s.address)}</span></p>` : ""}
${s.hours.length ? `<div class="hbox"><b class="hbt">${iconSvg("clock", 18)} Horário de funcionamento</b>${hoursTable(s)}</div>` : ""}
${s.whatsapp ? `<p class="row">${iconSvg("phone", 20)}<a href="${esc(whatsappUrl(s.whatsapp))}" target="_blank" rel="noopener" data-t="whatsapp" data-l="WhatsApp (localização)">${esc(s.whatsapp)}</a></p>` : ""}
<div class="acts">${mapsUrl(s) ? `<a class="btn pri" href="${esc(mapsUrl(s))}" target="_blank" rel="noopener" data-t="maps" data-l="Como chegar (site)">${iconSvg("navigation", 18)} Como chegar</a>` : ""}${vip ? `<a class="btn out" href="${esc(vip.url)}" target="_blank" rel="noopener" data-t="grupo_vip" data-l="${esc(vip.label)} (site)">${iconSvg("users", 18)} ${esc(vip.label)}</a>` : ""}</div></div>
${map ? `<iframe class="mapf" src="${esc(map)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe>` : ""}</div></section>`;
    }
    if (x.type === "review") {
      if (!s.google_review_url) return "";
      return `<section class="${cls} rev" id="s-${x.id}"><div class="wrap center">${iconSvg("star", 34)}${h2(x)}${x.text ? `<p>${esc(x.text)}</p>` : ""}<a class="btn pri" href="${esc(s.google_review_url)}" target="_blank" rel="noopener" data-t="google_review" data-l="Avaliar no Google (site)">Avaliar no Google</a></div></section>`;
    }
    return "";
  };
  // Renderiza antes para saber quais seções existem de fato (galeria sem fotos, destaques sem itens… somem também do menu)
  const shown = secs.map(x => ({ x, html: sec(x) })).filter(o => o.html);
  const secsHtml = shown.map(o => o.html).join("");
  const seenNav = new Set();
  navItems = shown.map(o => o.x).filter(x => x.nav && !seenNav.has(x.nav.toLowerCase()) && seenNav.add(x.nav.toLowerCase()));
  const menuInNav = seenNav.has("cardápio") || seenNav.has("cardapio");
  const jsonld = { "@context": "https://schema.org", "@type": "Restaurant", name: r.name, url: ctx.canonical || undefined, description: s.description || s.tagline || undefined,
    image: hero ? r.origin + hero : undefined, telephone: s.phone || s.whatsapp || undefined, address: s.address ? { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "BR" } : undefined,
    hasMenu: s.modules.menu ? `${ctx.canonical}/cardapio` : undefined };
  const bottomPrimary = mainOrder ? { url: mainOrder.url, label: mainOrder.label, t: mainOrder.type, ext: true } : s.modules.menu ? { url: `${base}/cardapio`, label: "Ver cardápio", t: "menu" } : null;
  return `${head(r, s, { title, description: s.seo_description || s.description || s.tagline, canonical: ctx.canonical, page: "site" })}
<script type="application/ld+json">${jsonForScript(jsonld)}</script>
<style>
.top{position:fixed;left:0;right:0;background:color-mix(in srgb,var(--hbg) 92%,transparent);backdrop-filter:blur(10px)}
.top .brand img{width:46px;height:46px}
.nav{display:flex;align-items:center;gap:22px;font-weight:600;font-size:15px}
.nav a{text-decoration:none;opacity:.9}.nav a:hover{opacity:1;color:var(--accent)}
.burger{display:none;width:42px;height:42px;border:0;background:transparent;color:var(--htext);cursor:pointer}
.hero{position:relative;min-height:min(92vh,760px);display:flex;align-items:flex-end;background:var(--hbg);color:#fff;overflow:hidden}
.hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.2) 0%,rgba(0,0,0,.25) 40%,rgba(0,0,0,.78) 100%)}
.hero .wrap{position:relative;z-index:1;padding-top:120px;padding-bottom:64px;display:flex;flex-direction:column;gap:16px;align-items:flex-start}
.hero .eb{font-weight:700;letter-spacing:.14em;text-transform:uppercase;font-size:13px;color:#fff;opacity:.85}
.hero h1{font-size:clamp(38px,7vw,76px);max-width:900px;text-wrap:balance}
.hero p.ld{font-size:clamp(16px,2vw,19px);max-width:640px;opacity:.92}
.hero .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}
.hero .btn.out{background:transparent;color:#fff;border-color:rgba(255,255,255,.55)}
.sec{padding:clamp(56px,8vw,96px) 0;scroll-margin-top:60px}
.sec.dark{background:var(--hbg);color:var(--htext)}
.sec.dark .cd{background:color-mix(in srgb,var(--htext) 7%,transparent);border-color:color-mix(in srgb,var(--htext) 14%,transparent);color:var(--htext)}
.sec.dark .cb p,.sec.dark .sh p{color:color-mix(in srgb,var(--htext) 75%,transparent)}
.sh{max-width:720px;margin-bottom:28px}.sh h2,.sec h2{font-size:clamp(30px,4.6vw,48px);text-wrap:balance}
.sh p{margin-top:10px;color:var(--muted);font-size:17px}
.cards{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.cards.n2,.cards.n1{grid-template-columns:repeat(auto-fit,minmax(280px,1fr));max-width:820px}
.cd{background:var(--surface);border:1px solid var(--line);border-radius:20px;overflow:hidden;display:flex;flex-direction:column}
.cm{aspect-ratio:4/3;overflow:hidden;background:var(--soft)}.cm img{width:100%;height:100%;object-fit:cover;transition:transform .5s}.cd:hover .cm img{transform:scale(1.05)}
.cb{padding:16px 18px 20px;display:flex;flex-direction:column;gap:6px}.cb h3{font-size:24px}.cb p{color:var(--muted);font-size:15px}
.pr{color:var(--primary);margin-top:4px}
.sec.dark .pr{color:var(--accent)}
.scta{margin-top:30px;display:flex;justify-content:center}
.oc{padding:22px;gap:12px;align-items:flex-start}.oc h3{font-size:24px}.oi{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 22%,transparent);color:var(--accent)}
.oc .btn{margin-top:auto}
.sec.dark .btn.out{background:transparent;color:var(--htext);border-color:color-mix(in srgb,var(--htext) 35%,transparent)}
.gal{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.gal figure{margin:0;aspect-ratio:1;overflow:hidden;border-radius:16px;background:var(--soft)}
.gal img{width:100%;height:100%;object-fit:cover;transition:transform .5s}.gal figure:hover img{transform:scale(1.05)}
.about{display:grid;grid-template-columns:1.1fr 1fr;gap:40px;align-items:center}.about.noimg{grid-template-columns:1fr;max-width:760px}
.about p{margin-top:14px;font-size:17px;color:var(--muted)}.sec.dark .about p{color:color-mix(in srgb,var(--htext) 78%,transparent)}
.about img{border-radius:22px;aspect-ratio:4/3;object-fit:cover;width:100%}
.loc{display:grid;grid-template-columns:1fr 1.2fr;gap:36px;align-items:center}
.li{display:flex;flex-direction:column;gap:14px}.li .row{display:flex;gap:12px;font-size:17px}.li .row svg{flex:none;color:var(--primary);margin-top:3px}
.sec.dark .li .row svg{color:var(--accent)}
.li small{color:var(--muted)}
.hbox{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:14px 16px}
.hbt{display:flex;align-items:center;gap:8px;font-size:15px;margin-bottom:4px}.hbt svg{color:var(--primary)}
.sec.dark .hbox{background:color-mix(in srgb,var(--htext) 7%,transparent);border-color:color-mix(in srgb,var(--htext) 14%,transparent);color:var(--htext)}
.sec.dark .ht,.sec.dark .hn{color:color-mix(in srgb,var(--htext) 75%,transparent)}.sec.dark .hr{border-color:color-mix(in srgb,var(--htext) 14%,transparent)}.sec.dark .hbt svg{color:var(--accent)}.li .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}
.mapf{border:0;width:100%;height:380px;border-radius:22px}
.rev{background:color-mix(in srgb,var(--accent) 16%,var(--bg))}
.rev .wrap{display:flex;flex-direction:column;align-items:center;gap:14px;max-width:680px}.rev svg{color:var(--accent)}.rev p{color:var(--muted);font-size:17px}
.foot{margin-top:0;background:var(--hbg);color:color-mix(in srgb,var(--htext) 75%,transparent);border:0}
.foot b{color:var(--htext)!important}.foot a{color:inherit}
.bbar{display:none}
@media (max-width:860px){
  .nav{display:none;position:fixed;top:60px;left:0;right:0;flex-direction:column;align-items:stretch;gap:0;background:var(--hbg);padding:8px 16px 16px;border-bottom:1px solid color-mix(in srgb,var(--htext) 15%,transparent)}
  .nav.open{display:flex}.nav a{padding:14px 4px;border-bottom:1px solid color-mix(in srgb,var(--htext) 10%,transparent)}.nav .btn{margin-top:12px;border:0}
  .burger{display:grid;place-items:center}
  .gal{grid-template-columns:1fr 1fr}
  .cards:not(.ord){grid-template-columns:1fr 1fr;gap:10px}.cards:not(.ord) .cb{padding:12px 12px 14px}.cb h3{font-size:20px}.cb p{font-size:13.5px}.about,.loc{grid-template-columns:1fr}.mapf{height:300px}
  ${st.bottom_bar && bottomPrimary ? `.bbar{display:grid;grid-template-columns:${mapsUrl(s) ? "1.4fr 1fr" : "1fr"};gap:8px;position:fixed;left:0;right:0;bottom:0;z-index:40;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--hbg);border-top:1px solid color-mix(in srgb,var(--htext) 15%,transparent)}
  .bbar .btn{min-height:46px}.bbar .btn.out{background:transparent;color:var(--htext);border-color:color-mix(in srgb,var(--htext) 35%,transparent)}
  body{padding-bottom:76px}` : ""}
}
</style>
<header class="top"><div class="wrap">
<a class="brand" href="#top">${r.logo ? `<img src="/u/${esc(r.logo)}" alt="" width="46" height="46">` : ""}<span>${esc(r.name)}</span></a><div class="sp"></div>
<nav class="nav" id="nav">${navItems.map(x => `<a href="#s-${x.id}">${esc(x.nav)}</a>`).join("")}${s.modules.menu ? `<a href="${base}/cardapio" data-t="menu" data-l="Cardápio (menu do site)">${menuInNav ? "Cardápio completo" : "Cardápio"}</a>` : ""}${s.modules.reservas ? `<a href="${base}/reservas" data-t="reservas" data-l="Reservas (menu do site)">Reservas</a>` : ""}${mainOrder ? `<a class="btn pri sm" href="${esc(mainOrder.url)}" target="_blank" rel="noopener" data-t="${esc(mainOrder.type)}" data-l="${esc(mainOrder.label)} (topo)">${esc(mainOrder.label)}</a>` : ""}</nav>
<button class="burger" aria-label="Abrir menu" aria-expanded="false" aria-controls="nav">${iconSvg("menu", 26)}</button>
</div></header>
<main id="top">
<section class="hero">${hero ? `<img src="${esc(hero)}" alt="${esc(r.name)}" fetchpriority="high">` : ""}<div class="wrap">
${st.eyebrow ? `<span class="eb">${esc(st.eyebrow)}</span>` : ""}<h1>${esc(st.title || r.name)}</h1>${st.text || s.tagline ? `<p class="ld">${esc(st.text || s.tagline)}</p>` : ""}
<div class="acts">${ctaBtn(st.cta1, "pri", r, s, base)}${ctaBtn(st.cta2, "out", r, s, base)}</div></div></section>
${secsHtml}
</main>
<footer class="foot"><div class="wrap">
${r.logo ? `<img src="/u/${esc(r.logo)}" alt="" width="64" height="64" class="flogo" style="border-radius:50%;background:#fff">` : ""}
<b>${esc(r.name)}</b>
${s.address ? `<span>${esc(s.address)}</span>` : ""}
<span>${[s.modules.menu ? `<a href="${base}/cardapio">Cardápio</a>` : "", s.modules.hub ? `<a href="${base}/links">Links</a>` : "", s.modules.wifi ? `<a href="${base}/wifi">Wi-Fi</a>` : "", s.modules.reservas ? `<a href="${base}/reservas">Reservas</a>` : "", s.modules.avaliacao ? `<a href="${base}/avaliar">Avalie-nos</a>` : "", s.instagram ? `<a href="https://www.instagram.com/${esc(s.instagram)}/" target="_blank" rel="noopener" data-t="instagram" data-l="Instagram (rodapé)">Instagram</a>` : "", `<a href="${base}/privacidade">Privacidade</a>`].filter(Boolean).join(" · ")}</span>
<span class="credit">Feito por <a href="https://example.com" target="_blank" rel="noopener">Sua Agência</a></span>
</div></footer>
${st.bottom_bar && bottomPrimary ? `<nav class="bbar"><a class="btn pri" href="${esc(bottomPrimary.url)}"${bottomPrimary.ext ? ` target="_blank" rel="noopener"` : ""} data-t="${esc(bottomPrimary.t)}" data-l="${esc(bottomPrimary.label)} (barra)">${esc(bottomPrimary.label)}</a>${mapsUrl(s) ? `<a class="btn out" href="${esc(mapsUrl(s))}" target="_blank" rel="noopener" data-t="maps" data-l="Como chegar (barra)">Como chegar</a>` : ""}</nav>` : ""}
${trackScript(r, "site")}
<script>(function(){var b=document.querySelector(".burger"),n=document.getElementById("nav");b.onclick=function(){var o=n.classList.toggle("open");b.setAttribute("aria-expanded",o)};n.addEventListener("click",function(e){if(e.target.closest("a"))n.classList.remove("open")});})();</script>
</body></html>`;
}
