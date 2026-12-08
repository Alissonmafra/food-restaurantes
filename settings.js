import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as si from "simple-icons";

/* ---------- Ícones (lucide + marcas) ---------- */
const LUCIDE_DIR = path.resolve("node_modules/lucide-static/icons");
const cache = new Map();
export function iconSvg(name, size = 20) {
  const key = `${name}|${size}`;
  if (cache.has(key)) return cache.get(key);
  let svg = "";
  if (name?.startsWith("si:")) {
    const d = si[`si${name.slice(3)}`]?.path;
    if (d) svg = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
  } else if (name && /^[a-z0-9-]+$/.test(name)) {
    try {
      const raw = fs.readFileSync(path.join(LUCIDE_DIR, `${name}.svg`), "utf8");
      const inner = raw.slice(raw.indexOf(">", raw.indexOf("<svg")) + 1, raw.lastIndexOf("</svg>")).trim();
      svg = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    } catch { /* ícone inexistente */ }
  }
  if (!svg && name !== "link") svg = iconSvg("link", size);
  cache.set(key, svg);
  return svg;
}

/* ---------- Links de pedido / contato ---------- */
// group: pedido (marketplaces e cardápio de delivery), contato, outro
export const LINK_TYPES = [
  { type: "delivery_proprio", label: "Delivery (cardápio próprio)", short: "Delivery", icon: "bike", group: "pedido", button: "Pedir pelo delivery", hint: "Link do cardápio de delivery (CardápioWeb, Anota AI, Goomer, site próprio…)" },
  { type: "whatsapp_pedido", label: "Pedido pelo WhatsApp", short: "Pedido pelo WhatsApp", icon: "si:Whatsapp", group: "pedido", button: "Pedir pelo WhatsApp", hint: "Número com DDD. O cliente abre o WhatsApp com “Quero fazer um pedido” escrito." },
  { type: "ifood", label: "iFood", icon: "si:Ifood", group: "pedido", button: "Pedir no iFood" },
  { type: "rappi", label: "Rappi", icon: "shopping-bag", group: "pedido", button: "Pedir no Rappi" },
  { type: "aiqfome", label: "aiqfome", icon: "shopping-bag", group: "pedido", button: "Pedir no aiqfome" },
  { type: "99food", label: "99Food", icon: "shopping-bag", group: "pedido", button: "Pedir no 99Food" },
  { type: "whatsapp", label: "WhatsApp", icon: "si:Whatsapp", group: "contato", button: "Falar no WhatsApp", hint: "Número com DDD ou link wa.me" },
  { type: "reserva", label: "Reservas (link externo)", icon: "calendar-check", group: "contato", button: "Reservar mesa" },
  { type: "grupo_vip", label: "Grupo VIP / promoções", icon: "users", group: "contato", button: "Entrar no grupo VIP" },
  { type: "instagram", label: "Instagram", icon: "si:Instagram", group: "contato", button: "Instagram", hint: "@usuario ou link" },
  { type: "tiktok", label: "TikTok", icon: "si:Tiktok", group: "contato", button: "TikTok", hint: "@usuario ou link do perfil" },
  { type: "youtube", label: "YouTube", icon: "si:Youtube", group: "contato", button: "YouTube", hint: "Link do canal ou do vídeo" },
  { type: "telefone", label: "Telefone", icon: "phone", group: "contato", button: "Ligar" },
  { type: "site", label: "Site", icon: "globe", group: "outro", button: "Visitar o site" },
  { type: "outro", label: "Link personalizado", icon: "link", group: "outro", button: "Abrir" },
];
export const LINK_MAP = Object.fromEntries(LINK_TYPES.map(t => [t.type, t]));

export function normalizeUrl(type, raw) {
  const v = String(raw || "").trim();
  if (!v) return "";
  if ((type === "whatsapp" || type === "whatsapp_pedido") && /^[\d\s()+-]{8,}$/.test(v)) {
    let d = v.replace(/\D/g, "");
    if (d.length <= 11) d = "55" + d;
    return `https://wa.me/${d}${type === "whatsapp_pedido" ? `?text=${encodeURIComponent("Olá! Quero fazer um pedido.")}` : ""}`;
  }
  if (type === "telefone" && /^[\d\s()+-]{8,}$/.test(v)) return `tel:+${v.replace(/\D/g, "").replace(/^(?!55)/, "55")}`;
  if (type === "instagram" && /^@?[\w.]{2,30}$/.test(v)) return `https://www.instagram.com/${v.replace(/^@/, "")}/`;
  if (type === "tiktok" && /^@?[\w.]{2,30}$/.test(v)) return `https://www.tiktok.com/@${v.replace(/^@/, "")}`;
  if (type === "youtube" && /^@[\w.-]{2,40}$/.test(v)) return `https://www.youtube.com/${v}`;
  if (/^(https?:|tel:|mailto:)/i.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)) return `https://${v}`;
  return "";
}

