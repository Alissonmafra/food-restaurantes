// Site do restaurante (modelo com fotos do espaço). Estilos: imersivo (padrão), clássico, editorial.
import { esc, head, hoursTable, trackScript, jsonForScript, isDark, mapsUrl, mapsEmbed, whatsappUrl, ctaBtn, resolveTarget } from "./render.js";
import { iconSvg, LINK_MAP, brl } from "./settings.js";

const WEEK = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** Linha de horário que vale para hoje (procura o nome do dia ou intervalos "segunda a sexta"). */
function todayHours(s) {
  const wd = new Date(Date.now() - 3 * 3600e3).getUTCDay();
  const norm = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const names = WEEK.map(norm);
  for (const h of s.hours) {
    const d = norm(h.days);
    if (/todos os dias|diariamente/.test(d) || d.includes(names[wd].slice(0, 3))) return h.time;
    const m = d.match(/(dom|seg|ter|qua|qui|sex|sab)\w*\s*(?:a|à|ate|-)\s*(dom|seg|ter|qua|qui|sex|sab)/);
    if (m) { const a = names.findIndex(n => n.startsWith(m[1])), b = names.findIndex(n => n.startsWith(m[2])); if (a >= 0 && b >= 0 && (a <= b ? wd >= a && wd <= b : wd >= a || wd <= b)) return h.time; }
  }
  return "";
}
/** Encaixe do mosaico (colunas, linhas) para a grade de 4 colunas sempre fechar sem buracos. */
function mosaicSpans(n) {
  const head = n >= 5 ? [[2, 2], [1, 1], [1, 1], [1, 1], [1, 1]] : n === 4 ? [[2, 2], [2, 1], [1, 1], [1, 1]] : n === 3 ? [[2, 2], [2, 1], [2, 1]] : n === 2 ? [[2, 2], [2, 2]] : [[4, 2]];
  const out = head.slice(0, n);
  let rest = n - out.length;
  while (rest >= 4) { out.push([1, 1], [1, 1], [1, 1], [1, 1]); rest -= 4; }
  if (rest === 1) out.push([4, 1]); else if (rest === 2) out.push([2, 1], [2, 1]); else if (rest === 3) out.push([2, 1], [1, 1], [1, 1]);
  return out;
}
const place = s => { const p = s.address.split(/\s+[—–-]\s+/); return (p[1] || p[0] || "").split(",")[0].trim(); };

/** Diferenciais automáticos a partir do que o restaurante tem ligado. */
function autoHighlights(s, base) {
  const out = [];
  const has = t => s.links.some(l => l.type === t && l.url && !l.hidden);
  if (has("delivery_proprio") || has("ifood") || has("whatsapp_pedido")) out.push({ icon: "bike", title: "Delivery", text: "Peça e receba em casa." });
  if (s.modules.reservas) out.push({ icon: "calendar-check", title: "Reservas", text: "Garanta sua mesa em poucos cliques.", href: `${base}/reservas` });
  if (s.modules.menu) out.push({ icon: "utensils", title: "Cardápio digital", text: "Veja tudo no celular, com fotos.", href: `${base}/cardapio` });
  if (s.modules.wifi) out.push({ icon: "wifi", title: "Wi-Fi grátis", text: "Conecte-se enquanto aproveita." });
  if (has("grupo_vip")) out.push({ icon: "users", title: "Grupo VIP", text: "Promoções exclusivas no WhatsApp." });
  return out.slice(0, 4);
}

export function renderSite(r, s, featured, ctx) {
  const base = ctx.base, st = s.site, style = st.style || "imersivo";
  const secs = st.sections.filter(x => x.on);
  // Fotos do espaço: biblioteca do site; sem ela, usa capa + fotos já colocadas na galeria
  const galleryImgs = secs.filter(x => x.type === "gallery").flatMap(x => x.images);
  const photos = [...new Set([...(st.photos || []), ...(st.photos?.length ? [] : galleryImgs)])];
  const heroImgs = [...new Set([st.hero_image, ...(photos.length ? photos : [r.cover ? `/u/${r.cover}` : ""])].filter(Boolean))].slice(0, 6);
  let photoCursor = 1; // fotos para banner/sobre sem foto própria (pula a do topo)
  const nextPhoto = () => photos.length ? photos[photoCursor++ % photos.length] : "";
  const orderLinks = s.links.filter(l => l.url && !l.hidden && LINK_MAP[l.type]?.group === "pedido");
  const mainOrder = s.links.find(l => l.id === s.menu.order_link && l.url) || orderLinks[0] || null;
  const title = s.seo_title || `${r.name}${s.tagline ? " · " + s.tagline : ""}`;
  const map = mapsEmbed(s);
  const darkBase = isDark(s.theme.bg);
  const sh = (x, center = false) => (x.title || x.text || x.nav) ? `<header class="sh${center ? " c" : ""} rv">${x.nav ? `<span class="eb">${esc(x.nav)}</span>` : ""}${x.title ? `<h2>${esc(x.title)}</h2>` : ""}${x.text ? `<p>${esc(x.text)}</p>` : ""}</header>` : "";
  const ctaOf = (x, cls = "pri") => x.cta?.label ? `<div class="scta rv">${ctaBtn(x.cta, cls, r, s, base)}</div>` : "";
  const price = it => s.menu.show_prices && it.prices.length ? `<span class="chip-p">${it.prices.length === 1 && !it.prices[0].label ? brl(it.prices[0].price) : it.prices.map(p => `${esc(p.label)} ${brl(p.price)}`).join(" · ")}</span>` : "";
  const card = (img, t, txt, extra = "") => `<article class="cd rv">${img ? `<div class="cm"><img src="${esc(img)}" alt="${esc(t)}" loading="lazy"></div>` : ""}<div class="cb">${t ? `<h3>${esc(t)}</h3>` : ""}${txt ? `<p>${esc(txt)}</p>` : ""}${extra}</div></article>`;

  const sec = x => {
    const cls = `sec s-${x.type}${x.dark ? " dark" : ""}`, id = `s-${x.id}`;
    if (x.type === "cards") {
      if (!x.cards.length) return "";
      return `<section class="${cls}" id="${id}"><div class="wrap">${sh(x)}<div class="cards n${Math.min(x.cards.length, 4)}">${x.cards.map(c => card(c.image, c.title, c.text)).join("")}</div>${ctaOf(x)}</div></section>`;
    }
    if (x.type === "featured") {
      if (!featured.length) return "";
      return `<section class="${cls}" id="${id}"><div class="wrap">${sh(x)}<div class="cards n${Math.min(featured.length, 4)}">${featured.slice(0, 8).map(it => card(it.image ? `/u/${it.image}` : "", it.name, it.description, price(it))).join("")}</div>${ctaOf(x)}</div></section>`;
    }
    if (x.type === "about") {
      const a = x.images[0] || nextPhoto(), b = x.images[1] || (photos.length > 2 ? nextPhoto() : "");
      return `<section class="${cls}" id="${id}"><div class="wrap about${a ? "" : " noimg"}"><div class="rv">${x.nav ? `<span class="eb">${esc(x.nav)}</span>` : ""}${x.title ? `<h2>${esc(x.title)}</h2>` : ""}${x.text ? x.text.split(/\n{2,}/).map(p => `<p>${esc(p)}</p>`).join("") : ""}${x.cta?.label ? `<div class="acts">${ctaBtn(x.cta, "pri", r, s, base)}</div>` : ""}</div>
${a ? `<div class="pics rv"><img class="p1" src="${esc(a)}" alt="" loading="lazy">${b && b !== a ? `<img class="p2" src="${esc(b)}" alt="" loading="lazy">` : ""}</div>` : ""}</div></section>`;
    }
    if (x.type === "gallery") {
      const imgs = x.images.length ? x.images : photos;
      if (!imgs.length) return "";
      return `<section class="${cls}" id="${id}"><div class="wrap">${sh(x)}<div class="mosaic rv">${(sp => imgs.slice(0, 13).map((im, i) => `<button class="mz c${sp[i][0]} r${sp[i][1]}" data-lb="${i}" aria-label="Ampliar foto ${i + 1}"><img src="${esc(im)}" alt="" loading="lazy"></button>`).join(""))(mosaicSpans(Math.min(imgs.length, 13)))}</div>${ctaOf(x)}</div>
<script type="application/json" class="lb-data">${jsonForScript(imgs.slice(0, 13))}</script></section>`;
    }
    if (x.type === "banner") {
      const img = x.images[0] || nextPhoto();
      if (!img && !x.title) return "";
      return `<section class="${cls} banner" id="${id}">${img ? `<div class="bn-img" style="background-image:url('${esc(img)}')"></div>` : ""}<div class="wrap bn-in rv">${x.nav ? `<span class="eb">${esc(x.nav)}</span>` : ""}${x.title ? `<h2>${esc(x.title)}</h2>` : ""}${x.text ? `<p>${esc(x.text)}</p>` : ""}${x.cta?.label ? `<div class="acts">${ctaBtn(x.cta, "pri", r, s, base)}</div>` : ""}</div></section>`;
    }
    if (x.type === "highlights") {
      const items = x.cards.length ? x.cards.map(c => ({ icon: c.icon || "check", title: c.title, text: c.text })) : autoHighlights(s, base);
      if (!items.length) return "";
      return `<section class="${cls}" id="${id}"><div class="wrap">${sh(x, true)}<div class="hl n${Math.min(items.length, 4)}">${items.map(h => `<${h.href ? `a href="${esc(h.href)}"` : "div"} class="hli rv"><span class="hic">${iconSvg(h.icon, 26)}</span><b>${esc(h.title)}</b>${h.text ? `<span>${esc(h.text)}</span>` : ""}</${h.href ? "a" : "div"}>`).join("")}</div></div></section>`;
    }
    if (x.type === "order") {
      if (!orderLinks.length) return "";
      return `<section class="${cls}" id="${id}"><div class="wrap">${sh(x, true)}<div class="ord n${Math.min(orderLinks.length, 3)}">${orderLinks.map((l, i) => `<a class="oc rv${i ? "" : " main"}" href="${esc(l.url)}" target="_blank" rel="noopener" data-t="${esc(l.type)}" data-l="${esc(l.label)} (site)"><span class="oi">${iconSvg(LINK_MAP[l.type]?.icon, 30)}</span><b>${esc(LINK_MAP[l.type]?.short || LINK_MAP[l.type]?.label)}</b><span class="btn ${i ? "out" : "pri"} block">${esc(l.label)}</span></a>`).join("")}</div></div></section>`;
    }
    if (x.type === "location") {
      const vip = s.links.find(l => l.type === "grupo_vip" && l.url && !l.hidden);
      return `<section class="${cls}" id="${id}"><div class="wrap loc"><div class="li rv">${x.nav ? `<span class="eb">${esc(x.nav)}</span>` : ""}${x.title ? `<h2>${esc(x.title)}</h2>` : ""}${x.text ? `<p class="lt">${esc(x.text)}</p>` : ""}
${s.address ? `<p class="row">${iconSvg("map-pin", 20)}<span>${esc(s.address)}</span></p>` : ""}
${s.whatsapp ? `<p class="row">${iconSvg("phone", 20)}<a href="${esc(whatsappUrl(s.whatsapp))}" target="_blank" rel="noopener" data-t="whatsapp" data-l="WhatsApp (localização)">${esc(s.whatsapp)}</a></p>` : ""}
${s.hours.length ? `<div class="hbox"><b class="hbt">${iconSvg("clock", 18)} Horário de funcionamento</b>${hoursTable(s)}</div>` : ""}
<div class="acts">${mapsUrl(s) ? `<a class="btn pri" href="${esc(mapsUrl(s))}" target="_blank" rel="noopener" data-t="maps" data-l="Como chegar (site)">${iconSvg("navigation", 18)} Como chegar</a>` : ""}${vip ? `<a class="btn out" href="${esc(vip.url)}" target="_blank" rel="noopener" data-t="grupo_vip" data-l="${esc(vip.label)} (site)">${iconSvg("users", 18)} ${esc(vip.label)}</a>` : ""}</div></div>
${map ? `<div class="mapw rv"><iframe class="mapf" src="${esc(map)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mapa"></iframe></div>` : ""}</div></section>`;
    }
    if (x.type === "review") {
      if (!s.google_review_url) return "";
      return `<section class="${cls} rev" id="${id}"><div class="wrap rv"><div class="stars">${iconSvg("star", 26).repeat(5)}</div>${x.title ? `<h2>${esc(x.title)}</h2>` : ""}${x.text ? `<p>${esc(x.text)}</p>` : ""}<a class="btn pri" href="${esc(s.google_review_url)}" target="_blank" rel="noopener" data-t="google_review" data-l="Avaliar no Google (site)">Avaliar no Google</a></div></section>`;
    }
    return "";
  };
  const shown = secs.map(x => ({ x, html: sec(x) })).filter(o => o.html);
  const seenNav = new Set();
  const navItems = shown.map(o => o.x).filter(x => x.nav && !["highlights", "banner"].includes(x.type) && !seenNav.has(x.nav.toLowerCase()) && seenNav.add(x.nav.toLowerCase()));
  const menuInNav = seenNav.has("cardápio") || seenNav.has("cardapio");
  const today = todayHours(s), where = place(s);
  const bottomPrimary = mainOrder ? { url: mainOrder.url, label: mainOrder.label, t: mainOrder.type, ext: true } : s.modules.menu ? { url: `${base}/cardapio`, label: s.menu.hub_label || "Ver cardápio", t: "menu" } : null;
  const jsonld = { "@context": "https://schema.org", "@type": "Restaurant", name: r.name, url: ctx.canonical || undefined, description: s.description || s.tagline || undefined,
    image: heroImgs[0] ? r.origin + heroImgs[0] : undefined, telephone: s.phone || s.whatsapp || undefined,
    address: s.address ? { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "BR" } : undefined, hasMenu: s.modules.menu ? `${ctx.canonical}/cardapio` : undefined };
  const editorial = style === "editorial";

  return `${head(r, s, { title, description: s.seo_description || s.description || s.tagline, canonical: ctx.canonical, page: "site" })}
<script type="application/ld+json">${jsonForScript(jsonld)}</script>
<style>${SITE_CSS}${editorial ? EDITORIAL_CSS : style === "classico" ? CLASSICO_CSS : ""}
${st.bottom_bar && bottomPrimary ? `@media (max-width:860px){.bbar{display:grid;grid-template-columns:${mapsUrl(s) ? "1.4fr 1fr" : "1fr"}}body{padding-bottom:76px}}` : ""}
${darkBase ? ".rev{background:color-mix(in srgb,var(--accent) 12%,var(--bg))}" : ""}</style>
<div class="st-${style}">
<header class="top" id="top-bar"><div class="wrap">
<a class="brand" href="#top">${r.logo ? `<img src="/u/${esc(r.logo)}" alt="" width="44" height="44">` : ""}<span>${esc(r.name)}</span></a><div class="sp"></div>
<nav class="nav" id="nav">${navItems.map(x => `<a href="#s-${x.id}">${esc(x.nav)}</a>`).join("")}${s.modules.menu ? `<a href="${base}/cardapio" data-t="menu" data-l="Cardápio (menu do site)">${menuInNav ? "Cardápio completo" : "Cardápio"}</a>` : ""}${s.modules.reservas ? `<a href="${base}/reservas" data-t="reservas" data-l="Reservas (menu do site)">Reservas</a>` : ""}${mainOrder ? `<a class="btn pri sm" href="${esc(mainOrder.url)}" target="_blank" rel="noopener" data-t="${esc(mainOrder.type)}" data-l="${esc(mainOrder.label)} (topo)">${esc(mainOrder.label)}</a>` : ""}</nav>
<button class="burger" aria-label="Abrir menu" aria-expanded="false" aria-controls="nav">${iconSvg("menu", 26)}</button>
</div></header>
<main id="top">
<section class="hero${heroImgs.length ? "" : " noimg"}">${r.cover_mobile && !(st.photos || []).length && !st.hero_image ? `<style>@media (max-width:600px){.hero .slide.on{background-image:url('/u/${esc(r.cover_mobile)}')!important}}</style>` : ""}
${editorial ? "" : `<div class="slides">${heroImgs.map((im, i) => `<div class="slide${i ? "" : " on"}" style="background-image:url('${esc(im)}')"></div>`).join("")}</div><div class="shade"></div>`}
<div class="wrap hero-in">
<div class="hero-txt">${st.eyebrow ? `<span class="pill-eb">${esc(st.eyebrow)}</span>` : ""}<h1>${esc(st.title || r.name)}</h1>${st.text || s.tagline ? `<p class="ld">${esc(st.text || s.tagline)}</p>` : ""}
<div class="acts">${ctaBtn(st.cta1, "pri lg", r, s, base)}${ctaBtn(st.cta2, "ghost lg", r, s, base)}</div>
${today || where ? `<div class="strip">${today ? `<span>${iconSvg("clock", 16)} Hoje: ${esc(today)}</span>` : ""}${where ? `<span>${iconSvg("map-pin", 16)} ${esc(where)}</span>` : ""}</div>` : ""}</div>
${editorial && heroImgs.length ? `<div class="hero-pic"><div class="slides">${heroImgs.map((im, i) => `<div class="slide${i ? "" : " on"}" style="background-image:url('${esc(im)}')"></div>`).join("")}</div></div>` : ""}
</div>${editorial ? "" : `<a class="scroll" href="#s-${shown[0]?.x.id || ""}" aria-label="Rolar">${iconSvg("chevron-down", 28)}</a>`}</section>
${shown.map(o => o.html).join("")}
</main>
<footer class="sfoot"><div class="wrap fgrid">
<div>${r.logo ? `<img src="/u/${esc(r.logo)}" alt="" width="64" height="64" class="flogo">` : ""}<b class="fname">${esc(r.name)}</b>${s.tagline ? `<p>${esc(s.tagline)}</p>` : ""}</div>
${s.hours.length ? `<div><b class="ft">Horário</b>${s.hours.map(h => `<p><span>${esc(h.days)}</span><br>${esc(h.time)}</p>`).join("")}</div>` : ""}
<div><b class="ft">Contato</b>${s.address ? `<p>${esc(s.address)}</p>` : ""}${s.whatsapp ? `<p><a href="${esc(whatsappUrl(s.whatsapp))}" target="_blank" rel="noopener">WhatsApp ${esc(s.whatsapp)}</a></p>` : ""}${s.instagram ? `<p><a href="https://www.instagram.com/${esc(s.instagram)}/" target="_blank" rel="noopener" data-t="instagram" data-l="Instagram (rodapé)">@${esc(s.instagram)}</a></p>` : ""}</div>
<div><b class="ft">Navegue</b>${[s.modules.menu ? `<a href="${base}/cardapio">${esc(s.menu.hub_label || "Cardápio")}</a>` : "", s.modules.reservas ? `<a href="${base}/reservas">Reservas</a>` : "", s.modules.avaliacao ? `<a href="${base}/avaliar">Avalie-nos</a>` : "", s.modules.wifi ? `<a href="${base}/wifi">Wi-Fi</a>` : "", s.modules.hub ? `<a href="${base}/links">Links</a>` : "", `<a href="${base}/privacidade">Privacidade</a>`].filter(Boolean).join("")}</div>
</div><div class="wrap fbot"><span>© ${new Date().getFullYear()} ${esc(r.name)}</span><span>Feito por <a href="https://example.com" target="_blank" rel="noopener">Sua Agência</a></span></div></footer>
${st.bottom_bar && bottomPrimary ? `<nav class="bbar"><a class="btn pri" href="${esc(bottomPrimary.url)}"${bottomPrimary.ext ? ` target="_blank" rel="noopener"` : ""} data-t="${esc(bottomPrimary.t)}" data-l="${esc(bottomPrimary.label)} (barra)">${esc(bottomPrimary.label)}</a>${mapsUrl(s) ? `<a class="btn out" href="${esc(mapsUrl(s))}" target="_blank" rel="noopener" data-t="maps" data-l="Como chegar (barra)">Como chegar</a>` : ""}</nav>` : ""}
<dialog class="lb" id="lb"><button class="lbx" data-x aria-label="Fechar">${iconSvg("x", 26)}</button><button class="lbn prev" aria-label="Anterior">${iconSvg("chevron-left", 34)}</button><img alt=""><button class="lbn next" aria-label="Próxima">${iconSvg("chevron-right", 34)}</button></dialog>
</div>
${trackScript(r, "site")}
<script>${SITE_JS}</script>
</body></html>`;
}