/* ---------- Visual ---------- */
export const FONTS = ["Inter", "Poppins", "Montserrat", "DM Sans", "Work Sans", "Plus Jakarta Sans", "Figtree", "Nunito", "Lato", "Raleway",
  "Bebas Neue", "Oswald", "Anton", "Playfair Display", "Cormorant Garamond", "DM Serif Display", "Fraunces", "Lobster", "Pacifico", "Space Grotesk"];

export const THEME_PRESETS = {
  restaurante: { label: "Restaurante", bg: "#faf7f2", surface: "#ffffff", text: "#2a2420", primary: "#8c2f1b", primary_text: "#ffffff", accent: "#d9a441", header_bg: "#2a2420", header_text: "#faf7f2", heading_font: "Playfair Display", body_font: "Lato" },
  lanchonete: { label: "Lanchonete", bg: "#fff8e7", surface: "#ffffff", text: "#2b2b2b", primary: "#e63946", primary_text: "#ffffff", accent: "#ffb703", header_bg: "#e63946", header_text: "#ffffff", heading_font: "Poppins", body_font: "Nunito" },
  boteco: { label: "Boteco", bg: "#f6f0e2", surface: "#ffffff", text: "#1e2a24", primary: "#1f4d3a", primary_text: "#ffffff", accent: "#f2b705", header_bg: "#1f4d3a", header_text: "#f6f0e2", heading_font: "Bebas Neue", body_font: "Inter" },
  sushi: { label: "Japonês", bg: "#0f0f10", surface: "#1a1a1c", text: "#f2efe9", primary: "#d32f2f", primary_text: "#ffffff", accent: "#e8c48a", header_bg: "#0f0f10", header_text: "#f2efe9", heading_font: "DM Serif Display", body_font: "Inter" },
  pizzaria: { label: "Pizzaria", bg: "#fff8f0", surface: "#ffffff", text: "#2b1a12", primary: "#c62828", primary_text: "#ffffff", accent: "#2e7d32", header_bg: "#2b1a12", header_text: "#fff8f0", heading_font: "Oswald", body_font: "Lato" },
  cafe: { label: "Café", bg: "#f5efe6", surface: "#ffffff", text: "#3b2a20", primary: "#6f4e37", primary_text: "#ffffff", accent: "#c8a27a", header_bg: "#3b2a20", header_text: "#f5efe6", heading_font: "Playfair Display", body_font: "DM Sans" },
  hamburgueria: { label: "Hamburgueria", bg: "#111111", surface: "#1c1c1c", text: "#f5f5f5", primary: "#ffb703", primary_text: "#111111", accent: "#fb8500", header_bg: "#111111", header_text: "#f5f5f5", heading_font: "Anton", body_font: "Poppins" },
  leve: { label: "Leve", bg: "#f7f7f5", surface: "#ffffff", text: "#1f2328", primary: "#2f6f4f", primary_text: "#ffffff", accent: "#e0a526", header_bg: "#ffffff", header_text: "#1f2328", heading_font: "Fraunces", body_font: "Figtree" },
};
const THEME_KEYS = ["bg", "surface", "text", "primary", "primary_text", "accent", "header_bg", "header_text"];
const HEX = /^#[0-9a-f]{6}$/i;
export const GTM_RE = /^GTM-[A-Z0-9]{4,10}$/;

export const CONSENT_VERSION = "2026-12-02";

export const MENU_TAGS = [
  { id: "carne", label: "Carne" }, { id: "frango", label: "Frango" }, { id: "peixe", label: "Peixe" }, { id: "frutos-do-mar", label: "Frutos do mar" },
  { id: "vegetariano", label: "Vegetariano" }, { id: "vegano", label: "Vegano" }, { id: "sem-gluten", label: "Sem glúten" },
  { id: "sem-lactose", label: "Sem lactose" }, { id: "picante", label: "Picante" }, { id: "novidade", label: "Novidade" },
  { id: "mais-pedido", label: "Mais pedido" }, { id: "compartilhar", label: "Para compartilhar" },
];
const TAG_IDS = new Set(MENU_TAGS.map(t => t.id));

export function defaultSettings(name = "") {
  return {
    tagline: "", description: "",
    phone: "", whatsapp: "", instagram: "", email: "",
    address: "", maps_query: "", google_review_url: "",
    hours: [], hours_note: "",
    links: [],
    modules: { hub: true, menu: true, wifi: false, site: false, reservas: false, avaliacao: false, marmita: false },
    reservas: defaultReservas(),
    marmita: defaultMarmita(),
    avaliacao: defaultAvaliacao(),
    hub: { order: [], off: [], show_hours: true, show_map: true, layout: "classico", styles: {}, show_photos: true },
    salao: { title: "", text: "Escolha uma opção abaixo. Bom apetite!", show_menu: true, show_wifi: true, show_avaliar: true, show_google: true },
    site: defaultSite(),
    menu: { title: "Cardápio", intro: "", show_prices: true, order_link: "", note: "", hub_label: "Cardápio do salão", review: "google", review_card: true, review_sticky: true, review_text: "Gostou? Sua avaliação no Google ajuda muito a gente!" },
    wifi: { ssid: "", password: "", popup: true, title: "Wi-Fi grátis", text: "Deixe seu nome e WhatsApp para liberar a senha da rede.", marketing_text: "Quero receber novidades e promoções pelo WhatsApp." },
    legal: { company: name, cnpj: "", contact_email: "" },
    theme: { ...THEME_PRESETS.leve },
    gtm_id: "", track_contact: true, seo_title: "", seo_description: "",
  };
}

/* ---------- Página de links: ordem e visibilidade dos botões ---------- */
// Botões automáticos: menu (cardápio do salão), reservas, wifi, avaliar (NPS), google (avaliar no Google). Links: "link:<id>".
export const HUB_AUTO = ["menu", "marmita", "reservas", "wifi", "avaliar", "google"];
const HUB_KEY = /^(menu|marmita|reservas|wifi|avaliar|google|link:[a-f0-9]{8})$/;
function cleanHub(x) {
  x = x && typeof x === "object" ? x : {};
  const keys = v => [...new Set((Array.isArray(v) ? v : []).filter(k => HUB_KEY.test(k || "")))].slice(0, 60);
  const styles = {};
  for (const [k, v] of Object.entries(x.styles && typeof x.styles === "object" ? x.styles : {}).slice(0, 60)) if (HUB_KEY.test(k) && ["cheio", "destaque", "contorno"].includes(v)) styles[k] = v;
  return { order: keys(x.order), off: keys(x.off).filter(k => !k.startsWith("link:")), show_hours: x.show_hours !== false, show_map: x.show_map !== false,
    layout: x.layout === "vitrine" ? "vitrine" : "classico", styles, show_photos: x.show_photos !== false };
}
/** Ordem completa dos botões (inclui os indisponíveis). Sem ordem salva, segue o padrão antigo. */
export function hubOrder(s) {
  const lk = l => `link:${l.id}`;
  const def = ["menu", "marmita", ...s.links.filter(l => l.highlight).map(lk), "reservas", "wifi", ...s.links.filter(l => !l.highlight).map(lk), "avaliar", "google"];
  const saved = s.hub.order.filter(k => def.includes(k));
  return [...saved, ...def.filter(k => !saved.includes(k))];
}
/** Botão automático desligado? Sem nada salvo: "Avaliar no Google" some quando a avaliação interna está ligada (ela já leva ao Google). */
export function hubOff(s, key) {
  if (s.hub.order.length || s.hub.off.length) return s.hub.off.includes(key);
  return key === "google" && s.modules.avaliacao;
}