const SITE_CSS = `
html{scroll-padding-top:70px}
.top{position:fixed;left:0;right:0;top:0;z-index:40;background:transparent;border-color:transparent;transition:background .3s,box-shadow .3s;color:#fff}
.top.solid{background:color-mix(in srgb,var(--hbg) 94%,transparent);backdrop-filter:blur(12px);color:var(--htext);box-shadow:0 8px 30px rgba(0,0,0,.15)}
.hero.noimg~* .top,.st-editorial .top{background:var(--hbg);color:var(--htext)}
.top .wrap{height:68px}
.top .brand{font-size:21px}.top .brand img{width:44px;height:44px;box-shadow:0 2px 10px rgba(0,0,0,.2)}
.nav{display:flex;align-items:center;gap:24px;font-weight:600;font-size:15px}
.nav a{text-decoration:none;opacity:.92;position:relative}.nav a:not(.btn):hover{opacity:1}
.nav a:not(.btn)::after{content:"";position:absolute;left:0;right:0;bottom:-6px;height:2px;background:var(--accent);transform:scaleX(0);transition:transform .25s}
.nav a:not(.btn):hover::after{transform:scaleX(1)}
.burger{display:none;width:44px;height:44px;border:0;background:transparent;color:inherit;cursor:pointer}
.btn.lg{min-height:54px;padding:0 28px;font-size:16px}
.btn.ghost{background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.5);backdrop-filter:blur(6px)}
.btn.ghost:hover{background:rgba(255,255,255,.22)}
/* topo */
.hero{position:relative;min-height:100svh;display:flex;align-items:flex-end;color:#fff;overflow:hidden;background:var(--hbg)}
.slides{position:absolute;inset:0}
.slide{position:absolute;inset:-2%;background-size:cover;background-position:center;opacity:0;transition:opacity 1.6s ease;transform:scale(1.04)}
.slide.on{opacity:1;animation:kb 12s ease-out forwards}
@keyframes kb{from{transform:scale(1.04)}to{transform:scale(1.14)}}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.5) 0%,rgba(0,0,0,.25) 28%,rgba(0,0,0,.55) 58%,rgba(0,0,0,.9) 100%)}
.hero-txt h1,.hero-txt .ld,.hero-txt .strip{text-shadow:0 2px 16px rgba(0,0,0,.7),0 1px 3px rgba(0,0,0,.55)}
.hero-in{position:relative;z-index:1;padding-top:140px;padding-bottom:80px;width:100%}
.hero-txt{max-width:860px;display:flex;flex-direction:column;gap:18px;align-items:flex-start}
.pill-eb{display:inline-flex;align-items:center;height:32px;padding:0 14px;border-radius:999px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.35);backdrop-filter:blur(6px);font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.hero h1{font-size:clamp(44px,8vw,100px);line-height:.98;text-wrap:balance;text-shadow:0 4px 30px rgba(0,0,0,.25)}
.hero .ld{font-size:clamp(17px,2.1vw,21px);max-width:640px;opacity:.92}
.hero .acts{display:flex;flex-wrap:wrap;gap:12px;margin-top:6px}
.strip{display:flex;flex-wrap:wrap;gap:10px 22px;margin-top:10px;font-size:14.5px;opacity:.9}
.strip span{display:inline-flex;align-items:center;gap:8px}
.scroll{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);color:#fff;opacity:.75;animation:bob 2s ease-in-out infinite;z-index:1}
@keyframes bob{50%{transform:translate(-50%,6px)}}
.hero.noimg{min-height:70svh}
/* seções */
.sec{padding:clamp(64px,9vw,120px) 0;scroll-margin-top:68px}
.sec.dark{background:var(--hbg);color:var(--htext)}
.sh{max-width:760px;margin-bottom:36px}.sh.c{margin-left:auto;margin-right:auto;text-align:center}
.eb{display:inline-flex;align-items:center;gap:10px;font-size:13px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--primary);margin-bottom:12px}
.eb::before{content:"";width:28px;height:2px;background:currentColor}
.sh.c .eb::after{content:"";width:28px;height:2px;background:currentColor}
.sec.dark .eb,.banner .eb{color:var(--accent)}
.sec h2{font-size:clamp(32px,4.8vw,56px);line-height:1.04;text-wrap:balance}
.sh p{margin-top:14px;color:var(--muted);font-size:18px}
.sec.dark .sh p,.sec.dark .cb p{color:color-mix(in srgb,var(--htext) 75%,transparent)}
.scta{margin-top:38px;display:flex;justify-content:center}
/* cartões */
.cards{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.cards.n1,.cards.n2{max-width:860px}
.cd{position:relative;border-radius:24px;overflow:hidden;background:var(--surface);border:1px solid var(--line);display:flex;flex-direction:column;transition:transform .35s,box-shadow .35s}
.cd:hover{transform:translateY(-4px);box-shadow:0 18px 40px rgba(0,0,0,.14)}
.cm{aspect-ratio:4/5;overflow:hidden;background:var(--soft)}
.cm img{width:100%;height:100%;object-fit:cover;transition:transform .8s}
.cd:hover .cm img{transform:scale(1.06)}
.cb{padding:18px 20px 22px;display:flex;flex-direction:column;gap:8px}
.cb h3{font-size:24px}.cb p{color:var(--muted);font-size:15px}
.chip-p{align-self:flex-start;margin-top:4px;font-weight:700;color:var(--on-primary);background:var(--primary);padding:4px 12px;border-radius:999px;font-size:14px}
.sec.dark .cd{background:color-mix(in srgb,var(--htext) 6%,transparent);border-color:color-mix(in srgb,var(--htext) 12%,transparent);color:var(--htext)}
/* imersivo: título sobre a foto */
.st-imersivo .cd:has(.cm){border:0;background:#000;color:#fff;min-height:380px}
.st-imersivo .cd:has(.cm) .cm{position:absolute;inset:0;aspect-ratio:auto}
.st-imersivo .cd:has(.cm) .cm::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 35%,rgba(0,0,0,.85))}
.st-imersivo .cd:has(.cm) .cb{position:relative;margin-top:auto;z-index:1;padding:22px}
.st-imersivo .cd:has(.cm) .cb p{color:rgba(255,255,255,.85)}
/* sobre */
.about{display:grid;grid-template-columns:1fr 1.05fr;gap:clamp(32px,6vw,80px);align-items:center}.about.noimg{grid-template-columns:1fr;max-width:780px}
.about p{margin-top:16px;font-size:18px;color:var(--muted)}.sec.dark .about p{color:color-mix(in srgb,var(--htext) 78%,transparent)}
.about .acts{margin-top:24px}
.pics{position:relative;padding:0 0 12% 12%}
.pics .p1{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:28px;box-shadow:0 30px 60px rgba(0,0,0,.2)}
.pics .p2{position:absolute;left:0;bottom:0;width:48%;aspect-ratio:1;object-fit:cover;border-radius:22px;border:6px solid var(--bg);box-shadow:0 20px 40px rgba(0,0,0,.25)}
.sec.dark .pics .p2{border-color:var(--hbg)}
/* galeria em mosaico */
.mosaic{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:clamp(140px,17vw,230px);gap:12px;grid-auto-flow:dense}
.mz{padding:0;border:0;border-radius:18px;overflow:hidden;cursor:zoom-in;background:var(--soft);position:relative}
.mz img{width:100%;height:100%;object-fit:cover;transition:transform .8s}
.mz:hover img{transform:scale(1.06)}
.mz.c2{grid-column:span 2}.mz.c4{grid-column:span 4}.mz.r2{grid-row:span 2}
/* banner */
.banner{position:relative;color:#fff;overflow:hidden;min-height:clamp(380px,60vh,620px);display:flex;align-items:center;background:var(--hbg)}
.bn-img{position:absolute;inset:0;background-size:cover;background-position:center;background-attachment:fixed}
.banner::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.25))}
.bn-in{position:relative;z-index:2;max-width:760px}
.banner h2{font-size:clamp(36px,6vw,72px)}.banner p{font-size:19px;opacity:.9;margin-top:14px;max-width:600px}
.banner .acts{margin-top:26px}
/* diferenciais */
.s-highlights{padding:clamp(48px,6vw,80px) 0}
.hl{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.hl.n1{max-width:360px;margin:0 auto}.hl.n2{max-width:720px;margin:0 auto}.hl.n3{max-width:1000px;margin:0 auto}
.hl.n1 .hli,.hl.n2 .hli,.hl.n3 .hli{align-items:center;text-align:center}
.hli{display:flex;flex-direction:column;gap:6px;align-items:flex-start;padding:24px;border-radius:22px;background:var(--surface);border:1px solid var(--line);text-decoration:none;transition:transform .3s,box-shadow .3s}
a.hli:hover{transform:translateY(-3px);box-shadow:0 14px 30px rgba(0,0,0,.1)}
.hic{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary);margin-bottom:8px}
.hli b{font-size:18px;font-family:var(--hf)}.hli span:last-child{color:var(--muted);font-size:14.5px}
.sec.dark .hli{background:color-mix(in srgb,var(--htext) 6%,transparent);border-color:color-mix(in srgb,var(--htext) 12%,transparent)}
.sec.dark .hic{color:var(--accent);background:color-mix(in srgb,var(--accent) 16%,transparent)}
/* pedir */
.ord{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));max-width:980px;margin:0 auto}
.oc{display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:30px 24px;border-radius:24px;background:var(--surface);border:1px solid var(--line);text-decoration:none;transition:transform .3s,box-shadow .3s}
.oc:hover{transform:translateY(-4px);box-shadow:0 18px 40px rgba(0,0,0,.14)}
.oc.main{border:2px solid var(--primary)}
.oc b{font-size:22px;font-family:var(--hf)}
.oi{width:64px;height:64px;border-radius:20px;display:grid;place-items:center;background:color-mix(in srgb,var(--primary) 14%,transparent);color:var(--primary)}
.sec.dark .oc{background:color-mix(in srgb,var(--htext) 6%,transparent);border-color:color-mix(in srgb,var(--htext) 12%,transparent);color:var(--htext)}
.sec.dark .oc.main{border-color:var(--accent)}.sec.dark .oi{color:var(--accent);background:color-mix(in srgb,var(--accent) 16%,transparent)}
.sec.dark .btn.out{background:transparent;color:var(--htext);border-color:color-mix(in srgb,var(--htext) 35%,transparent)}
/* localização */
.loc{display:grid;grid-template-columns:1fr 1.15fr;gap:clamp(28px,5vw,64px);align-items:center}
.li{display:flex;flex-direction:column;gap:16px}.li .lt{color:var(--muted);font-size:17px}
.li .row{display:flex;gap:12px;font-size:17px}.li .row svg{flex:none;color:var(--primary);margin-top:3px}
.li .acts{display:flex;flex-wrap:wrap;gap:10px}
.hbox{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:16px 18px}
.hbt{display:flex;align-items:center;gap:8px;font-size:15px;margin-bottom:4px}.hbt svg{color:var(--primary)}
.mapw{border-radius:28px;overflow:hidden;box-shadow:0 30px 60px rgba(0,0,0,.18);border:6px solid var(--surface)}
.mapf{border:0;width:100%;height:460px;display:block}
.sec.dark .li .row svg,.sec.dark .hbt svg{color:var(--accent)}
.sec.dark .hbox{background:color-mix(in srgb,var(--htext) 7%,transparent);border-color:color-mix(in srgb,var(--htext) 14%,transparent);color:var(--htext)}
.sec.dark .ht,.sec.dark .hn,.sec.dark .lt{color:color-mix(in srgb,var(--htext) 75%,transparent)}.sec.dark .hr{border-color:color-mix(in srgb,var(--htext) 14%,transparent)}
/* avaliação */
.rev{background:color-mix(in srgb,var(--accent) 14%,var(--bg));text-align:center}
.rev .wrap{display:flex;flex-direction:column;align-items:center;gap:16px;max-width:720px}
.stars{display:flex;gap:4px;color:#f5b301}.stars svg{fill:currentColor}
.rev p{color:var(--muted);font-size:18px}
/* rodapé */
.sfoot{background:var(--hbg);color:color-mix(in srgb,var(--htext) 72%,transparent);padding:64px 0 0;font-size:15px}
.fgrid{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:36px}
.flogo{border-radius:50%;background:#fff;margin-bottom:12px}
.fname{display:block;color:var(--htext);font-family:var(--hf);font-size:24px;margin-bottom:6px}
.ft{display:block;color:var(--htext);margin-bottom:12px;font-size:13px;letter-spacing:.14em;text-transform:uppercase}
.sfoot p{margin-bottom:10px}.sfoot p span{color:var(--htext);font-weight:600}
.sfoot a{display:block;text-decoration:none;margin-bottom:8px}.sfoot a:hover{color:var(--htext)}
.fbot{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:22px 16px 30px;margin-top:40px;border-top:1px solid color-mix(in srgb,var(--htext) 14%,transparent);font-size:13px}
.fbot a{display:inline}
/* barra no celular */
.bbar{display:none;gap:8px;position:fixed;left:0;right:0;bottom:0;z-index:40;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--hbg);border-top:1px solid color-mix(in srgb,var(--htext) 15%,transparent)}
.bbar .btn{min-height:46px}.bbar .btn.out{background:transparent;color:var(--htext);border-color:color-mix(in srgb,var(--htext) 35%,transparent)}
/* galeria ampliada */
.lb{width:100vw;height:100dvh;max-width:none;max-height:none;border-radius:0;background:rgba(0,0,0,.94);display:none;align-items:center;justify-content:center;padding:0}
.lb[open]{display:flex}
.lb img{max-width:92vw;max-height:86dvh;object-fit:contain;border-radius:8px}
.lbx,.lbn{position:absolute;border:0;background:rgba(255,255,255,.12);color:#fff;border-radius:50%;width:52px;height:52px;display:grid;place-items:center;cursor:pointer}
.lbx{top:16px;right:16px}.lbn.prev{left:16px}.lbn.next{right:16px}
/* animação ao rolar */
.rv{opacity:0;transform:translateY(26px);transition:opacity .8s ease,transform .8s ease}
.rv.in{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.rv{opacity:1;transform:none;transition:none}.slide.on{animation:none}.scroll{animation:none}.bn-img{background-attachment:scroll}}
@media (max-width:860px){
  .nav{display:none;position:fixed;top:68px;left:0;right:0;flex-direction:column;align-items:stretch;gap:0;background:var(--hbg);color:var(--htext);padding:8px 16px 16px}
  .nav.open{display:flex}.nav a{padding:14px 4px;border-bottom:1px solid color-mix(in srgb,var(--htext) 10%,transparent)}.nav a::after{display:none}.nav .btn{margin-top:12px;border:0}
  .burger{display:grid;place-items:center}
  .about,.loc{grid-template-columns:1fr}.pics{padding:0 0 14% 14%}
  .mosaic{grid-template-columns:repeat(2,1fr);grid-auto-rows:150px}.mz.c4{grid-column:span 2}.mz.c1.r1:nth-last-child(1):nth-child(even){grid-column:span 2}
  .cards:not(.n1){display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;margin:0 -16px;padding:0 16px 10px;scrollbar-width:none}
  .cards:not(.n1)::-webkit-scrollbar{display:none}.cards:not(.n1)>.cd{flex:0 0 76%;scroll-snap-align:start}
  .st-imersivo .cd:has(.cm){min-height:260px}.cb{padding:14px}.cb h3{font-size:19px}.cb p{font-size:13.5px}
  .fgrid{grid-template-columns:1fr 1fr}.mapf{height:320px}
  .bn-img{background-attachment:scroll}.hero-in{padding-bottom:64px}
}
@media (max-width:480px){.fgrid{grid-template-columns:1fr}}
`;