/* ---------- Avaliação interna (NPS) ---------- */
export const FB_QUESTIONS = [
  { id: "comida", label: "Comida" }, { id: "atendimento", label: "Atendimento" }, { id: "ambiente", label: "Ambiente" },
  { id: "tempo", label: "Tempo de espera" }, { id: "limpeza", label: "Limpeza" }, { id: "preco", label: "Preço" }, { id: "bebidas", label: "Bebidas" },
];
const FBQ = new Set(FB_QUESTIONS.map(q => q.id));
export function defaultAvaliacao() {
  return {
    title: "Como foi sua experiência?", text: "Leva 30 segundos e ajuda muito a gente a melhorar.",
    questions: ["comida", "atendimento", "ambiente", "tempo"], ask_contact: true,
    thanks_promoter: "Que bom que você gostou! Pode contar isso no Google? Sua avaliação ajuda muita gente a nos conhecer.",
    thanks_other: "Obrigado pela sinceridade. O gerente vai ler sua resposta hoje mesmo.",
    alert_phones: "", alert_max: 6,
  };
}
export function cleanAvaliacao(x) {
  const d = defaultAvaliacao();
  if (!x || typeof x !== "object") return d;
  const n = Math.round(Number(x.alert_max));
  return {
    title: str(x.title, 80) || d.title, text: str(x.text, 300),
    questions: [...new Set((Array.isArray(x.questions) ? x.questions : d.questions).filter(q => FBQ.has(q)))].slice(0, 7),
    ask_contact: x.ask_contact !== false,
    gift_on: !!x.gift_on, gift_teaser: str(x.gift_teaser, 80) || "Avalie e ganhe um brinde!", gift_text: str(x.gift_text, 200) || "Você ganhou um brinde! Mostre esta tela ao garçom.", gift_rules: str(x.gift_rules, 200),
    thanks_promoter: str(x.thanks_promoter, 300) || d.thanks_promoter, thanks_other: str(x.thanks_other, 300) || d.thanks_other,
    alert_phones: str(x.alert_phones, 200), alert_max: Number.isFinite(n) ? Math.min(Math.max(n, -1), 10) : 6,
  };
}

/* ---------- Reservas ---------- */
export const RES_VARS = ["nome", "data", "hora", "pessoas", "restaurante", "codigo", "motivo", "observacoes"];
export function defaultReservas() {
  return {
    title: "Reserve sua mesa", text: "Faça sua reserva com antecedência. Você recebe a confirmação pelo WhatsApp.",
    rules: "", step: 30,
    // Horário por dia da semana (0 = domingo). Até 2 turnos por dia; sem turno = fechado para reservas.
    schedule: [0, 1, 2, 3, 4, 5, 6].map(day => ({ day, shifts: [{ start: "18:00", end: "22:00" }] })),
    min_hours: 2, max_days: 30, max_people: 20, alert_phones: "", send_whatsapp: true, closed: [],
    msg_received: "Olá, {nome}! Recebemos seu pedido de reserva no {restaurante} para {data} às {hora}, {pessoas} pessoa(s). Em breve confirmamos por aqui. Código: {codigo}",
    msg_confirmed: "✅ Reserva confirmada, {nome}! {restaurante}, {data} às {hora}, {pessoas} pessoa(s). Te esperamos! Se precisar cancelar, é só responder esta mensagem.",
    msg_declined: "Olá, {nome}. Infelizmente não conseguimos confirmar sua reserva no {restaurante} para {data} às {hora}. {motivo} Se quiser, tente outro horário.",
  };
}
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function cleanReservas(x) {
  const d = defaultReservas();
  if (!x || typeof x !== "object") return d;
  const num = (v, min, max, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : def; };
  return {
    title: str(x.title, 80) || d.title, text: str(x.text, 300), rules: str(x.rules, 600),
    schedule: cleanSchedule(x),
    step: [15, 30, 60].includes(Number(x.step)) ? Number(x.step) : 30,
    min_hours: num(x.min_hours, 0, 72, 2), max_days: num(x.max_days, 1, 180, 30), max_people: num(x.max_people, 1, 200, 20),
    alert_phones: str(x.alert_phones, 200), send_whatsapp: x.send_whatsapp !== false, wa_fallback: x.wa_fallback !== false,
    msg_received: str(x.msg_received, 600) || d.msg_received, msg_confirmed: str(x.msg_confirmed, 600) || d.msg_confirmed, msg_declined: str(x.msg_declined, 600) || d.msg_declined,
    closed: cleanClosed(x.closed),
  };
}
/** Datas fechadas para reserva (agenda cheia, evento…): [{date, times: [] = dia inteiro, note}]. Some sozinho depois que a data passa. */
export function cleanClosed(v) {
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), out = new Map();
  for (const c of Array.isArray(v) ? v : []) {
    const date = String(c?.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < hoje) continue;
    const times = [...new Set((Array.isArray(c.times) ? c.times : []).filter(t => HHMM.test(t || "")))].sort().slice(0, 96);
    out.set(date, { date, times, note: str(c.note, 120) });
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 200);
}
/** Fechamento que vale para a data/horário (ou null). */
export function closedFor(r, date, time) {
  const c = (r.closed || []).find(x => x.date === date);
  return c && (!c.times.length || !time || c.times.includes(time)) ? c : null;
}
/** Agenda semanal. Aceita o formato antigo (days + start/end iguais para todos os dias). */
function cleanSchedule(x) {
  // fim menor que o início = passa da meia-noite (ex.: 18:00 às 00:00 ou 19:00 às 01:00) — é válido
  const ok = sh => sh && HHMM.test(sh.start || "") && HHMM.test(sh.end || "") && sh.start !== sh.end;
  if (Array.isArray(x.schedule)) {
    const by = new Map(x.schedule.filter(d => Number.isInteger(+d?.day) && +d.day >= 0 && +d.day <= 6).map(d => [+d.day, d]));
    return [0, 1, 2, 3, 4, 5, 6].map(day => ({ day, shifts: (Array.isArray(by.get(day)?.shifts) ? by.get(day).shifts : []).filter(ok).slice(0, 2).map(sh => ({ start: sh.start, end: sh.end })).sort((a, b) => a.start.localeCompare(b.start)) }));
  }
  const days = Array.isArray(x.days) ? x.days.map(Number) : [0, 1, 2, 3, 4, 5, 6];
  const sh = { start: HHMM.test(x.start || "") ? x.start : "18:00", end: HHMM.test(x.end || "") ? x.end : "22:00" };
  return [0, 1, 2, 3, 4, 5, 6].map(day => ({ day, shifts: days.includes(day) && ok(sh) ? [sh] : [] }));
}
/** Horários (HH:MM) de um dia da semana, somando os turnos, conforme o intervalo. */
export function slotsFor(r, weekday) {
  const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3);
  const out = new Set();
  for (const sh of r.schedule.find(d => d.day === weekday)?.shifts || [])
    // turno que passa da meia-noite: os horários vão até 23h59 desse dia (reserva depois da meia-noite não entra)
    for (let m = toMin(sh.start), e = toMin(sh.end) <= toMin(sh.start) ? 23 * 60 + 59 : toMin(sh.end); m <= e; m += r.step) out.add(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return [...out].sort();
}
export function fillTemplate(t, v) { return t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)).replace(/ {2,}/g, " ").trim(); }