const CLASSICO_CSS = `
.cm{aspect-ratio:4/3}.cd{border-radius:18px}
.hero h1{font-size:clamp(40px,7vw,80px)}
.pics .p1{aspect-ratio:4/3}
`;

const EDITORIAL_CSS = `
.top{position:sticky;background:var(--bg);color:var(--text);border-bottom:1px solid var(--line)}
.top.solid{background:color-mix(in srgb,var(--bg) 94%,transparent);color:var(--text)}
.hero{min-height:auto;background:var(--bg);color:var(--text);align-items:stretch}
.hero-in{display:grid;grid-template-columns:1fr 1.1fr;gap:clamp(28px,5vw,72px);align-items:center;padding-top:clamp(40px,7vw,90px);padding-bottom:clamp(48px,7vw,96px)}
.hero h1{text-shadow:none;font-size:clamp(42px,6.5vw,86px);font-weight:600}
.pill-eb{background:transparent;border-color:var(--line);color:var(--primary);backdrop-filter:none}
.btn.ghost{background:transparent;color:var(--text);border-color:var(--line)}
.hero-pic{position:relative;aspect-ratio:4/5;border-radius:4px;overflow:hidden}
.hero-pic .slide{inset:0}
.strip{color:var(--muted);opacity:1}
.sec{border-top:1px solid var(--line)}
.eb::before{width:40px;height:1px}
.cd,.hli,.oc,.mz,.mapw,.hbox{border-radius:4px}.pics .p1,.pics .p2{border-radius:2px}
.cd:hover{box-shadow:none}.cd{border:0;background:transparent}.cb{padding:16px 0 0}
.cm{aspect-ratio:3/4}
.chip-p{background:transparent;color:var(--primary);padding:0;border-radius:0;font-size:16px}
@media (max-width:860px){.hero-in{grid-template-columns:1fr}.hero-pic{order:-1;aspect-ratio:4/3}}
`;