/* ---------- Site ---------- */
// Tipos de seção do site. Cada seção: {id, type, on, nav, title, text, dark, cards[], images[], cta{label,target}}
export const SECTION_TYPES = [
  { type: "cards", label: "Destaques com fotos", hint: "Cartões com foto, título e texto (ex.: temakis, pokes, porções)." },
  { type: "featured", label: "Pratos em destaque do cardápio", hint: "Mostra os itens marcados como “Destaque no site” no cardápio, com preço." },
  { type: "about", label: "Texto com foto", hint: "Sobre a casa, história, diferencial." },
  { type: "gallery", label: "Galeria de fotos", hint: "Fotos do salão, da fachada, dos pratos." },
  { type: "order", label: "Onde pedir", hint: "Cartões com os links de pedido (iFood, cardápio próprio…) cadastrados em Links." },
  { type: "location", label: "Localização", hint: "Endereço, horário, mapa e botões." },
  { type: "review", label: "Avaliar no Google", hint: "Convite para avaliar no Google." },
  { type: "banner", label: "Banner com foto", hint: "Uma foto do espaço de ponta a ponta, com frase e botão." },
  { type: "highlights", label: "Diferenciais", hint: "Ícones com o que a casa oferece (delivery, reservas, Wi-Fi, música ao vivo…)." },
];
export const SITE_STYLES = ["imersivo", "classico", "editorial"];
const SECTION_SET = new Set(SECTION_TYPES.map(t => t.type));
// Destinos dos botões: menu, links, maps, review, wifi, link:<id>, sec:<id>
const TARGET_RE = /^(menu|links|maps|review|wifi|reservas|avaliar|link:[a-f0-9]{8}|sec:[a-f0-9]{8})$/;
const IMG_RE = /^\/u\/[a-f0-9]{16}\.webp$/;
export function defaultSite() {
  const id = () => crypto.randomBytes(4).toString("hex");
  return {
    eyebrow: "", title: "", text: "", hero_image: "", photos: [], style: "imersivo",
    cta1: { label: "Ver cardápio", target: "menu" }, cta2: { label: "Como chegar", target: "maps" },
    bottom_bar: true,
    sections: [
      { id: id(), type: "featured", on: true, nav: "Cardápio", title: "Os favoritos da casa", text: "", dark: false, cards: [], images: [], cta: { label: "Ver cardápio completo", target: "menu" } },
      { id: id(), type: "highlights", on: true, nav: "", title: "", text: "", dark: false, cards: [], images: [], cta: { label: "", target: "" } },
      { id: id(), type: "gallery", on: true, nav: "Nosso espaço", title: "Venha nos conhecer", text: "", dark: false, cards: [], images: [], cta: { label: "", target: "" } },
      { id: id(), type: "banner", on: true, nav: "", title: "Um lugar para voltar sempre", text: "", dark: false, cards: [], images: [], cta: { label: "Como chegar", target: "maps" } },
      { id: id(), type: "order", on: true, nav: "", title: "Seu pedido começa aqui", text: "", dark: true, cards: [], images: [], cta: { label: "", target: "" } },
      { id: id(), type: "location", on: true, nav: "Localização", title: "Onde estamos", text: "", dark: false, cards: [], images: [], cta: { label: "", target: "" } },
      { id: id(), type: "review", on: true, nav: "", title: "Já esteve por aqui? Conte como foi!", text: "Sua opinião ajuda outras pessoas a nos conhecer e nos ajuda a melhorar cada vez mais.", dark: false, cards: [], images: [], cta: { label: "", target: "" } },
    ],
  };
}
function cleanCta(c = {}) { const target = TARGET_RE.test(c.target || "") ? c.target : ""; return { label: target ? str(c.label, 50) : "", target }; }
export function cleanSite(x) {
  if (!x || typeof x !== "object") return defaultSite();
  return {
    eyebrow: str(x.eyebrow, 80), title: str(x.title, 140), text: str(x.text, 400),
    hero_image: IMG_RE.test(x.hero_image || "") ? x.hero_image : "",
    photos: [...new Set((Array.isArray(x.photos) ? x.photos : []).filter(i => IMG_RE.test(i || "")))].slice(0, 40),
    style: SITE_STYLES.includes(x.style) ? x.style : "imersivo",
    cta1: cleanCta(x.cta1), cta2: cleanCta(x.cta2), bottom_bar: x.bottom_bar !== false,
    sections: (Array.isArray(x.sections) ? x.sections : []).slice(0, 16).filter(sec => SECTION_SET.has(sec?.type)).map(sec => ({
      id: /^[a-f0-9]{8}$/.test(sec.id || "") ? sec.id : newId(), type: sec.type, on: sec.on !== false,
      nav: str(sec.nav, 30), title: str(sec.title, 140), text: str(sec.text, 800), dark: !!sec.dark,
      cards: (Array.isArray(sec.cards) ? sec.cards : []).slice(0, 12).map(c => ({ image: IMG_RE.test(c.image || "") ? c.image : "", title: str(c.title, 80), text: str(c.text, 240), icon: /^[a-z0-9-]{2,40}$/.test(c.icon || "") ? c.icon : "" })).filter(c => c.image || c.title),
      images: (Array.isArray(sec.images) ? sec.images : []).filter(i => IMG_RE.test(i || "")).slice(0, 24),
      cta: cleanCta(sec.cta),
    })),
  };
}

const str = (v, max = 300) => (v == null ? "" : String(v).trim().slice(0, max));
export const newId = () => crypto.randomBytes(4).toString("hex");

export function cleanSettings(s = {}, name = "") {
  const d = defaultSettings(name);
  const t = s.theme || {};
  const theme = { ...d.theme };
  for (const k of THEME_KEYS) if (HEX.test(t[k] || "")) theme[k] = t[k].toLowerCase();
  delete theme.label;
  if (FONTS.includes(t.heading_font)) theme.heading_font = t.heading_font;
  if (FONTS.includes(t.body_font)) theme.body_font = t.body_font;
  const m = s.menu || {}, w = s.wifi || {}, l = s.legal || {}, mod = s.modules || {};
  const gtm = str(s.gtm_id, 20).toUpperCase();
  return {
    tagline: str(s.tagline, 140),
    description: str(s.description, 600),
    phone: str(s.phone, 30),
    whatsapp: str(s.whatsapp, 30),
    instagram: str(s.instagram, 60).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@/, ""),
    email: str(s.email, 120),
    address: str(s.address, 200),
    maps_query: str(s.maps_query, 200),
    google_review_url: /^https:\/\/\S+$/i.test(str(s.google_review_url, 400)) ? str(s.google_review_url, 400) : "",
    hours: (Array.isArray(s.hours) ? s.hours : []).slice(0, 10).map(h => ({ days: str(h.days, 60), time: str(h.time, 60) })).filter(h => h.days || h.time),
    hours_note: str(s.hours_note, 160),
    links: (Array.isArray(s.links) ? s.links : []).slice(0, 20).map(x => {
      const type = LINK_MAP[x.type] ? x.type : "outro";
      return { id: /^[a-f0-9]{8}$/.test(x.id || "") ? x.id : newId(), type, label: str(x.label, 60) || LINK_MAP[type].button,
        url: normalizeUrl(type, x.url), highlight: !!x.highlight, hidden: !!x.hidden };
    }),
    modules: { hub: mod.hub !== false, menu: mod.menu !== false, wifi: !!mod.wifi, site: !!mod.site, reservas: !!mod.reservas, avaliacao: !!mod.avaliacao, marmita: !!mod.marmita },
    reservas: cleanReservas(s.reservas),
    marmita: cleanMarmita(s.marmita),
    avaliacao: cleanAvaliacao(s.avaliacao),
    hub: cleanHub(s.hub),
    salao: (x => ({ title: str(x.title, 80), text: str(x.text, 200), show_menu: x.show_menu !== false, show_wifi: x.show_wifi !== false, show_avaliar: x.show_avaliar !== false, show_google: x.show_google !== false }))(s.salao && typeof s.salao === "object" ? s.salao : { text: "Escolha uma opção abaixo. Bom apetite!" }),
    plaque: (x => ({ bg: /^[a-f0-9]{16}\.webp$/.test(x.bg || "") ? x.bg : "", size: ["a5", "10x15", "a4"].includes(x.size) ? x.size : "a5",
      overlay: Number.isFinite(+x.overlay) ? Math.max(0, Math.min(100, Math.round(+x.overlay))) : 55, bleed: !!x.bleed, mirror: x.mirror === "none" ? "none" : "back", use_cover: x.use_cover !== false,
      texts: Object.fromEntries(["salao", "cardapio", "wifi", "hub", "reservas", "marmita", "avaliar"].filter(k => x.texts?.[k]).map(k => [k, { title: str(x.texts[k].title, 60), text: str(x.texts[k].text, 160) }])),
      backs: Object.fromEntries(["salao", "cardapio", "wifi", "hub", "reservas", "marmita", "avaliar"].filter(k => ["same", "none", "salao", "cardapio", "wifi", "hub", "reservas", "marmita", "avaliar"].includes(x.backs?.[k])).map(k => [k, x.backs[k]])) }))(s.plaque && typeof s.plaque === "object" ? s.plaque : {}),
    site: cleanSite(s.site),
    menu: { title: str(m.title, 60) || "Cardápio", intro: str(m.intro, 300), show_prices: m.show_prices !== false,
      order_link: /^[a-f0-9]{8}$/.test(m.order_link || "") ? m.order_link : "", note: str(m.note, 300), hub_label: str(m.hub_label, 40) || "Cardápio do salão",
      review: ["google", "avaliar", "off"].includes(m.review) ? m.review : "google", review_card: m.review_card !== false, review_sticky: m.review_sticky !== false,
      review_text: str(m.review_text, 160) || "Gostou? Sua avaliação no Google ajuda muito a gente!" },
    wifi: { ssid: str(w.ssid, 64), password: str(w.password, 64), popup: w.popup !== false,
      title: str(w.title, 60) || d.wifi.title, text: str(w.text, 200) || d.wifi.text, marketing_text: str(w.marketing_text, 200) || d.wifi.marketing_text },
    legal: { company: str(l.company, 160), cnpj: str(l.cnpj, 20), contact_email: str(l.contact_email, 120) },
    theme,
    gtm_id: GTM_RE.test(gtm) ? gtm : "",
    track_contact: s.track_contact !== false,
    seo_title: str(s.seo_title, 120),
    seo_description: str(s.seo_description, 300),
  };
}