const SITE_JS = `(function(){
var top=document.getElementById("top-bar"),b=document.querySelector(".burger"),n=document.getElementById("nav");
var onS=function(){top.classList.toggle("solid",window.scrollY>40||n.classList.contains("open"))};onS();window.addEventListener("scroll",onS,{passive:true});
b.onclick=function(){var o=n.classList.toggle("open");b.setAttribute("aria-expanded",o);onS()};n.addEventListener("click",function(e){if(e.target.closest("a")){n.classList.remove("open");onS()}});
document.querySelectorAll(".slides").forEach(function(box){var sl=box.querySelectorAll(".slide");if(sl.length<2||matchMedia("(prefers-reduced-motion: reduce)").matches)return;var i=0;
  setInterval(function(){sl[i].classList.remove("on");i=(i+1)%sl.length;sl[i].classList.add("on")},6000)});
if("IntersectionObserver" in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}})},{rootMargin:"0px 0px -8% 0px"});
  document.querySelectorAll(".rv").forEach(function(el){io.observe(el)})}else document.querySelectorAll(".rv").forEach(function(el){el.classList.add("in")});
var lb=document.getElementById("lb"),li=lb.querySelector("img"),imgs=[],k=0;
var show=function(){li.src=imgs[k]};
document.querySelectorAll(".s-gallery").forEach(function(sec){var data=JSON.parse(sec.querySelector(".lb-data").textContent);
  sec.querySelectorAll("[data-lb]").forEach(function(btn){btn.onclick=function(){imgs=data;k=+btn.dataset.lb;show();lb.showModal()}})});
lb.querySelector(".prev").onclick=function(){k=(k-1+imgs.length)%imgs.length;show()};
lb.querySelector(".next").onclick=function(){k=(k+1)%imgs.length;show()};
lb.querySelector("[data-x]").onclick=function(){lb.close()};
lb.addEventListener("click",function(e){if(e.target===lb)lb.close()});
lb.addEventListener("keydown",function(e){if(e.key==="ArrowLeft")lb.querySelector(".prev").click();if(e.key==="ArrowRight")lb.querySelector(".next").click()});
})();`;