/* ---------- Cardápio ---------- */
export function cleanPrices(list) {
  return (Array.isArray(list) ? list : []).slice(0, 8).map(p => {
    const n = typeof p.price === "number" ? p.price : Number(String(p.price ?? "").replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
    return { label: str(p.label, 40), price: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null };
  }).filter(p => p.price !== null);
}
export const cleanTags = list => [...new Set((Array.isArray(list) ? list : []).filter(t => TAG_IDS.has(t)))];
export const brl = n => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ---------- Marmita do dia ---------- */
// Cardápios salvos (cada um com os dias da semana em que vale) + troca só para uma data (today).
// Item da lista: um prato por linha. Linha começando com "-" ou "•" tem o marcador removido.
const money = v => { const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
export const cleanDishList = v => [...new Set((Array.isArray(v) ? v : String(v ?? "").split(/\r?\n/))
  .map(t => str(String(t).replace(/^\s*[-•*·–]+\s*/, ""), 80).replace(/\s+/g, " ")).filter(t => t && !/^card[aá]pio:?$/i.test(t)))].slice(0, 40);
export function defaultMarmita() {
  return {
    title: "Marmita do dia", text: "Monte sua marmita, preencha seus dados e o pedido vai pronto para o nosso WhatsApp.",
    whatsapp: "", menus: [], today: { date: "", items: [] },
    sizes: [], extras: [], max_items: 0,
    order_until: "", delivery: true, pickup: true, delivery_fee: null, delivery_note: "",
    payments: ["Pix", "Dinheiro", "Cartão"],
  };
}
export function cleanMarmita(x) {
  const d = defaultMarmita();
  if (!x || typeof x !== "object") return d;
  const t = x.today && typeof x.today === "object" ? x.today : {};
  const n = Math.round(Number(x.max_items));
  return {
    title: str(x.title, 80) || d.title, text: str(x.text, 300),
    whatsapp: str(x.whatsapp, 30),
    menus: (Array.isArray(x.menus) ? x.menus : []).slice(0, 14).map(m => ({
      id: /^[a-f0-9]{8}$/.test(m?.id || "") ? m.id : newId(), name: str(m?.name, 60),
      days: [...new Set((Array.isArray(m?.days) ? m.days : []).map(Number).filter(k => Number.isInteger(k) && k >= 0 && k <= 6))].sort(),
      items: cleanDishList(m?.items),
    })).filter(m => m.name || m.items.length),
    today: /^\d{4}-\d{2}-\d{2}$/.test(t.date || "") ? { date: t.date, items: cleanDishList(t.items) } : { date: "", items: [] },
    sizes: (Array.isArray(x.sizes) ? x.sizes : []).slice(0, 6).map(z => ({ label: str(z?.label, 40), price: money(z?.price) })).filter(z => z.label),
    extras: (Array.isArray(x.extras) ? x.extras : []).slice(0, 20).map(z => ({ name: str(z?.name, 60), price: money(z?.price) })).filter(z => z.name),
    max_items: Number.isFinite(n) ? Math.min(Math.max(n, 0), 40) : 0,
    order_until: HHMM.test(x.order_until || "") ? x.order_until : "",
    delivery: x.delivery !== false, pickup: x.pickup !== false || x.delivery === false,
    delivery_fee: money(x.delivery_fee), delivery_note: str(x.delivery_note, 160),
    payments: [...new Set((Array.isArray(x.payments) ? x.payments : String(x.payments ?? "").split(/[,;\n]/)).map(p => str(p, 30)).filter(Boolean))].slice(0, 8),
  };
}
/** Cardápio de uma data: troca do dia (today) ou o cardápio salvo daquele dia da semana. */
export function marmitaMenuFor(m, iso) {
  if (m.today.date === iso && m.today.items.length) return { items: m.today.items, name: "", special: true };
  const wd = new Date(iso + "T12:00:00Z").getUTCDay();
  const x = m.menus.find(k => k.days.includes(wd) && k.items.length);
  return x ? { items: x.items, name: x.name, id: x.id, special: false } : null;
}
