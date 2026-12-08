import express from "express";
import cookieParser from "cookie-parser";
import multer from "multer";
import sharp from "sharp";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";
import { db, UPLOAD_DIR } from "./db.js";
import { cleanSite, defaultSettings, cleanSettings, cleanPrices, cleanTags, cleanClosed, closedFor, LINK_TYPES, FONTS, THEME_PRESETS, MENU_TAGS, CONSENT_VERSION, iconSvg, slotsFor, fillTemplate, FB_QUESTIONS, cleanMarmita, marmitaMenuFor, brl } from "./settings.js";
import { sendText, whatsappReady, waLink, toE164, waStatus, waConnect, waDisconnect } from "./whatsapp.js";
import { detectSource, fetchCardapioWeb, downloadImage, ImportError, cardapioWebProfile, pageInfo, menuPage, fetchLiveMenu } from "./importers.js";
import { extractPalette, themeFromPalette } from "./palette.js";
import { aiEnabled, buildMenu, describeItem, photoItem, AiError, aiDados, aiVisual, aiSite, plaqueBackground } from "./ai.js";
import { ajudaPara, nivelDe, AJUDA_DIR } from "./ajuda.js";
import { plaquePdf, PLAQUE_SIZES, PLAQUE_DEFAULTS } from "./plaque.js";
import { renderHub, renderMenu, renderWifi, renderPrivacy, renderReservas, renderAvaliar, renderSalao, renderMarmita, notFoundHtml, whatsappUrl } from "./render.js";
import { renderSite } from "./site.js";
import { PLATFORMS, status as mktStatus, syncAccount, isRunning as mktRunning, report as mktReport, brtDay, startScheduler as startMarketplaces, homologOf as mktHomolog, requestReconciliation as mktRequestRecon, pollReconciliations as mktPollRecon, RECON_DIR as MKT_RECON_DIR } from "./marketplaces/index.js";

const PORT = Number(process.env.PORT || 3000);
const PROD = process.env.NODE_ENV === "production";
const DOMAIN = (process.env.DOMAIN || "localhost").toLowerCase();
// Endereço próprio do módulo de marketplaces (mesmo app): a raiz abre a visão geral.
const MARKET_DOMAIN = (process.env.MARKET_DOMAIN || "").toLowerCase();
const BASE_HOSTS = new Set([DOMAIN, (process.env.DOMAIN_ALT || "").toLowerCase(), MARKET_DOMAIN, "localhost", "127.0.0.1"].filter(Boolean));
const SERVER_IP = process.env.SERVER_IP || "203.0.113.10";
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(16).toString("hex");
const SESSION_DAYS = 14;
const COOKIE = "fd_sid";
const RESERVED = new Set(["painel", "api", "u", "e", "assets", "login", "admin", "static", "robots.txt", "favicon.ico", "health"]);

/* ---------- Primeiro administrador ---------- */
if (!db.prepare("SELECT 1 FROM users LIMIT 1").get()) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    db.prepare("INSERT INTO users (name,email,role,password_hash) VALUES (?,?,'admin',?)")
      .run(ADMIN_NAME || "Administrador", ADMIN_EMAIL.trim().toLowerCase(), bcrypt.hashSync(ADMIN_PASSWORD, 12));
    console.log(`Administrador inicial criado: ${ADMIN_EMAIL}`);
  } else console.warn("Nenhum usuário. Defina ADMIN_EMAIL e ADMIN_PASSWORD para criar o primeiro administrador.");
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(cookieParser());
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" });
  next();
});

/* ---------- Helpers ---------- */
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const fail = (res, status, error) => res.status(status).json({ error });
const str = (v, max = 300) => (v == null ? "" : String(v).trim().slice(0, max));
const hostOf = req => String(req.hostname || "").toLowerCase();
const today = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // dia em horário de Brasília
const parse = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };
const getRest = id => db.prepare("SELECT * FROM restaurants WHERE id = ?").get(Number(id) || 0);
const settingsOf = r => cleanSettings({ ...defaultSettings(r.name), ...parse(r.settings, {}) }, r.name);
const restUrl = r => (r.custom_domain && r.domain_ok ? `https://${r.custom_domain}` : `https://${DOMAIN}/${r.slug}`);
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|lighthouse|headless|curl|wget|python|axios/i;
const deviceOf = ua => (/ipad|tablet/i.test(ua) ? "tablet" : /mobi|android|iphone/i.test(ua) ? "celular" : "computador");

/** Limite simples por chave (memória). */
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(), b = buckets.get(key);
  if (!b || now - b.start > windowMs) { buckets.set(key, { start: now, n: 1 }); return false; }
  return ++b.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.start > 3600e3) buckets.delete(k); }, 600e3).unref();

/* ---------- Domínio próprio do restaurante ---------- */
const byDomain = db.prepare("SELECT * FROM restaurants WHERE custom_domain = ? AND published = 1");
app.use((req, res, next) => {
  const host = hostOf(req);
  if (BASE_HOSTS.has(host)) return next();
  const r = byDomain.get(host) || (host.startsWith("www.") ? byDomain.get(host.slice(4)) : null);
  if (!r) return res.status(404).type("html").send(notFoundHtml());
  req.domainRest = r;
  if (req.method === "GET" && ["/", "/links", "/cardapio", "/wifi", "/reservas", "/marmita", "/avaliar", "/salao", "/privacidade"].includes(req.path)) return sendPublic(req, res, r, req.path.slice(1) || "hub", "");
  if (req.path === "/e" || req.path.startsWith("/u/") || req.path.startsWith("/api/public/") || req.path === "/assets/marmita.js") return next();
  if (req.path === "/robots.txt") return res.type("text").send(`User-agent: *\nAllow: /\nDisallow: /wifi\nDisallow: /salao\n\nSitemap: https://${host}/sitemap.xml\n`);
  if (req.path === "/sitemap.xml") return res.type("application/xml").send(sitemapXml([r], `https://${host}`, true));
  return res.redirect(302, "/" + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""));
});

/* ---------- Arquivos enviados ---------- */
app.use("/u", express.static(UPLOAD_DIR, { maxAge: "30d", immutable: true, index: false, fallthrough: false }));

/* ---------- Eventos (visitas e cliques) ---------- */
const insertEvent = db.prepare(`INSERT INTO events (restaurant_id,page,kind,target,label,day,ts,device,referrer,utm_source,utm_medium,utm_campaign,utm_content,visitor) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const restExists = db.prepare("SELECT id FROM restaurants WHERE id = ? AND published = 1");
app.post("/e", express.text({ type: "*/*", limit: "4kb" }), (req, res) => {
  res.status(204).end();
  const ua = req.get("user-agent") || "";
  if (!ua || BOT.test(ua)) return;
  const b = parse(req.body, null);
  if (!b || !["v", "c"].includes(b.k) || !["hub", "menu", "wifi", "site", "reservas", "marmita", "avaliar", "salao"].includes(b.p)) return;
  const rid = Number(b.r) || 0;
  if (!restExists.get(rid) || (req.domainRest && req.domainRest.id !== rid)) return;
  if (limited(`e|${req.ip}`, 240, 3600e3)) return;
  const day = today();
  let ref = "";
  try { ref = b.rf ? new URL(b.rf).hostname.replace(/^www\./, "").replace(/^(l|lm|m)\.instagram\.com$/, "instagram.com").replace(/^(l|lm|m)\.facebook\.com$/, "facebook.com") : ""; } catch { /* sem referrer */ }
  if (ref && (BASE_HOSTS.has(ref) || ref === hostOf(req))) ref = "";
  insertEvent.run(rid, b.p, b.k === "v" ? "view" : "click", b.k === "c" ? str(b.t, 40) : null, b.k === "c" ? str(b.l, 80) : null,
    day, Date.now(), deviceOf(ua), ref || null, str(b.us, 80) || null, str(b.um, 80) || null, str(b.uc, 80) || null, str(b.ut, 80) || null, sha(`${SECRET}|${day}|${req.ip}|${ua}`).slice(0, 16));
});

app.use(express.json({ limit: "1mb" }));

/* ---------- Wi-Fi: cadastro público (LGPD) ---------- */
const upsertContact = db.prepare(`INSERT INTO contacts (restaurant_id, phone, name, marketing, marketing_at, sources)
  VALUES (?, ?, ?, ?, CASE WHEN ? THEN datetime('now') END, json_array(?))
  ON CONFLICT (restaurant_id, phone) DO UPDATE SET
    name = CASE WHEN excluded.name != 'Cliente' AND length(excluded.name) >= length(contacts.name) THEN excluded.name ELSE contacts.name END,
    marketing = CASE WHEN excluded.marketing = 1 THEN 1 ELSE contacts.marketing END,
    marketing_at = CASE WHEN excluded.marketing = 1 AND contacts.marketing = 0 THEN datetime('now') ELSE contacts.marketing_at END,
    sources = CASE WHEN EXISTS (SELECT 1 FROM json_each(contacts.sources) WHERE value = ?) THEN contacts.sources ELSE json_insert(contacts.sources, '$[#]', ?) END,
    visits = contacts.visits + CASE WHEN contacts.last_seen < datetime('now', '-6 hours') THEN 1 ELSE 0 END,
    last_seen = datetime('now')
  RETURNING id`);
const insertConsent = db.prepare(`INSERT INTO consents (restaurant_id, contact_id, source, name, phone, terms, marketing, version, ip_hash, user_agent) VALUES (?,?,?,?,?,?,?,?,?,?)`);
export function saveContact(rid, { name, phone, marketing, source }, req) {
  const c = upsertContact.get(rid, phone, name, marketing ? 1 : 0, marketing ? 1 : 0, source, source, source);
  insertConsent.run(rid, c.id, source, name, phone, 1, marketing ? 1 : 0, CONSENT_VERSION, sha(`${SECRET}|${req.ip}`).slice(0, 24), str(req.get("user-agent"), 300));
  return c.id;
}
app.post("/api/public/wifi", (req, res) => {
  const b = req.body || {};
  const r = restExists.get(Number(b.r) || 0) && getRest(b.r);
  if (!r || (req.domainRest && req.domainRest.id !== r.id)) return fail(res, 404, "Restaurante não encontrado.");
  const s = settingsOf(r);
  if (!s.modules.wifi) return fail(res, 404, "Wi-Fi indisponível.");
  if (limited(`wifi|${req.ip}`, 12, 3600e3)) return fail(res, 429, "Muitas tentativas. Aguarde alguns minutos.");
  const name = str(b.name, 80).replace(/\s+/g, " ");
  let phone = String(b.phone || "").replace(/\D/g, "");
  if (name.length < 2) return fail(res, 400, "Informe seu nome.");
  if (!/^\d{10,11}$/.test(phone)) return fail(res, 400, "Informe um WhatsApp válido com DDD.");
  if (b.terms !== true) return fail(res, 400, "É preciso aceitar a política de privacidade.");
  phone = "55" + phone;
  saveContact(r.id, { name, phone, marketing: b.marketing === true, source: "wifi" }, req);
  res.json({ ssid: s.wifi.ssid || r.name, password: s.wifi.password });
});

/* ---------- Avaliação (pública) ---------- */
app.post("/api/public/avaliar", (req, res) => {
  const b = req.body || {};
  const r = restExists.get(Number(b.r) || 0) && getRest(b.r);
  if (!r || (req.domainRest && req.domainRest.id !== r.id)) return fail(res, 404, "Restaurante não encontrado.");
  const s = settingsOf(r);
  if (!s.modules.avaliacao) return fail(res, 404, "Avaliação indisponível.");
  if (limited(`fb|${req.ip}`, 10, 3600e3)) return fail(res, 429, "Recebemos várias avaliações deste aparelho. Obrigado!");
  const nps = Number(b.nps);
  if (!Number.isInteger(nps) || nps < 0 || nps > 10) return fail(res, 400, "Escolha uma nota de 0 a 10.");
  const ratings = {};
  for (const q of s.avaliacao.questions) { const n = Number(b.ratings?.[q]); if (Number.isInteger(n) && n >= 1 && n <= 5) ratings[q] = n; }
  const comment = str(b.comment, 1000) || null;
  let phone = String(b.phone || "").replace(/\D/g, ""), name = str(b.name, 80).replace(/\s+/g, " ");
  if (phone && !/^\d{10,11}$/.test(phone)) return fail(res, 400, "WhatsApp inválido.");
  if (phone && b.terms !== true) return fail(res, 400, "Para deixar seu contato, marque a autorização.");
  let contactId = null;
  if (phone) { phone = "55" + phone; contactId = saveContact(r.id, { name: name || "Cliente", phone, marketing: b.marketing === true, source: "avaliacao" }, req); }
  const token = crypto.randomBytes(12).toString("base64url");
  const id = Number(db.prepare(`INSERT INTO feedback (restaurant_id, contact_id, nps, ratings, comment, name, phone, source, token) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(r.id, contactId, nps, JSON.stringify(ratings), comment, name || null, phone || null, str(b.src, 30) || null, token).lastInsertRowid);
  if (nps <= s.avaliacao.alert_max) {
    const lab = Object.fromEntries(FB_QUESTIONS.map(q => [q.id, q.label]));
    const low = Object.entries(ratings).filter(([, n]) => n <= 3).map(([k, n]) => `${lab[k]} ${n}/5`).join(", ");
    const text = `⚠️ *Avaliação nota ${nps}* — ${r.name}${low ? `\nNotas baixas: ${low}` : ""}${comment ? `\n“${comment.slice(0, 500)}”` : ""}${phone ? `\nCliente: ${name || "sem nome"} · +${phone}` : "\nCliente não deixou contato."}\n\nVer no painel: https://${DOMAIN}/painel/restaurante?id=${r.id}#avaliacoes`;
    for (const ph of s.avaliacao.alert_phones.split(/[,;\n]/).map(toE164).filter(Boolean)) sendText({ restaurantId: r.id, kind: "alerta_avaliacao", phone: ph, text });
  }
  // Brinde (só da avaliação interna, para qualquer nota): código curto para a equipe conferir
  res.status(201).json({ id, token, code: s.avaliacao.gift_on ? giftCode(token) : null });
});
app.post("/api/public/avaliar/:fid/google", (req, res) => {
  const f = db.prepare("SELECT id, token FROM feedback WHERE id = ?").get(Number(req.params.fid) || 0);
  if (f && typeof req.body?.token === "string" && req.body.token === f.token) db.prepare("UPDATE feedback SET google_clicked = 1 WHERE id = ?").run(f.id);
  res.status(204).end();
});

/* ---------- Reservas ---------- */
const fmtDateBR = d => d.split("-").reverse().join("/");
const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const resVars = (r, x, reason = "") => ({ nome: x.name.split(" ")[0], data: `${WEEKDAY[new Date(x.date + "T12:00:00Z").getUTCDay()]}, ${fmtDateBR(x.date)}`, hora: x.time,
  pessoas: x.people, restaurante: r.name, codigo: x.code, motivo: reason, observacoes: x.notes || "" });
const getRes = (rid, id) => db.prepare("SELECT * FROM reservations WHERE id = ? AND restaurant_id = ?").get(Number(id) || 0, rid);
/** Valida data/hora/pessoas pelas regras do restaurante. Devolve mensagem de erro ou "". */
function checkSlot(cfg, date, time, people, { ignoreAdvance = false } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return "Escolha a data e o horário.";
  const when = Date.parse(`${date}T${time}:00-03:00`);
  if (!Number.isFinite(when)) return "Data inválida.";
  if (!(people >= 1 && people <= cfg.max_people)) return `Reservas de 1 a ${cfg.max_people} pessoas. Para grupos maiores, fale com a gente pelo WhatsApp.`;
  if (ignoreAdvance) return "";
  const wd = new Date(date + "T12:00:00Z").getUTCDay();
  const slots = slotsFor(cfg, wd);
  if (!slots.length) return "Não abrimos para reservas nesse dia da semana.";
  if (!slots.includes(time)) return "Horário indisponível.";
  const fechado = closedFor(cfg, date, time);
  if (fechado) return fechado.note || (fechado.times.length ? "Esse horário já está lotado. Escolha outro." : "A agenda dessa data já está cheia. Escolha outra data.");
  if (when - Date.now() < cfg.min_hours * 3600e3) return cfg.min_hours ? `As reservas precisam de pelo menos ${cfg.min_hours}h de antecedência.` : "Esse horário já passou.";
  if (when - Date.now() > cfg.max_days * 864e5) return `Aceitamos reservas para até ${cfg.max_days} dias à frente.`;
  return "";
}
function newCode() { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from(crypto.randomBytes(5), b => A[b % A.length]).join(""); }
function alertManagers(r, s, x, text) {
  const phones = s.reservas.alert_phones.split(/[,;\n]/).map(toE164).filter(Boolean);
  for (const ph of phones) sendText({ restaurantId: r.id, reservationId: x.id, kind: "alerta_gerente", phone: ph, text });
}
app.post("/api/public/reserva", (req, res) => {
  const b = req.body || {};
  const r = restExists.get(Number(b.r) || 0) && getRest(b.r);
  if (!r || (req.domainRest && req.domainRest.id !== r.id)) return fail(res, 404, "Restaurante não encontrado.");
  const s = settingsOf(r);
  if (!s.modules.reservas) return fail(res, 404, "Reservas indisponíveis.");
  if (limited(`res|${req.ip}`, 8, 3600e3)) return fail(res, 429, "Muitas tentativas. Aguarde alguns minutos.");
  const name = str(b.name, 80).replace(/\s+/g, " ");
  const phone = String(b.phone || "").replace(/\D/g, "");
  const people = Math.round(Number(b.people));
  if (name.length < 2) return fail(res, 400, "Informe seu nome.");
  if (!/^\d{10,11}$/.test(phone)) return fail(res, 400, "Informe um WhatsApp válido com DDD.");
  if (b.terms !== true) return fail(res, 400, "É preciso aceitar a política de privacidade.");
  const err = checkSlot(s.reservas, str(b.date, 10), str(b.time, 5), people);
  if (err) return fail(res, 400, err);
  const full = "55" + phone;
  if (db.prepare("SELECT 1 FROM reservations WHERE restaurant_id = ? AND phone = ? AND date = ? AND status IN ('pending','confirmed')").get(r.id, full, b.date))
    return fail(res, 409, "Você já tem uma reserva para esse dia. Se quiser mudar, fale com a gente pelo WhatsApp.");
  const contactId = saveContact(r.id, { name, phone: full, marketing: b.marketing === true, source: "reserva" }, req);
  const code = newCode();
  const id = Number(db.prepare(`INSERT INTO reservations (restaurant_id, contact_id, code, name, phone, date, time, people, notes) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(r.id, contactId, code, name, full, b.date, b.time, people, str(b.notes, 400) || null).lastInsertRowid);
  const x = getRes(r.id, id);
  const v = resVars(r, x);
  if (s.reservas.send_whatsapp) sendText({ restaurantId: r.id, reservationId: id, kind: "recebida", phone: full, text: fillTemplate(s.reservas.msg_received, v) });
  alertManagers(r, s, x, `📅 *Nova reserva* — ${r.name}\n${name} · ${people} pessoa(s)\n${v.data} às ${x.time}\nWhatsApp: +${full}${x.notes ? `\nObs.: ${x.notes}` : ""}\n\nConfirme ou recuse: https://${DOMAIN}/painel/restaurante?id=${r.id}#reservas`);
  res.status(201).json({ code, date: x.date, time: x.time, people });
});

/* ---------- Marmita do dia ---------- */
const nowBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 16);
/** Situação da página agora: cardápio de hoje, se ainda aceita pedido, próximo dia com cardápio. */
function marmitaState(s, day = today()) {
  const m = s.marmita, menu = marmitaMenuFor(m, day);
  const closedByTime = !!(menu && m.order_until && nowBR() > m.order_until);
  let next = null;
  if (!menu || closedByTime) for (let i = 1; i <= 7 && !next; i++) {
    const d = new Date(Date.parse(day + "T12:00:00Z") + i * 864e5).toISOString().slice(0, 10);
    const x = marmitaMenuFor(m, d); if (x) next = { date: d, items: x.items };
  }
  return { day, menu, open: !!menu && !closedByTime, closedByTime, next };
}
const mmMoney = n => (n == null ? "" : brl(n));
/** Valida o carrinho contra o cardápio do dia e calcula preços (sempre no servidor). */
function buildMarmitaOrder(s, st, b) {
  const m = s.marmita;
  const cart = Array.isArray(b.cart) ? b.cart.slice(0, 20) : [];
  if (!cart.length) throw new Error("Monte pelo menos uma marmita.");
  const dishes = new Set(st.menu.items);
  const out = cart.map(x => {
    const items = [...new Set((Array.isArray(x.items) ? x.items : []).map(t => str(t, 80)))].filter(t => dishes.has(t));
    if (!items.length) throw new Error("Escolha o que vai na marmita.");
    if (m.max_items && items.length > m.max_items) throw new Error(`Escolha até ${m.max_items} opções por marmita.`);
    const size = m.sizes.length ? m.sizes.find(z => z.label === str(x.size, 40)) : null;
    if (m.sizes.length && !size) throw new Error("Escolha o tamanho da marmita.");
    const extras = [...new Set((Array.isArray(x.extras) ? x.extras : []).map(t => str(t, 60)))].map(n => m.extras.find(e => e.name === n)).filter(Boolean);
    const qty = Math.min(Math.max(Math.round(Number(x.qty)) || 1, 1), 30);
    const base = size ? size.price : null;
    const unit = base == null ? null : base + extras.reduce((a, e) => a + (e.price || 0), 0);
    return { size: size?.label || "", price: base, qty, items, extras: extras.map(e => ({ name: e.name, price: e.price })), notes: str(x.notes, 200), unit };
  });
  const qty = out.reduce((a, x) => a + x.qty, 0);
  if (qty > 40) throw new Error("Para mais de 40 marmitas, fale com a gente pelo WhatsApp.");
  const sub = out.every(x => x.unit != null) ? out.reduce((a, x) => a + x.unit * x.qty, 0) : null;
  return { cart: out, qty, sub };
}
function marmitaText(r, s, o) {
  const WD = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  const L = [`🍱 *Pedido de marmita* · ${o.code}`, `${WD[new Date(o.day + "T12:00:00Z").getUTCDay()]}, ${o.day.split("-").reverse().slice(0, 2).join("/")}`, ""];
  o.cart.forEach((x, i) => {
    L.push(`*${x.qty}x ${x.size ? `Marmita ${x.size}` : "Marmita"}*${x.unit != null ? ` (${mmMoney(x.unit)}${x.qty > 1 ? " cada" : ""})` : ""}${o.cart.length > 1 ? ` · nº ${i + 1}` : ""}`);
    L.push(x.items.join(", "));
    for (const e of x.extras) L.push(`+ ${e.name}${e.price != null ? ` (${mmMoney(e.price)})` : ""}`);
    if (x.notes) L.push(`Obs.: ${x.notes}`);
    L.push("");
  });
  const fee = o.mode === "entrega" ? s.marmita.delivery_fee : null;
  if (o.sub != null) {
    if (fee) L.push(`Marmitas: ${mmMoney(o.sub)}`, `Entrega: ${mmMoney(fee)}`);
    L.push(`*Total: ${mmMoney(o.total)}*`, "");
  }
  L.push(`*Nome:* ${o.name}`, `*WhatsApp:* ${fmtPhoneBR(o.phone)}`);
  L.push(o.mode === "entrega" ? `*Entrega:* ${o.address}` : "*Retirada no local*");
  if (o.payment) L.push(`*Pagamento:* ${o.payment}${o.change_for ? ` (troco para ${mmMoney(o.change_for)})` : ""}`);
  return L.join("\n");
}
const fmtPhoneBR = p => { const d = String(p).replace(/^55/, ""); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : p; };
const setContactAddress = db.prepare("UPDATE contacts SET address = ? WHERE id = ?");
app.post("/api/public/marmita", (req, res) => {
  const b = req.body || {};
  const r = restExists.get(Number(b.r) || 0) && getRest(b.r);
  if (!r || (req.domainRest && req.domainRest.id !== r.id)) return fail(res, 404, "Restaurante não encontrado.");
  const s = settingsOf(r), m = s.marmita;
  if (!s.modules.marmita) return fail(res, 404, "Pedidos de marmita indisponíveis.");
  if (limited(`mm|${req.ip}`, 15, 3600e3)) return fail(res, 429, "Muitos pedidos seguidos. Aguarde alguns minutos ou chame no WhatsApp.");
  const st = marmitaState(s);
  if (!st.menu) return fail(res, 409, "Hoje não tem marmita. Veja o próximo cardápio na página.");
  if (st.closedByTime) return fail(res, 409, `Os pedidos de hoje encerraram às ${m.order_until.replace(":", "h")}.`);
  const name = str(b.name, 80).replace(/\s+/g, " ");
  const phone = String(b.phone || "").replace(/\D/g, "");
  if (name.length < 2) return fail(res, 400, "Informe seu nome.");
  if (!/^\d{10,11}$/.test(phone)) return fail(res, 400, "Informe um WhatsApp válido com DDD.");
  const mode = b.mode === "retirada" && m.pickup ? "retirada" : m.delivery ? "entrega" : "retirada";
  const address = mode === "entrega" ? str(b.address, 300).replace(/\s+/g, " ") : "";
  if (mode === "entrega" && address.length < 6) return fail(res, 400, "Informe o endereço de entrega.");
  const payment = m.payments.length ? m.payments.find(p => p === str(b.payment, 30)) || "" : "";
  if (m.payments.length && !payment) return fail(res, 400, "Escolha a forma de pagamento.");
  const changeFor = /dinheiro/i.test(payment) ? Number(String(b.change_for ?? "").replace(/[^\d,]/g, "").replace(",", ".")) || null : null;
  let o;
  try { o = buildMarmitaOrder(s, st, b); } catch (x) { return fail(res, 400, x.message); }
  const fee = mode === "entrega" ? m.delivery_fee : null;
  const total = o.sub == null ? null : Math.round((o.sub + (fee || 0)) * 100) / 100;
  const full = "55" + phone;
  const contactId = saveContact(r.id, { name, phone: full, marketing: b.marketing === true, source: "marmita" }, req);
  if (address) setContactAddress.run(address, contactId);
  const code = newCode();
  db.prepare(`INSERT INTO marmita_orders (restaurant_id, contact_id, code, day, name, phone, mode, address, payment, change_for, items, qty, total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(r.id, contactId, code, st.day, name, full, mode, address || null, payment || null, changeFor, JSON.stringify(o.cart.map(({ unit, ...x }) => x)), o.qty, total);
  const text = marmitaText(r, s, { ...o, code, day: st.day, name, phone: full, mode, address, payment, change_for: changeFor, total });
  const wa = whatsappUrl(m.whatsapp || s.whatsapp || s.phone);
  res.status(201).json({ code, total, qty: o.qty, text, wa: wa ? `${wa}?text=${encodeURIComponent(text)}` : "" });
});


/* ---------- Sessão ---------- */
app.use("/api", (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || req.path.startsWith("/public/")) return next();
  if (req.get("X-Requested-With") !== "food") return fail(res, 403, "Requisição inválida.");
  next();
});
function loadSession(req) {
  const token = req.cookies[COOKIE];
  if (!token) return null;
  const row = db.prepare("SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?").get(sha(token));
  if (!row || row.expires_at < Date.now() || !row.active) return null;
  return row;
}
const auth = (req, res, next) => { req.user = loadSession(req); if (!req.user) return fail(res, 401, "Faça login para continuar."); next(); };
const staff = (req, res, next) => (["admin", "equipe"].includes(req.user.role) ? next() : fail(res, 403, "Sem permissão."));
const adminOnly = (req, res, next) => (req.user.role === "admin" ? next() : fail(res, 403, "Apenas administradores."));
const canSee = (user, rid) => user.role !== "cliente" || !!db.prepare("SELECT 1 FROM restaurant_access WHERE user_id = ? AND restaurant_id = ?").get(user.id, rid);
const publicUser = u => u && { id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, via_link: !!u.via_link };
/** Carrega o restaurante da URL e confere o acesso. */
function rest(req, res, next) {
  const r = getRest(req.params.id);
  if (!r || !canSee(req.user, r.id)) return fail(res, 404, "Restaurante não encontrado.");
  req.rest = r;
  next();
}

app.post("/api/auth/login", (req, res) => {
  const email = str(req.body?.email, 200).toLowerCase();
  const password = String(req.body?.password || "");
  if (limited(`login|${req.ip}|${email}`, 5, 15 * 60e3)) return fail(res, 429, "Muitas tentativas. Aguarde 15 minutos.");
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !user.active || !bcrypt.compareSync(password, user.password_hash)) return fail(res, 401, "E-mail ou senha incorretos.");
  buckets.delete(`login|${req.ip}|${email}`);
  const token = crypto.randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").run(sha(token), user.id, Date.now() + SESSION_DAYS * 864e5);
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: PROD, maxAge: SESSION_DAYS * 864e5, path: "/" });
  res.json({ user: publicUser(user) });
});
app.post("/api/auth/logout", (req, res) => {
  const t = req.cookies[COOKIE];
  if (t) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(t));
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
});
const siteOf = req => (MARKET_DOMAIN && hostOf(req) === MARKET_DOMAIN ? "marketplace" : "food");
app.get("/api/auth/me", auth, (req, res) => res.json({ user: publicUser(req.user), domain: DOMAIN, serverIp: SERVER_IP, ai: aiEnabled(), site: siteOf(req), marketUrl: MARKET_DOMAIN ? `https://${MARKET_DOMAIN}` : "" }));
app.post("/api/auth/password", auth, (req, res) => {
  if (req.user.via_link) return fail(res, 400, "Este acesso é por link e não tem senha.");
  const { current, next: nw } = req.body || {};
  if (!bcrypt.compareSync(String(current || ""), req.user.password_hash)) return fail(res, 400, "Senha atual incorreta.");
  if (String(nw || "").length < 8) return fail(res, 400, "A nova senha precisa ter pelo menos 8 caracteres.");
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(bcrypt.hashSync(nw, 12), req.user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").run(req.user.id, sha(req.cookies[COOKIE]));
  res.json({ ok: true });
});


/* ---------- Link de acesso do restaurante (sem senha) ---------- */
const LINK_DAYS = 90;
app.get("/a/:token", (req, res) => {
  const t = String(req.params.token || "");
  const l = /^[A-Za-z0-9_-]{30,60}$/.test(t) && db.prepare(`SELECT l.*, u.active FROM access_links l JOIN users u ON u.id = l.user_id WHERE l.token_hash = ?`).get(sha(t));
  if (!l || l.revoked || !l.active) return res.status(404).type("html").send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link desativado</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f5f6f8;color:#101828;text-align:center;padding:24px}</style></head>
<body><div><h1 style="font-size:1.3rem">Este link de acesso não vale mais</h1><p style="color:#667085">Peça um link novo para a Sua Agência.</p></div></body></html>`);
  if (limited(`alink|${req.ip}`, 30, 3600e3)) return res.status(429).type("text").send("Muitas tentativas. Aguarde.");
  const token = crypto.randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").run(sha(token), l.user_id, Date.now() + LINK_DAYS * 864e5);
  db.prepare("UPDATE access_links SET last_used_at = datetime('now') WHERE id = ?").run(l.id);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: PROD, maxAge: LINK_DAYS * 864e5, path: "/" });
  res.set("Cache-Control", "no-store");
  res.redirect(302, `/painel/restaurante?id=${l.restaurant_id}${req.query.to === "whatsapp" ? "&wa=1" : ""}#reservas`);
});
// AES-256-GCM com chave derivada do SESSION_SECRET (fixo no .env): só a equipe vê o link de novo
const LINK_KEY = crypto.createHash("sha256").update(`${SECRET}|links-de-acesso`).digest();
const sealLink = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", LINK_KEY, iv), e = Buffer.concat([c.update(t, "utf8"), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString("base64url")).join("."); };
const openLink = v => { try { const [iv, tag, e] = String(v).split(".").map(x => Buffer.from(x, "base64url")); const d = crypto.createDecipheriv("aes-256-gcm", LINK_KEY, iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString("utf8"); } catch { return ""; } };
app.get("/api/restaurants/:id/access-links", auth, rest, staff, (req, res) => {
  res.json(db.prepare("SELECT id, label, created_at, last_used_at, revoked, token_enc FROM access_links WHERE restaurant_id = ? ORDER BY revoked, created_at DESC").all(req.rest.id)
    .map(({ token_enc, ...l }) => { const t = !l.revoked && token_enc ? openLink(token_enc) : ""; return { ...l, url: t ? `https://${DOMAIN}/a/${t}` : "" }; }));
});
app.post("/api/restaurants/:id/access-links", auth, rest, staff, (req, res) => {
  const label = str(req.body?.label, 60) || "Restaurante";
  if (db.prepare("SELECT COUNT(*) AS n FROM access_links WHERE restaurant_id = ? AND revoked = 0").get(req.rest.id).n >= 20) return fail(res, 400, "Limite de 20 links ativos. Desative algum antes.");
  const token = crypto.randomBytes(30).toString("base64url");
  const uid = Number(db.prepare("INSERT INTO users (name, email, role, password_hash, via_link) VALUES (?, ?, 'cliente', ?, 1)")
    .run(`${label} · ${req.rest.name}`.slice(0, 120), `link-${crypto.randomBytes(6).toString("hex")}@acesso.food`, bcrypt.hashSync(crypto.randomBytes(24).toString("hex"), 10)).lastInsertRowid);
  db.prepare("INSERT INTO restaurant_access (user_id, restaurant_id) VALUES (?, ?)").run(uid, req.rest.id);
  db.prepare("INSERT INTO access_links (restaurant_id, user_id, token_hash, token_enc, label, created_by) VALUES (?,?,?,?,?,?)").run(req.rest.id, uid, sha(token), sealLink(token), label, req.user.id);
  res.status(201).json({ url: `https://${DOMAIN}/a/${token}` });
});
app.delete("/api/restaurants/:id/access-links/:lid", auth, rest, staff, (req, res) => {
  const l = db.prepare("SELECT * FROM access_links WHERE id = ? AND restaurant_id = ?").get(Number(req.params.lid) || 0, req.rest.id);
  if (!l) return fail(res, 404, "Link não encontrado.");
  db.prepare("UPDATE access_links SET revoked = 1, token_enc = NULL WHERE id = ?").run(l.id);
  db.prepare("UPDATE users SET active = 0 WHERE id = ?").run(l.user_id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(l.user_id);
  res.json({ ok: true });
});

/* ---------- Usuários (admin) ---------- */
const userRests = id => db.prepare("SELECT restaurant_id FROM restaurant_access WHERE user_id = ?").all(id).map(r => r.restaurant_id);
function setUserRests(userId, ids) {
  db.prepare("DELETE FROM restaurant_access WHERE user_id = ?").run(userId);
  const ins = db.prepare("INSERT OR IGNORE INTO restaurant_access (user_id,restaurant_id) SELECT ?, id FROM restaurants WHERE id = ?");
  for (const id of ids || []) ins.run(userId, Number(id));
}
app.get("/api/users", auth, adminOnly, (req, res) => {
  const rows = db.prepare("SELECT * FROM users WHERE via_link = 0 ORDER BY active DESC, role, name").all();
  res.json(rows.map(u => ({ ...publicUser(u), restaurants: userRests(u.id), created_at: u.created_at })));
});
app.post("/api/users", auth, adminOnly, (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 120), email = str(b.email, 200).toLowerCase();
  const role = ["admin", "equipe", "cliente"].includes(b.role) ? b.role : "cliente";
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, "Informe nome e um e-mail válido.");
  if (String(b.password || "").length < 8) return fail(res, 400, "A senha precisa ter pelo menos 8 caracteres.");
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) return fail(res, 409, "Já existe um usuário com esse e-mail.");
  const r = db.prepare("INSERT INTO users (name,email,role,password_hash) VALUES (?,?,?,?)").run(name, email, role, bcrypt.hashSync(String(b.password), 12));
  if (role === "cliente") setUserRests(r.lastInsertRowid, b.restaurants);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});
app.patch("/api/users/:id", auth, adminOnly, (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
  if (!u) return fail(res, 404, "Usuário não encontrado.");
  const b = req.body || {};
  if (u.id === req.user.id && (b.active === false || (b.role && b.role !== "admin"))) return fail(res, 400, "Você não pode desativar nem rebaixar o próprio acesso.");
  const email = b.email != null ? str(b.email, 200).toLowerCase() : u.email;
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail(res, 400, "E-mail inválido.");
  if (email !== u.email && db.prepare("SELECT 1 FROM users WHERE email = ? AND id != ?").get(email, u.id)) return fail(res, 409, "Já existe um usuário com esse e-mail.");
  const role = ["admin", "equipe", "cliente"].includes(b.role) ? b.role : u.role;
  if (b.password && String(b.password).length < 8) return fail(res, 400, "A senha precisa ter pelo menos 8 caracteres.");
  db.prepare("UPDATE users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?")
    .run(b.name != null ? str(b.name, 120) || u.name : u.name, email, role, b.active === undefined ? u.active : (b.active ? 1 : 0), u.id);
  if (b.password) {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(bcrypt.hashSync(String(b.password), 12), u.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(u.id);
  }
  if (b.active === false) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(u.id);
  if (b.restaurants) setUserRests(u.id, role === "cliente" ? b.restaurants : []);
  res.json({ ok: true });
});

/* ---------- Catálogo para o painel ---------- */
app.get("/api/catalog", auth, (req, res) => {
  res.json({ linkTypes: LINK_TYPES.map(t => ({ ...t, svg: iconSvg(t.icon, 18) })), fonts: FONTS, presets: THEME_PRESETS, tags: MENU_TAGS });
});

/* ---------- Restaurantes ---------- */
const cleanSlug = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
function uniqueSlug(base, exceptId = 0) {
  let slug = cleanSlug(base) || "restaurante", n = 1;
  const taken = s => RESERVED.has(s) || db.prepare("SELECT 1 FROM restaurants WHERE slug = ? AND id != ?").get(s, exceptId);
  while (taken(slug)) slug = `${cleanSlug(base) || "restaurante"}-${++n}`;
  return slug;
}
const cleanDomain = d => String(d || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
function restOut(r, full = true) {
  const out = {
    id: r.id, slug: r.slug, name: r.name, published: !!r.published, custom_domain: r.custom_domain || "", domain_ok: !!r.domain_ok,
    logo: r.logo ? `/u/${r.logo}` : "", cover: r.cover ? `/u/${r.cover}` : "", cover_mobile: r.cover_mobile ? `/u/${r.cover_mobile}` : "", url: restUrl(r), preview: `/${r.slug}`, updated_at: r.updated_at,
  };
  if (full) out.settings = settingsOf(r);
  return out;
}
app.get("/api/restaurants", auth, (req, res) => {
  const since = new Date(Date.now() - 3 * 3600e3 - 6 * 864e5).toISOString().slice(0, 10);
  const rows = req.user.role === "cliente"
    ? db.prepare("SELECT r.* FROM restaurants r JOIN restaurant_access a ON a.restaurant_id = r.id WHERE a.user_id = ? ORDER BY r.name").all(req.user.id)
    : db.prepare("SELECT * FROM restaurants ORDER BY name COLLATE NOCASE").all();
  const views = db.prepare("SELECT COUNT(*) AS n FROM events WHERE restaurant_id = ? AND kind='view' AND day >= ?");
  const leads = db.prepare("SELECT COUNT(*) AS n FROM consents WHERE restaurant_id = ? AND created_at >= datetime('now','-7 days')");
  const total = db.prepare("SELECT COUNT(*) AS n FROM contacts WHERE restaurant_id = ?");
  const items = db.prepare("SELECT COUNT(*) AS n FROM menu_items WHERE restaurant_id = ? AND active = 1");
  res.json(rows.map(r => {
    const s = settingsOf(r);
    return { ...restOut(r, false), modules: s.modules, theme: s.theme,
      stats: { feedback_alerts: db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE restaurant_id = ? AND status = 'new' AND nps <= 6").get(r.id).n, pending: db.prepare("SELECT COUNT(*) AS n FROM reservations WHERE restaurant_id = ? AND status = 'pending' AND date >= ?").get(r.id, today()).n, views7: views.get(r.id, since).n, leads7: leads.get(r.id).n, contacts: total.get(r.id).n, items: items.get(r.id).n } };
  }));
});
app.post("/api/restaurants", auth, staff, (req, res) => {
  const name = str(req.body?.name, 120);
  if (!name) return fail(res, 400, "Informe o nome do restaurante.");
  const s = defaultSettings(name);
  if (THEME_PRESETS[req.body?.preset]) s.theme = { ...THEME_PRESETS[req.body.preset] };
  const r = db.prepare("INSERT INTO restaurants (slug,name,settings) VALUES (?,?,?)").run(uniqueSlug(req.body?.slug || name), name, JSON.stringify(s));
  res.status(201).json(restOut(getRest(r.lastInsertRowid)));
});
app.get("/api/restaurants/:id", auth, rest, (req, res) => res.json(restOut(req.rest)));
app.put("/api/restaurants/:id", auth, rest, staff, (req, res) => {
  const r = req.rest, b = req.body || {};
  const name = str(b.name, 120) || r.name;
  const slug = b.slug != null ? cleanSlug(b.slug) : r.slug;
  if (!slug || slug.length < 2) return fail(res, 400, "Endereço inválido: use letras, números e hífen.");
  if (RESERVED.has(slug) || db.prepare("SELECT 1 FROM restaurants WHERE slug = ? AND id != ?").get(slug, r.id)) return fail(res, 409, `O endereço /${slug} já está em uso.`);
  const domain = b.custom_domain !== undefined ? cleanDomain(b.custom_domain) : r.custom_domain || "";
  if (domain && (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain) || BASE_HOSTS.has(domain))) return fail(res, 400, "Domínio inválido.");
  if (domain && db.prepare("SELECT 1 FROM restaurants WHERE custom_domain = ? AND id != ?").get(domain, r.id)) return fail(res, 409, "Esse domínio já está em outro restaurante.");
  const settings = b.settings ? cleanSettings(b.settings, name) : settingsOf(r);
  db.prepare(`UPDATE restaurants SET name=?, slug=?, published=?, custom_domain=?, domain_ok=?, settings=?, updated_at=datetime('now') WHERE id=?`)
    .run(name, slug, b.published === undefined ? r.published : (b.published ? 1 : 0), domain || null,
      domain === (r.custom_domain || "") ? r.domain_ok : 0, JSON.stringify(settings), r.id);
  res.json(restOut(getRest(r.id)));
});
app.delete("/api/restaurants/:id", auth, rest, adminOnly, (req, res) => {
  if (str(req.body?.confirm, 120) !== req.rest.name) return fail(res, 400, "Digite o nome do restaurante para confirmar.");
  db.prepare("DELETE FROM restaurants WHERE id = ?").run(req.rest.id);
  res.json({ ok: true });
});
app.post("/api/restaurants/:id/domain-check", auth, rest, staff, async (req, res) => {
  const r = req.rest;
  if (!r.custom_domain) return fail(res, 400, "Salve um domínio primeiro.");
  let ips = [];
  try { ips = (await dns.lookup(r.custom_domain, { all: true, family: 4 })).map(a => a.address); } catch { /* sem DNS */ }
  const ok = ips.includes(SERVER_IP);
  db.prepare("UPDATE restaurants SET domain_ok = ? WHERE id = ?").run(ok ? 1 : 0, r.id);
  res.json({ ok, ips, expected: SERVER_IP });
});

/* ---------- Imagens ---------- */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
async function saveImage(buf, { size = 1400, square = false } = {}) {
  const name = `${crypto.randomBytes(8).toString("hex")}.webp`;
  let img = sharp(buf, { failOn: "none" }).rotate();
  img = square ? img.resize(size, size, { fit: "cover" }) : img.resize(size, size, { fit: "inside", withoutEnlargement: true });
  await img.webp({ quality: 82 }).toFile(path.join(UPLOAD_DIR, name));
  return name;
}
const removeFile = f => { if (f && /^[a-f0-9]{16}\.webp$/.test(f)) fs.rm(path.join(UPLOAD_DIR, f), { force: true }, () => {}); };

/** Monta o tema a partir da logo (IA se houver; senão cálculo), salva e devolve {theme, previous, how, explanation}. Nunca lança. */
async function themeFromLogo(req, r, logoBuf) {
  try {
    const s = settingsOf(r), previous = { ...s.theme };
    let theme, how, explanation = "";
    if (aiEnabled() && !limited(`ai|${req.user.id}`, 40, 3600e3)) {
      try {
        const small = await sharp(logoBuf).resize(256, 256, { fit: "inside" }).png().toBuffer();
        const out = await aiVisual({ rid: r.id, uid: req.user.id }, { restaurant: r.name, prompt: "", about: [s.tagline, s.description].filter(Boolean).join(". "), logo: small });
        explanation = out.theme.explanation; delete out.theme.explanation;
        theme = fixTheme(out.theme); how = "ia";
      } catch { /* cai no cálculo */ }
    }
    if (!theme) { theme = fixTheme(themeFromPalette(await extractPalette(logoBuf))); how = "calculo"; }
    const next = cleanSettings({ ...s, theme: { ...s.theme, ...theme } }, r.name);
    db.prepare("UPDATE restaurants SET settings = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(next), r.id);
    return { theme: next.theme, previous, how, explanation };
  } catch (e) { console.warn("[tema da logo]", e.message); return null; }
}
app.post("/api/restaurants/:id/image/:kind", auth, rest, staff, upload.single("file"), async (req, res) => {
  const kind = req.params.kind;
  if (!["logo", "cover", "cover_mobile"].includes(kind)) return fail(res, 400, "Tipo inválido.");
  if (!req.file) return fail(res, 400, "Envie uma imagem.");
  try {
    const name = await saveImage(req.file.buffer, kind === "logo" ? { size: 600 } : kind === "cover_mobile" ? { size: 1200 } : { size: 1800 });
    removeFile(req.rest[kind]);
    db.prepare(`UPDATE restaurants SET ${kind} = ?, updated_at = datetime('now') WHERE id = ?`).run(name, req.rest.id);
    // Logo nova → cores do restaurante montadas a partir dela (pode desfazer no painel)
    const auto = kind === "logo" && req.body?.auto_theme !== "0" ? await themeFromLogo(req, getRest(req.rest.id), req.file.buffer) : null;
    const meta = await sharp(req.file.buffer, { failOn: "none" }).metadata().catch(() => ({}));
    const [w, h] = (meta.orientation || 1) >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
    res.json({ url: `/u/${name}`, auto_theme: auto, width: w || 0, height: h || 0 });
  } catch { fail(res, 400, "Não foi possível ler essa imagem."); }
});
app.delete("/api/restaurants/:id/image/:kind", auth, rest, staff, (req, res) => {
  const kind = req.params.kind;
  if (!["logo", "cover", "cover_mobile"].includes(kind)) return fail(res, 400, "Tipo inválido.");
  removeFile(req.rest[kind]);
  db.prepare(`UPDATE restaurants SET ${kind} = NULL WHERE id = ?`).run(req.rest.id);
  res.json({ ok: true });
});

/* ---------- Cardápio ---------- */
const itemOut = it => ({ ...it, prices: parse(it.prices, []), tags: parse(it.tags, []), image: it.image ? `/u/${it.image}` : "", featured: !!it.featured, active: !!it.active });
const catOut = c => ({ ...c, image: c.image ? `/u/${c.image}` : "", active: !!c.active });
const imgName = v => { const m = /^\/u\/([a-f0-9]{16}\.webp)$/.exec(v || ""); return m ? m[1] : null; };
function loadMenu(rid, onlyActive) {
  const cats = db.prepare(`SELECT * FROM menu_categories WHERE restaurant_id = ? ${onlyActive ? "AND active = 1" : ""} ORDER BY sort, id`).all(rid);
  const items = db.prepare(`SELECT * FROM menu_items WHERE restaurant_id = ? ${onlyActive ? "AND active = 1" : ""} ORDER BY sort, id`).all(rid);
  const by = new Map(cats.map(c => [c.id, { ...c, items: [] }]));
  for (const it of items) by.get(it.category_id)?.items.push({ ...it, prices: parse(it.prices, []), tags: parse(it.tags, []) });
  return [...by.values()];
}
app.get("/api/restaurants/:id/menu", auth, rest, (req, res) => {
  const cats = db.prepare("SELECT * FROM menu_categories WHERE restaurant_id = ? ORDER BY sort, id").all(req.rest.id).map(catOut);
  const items = db.prepare("SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY sort, id").all(req.rest.id).map(itemOut);
  res.json({ categories: cats, items });
});
const touch = rid => db.prepare("UPDATE restaurants SET updated_at = datetime('now') WHERE id = ?").run(rid);
app.post("/api/restaurants/:id/categories", auth, rest, (req, res) => {
  const name = str(req.body?.name, 80);
  if (!name) return fail(res, 400, "Informe o nome da categoria.");
  const sort = (db.prepare("SELECT MAX(sort) AS m FROM menu_categories WHERE restaurant_id = ?").get(req.rest.id).m ?? -1) + 1;
  const r = db.prepare("INSERT INTO menu_categories (restaurant_id,name,description,sort) VALUES (?,?,?,?)").run(req.rest.id, name, str(req.body?.description, 300) || null, sort);
  touch(req.rest.id);
  res.status(201).json(catOut(db.prepare("SELECT * FROM menu_categories WHERE id = ?").get(r.lastInsertRowid)));
});
const getCat = (rid, cid) => db.prepare("SELECT * FROM menu_categories WHERE id = ? AND restaurant_id = ?").get(Number(cid) || 0, rid);
app.put("/api/restaurants/:id/categories/:cid", auth, rest, (req, res) => {
  const c = getCat(req.rest.id, req.params.cid);
  if (!c) return fail(res, 404, "Categoria não encontrada.");
  const b = req.body || {};
  const image = b.image !== undefined ? imgName(b.image) : c.image;
  if (c.image && c.image !== image) removeFile(c.image);
  db.prepare("UPDATE menu_categories SET name=?, description=?, image=?, active=? WHERE id=?")
    .run(str(b.name, 80) || c.name, b.description !== undefined ? str(b.description, 300) || null : c.description, image, b.active === undefined ? c.active : (b.active ? 1 : 0), c.id);
  touch(req.rest.id);
  res.json(catOut(getCat(req.rest.id, c.id)));
});
app.delete("/api/restaurants/:id/categories/:cid", auth, rest, (req, res) => {
  const c = getCat(req.rest.id, req.params.cid);
  if (!c) return fail(res, 404, "Categoria não encontrada.");
  const n = db.prepare("SELECT COUNT(*) AS n FROM menu_items WHERE category_id = ?").get(c.id).n;
  if (n && req.body?.force !== true) return fail(res, 409, `A categoria tem ${n} itens. Mova ou apague os itens antes.`);
  for (const it of db.prepare("SELECT image FROM menu_items WHERE category_id = ?").all(c.id)) removeFile(it.image);
  removeFile(c.image);
  db.prepare("DELETE FROM menu_categories WHERE id = ?").run(c.id);
  touch(req.rest.id);
  res.json({ ok: true });
});
app.post("/api/restaurants/:id/categories/order", auth, rest, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  const upd = db.prepare("UPDATE menu_categories SET sort = ? WHERE id = ? AND restaurant_id = ?");
  ids.forEach((id, i) => upd.run(i, id, req.rest.id));
  res.json({ ok: true });
});
function itemFields(b, prev = {}) {
  return {
    name: str(b.name ?? prev.name, 120),
    description: b.description !== undefined ? str(b.description, 600) || null : prev.description ?? null,
    subgroup: b.subgroup !== undefined ? str(b.subgroup, 60) || null : prev.subgroup ?? null,
    prices: JSON.stringify(b.prices !== undefined ? cleanPrices(b.prices) : parse(prev.prices, [])),
    tags: JSON.stringify(b.tags !== undefined ? cleanTags(b.tags) : parse(prev.tags, [])),
    image: b.image !== undefined ? imgName(b.image) : prev.image ?? null,
    featured: b.featured !== undefined ? (b.featured ? 1 : 0) : prev.featured ?? 0,
    active: b.active !== undefined ? (b.active ? 1 : 0) : prev.active ?? 1,
  };
}
app.post("/api/restaurants/:id/items", auth, rest, (req, res) => {
  const c = getCat(req.rest.id, req.body?.category_id);
  if (!c) return fail(res, 400, "Escolha a categoria.");
  const f = itemFields(req.body || {});
  if (!f.name) return fail(res, 400, "Informe o nome do item.");
  const sort = (db.prepare("SELECT MAX(sort) AS m FROM menu_items WHERE category_id = ?").get(c.id).m ?? -1) + 1;
  const r = db.prepare(`INSERT INTO menu_items (restaurant_id,category_id,name,description,subgroup,prices,tags,image,featured,active,sort) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(req.rest.id, c.id, f.name, f.description, f.subgroup, f.prices, f.tags, f.image, f.featured, f.active, sort);
  touch(req.rest.id);
  res.status(201).json(itemOut(db.prepare("SELECT * FROM menu_items WHERE id = ?").get(r.lastInsertRowid)));
});
const getItem = (rid, iid) => db.prepare("SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?").get(Number(iid) || 0, rid);
app.put("/api/restaurants/:id/items/:iid", auth, rest, (req, res) => {
  const it = getItem(req.rest.id, req.params.iid);
  if (!it) return fail(res, 404, "Item não encontrado.");
  const b = req.body || {};
  const f = itemFields(b, it);
  if (!f.name) return fail(res, 400, "Informe o nome do item.");
  let cat = it.category_id;
  if (b.category_id !== undefined && Number(b.category_id) !== it.category_id) {
    const c = getCat(req.rest.id, b.category_id);
    if (!c) return fail(res, 400, "Categoria inválida.");
    cat = c.id;
  }
  if (it.image && it.image !== f.image) removeFile(it.image);
  db.prepare(`UPDATE menu_items SET category_id=?, name=?, description=?, subgroup=?, prices=?, tags=?, image=?, featured=?, active=?, updated_at=datetime('now') WHERE id=?`)
    .run(cat, f.name, f.description, f.subgroup, f.prices, f.tags, f.image, f.featured, f.active, it.id);
  touch(req.rest.id);
  res.json(itemOut(getItem(req.rest.id, it.id)));
});
app.delete("/api/restaurants/:id/items/:iid", auth, rest, (req, res) => {
  const it = getItem(req.rest.id, req.params.iid);
  if (!it) return fail(res, 404, "Item não encontrado.");
  removeFile(it.image);
  db.prepare("DELETE FROM menu_items WHERE id = ?").run(it.id);
  touch(req.rest.id);
  res.json({ ok: true });
});
app.post("/api/restaurants/:id/items/order", auth, rest, (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
  const upd = db.prepare("UPDATE menu_items SET sort = ? WHERE id = ? AND restaurant_id = ?");
  ids.forEach((id, i) => upd.run(i, id, req.rest.id));
  res.json({ ok: true });
});
// Foto de item/categoria: sobe e devolve o caminho; o item guarda ao salvar.
app.post("/api/restaurants/:id/media", auth, rest, upload.single("file"), async (req, res) => {
  if (!req.file) return fail(res, 400, "Envie uma imagem.");
  try { res.json({ url: `/u/${await saveImage(req.file.buffer, { size: 1800 })}` }); }
  catch { fail(res, 400, "Não foi possível ler essa imagem."); }
});

/* ---------- WhatsApp do restaurante (QR) — equipe e o próprio restaurante ---------- */
app.get("/api/restaurants/:id/whatsapp", auth, rest, async (req, res) => {
  try { res.json(await waStatus(req.rest)); } catch (e) { fail(res, 502, "Não consegui consultar o WhatsApp agora."); }
});
app.post("/api/restaurants/:id/whatsapp/connect", auth, rest, async (req, res) => {
  if (limited(`waqr|${req.rest.id}`, 60, 3600e3)) return fail(res, 429, "Muitas tentativas. Aguarde alguns minutos.");
  try { res.json(await waConnect(getRest(req.rest.id), str(req.body?.number, 30))); } catch (e) { fail(res, 502, e.message); }
});
app.post("/api/restaurants/:id/whatsapp/disconnect", auth, rest, async (req, res) => {
  try { await waDisconnect(req.rest); res.json({ ok: true }); } catch (e) { fail(res, 502, "Não consegui desconectar agora."); }
});
app.post("/api/restaurants/:id/whatsapp/test", auth, rest, async (req, res) => {
  const phone = toE164(req.body?.phone);
  if (!phone) return fail(res, 400, "Informe um WhatsApp com DDD para o teste.");
  const r = await sendText({ restaurantId: req.rest.id, kind: "teste", phone, text: `✅ Teste do ${req.rest.name}: as confirmações de reserva estão saindo por este WhatsApp.` });
  r.ok ? res.json({ ok: true }) : fail(res, 502, r.error || "Não foi possível enviar.");
});

/* ---------- Reservas (painel) ---------- */
const resOut = x => ({ ...x });

/* ---------- Avaliações (painel) ---------- */
const giftCode = token => crypto.createHash("sha256").update(String(token)).digest("base64").replace(/[^A-Z2-9]/g, "").slice(0, 5).padEnd(5, "X");
const fbOut = f => ({ ...f, ratings: parse(f.ratings, {}), google_clicked: !!f.google_clicked, code: giftCode(f.token), token: undefined });
app.get("/api/restaurants/:id/feedback", auth, rest, (req, res) => {
  const rid = req.rest.id, days = Math.min(Math.max(Number(req.query.days) || 30, 1), 730);
  const since = `datetime('now', '-${days} days')`;
  const where = [`restaurant_id = ?`, `created_at >= ${since}`], args = [rid];
  if (req.query.type === "detratores") where.push("nps <= 6"); else if (req.query.type === "neutros") where.push("nps BETWEEN 7 AND 8"); else if (req.query.type === "promotores") where.push("nps >= 9");
  if (["new", "seen", "resolved"].includes(req.query.status)) { where.push("status = ?"); args.push(req.query.status); }
  if (req.query.comment === "1") where.push("comment IS NOT NULL AND comment != ''");
  const rows = db.prepare(`SELECT * FROM feedback WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 300`).all(...args);
  const all = db.prepare(`SELECT nps, ratings, google_clicked, created_at FROM feedback WHERE restaurant_id = ? AND created_at >= ${since}`).all(rid);
  const prom = all.filter(f => f.nps >= 9).length, det = all.filter(f => f.nps <= 6).length;
  const avg = {};
  for (const q of FB_QUESTIONS) { const v = all.map(f => parse(f.ratings, {})[q.id]).filter(n => n >= 1); if (v.length) avg[q.id] = { label: q.label, avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }; }
  const pending = db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE restaurant_id = ? AND status = 'new' AND nps <= 6").get(rid).n;
  // NPS por semana (últimas 12)
  const weeks = db.prepare(`SELECT strftime('%Y-%W', created_at, '-3 hours') AS wk, MIN(date(created_at, '-3 hours')) AS d, COUNT(*) AS n, SUM(nps >= 9) AS p, SUM(nps <= 6) AS dt
    FROM feedback WHERE restaurant_id = ? AND created_at >= datetime('now', '-84 days') GROUP BY wk ORDER BY wk`).all(rid);
  res.json({
    rows: rows.map(fbOut), pending,
    stats: { total: all.length, promoters: prom, passives: all.length - prom - det, detractors: det, nps: all.length ? Math.round((prom - det) / all.length * 100) : null,
      google: all.filter(f => f.google_clicked).length, avg },
    weeks: weeks.map(w => ({ d: w.d, n: w.n, nps: Math.round((w.p - w.dt) / w.n * 100) })),
  });
});
app.patch("/api/restaurants/:id/feedback/:fid", auth, rest, (req, res) => {
  const f = db.prepare("SELECT * FROM feedback WHERE id = ? AND restaurant_id = ?").get(Number(req.params.fid) || 0, req.rest.id);
  if (!f) return fail(res, 404, "Avaliação não encontrada.");
  const status = ["new", "seen", "resolved"].includes(req.body?.status) ? req.body.status : f.status;
  const note = req.body?.note !== undefined ? str(req.body.note, 600) || null : f.note;
  db.prepare("UPDATE feedback SET status = ?, note = ?, updated_at = datetime('now') WHERE id = ?").run(status, note, f.id);
  res.json(fbOut(db.prepare("SELECT * FROM feedback WHERE id = ?").get(f.id)));
});
app.get("/api/whatsapp/status", auth, (req, res) => res.json({ ready: whatsappReady() }));
app.get("/api/restaurants/:id/reservations", auth, rest, (req, res) => {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || "") ? req.query.from : today();
  const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || "") ? req.query.to : "9999-12-31";
  const status = ["pending", "confirmed", "declined", "cancelled", "seated", "no_show"].includes(req.query.status) ? req.query.status : null;
  const rows = db.prepare(`SELECT * FROM reservations WHERE restaurant_id = ? AND date BETWEEN ? AND ? ${status ? "AND status = ?" : ""} ORDER BY date, time, id LIMIT 500`)
    .all(...[req.rest.id, from, to, status].filter(v => v !== null));
  const pending = db.prepare("SELECT COUNT(*) AS n FROM reservations WHERE restaurant_id = ? AND status = 'pending' AND date >= ?").get(req.rest.id, today()).n;
  res.json({ rows: rows.map(resOut), pending, whatsapp: whatsappReady(), today: today() });
});
// Reserva lançada pela equipe (telefone, balcão). Já entra confirmada; não exige antecedência.
app.post("/api/restaurants/:id/reservations", auth, rest, (req, res) => {
  const b = req.body || {}, s = settingsOf(req.rest);
  const name = str(b.name, 80), phone = toE164(b.phone), people = Math.round(Number(b.people));
  if (name.length < 2) return fail(res, 400, "Informe o nome.");
  if (!phone) return fail(res, 400, "Informe um WhatsApp válido com DDD.");
  const err = checkSlot(s.reservas, str(b.date, 10), str(b.time, 5), people, { ignoreAdvance: true });
  if (err) return fail(res, 400, err);
  const id = Number(db.prepare(`INSERT INTO reservations (restaurant_id, code, name, phone, date, time, people, notes, status, decided_by, decided_at) VALUES (?,?,?,?,?,?,?,?, 'confirmed', ?, datetime('now'))`)
    .run(req.rest.id, newCode(), name, phone, b.date, b.time, people, str(b.notes, 400) || null, req.user.id).lastInsertRowid);
  res.status(201).json(getRes(req.rest.id, id));
});
app.post("/api/restaurants/:id/reservations/:rid/status", auth, rest, async (req, res) => {
  const x = getRes(req.rest.id, req.params.rid);
  if (!x) return fail(res, 404, "Reserva não encontrada.");
  const status = str(req.body?.status, 20);
  if (!["confirmed", "declined", "cancelled", "seated", "no_show", "pending"].includes(status)) return fail(res, 400, "Situação inválida.");
  const reason = str(req.body?.reason, 300);
  db.prepare("UPDATE reservations SET status = ?, reason = ?, decided_by = ?, decided_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
    .run(status, reason || null, req.user.id, x.id);
  const y = getRes(req.rest.id, x.id), s = settingsOf(req.rest);
  let whatsapp = null;
  if ((status === "confirmed" || status === "declined") && x.status !== status) {
    const text = fillTemplate(status === "confirmed" ? s.reservas.msg_confirmed : s.reservas.msg_declined, resVars(req.rest, y, reason));
    const notify = req.body?.notify !== false && s.reservas.send_whatsapp;
    const sent = notify ? await sendText({ restaurantId: req.rest.id, reservationId: y.id, kind: status, phone: y.phone, text }) : { ok: false, error: "Envio automático desligado." };
    whatsapp = { sent: sent.ok, error: sent.error, link: waLink(y.phone, text) };
  }
  res.json({ reservation: y, whatsapp });
});



/* ---------- IA do cardápio ---------- */
const aiUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 10 } });
const aiCtx = req => ({ rid: req.rest.id, uid: req.user.id });
const aiStyle = r => { const s = settingsOf(r); return [s.tagline, s.description].filter(Boolean).join(". ").slice(0, 200); };
function aiGuard(req, res) {
  if (!aiEnabled()) { fail(res, 503, "A IA ainda não está configurada no servidor."); return false; }
  if (limited(`ai|${req.user.id}`, 40, 3600e3)) { fail(res, 429, "Muitos pedidos à IA nesta hora. Aguarde um pouco."); return false; }
  return true;
}
const aiFail = (res, e) => e instanceof AiError || e instanceof ImportError ? fail(res, 400, e.message) : (console.error("[ia]", e), fail(res, 502, "A IA não conseguiu responder agora. Tente de novo."));
// Texto legível de uma página (sem scripts/estilos), para a IA ler cardápios de sites comuns
async function pageText(url) {
  const src = detectSource(url);
  if (src.kind === "ifood") throw new ImportError("O iFood bloqueia a leitura automática. Copie o texto da página e cole no campo de texto.");
  const u = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; FoodApp/1.0)" }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) throw new ImportError("Não consegui abrir esse link. Cole o texto da página.");
  const html = (await r.text()).slice(0, 2_000_000);
  return html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}
app.post("/api/restaurants/:id/ai/menu", auth, rest, aiUpload.array("files", 10), async (req, res) => {
  if (!aiGuard(req, res)) return;
  const b = req.body || {};
  const mode = b.mode === "create" ? "create" : "extract";
  const text = str(b.text, 40000), url = str(b.url, 500);
  const files = [];
  try {
    for (const f of req.files || []) {
      if (f.mimetype === "application/pdf") files.push({ mime: "application/pdf", name: f.originalname, data: f.buffer });
      else if (/^image\//.test(f.mimetype)) files.push({ mime: "image/jpeg", data: await sharp(f.buffer, { failOn: "none" }).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer() });
    }
  } catch { return fail(res, 400, "Não consegui ler uma das imagens. Use JPG, PNG ou PDF."); }
  if (mode === "extract" && !files.length && !text && !url) return fail(res, 400, "Envie fotos/PDF do cardápio, cole um texto ou informe um link.");
  if (url && !files.length && !text) {
    let k = null; try { const d = detectSource(url); k = d.kind === "livemenu" || (d.kind === "cardapioweb" && !d.guess) ? d.kind : null; } catch { /* segue */ }
    if (k) return res.status(409).json({ code: "use_link", error: "Esse link tem leitura direta e completa (com fotos). Abrindo pela aba “Link do cardápio”…" });
  }
  if (mode === "create" && !text) return fail(res, 400, "Descreva o restaurante e o que ele serve.");
  try {
    const page = url ? await pageText(url) : "";
    const out = await buildMenu(aiCtx(req), { files, text, pageText: page, mode, improve: b.improve === "1" || b.improve === "true", restaurant: req.rest.name, style: aiStyle(req.rest) });
    // Fotos dos pratos: recorta do print a caixa que a IA indicou
    let photos = 0;
    const metas = await Promise.all(files.map(f => f.mime === "application/pdf" ? null : sharp(f.data).metadata().catch(() => null)));
    for (const c of out.categories || []) for (const it of c.items || []) {
      const ph = it.photo; delete it.photo;
      const m = ph && ph.img >= 0 ? metas[ph.img] : null;
      if (!m || !(ph.w > 0.02 && ph.h > 0.02)) continue;
      const left = Math.max(0, Math.round(ph.x * m.width)), top = Math.max(0, Math.round(ph.y * m.height));
      const width = Math.min(m.width - left, Math.round(ph.w * m.width)), height = Math.min(m.height - top, Math.round(ph.h * m.height));
      if (width < 48 || height < 48) continue;
      try { it.image_file = await saveImage(await sharp(files[ph.img].data).extract({ left, top, width, height }).toBuffer(), { size: 1200 }); photos++; } catch { /* recorte inválido: segue sem foto */ }
    }
    // Pré-visualização igual à do link: escolhe categorias e importa com as fotos
    const data = { store: { name: req.rest.name }, categories: (out.categories || []).filter(c => c.items?.length).map(c => ({ name: c.name, description: c.description, image_url: "",
      items: c.items.map(it => ({ name: it.name, description: it.description, subgroup: it.subgroup, prices: it.prices, tags: it.tags, image_file: it.image_file || "", featured: false, active: true })) })) };
    const token = crypto.randomBytes(9).toString("base64url");
    previews.set(token, { rid: req.rest.id, data, at: Date.now() });
    res.json({ ...out, token, photos, summary: data.categories.map((c, i) => ({ i, name: c.name, items: c.items.length, photos: c.items.filter(x => x.image_file).length })) });
  } catch (e) { aiFail(res, e); }
});
app.post("/api/restaurants/:id/ai/description", auth, rest, async (req, res) => {
  if (!aiGuard(req, res)) return;
  const b = req.body || {};
  if (!str(b.name, 120)) return fail(res, 400, "Informe o nome do item.");
  try { res.json(await describeItem(aiCtx(req), { name: str(b.name, 120), category: str(b.category, 80), description: str(b.description, 600), restaurant: req.rest.name, style: aiStyle(req.rest) })); }
  catch (e) { aiFail(res, e); }
});
app.post("/api/restaurants/:id/ai/photo", auth, rest, async (req, res) => {
  if (!aiGuard(req, res)) return;
  const b = req.body || {};
  if (!str(b.name, 120)) return fail(res, 400, "Informe o nome do item.");
  try {
    const { buffer, cost } = await photoItem(aiCtx(req), { name: str(b.name, 120), category: str(b.category, 80), description: str(b.description, 600), style: aiStyle(req.rest) });
    res.json({ url: `/u/${await saveImage(buffer, { size: 1200 })}`, cost });
  } catch (e) { aiFail(res, e); }
});
app.get("/api/ai-usage", auth, adminOnly, (req, res) => {
  const q = since => db.prepare(`SELECT COUNT(*) AS calls, COALESCE(SUM(cost_usd),0) AS cost FROM ai_usage WHERE created_at >= ${since}`).get();
  const byKind = db.prepare("SELECT kind, COUNT(*) AS calls, COALESCE(SUM(cost_usd),0) AS cost FROM ai_usage WHERE created_at >= date('now','start of month') GROUP BY kind").all();
  const byRest = db.prepare("SELECT r.name, COUNT(*) AS calls, COALESCE(SUM(a.cost_usd),0) AS cost FROM ai_usage a LEFT JOIN restaurants r ON r.id = a.restaurant_id WHERE a.created_at >= date('now','start of month') GROUP BY a.restaurant_id ORDER BY cost DESC").all();
  res.json({ enabled: aiEnabled(), month: q("date('now','start of month')"), total: q("'1970-01-01'"), byKind, byRest });
});


/* ---------- IA: dados, visual e site ---------- */
app.post("/api/restaurants/:id/ai/dados", auth, rest, staff, async (req, res) => {
  if (!aiGuard(req, res)) return;
  const urls = (Array.isArray(req.body?.urls) ? req.body.urls : String(req.body?.urls || "").split(/\s+/)).map(u => str(u, 500)).filter(Boolean).slice(0, 4);
  const text = str(req.body?.text, 8000);
  if (!urls.length && !text) return fail(res, 400, "Cole pelo menos um link ou escreva as informações.");
  const sources = [], images = { logo: "", cover: "" }, skipped = [];
  try {
    for (const url of urls) {
      let src; try { src = detectSource(url); } catch { skipped.push(`${url} (link inválido)`); continue; }
      if (src.kind === "ifood" || src.kind === "pigz") { skipped.push(`${src.kind === "pigz" ? "Pigz" : "iFood"} (bloqueia leitura automática)`); continue; }
      if (src.kind === "cardapioweb" && !src.guess) {
        const p = await cardapioWebProfile(src);
        if (!p) { skipped.push(`${url} (loja não encontrada)`); continue; }
        const { payment_methods, ddi_allowed, organization_info, custom_fields, ...keep } = p;
        sources.push({ label: "CardápioWeb (cadastro da loja)", content: JSON.stringify({ ...keep, link_do_cardapio: `https://app.cardapioweb.com/${p.url_name}` }) });
        images.logo ||= p.logo || ""; images.cover ||= p.image || "";
        continue;
      }
      const info = await pageInfo(url);
      if (!info) { skipped.push(`${url} (não abriu)`); continue; }
      sources.push({ label: info.url, content: `Título: ${info.title}\nDescrição: ${info.description}\n${info.jsonld ? `Dados estruturados: ${info.jsonld}\n` : ""}${info.links ? `Links da página:\n${info.links}\n` : ""}Texto da página:\n${info.text}` });
      images.cover ||= info.image || ""; images.logo ||= /google\./.test(info.url) ? "" : info.icon || "";
    }
    if (!sources.length && !text) return fail(res, 400, `Não consegui ler nenhum dos links${skipped.length ? `: ${skipped.join("; ")}` : ""}. Cole as informações no campo de texto.`);
    const out = await aiDados(aiCtx(req), { restaurant: req.rest.name, sources, text });
    res.json({ ...out, images, skipped });
  } catch (e) { aiFail(res, e); }
});
// Usa como logo/capa uma imagem encontrada pela IA
app.post("/api/restaurants/:id/image-from-url/:kind", auth, rest, staff, async (req, res) => {
  const kind = req.params.kind;
  if (!["logo", "cover"].includes(kind)) return fail(res, 400, "Tipo inválido.");
  const name = await downloadImage(str(req.body?.url, 800), kind === "logo" ? 600 : 1800);
  if (!name) return fail(res, 400, "Não consegui baixar essa imagem.");
  let final = name;
  if (kind === "logo") { // logo quadrada 400 px, como no envio manual
    const buf = fs.readFileSync(path.join(UPLOAD_DIR, name)); removeFile(name);
    final = await saveImage(buf, { size: 600 });
  }
  removeFile(req.rest[kind]);
  db.prepare(`UPDATE restaurants SET ${kind} = ?, updated_at = datetime('now') WHERE id = ?`).run(final, req.rest.id);
  const auto = kind === "logo" ? await themeFromLogo(req, getRest(req.rest.id), fs.readFileSync(path.join(UPLOAD_DIR, final))) : null;
  res.json({ url: `/u/${final}`, auto_theme: auto });
});

/* Contraste (WCAG): ajusta textos que ficariam ilegíveis */
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const readable = bg => (contrast(bg, "#ffffff") >= contrast(bg, "#111111") ? "#ffffff" : "#111111");
function fixTheme(t) {
  const HEXR = /^#[0-9a-f]{6}$/i;
  for (const k of ["bg", "surface", "text", "primary", "primary_text", "accent", "header_bg", "header_text"]) if (!HEXR.test(t[k] || "")) delete t[k];
  if (t.bg && t.text && (contrast(t.bg, t.text) < 4.5 || (t.surface && contrast(t.surface, t.text) < 4.5))) t.text = readable(t.surface || t.bg);
  if (t.primary && t.primary_text && contrast(t.primary, t.primary_text) < 4.5) t.primary_text = readable(t.primary);
  if (t.header_bg && t.header_text && contrast(t.header_bg, t.header_text) < 4.5) t.header_text = readable(t.header_bg);
  return t;
}
app.post("/api/restaurants/:id/ai/visual", auth, rest, staff, async (req, res) => {
  if (!aiGuard(req, res)) return;
  const prompt = str(req.body?.prompt, 600);
  let logo = null;
  if (req.rest.logo) { try { logo = await sharp(path.join(UPLOAD_DIR, req.rest.logo)).resize(256, 256, { fit: "inside" }).png().toBuffer(); } catch { /* sem logo */ } }
  if (!prompt && !logo) return fail(res, 400, "Envie a logo primeiro (o visual parte das cores dela) ou descreva o visual que você quer.");
  try {
    const s = settingsOf(req.rest);
    const { theme, cost } = await aiVisual(aiCtx(req), { restaurant: req.rest.name, prompt, about: [s.tagline, s.description].filter(Boolean).join(". "), logo });
    const explanation = theme.explanation; delete theme.explanation;
    res.json({ theme: fixTheme(theme), explanation, cost });
  } catch (e) { aiFail(res, e); }
});
app.post("/api/restaurants/:id/ai/site", auth, rest, staff, async (req, res) => {
  if (!aiGuard(req, res)) return;
  const r = req.rest, s = settingsOf(r), prompt = str(req.body?.prompt, 800);
  const items = db.prepare("SELECT i.id, i.name, i.image, c.name AS cat, i.description FROM menu_items i JOIN menu_categories c ON c.id = i.category_id WHERE i.restaurant_id = ? AND i.active = 1 ORDER BY (i.image IS NULL), c.sort, i.sort LIMIT 160").all(r.id);
  const byId = new Map(items.map(i => [i.id, i]));
  const gallery = s.site.sections.filter(x => x.type === "gallery").flatMap(x => x.images);
  const aboutImg = s.site.sections.find(x => x.type === "about")?.images || [];
  const links = s.links.filter(l => l.url && !l.hidden);
  const targets = [s.modules.menu ? "menu" : "", (s.address || s.maps_query) ? "maps" : "", s.google_review_url ? "review" : "", s.modules.reservas ? "reservas" : "",
    s.modules.avaliacao ? "avaliar" : "", s.modules.wifi ? "wifi" : "", s.modules.hub ? "links" : "", ...links.map(l => `link:${l.id}`), ...Array.from({ length: 8 }, (_, i) => `sec:${i}`)].filter(Boolean);
  const info = JSON.stringify({ frase: s.tagline, descricao: s.description, endereco: s.address, horarios: s.hours, links: links.map(l => ({ destino: `link:${l.id}`, tipo: l.type, texto: l.label })),
    modulos: Object.entries(s.modules).filter(([, v]) => v).map(([k]) => k) });
  const list = items.map(i => `${i.id} | ${i.cat} | ${i.name} | ${i.image ? "com foto" : "sem foto"}`).join("\n");
  try {
    const out = await aiSite(aiCtx(req), { restaurant: r.name, prompt, info, targets, items: list, galleryCount: (s.site.photos || []).length || gallery.length });
    const ids = out.sections.map(() => crypto.randomBytes(4).toString("hex"));
    const mapT = t => (t?.startsWith("sec:") ? (ids[+t.slice(4)] ? `sec:${ids[+t.slice(4)]}` : "") : t || "");
    const fixCta = c => ({ label: c?.label || "", target: mapT(c?.target) });
    const sections = out.sections.map((x, i) => {
      const cards = x.type === "cards" ? (x.item_ids || []).map((iid, k) => byId.get(iid)).filter(it => it?.image).slice(0, 8)
        .map((it, k) => ({ image: `/u/${it.image}`, title: it.name, text: (x.card_texts || [])[k] || "" })) : [];
      return { id: ids[i], type: x.type, on: true, nav: x.nav, title: x.title, text: x.text, dark: x.dark, cards,
        images: x.type === "gallery" && !(s.site.photos || []).length ? gallery : x.type === "about" ? aboutImg : [], cta: fixCta(x.cta) };
    }).filter(x => !(x.type === "cards" && !x.cards.length) && !(["gallery", "banner"].includes(x.type) && !x.images.length && !(s.site.photos || []).length));
    const site = cleanSite({ ...s.site, eyebrow: out.eyebrow, title: out.title, text: out.text, cta1: fixCta(out.cta1), cta2: fixCta(out.cta2), sections });
    res.json({ site, seo_title: out.seo_title, seo_description: out.seo_description, cost: out.cost });
  } catch (e) { aiFail(res, e); }
});

/* ---------- Importação de cardápio ---------- */
const previews = new Map(); // token → { rid, data, at }
const jobs = new Map();     // id → { rid, total, done, photos, finished, error }
setInterval(() => { const t = Date.now() - 30 * 60e3; for (const [k, v] of previews) if (v.at < t) previews.delete(k); for (const [k, v] of jobs) if (v.at < t) jobs.delete(k); }, 600e3).unref();
app.post("/api/restaurants/:id/menu/import/preview", auth, rest, async (req, res) => {
  const url = str(req.body?.url, 500);
  if (!url) return fail(res, 400, "Cole o link do cardápio.");
  try {
    const src = detectSource(url);
    const BLOCKED = "Esse site bloqueia a leitura automática. Use “Colar texto” (selecione a página toda, copie e cole) ou envie prints do cardápio na aba “Com IA”.";
    if (src.kind === "ifood") return res.status(422).json({ error: "O iFood bloqueia a leitura automática do cardápio. Use a opção “Colar texto”: abra a loja no iFood, selecione a página toda (Ctrl/Cmd+A), copie e cole aqui.", code: "ifood" });
    if (src.kind === "pigz") return res.status(422).json({ code: "paste", error: src.slug
      ? "O Pigz não permite leitura automática. Abra o cardápio da loja, role até o fim, selecione tudo (Ctrl/Cmd+A), copie e cole aqui em “Colar texto” → “Organizar com IA”."
      : "Esse é o endereço inicial do Pigz, sem o restaurante. Procure a loja no Pigz (o endereço fica como pigz.com.br/nome-da-loja), copie o cardápio da tela e cole aqui em “Colar texto” → “Organizar com IA”." });
    let data = null, extra = {};
    // 1) Plataformas com leitura direta e completa: LiveMenu e CardápioWeb (link deles ou domínio próprio cadastrado lá)
    if (src.kind === "livemenu") data = await fetchLiveMenu(src);
    else { try { data = await fetchCardapioWeb(src); } catch (e) { if (!src.guess) throw e; } }
    // 2) Qualquer outro cardápio: abre a página e a IA monta (fotos só se estiverem na página)
    if (!data) {
      const raiz = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).pathname.replace(/\/+$/, "") === "";
      const semItens = raiz ? "Esse endereço é a página inicial do site. Abra o cardápio do restaurante e copie o link de lá. Se não houver, use “Colar texto” ou envie prints na aba “Com IA”." : "A IA não encontrou itens de cardápio nessa página. Use “Colar texto” ou envie prints na aba “Com IA”.";
      if (!aiEnabled()) return fail(res, 400, "Para links de outros cardápios a IA precisa estar ligada. Use “Colar texto”.");
      if (!aiGuard(req, res)) return;
      const pg = await menuPage(url);
      if (pg.blocked) return res.status(422).json({ error: BLOCKED, code: "blocked" });
      if (pg.error) return fail(res, 400, pg.error);
      if ((pg.text || "").length < 200 && !pg.embedded && !pg.jsonld) return fail(res, 400, "A página não trouxe o cardápio em texto (ela é montada só no navegador). Use “Colar texto” ou envie prints na aba “Com IA”.");
      const imgList = pg.images.map(i => `${i.alt || "(sem texto)"} → ${i.url}`).join("\n");
      const pageText = `Título: ${pg.title}\n${pg.jsonld ? `Dados estruturados:\n${pg.jsonld}\n` : ""}${pg.embedded ? `Dados embutidos na página (JSON):\n${pg.embedded.slice(0, 45000)}\n` : ""}Texto da página:\n${pg.text.slice(0, 45000)}\n${imgList ? `Imagens da página (texto alternativo → URL):\n${imgList}` : ""}`;
      const out = await buildMenu(aiCtx(req), { pageText, restaurant: req.rest.name, mode: "extract" });
      const source = pageText;
      data = { store: { name: pg.title || new URL(pg.url).hostname, url: pg.url }, categories: (out.categories || []).filter(c => c.items?.length).map(c => ({
        name: c.name, description: c.description, image_url: "",
        items: c.items.map(it => ({ name: it.name, description: it.description, subgroup: it.subgroup, prices: it.prices, tags: it.tags,
          image_url: /^https:\/\//.test(it.image_url || "") && source.includes(it.image_url) ? it.image_url : "", featured: false, active: true })) })) };
      if (!data.categories.length) return fail(res, 400, semItens);
      extra = { ai: true, notes: out.notes || "", cost: out.cost };
    }
    const token = crypto.randomBytes(9).toString("base64url");
    previews.set(token, { rid: req.rest.id, data, at: Date.now() });
    res.json({ token, store: data.store, ...extra, categories: data.categories.map((c, i) => ({ i, name: c.name, items: c.items.length, photos: c.items.filter(x => x.image_url).length })) });
  } catch (e) {
    if (e instanceof ImportError) return fail(res, 400, e.message);
    console.error("[import]", e); fail(res, 502, "Não foi possível ler esse cardápio agora.");
  }
});
/** Grava categorias/itens. Categorias com o mesmo nome de uma existente recebem os itens. Devolve a lista de fotos a baixar. */
function writeMenu(rid, categories, mode) {
  const photos = [];
  if (mode === "replace") {
    for (const r of db.prepare("SELECT image FROM menu_items WHERE restaurant_id = ? UNION ALL SELECT image FROM menu_categories WHERE restaurant_id = ?").all(rid, rid)) removeFile(r.image);
    db.prepare("DELETE FROM menu_categories WHERE restaurant_id = ?").run(rid);
  }
  let sort = (db.prepare("SELECT MAX(sort) AS m FROM menu_categories WHERE restaurant_id = ?").get(rid).m ?? -1) + 1, items = 0;
  const findCat = db.prepare("SELECT id FROM menu_categories WHERE restaurant_id = ? AND name = ? COLLATE NOCASE");
  const insCat = db.prepare("INSERT INTO menu_categories (restaurant_id, name, description, sort) VALUES (?,?,?,?)");
  const insItem = db.prepare("INSERT INTO menu_items (restaurant_id, category_id, name, description, subgroup, prices, tags, featured, active, sort, image) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
  db.exec("BEGIN");
  try {
    for (const c of categories) {
      const name = str(c.name, 80) || "Sem categoria";
      const cid = findCat.get(rid, name)?.id ?? Number(insCat.run(rid, name, str(c.description, 300) || null, sort++).lastInsertRowid);
      if (c.image_url) photos.push({ table: "menu_categories", id: cid, url: c.image_url });
      let isort = (db.prepare("SELECT MAX(sort) AS m FROM menu_items WHERE category_id = ?").get(cid).m ?? -1) + 1;
      for (const it of c.items || []) {
        const iname = str(it.name, 120);
        if (!iname) continue;
        const iid = Number(insItem.run(rid, cid, iname, str(it.description, 600) || null, str(it.subgroup, 60) || null, JSON.stringify(cleanPrices(it.prices)), JSON.stringify(cleanTags(it.tags)), it.featured ? 1 : 0, it.active === false ? 0 : 1, isort++, /^[a-f0-9]{16}\.webp$/.test(it.image_file || "") ? it.image_file : null).lastInsertRowid);
        if (it.image_url) photos.push({ table: "menu_items", id: iid, url: it.image_url });
        items++;
      }
    }
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  touch(rid);
  return { photos, items };
}
app.post("/api/restaurants/:id/menu/import", auth, rest, (req, res) => {
  const p = previews.get(str(req.body?.token, 30));
  if (!p || p.rid !== req.rest.id) return fail(res, 410, "A pré-visualização expirou. Cole o link de novo.");
  const pick = new Set(Array.isArray(req.body?.categories) ? req.body.categories.map(Number) : p.data.categories.map((_, i) => i));
  const cats = p.data.categories.filter((_, i) => pick.has(i));
  if (!cats.length) return fail(res, 400, "Escolha pelo menos uma categoria.");
  const { photos, items } = writeMenu(req.rest.id, cats, req.body?.mode === "replace" ? "replace" : "append");
  const want = req.body?.photos !== false ? photos : [];
  const job = { id: crypto.randomBytes(6).toString("hex"), rid: req.rest.id, items, total: want.length, done: 0, ok: 0, finished: !want.length, at: Date.now() };
  jobs.set(job.id, job);
  previews.delete(req.body.token);
  (async () => {
    for (let i = 0; i < want.length; i += 6) {
      await Promise.all(want.slice(i, i + 6).map(async ph => {
        const name = await downloadImage(ph.url);
        if (name) {
          const r = db.prepare(`UPDATE ${ph.table} SET image = ? WHERE id = ? AND image IS NULL`).run(name, ph.id);
          if (r.changes) job.ok++; else removeFile(name);
        }
        job.done++;
      }));
    }
    job.finished = true;
  })().catch(e => { job.error = e.message; job.finished = true; });
  res.json({ job: job.id, items, photos: want.length });
});
app.get("/api/restaurants/:id/menu/import/:job", auth, rest, (req, res) => {
  const j = jobs.get(req.params.job);
  if (!j || j.rid !== req.rest.id) return fail(res, 404, "Importação não encontrada.");
  res.json({ items: j.items, total: j.total, done: j.done, ok: j.ok, finished: j.finished, error: j.error || null });
});
// Texto colado já convertido no navegador para {categories:[{name, items:[{name, description, prices}]}]}
app.post("/api/restaurants/:id/menu/import-text", auth, rest, (req, res) => {
  const cats = (Array.isArray(req.body?.categories) ? req.body.categories : []).slice(0, 80).map(c => ({ name: c.name, items: (Array.isArray(c.items) ? c.items : []).slice(0, 300).map(it => ({ name: it.name, description: it.description, subgroup: it.subgroup, prices: it.prices, tags: it.tags })) }));
  if (!cats.some(c => c.items.length)) return fail(res, 400, "Nenhum item para importar.");
  const { items } = writeMenu(req.rest.id, cats, req.body?.mode === "replace" ? "replace" : "append");
  res.json({ items });
});


/* ---------- Marmita: painel (o restaurante também edita, pelo link de acesso) ---------- */
// Datas e horários fechados para reserva: o restaurante (link de acesso) também pode fechar e reabrir
app.put("/api/restaurants/:id/reservas/fechadas", auth, rest, (req, res) => {
  const r = req.rest, s = settingsOf(r);
  s.reservas.closed = cleanClosed(req.body?.closed);
  db.prepare("UPDATE restaurants SET settings = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(s), r.id);
  res.json(restOut(getRest(r.id)));
});
app.put("/api/restaurants/:id/marmita", auth, rest, (req, res) => {
  const r = req.rest, s = settingsOf(r);
  s.marmita = cleanMarmita(req.body?.marmita);
  if (typeof req.body?.on === "boolean" && req.user.role !== "cliente") s.modules.marmita = req.body.on;
  db.prepare("UPDATE restaurants SET settings = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(s), r.id);
  res.json(restOut(getRest(r.id)));
});
app.get("/api/restaurants/:id/marmita/orders", auth, rest, (req, res) => {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(req.query.day || "") ? req.query.day : today();
  const rows = db.prepare("SELECT * FROM marmita_orders WHERE restaurant_id = ? AND day = ? ORDER BY id DESC").all(req.rest.id, day).map(x => ({ ...x, items: parse(x.items, []) }));
  const days = db.prepare("SELECT day, COUNT(*) AS orders, SUM(qty) AS qty FROM marmita_orders WHERE restaurant_id = ? AND status != 'cancelado' GROUP BY day ORDER BY day DESC LIMIT 30").all(req.rest.id);
  res.json({ day, today: today(), rows, days, state: marmitaState(settingsOf(req.rest), day) });
});
app.post("/api/restaurants/:id/marmita/orders/:oid/status", auth, rest, (req, res) => {
  const st = str(req.body?.status, 12);
  if (!["novo", "feito", "cancelado"].includes(st)) return fail(res, 400, "Situação inválida.");
  const ok = db.prepare("UPDATE marmita_orders SET status = ? WHERE id = ? AND restaurant_id = ?").run(st, Number(req.params.oid) || 0, req.rest.id).changes;
  if (!ok) return fail(res, 404, "Pedido não encontrado.");
  res.json({ ok: true });
});

/* ---------- Base de clientes (unificada: Wi-Fi + reservas + avaliações) ---------- */
// Cada contato com os números das três origens, ligados pelo telefone.
const CONTACT_AGG = `SELECT c.*,
  (SELECT COUNT(*) FROM consents x WHERE x.contact_id = c.id AND x.source = 'wifi') AS wifi_n,
  (SELECT COUNT(*) FROM reservations r WHERE r.restaurant_id = c.restaurant_id AND r.phone = c.phone AND r.status IN ('pending','confirmed','seated')) AS res_n,
  (SELECT COUNT(*) FROM reservations r WHERE r.restaurant_id = c.restaurant_id AND r.phone = c.phone AND r.status = 'seated') AS res_seated,
  (SELECT COUNT(*) FROM reservations r WHERE r.restaurant_id = c.restaurant_id AND r.phone = c.phone AND r.status = 'no_show') AS res_noshow,
  (SELECT MAX(r.date) FROM reservations r WHERE r.restaurant_id = c.restaurant_id AND r.phone = c.phone AND r.status IN ('pending','confirmed','seated')) AS res_last,
  (SELECT COUNT(*) FROM feedback f WHERE f.restaurant_id = c.restaurant_id AND f.phone = c.phone) AS fb_n,
  (SELECT f.nps FROM feedback f WHERE f.restaurant_id = c.restaurant_id AND f.phone = c.phone ORDER BY f.created_at DESC LIMIT 1) AS fb_last,
  (SELECT COUNT(*) FROM marmita_orders o WHERE o.restaurant_id = c.restaurant_id AND o.phone = c.phone AND o.status != 'cancelado') AS mm_n,
  (SELECT MAX(o.day) FROM marmita_orders o WHERE o.restaurant_id = c.restaurant_id AND o.phone = c.phone AND o.status != 'cancelado') AS mm_last
  FROM contacts c WHERE c.restaurant_id = ?`;
// "Interações" = acessos ao Wi-Fi em dias diferentes (visits) + reservas em que a pessoa veio.
const SEGMENTS = {
  marketing: { label: "Aceitam promoções", sql: "marketing = 1" },
  fieis: { label: "Fiéis (3+ visitas)", sql: "(visits + res_seated + mm_n) >= 3" },
  novos: { label: "Novos (30 dias)", sql: "first_seen >= datetime('now','-30 days')" },
  sumidos: { label: "Sumidos (60+ dias)", sql: "last_seen < datetime('now','-60 days')" },
  marmita: { label: "Pediram marmita", sql: "mm_n > 0" },
  reservaram: { label: "Já reservaram", sql: "res_n > 0" },
  noshow: { label: "Não vieram na reserva", sql: "res_noshow > 0" },
  promotores: { label: "Promotores (nota 9–10)", sql: "fb_last >= 9" },
  detratores: { label: "Detratores (nota 0–6)", sql: "fb_last <= 6" },
};
function contactsQuery(rid, q) {
  const where = ["1 = 1"], args = [rid];
  const term = str(q.q, 80);
  if (term) { where.push("(name LIKE ? OR phone LIKE ?)"); args.push(`%${term}%`, `%${term.replace(/\D/g, "") || term}%`); }
  if (q.marketing === "1") where.push("marketing = 1");
  for (const sg of String(q.seg || "").split(",").filter(k => SEGMENTS[k])) where.push(`(${SEGMENTS[sg].sql})`);
  if (q.source) { where.push("EXISTS (SELECT 1 FROM json_each(sources) WHERE value = ?)"); args.push(str(q.source, 20)); }
  return { sql: `SELECT * FROM (${CONTACT_AGG}) WHERE ${where.join(" AND ")}`, args };
}
const contactOut = c => ({ ...c, sources: parse(c.sources, []), marketing: !!c.marketing });
app.get("/api/restaurants/:id/contacts", auth, rest, (req, res) => {
  const { sql, args } = contactsQuery(req.rest.id, req.query);
  const limit = Math.min(Number(req.query.limit) || 100, 500), offset = Math.max(Number(req.query.offset) || 0, 0);
  const order = { recentes: "last_seen DESC", antigos: "first_seen ASC", visitas: "(visits + res_seated) DESC, last_seen DESC", nome: "name COLLATE NOCASE" }[req.query.order] || "last_seen DESC";
  const total = db.prepare(`SELECT COUNT(*) AS n FROM (${sql})`).get(...args).n;
  const rows = db.prepare(`${sql} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, limit, offset);
  const all = `(${CONTACT_AGG})`;
  const seg = Object.fromEntries(Object.entries(SEGMENTS).map(([k, v]) => [k, { label: v.label, n: db.prepare(`SELECT COUNT(*) AS n FROM ${all} WHERE ${v.sql}`).get(req.rest.id).n }]));
  const sum = db.prepare("SELECT COUNT(*) AS total, SUM(marketing) AS marketing, SUM(first_seen >= datetime('now','-30 days')) AS new30 FROM contacts WHERE restaurant_id = ?").get(req.rest.id);
  res.json({ total, rows: rows.map(contactOut), summary: sum, segments: seg });
});
const csvCell = v => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
app.get("/api/restaurants/:id/contacts.csv", auth, rest, (req, res) => {
  const { sql, args } = contactsQuery(req.rest.id, req.query);
  const rows = db.prepare(`${sql} ORDER BY last_seen DESC`).all(...args);
  const head = ["Nome", "WhatsApp", "Aceita promoções", "Origem", "Visitas (Wi-Fi)", "Reservas", "Veio na reserva", "Não veio", "Última reserva", "Avaliações", "Última nota", "Pedidos de marmita", "Último pedido de marmita", "Endereço", "Primeiro cadastro", "Último contato", "Anotação"];
  const lines = rows.map(c => [c.name, c.phone, c.marketing ? "sim" : "não", parse(c.sources, []).join(", "), c.visits, c.res_n, c.res_seated, c.res_noshow, c.res_last || "",
    c.fb_n, c.fb_last ?? "", c.mm_n, c.mm_last || "", c.address || "", c.first_seen, c.last_seen, c.notes || ""].map(csvCell).join(";"));
  res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="clientes-${req.rest.slug}-${today()}.csv"` });
  res.send("﻿" + [head.join(";"), ...lines].join("\r\n"));
});
// Ficha do cliente: dados + linha do tempo
app.get("/api/restaurants/:id/contacts/:cid", auth, rest, (req, res) => {
  const c = db.prepare(`SELECT * FROM (${CONTACT_AGG}) WHERE id = ?`).get(req.rest.id, Number(req.params.cid) || 0);
  if (!c) return fail(res, 404, "Contato não encontrado.");
  const consents = db.prepare("SELECT source, marketing, version, created_at FROM consents WHERE contact_id = ? ORDER BY created_at DESC LIMIT 100").all(c.id);
  const reservations = db.prepare("SELECT id, code, date, time, people, status, notes, created_at FROM reservations WHERE restaurant_id = ? AND phone = ? ORDER BY date DESC, time DESC LIMIT 100").all(req.rest.id, c.phone);
  const feedback = db.prepare("SELECT id, nps, ratings, comment, status, created_at FROM feedback WHERE restaurant_id = ? AND phone = ? ORDER BY created_at DESC LIMIT 100").all(req.rest.id, c.phone).map(f => ({ ...f, ratings: parse(f.ratings, {}) }));
  const marmitas = db.prepare("SELECT id, code, day, mode, address, qty, total, status, items, created_at FROM marmita_orders WHERE restaurant_id = ? AND phone = ? ORDER BY id DESC LIMIT 100").all(req.rest.id, c.phone).map(o => ({ ...o, items: parse(o.items, []) }));
  res.json({ contact: contactOut(c), consents, reservations, feedback, marmitas });
});
// Editar: nome, anotação e revogar promoções (só desliga: ligar exige o aceite do próprio cliente)
app.patch("/api/restaurants/:id/contacts/:cid", auth, rest, (req, res) => {
  const c = db.prepare("SELECT * FROM contacts WHERE id = ? AND restaurant_id = ?").get(Number(req.params.cid) || 0, req.rest.id);
  if (!c) return fail(res, 404, "Contato não encontrado.");
  const b = req.body || {};
  if (b.marketing === true && !c.marketing) return fail(res, 400, "Só o próprio cliente pode aceitar receber promoções (no Wi-Fi, na reserva ou na avaliação).");
  db.prepare("UPDATE contacts SET name = ?, notes = ?, marketing = ?, marketing_at = CASE WHEN ? = 0 AND marketing = 1 THEN NULL ELSE marketing_at END WHERE id = ?")
    .run(str(b.name, 80) || c.name, b.notes !== undefined ? str(b.notes, 600) || null : c.notes, b.marketing === false ? 0 : c.marketing, b.marketing === false ? 0 : c.marketing, c.id);
  if (b.marketing === false && c.marketing) db.prepare(`INSERT INTO consents (restaurant_id, contact_id, source, name, phone, terms, marketing, version) VALUES (?,?, 'revogacao', ?, ?, 1, 0, ?)`).run(req.rest.id, c.id, c.name, c.phone, `painel:${req.user.id}`);
  res.json({ ok: true });
});
// Pedido de exclusão (LGPD): apaga o contato e anonimiza aceites, reservas e avaliações ligados ao telefone.
app.delete("/api/restaurants/:id/contacts/:cid", auth, rest, (req, res) => {
  const c = db.prepare("SELECT * FROM contacts WHERE id = ? AND restaurant_id = ?").get(Number(req.params.cid) || 0, req.rest.id);
  if (!c) return fail(res, 404, "Contato não encontrado.");
  const anon = sha(c.phone).slice(0, 16);
  db.prepare("UPDATE consents SET name = '(excluído)', phone = ?, contact_id = NULL, user_agent = NULL WHERE contact_id = ?").run(anon, c.id);
  db.prepare("UPDATE reservations SET name = '(excluído)', phone = ?, notes = NULL, contact_id = NULL WHERE restaurant_id = ? AND phone = ?").run(anon, req.rest.id, c.phone);
  db.prepare("UPDATE feedback SET name = NULL, phone = NULL, contact_id = NULL WHERE restaurant_id = ? AND phone = ?").run(req.rest.id, c.phone);
  db.prepare("UPDATE marmita_orders SET name = '(excluído)', phone = ?, address = NULL, contact_id = NULL WHERE restaurant_id = ? AND phone = ?").run(anon, req.rest.id, c.phone);
  db.prepare("DELETE FROM contacts WHERE id = ?").run(c.id);
  res.json({ ok: true });
});

/* ---------- Relatório ---------- */
app.get("/api/restaurants/:id/report", auth, rest, (req, res) => {
  const rid = req.rest.id;
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const end = today();
  const dayStr = n => new Date(Date.parse(end) - n * 864e5).toISOString().slice(0, 10);
  const start = dayStr(days - 1), prevEnd = dayStr(days), prevStart = dayStr(2 * days - 1);
  const totals = (a, b) => db.prepare(`SELECT SUM(kind='view') AS views, COUNT(DISTINCT CASE WHEN kind='view' THEN visitor||day END) AS visitors,
    SUM(kind='view' AND page='menu') AS menu_views, SUM(kind='click' AND target NOT IN ('item','wifi_lead','wifi_open')) AS clicks,
    SUM(kind='click' AND target='wifi_lead') AS wifi FROM events WHERE restaurant_id = ? AND day BETWEEN ? AND ?`).get(rid, a, b);
  const series = db.prepare(`SELECT day, SUM(kind='view') AS views, SUM(kind='click' AND target='wifi_lead') AS wifi FROM events
    WHERE restaurant_id = ? AND day BETWEEN ? AND ? GROUP BY day`).all(rid, start, end);
  const byDay = Object.fromEntries(series.map(r => [r.day, r]));
  const links = db.prepare(`SELECT target, label, COUNT(*) AS n FROM events WHERE restaurant_id = ? AND kind='click' AND target NOT IN ('item','wifi_lead','wifi_open')
    AND day BETWEEN ? AND ? GROUP BY target, label ORDER BY n DESC LIMIT 15`).all(rid, start, end);
  const items = db.prepare(`SELECT label, COUNT(*) AS n FROM events WHERE restaurant_id = ? AND kind='click' AND target='item' AND day BETWEEN ? AND ?
    GROUP BY label ORDER BY n DESC LIMIT 15`).all(rid, start, end);
  const pages = db.prepare(`SELECT page, COUNT(*) AS n FROM events WHERE restaurant_id = ? AND kind='view' AND day BETWEEN ? AND ? GROUP BY page ORDER BY n DESC`).all(rid, start, end);
  const devices = db.prepare(`SELECT device, COUNT(*) AS n FROM events WHERE restaurant_id = ? AND kind='view' AND day BETWEEN ? AND ? GROUP BY device ORDER BY n DESC`).all(rid, start, end);
  // Origem (UTM): visitas e resultados por fonte / meio / campanha
  const sources = db.prepare(`SELECT COALESCE(utm_source,'') AS source, COALESCE(utm_medium,'') AS medium, COALESCE(utm_campaign,'') AS campaign,
    SUM(kind='view') AS views, COUNT(DISTINCT CASE WHEN kind='view' THEN visitor||day END) AS visitors,
    SUM(kind='click' AND target NOT IN ('item','wifi_lead','wifi_open') AND NOT (target='reserva' AND label='Reserva solicitada') AND NOT (target='marmita' AND label='Pedido de marmita') AND NOT (target='avaliacao' AND label LIKE 'NPS %')) AS clicks,
    SUM(kind='click' AND target='wifi_lead') AS wifi, SUM(kind='click' AND target='reserva' AND label='Reserva solicitada') AS reservas,
    SUM(kind='click' AND target='marmita' AND label='Pedido de marmita') AS marmitas, SUM(kind='click' AND target='avaliacao' AND label LIKE 'NPS %') AS avaliacoes
    FROM events WHERE restaurant_id = ? AND day BETWEEN ? AND ? GROUP BY 1,2,3 ORDER BY views DESC, clicks DESC LIMIT 40`).all(rid, start, end);
  const referrers = db.prepare(`SELECT COALESCE(referrer,'') AS ref, COUNT(*) AS n FROM events WHERE restaurant_id = ? AND kind='view' AND utm_source IS NULL AND day BETWEEN ? AND ?
    GROUP BY 1 ORDER BY n DESC LIMIT 12`).all(rid, start, end);
  const leads = db.prepare(`SELECT COUNT(*) AS n, SUM(marketing) AS mk FROM consents WHERE restaurant_id = ? AND date(created_at, '-3 hours') BETWEEN ? AND ?`).get(rid, start, end);
  res.json({
    days, start, end, totals: totals(start, end), previous: totals(prevStart, prevEnd), leads,
    series: Array.from({ length: days }, (_, i) => { const d = dayStr(days - 1 - i); return { day: d, views: byDay[d]?.views || 0, wifi: byDay[d]?.wifi || 0 }; }),
    links, items, pages, devices, sources, referrers,
  });
});

/* ---------- Marketplaces (iFood; depois 99Food e Keeta) ---------- */
const mktAccounts = rid => db.prepare("SELECT id, platform, external_id, name, active, backfilled, homolog, sync, created_at FROM mkt_accounts WHERE restaurant_id = ? ORDER BY platform, id").all(rid)
  .map(a => ({ ...a, label: PLATFORMS[a.platform]?.label || a.platform, sync: parse(a.sync, {}), running: mktRunning(a.id), homolog: mktHomolog(a) }));
// Lojas que o app do iFood enxerga (as que já aprovaram) e a qual restaurante cada uma está ligada.
// Situação de cada app do marketplace (chave configurada? o iFood libera o acesso?)
app.get("/api/marketplaces/apps", auth, staff, async (req, res) => {
  const out = [];
  for (const [id, p] of Object.entries(PLATFORMS)) out.push({ id, label: p.label, apps: p.mod.appsStatus ? await p.mod.appsStatus({ refresh: req.query.refresh === "1" && !limited(`mkapps:${req.user.id}`, 6, 600e3) }) : [] });
  res.json({ platforms: out });
});
// Lateral do painel de marketplaces: lojas conectadas, agrupadas por cliente (só os que o usuário pode ver)
app.get("/api/marketplaces/sidebar", auth, (req, res) => {
  const rows = req.user.role === "cliente"
    ? db.prepare("SELECT a.id, a.restaurant_id, a.platform, a.name, a.external_id, a.sync, a.backfilled, r.name AS rname, r.logo FROM mkt_accounts a JOIN restaurants r ON r.id = a.restaurant_id JOIN restaurant_access x ON x.restaurant_id = r.id AND x.user_id = ? ORDER BY r.name COLLATE NOCASE, a.platform").all(req.user.id)
    : db.prepare("SELECT a.id, a.restaurant_id, a.platform, a.name, a.external_id, a.sync, a.backfilled, r.name AS rname, r.logo FROM mkt_accounts a JOIN restaurants r ON r.id = a.restaurant_id ORDER BY r.name COLLATE NOCASE, a.platform").all();
  const groups = [];
  for (const x of rows) {
    let g = groups.at(-1);
    if (!g || g.id !== x.restaurant_id) groups.push(g = { id: x.restaurant_id, name: x.rname, logo: x.logo ? `/u/${x.logo}` : null, stores: [] });
    const sy = parse(x.sync, {}), err = Object.values(sy).find(v => v?.error && (!v.at || v.error_at > v.at));
    g.stores.push({ id: x.id, platform: x.platform, label: PLATFORMS[x.platform]?.label || x.platform, name: x.name || x.external_id.slice(0, 8),
      state: mktRunning(x.id) ? "running" : err ? (Object.values(sy).every(v => !v?.error || (v.at && v.error_at <= v.at) || v.code === "NO_PERMISSION") ? "waiting" : "error") : sy.last ? "ok" : "pending", error: err?.error || null, last: sy.last || null });
  }
  res.json({ groups, staff: req.user.role !== "cliente" });
});
app.get("/api/marketplaces", auth, staff, async (req, res) => {
  const linked = Object.fromEntries(db.prepare("SELECT a.platform || ':' || a.external_id AS k, r.id, r.name FROM mkt_accounts a JOIN restaurants r ON r.id = a.restaurant_id").all().map(x => [x.k, { id: x.id, name: x.name }]));
  const out = [];
  for (const p of mktStatus()) {
    let merchants = [], error = null;
    if (Object.values(p.apps).some(Boolean)) {
      try { merchants = (await PLATFORMS[p.id].mod.listMerchants()).map(m => ({ ...m, linked: linked[`${p.id}:${m.id}`] || null })); }
      catch (x) { error = x.message; }
    }
    out.push({ ...p, merchants, error });
  }
  res.json({ platforms: out });
});
// Visão geral: todos os restaurantes (que o usuário pode ver) com os números dos marketplaces no período.
app.get("/api/marketplaces/overview", auth, (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const end = brtDay(), start = brtDay(-(days - 1)), pStart = brtDay(-(2 * days - 1)), pEnd = brtDay(-days);
  const rests = req.user.role === "cliente"
    ? db.prepare("SELECT r.id, r.name, r.logo FROM restaurants r JOIN restaurant_access a ON a.restaurant_id = r.id WHERE a.user_id = ? ORDER BY r.name").all(req.user.id)
    : db.prepare("SELECT id, name, logo FROM restaurants ORDER BY name COLLATE NOCASE").all();
  const tot = db.prepare(`SELECT SUM(status='concluded') AS orders, SUM(status='cancelled') AS cancelled, COUNT(*) AS orders_all,
    SUM(CASE WHEN status='concluded' THEN gross_items + delivery_fee + service_fee END) AS gross, SUM(net) AS net,
    SUM(fee_commission + fee_payment + fee_delivery + fee_other) AS fees, SUM(CASE WHEN status='concluded' THEN discount_store END) AS discount_store
    FROM mkt_orders WHERE restaurant_id = ? AND day BETWEEN ? AND ?`);
  const rev = db.prepare("SELECT COUNT(*) AS n, AVG(score) AS avg, SUM(score <= 2) AS low, SUM(reply IS NULL AND comment IS NOT NULL) AS unreplied FROM mkt_reviews WHERE restaurant_id = ? AND day BETWEEN ? AND ?");
  const out = rests.map(r => {
    const accounts = mktAccounts(r.id).map(a => ({ id: a.id, platform: a.platform, label: a.label, name: a.name, running: a.running, backfilled: a.backfilled,
      last: a.sync.last || null, error: Object.values(a.sync).find(s => s?.error && (!s.at || s.error_at > s.at))?.error || null,
      waiting: Object.values(a.sync).some(s => s?.error && (!s.at || s.error_at > s.at)) && Object.values(a.sync).every(s => !s?.error || (s.at && s.error_at <= s.at) || s.code === "NO_PERMISSION") }));
    return { id: r.id, name: r.name, logo: r.logo ? `/u/${r.logo}` : null, accounts,
      now: accounts.length ? tot.get(r.id, start, end) : null, prev: accounts.length ? tot.get(r.id, pStart, pEnd) : null, reviews: accounts.length ? rev.get(r.id, start, end) : null };
  });
  res.json({ days, start, end, platforms: mktStatus(), restaurants: out, staff: req.user.role !== "cliente" });
});
app.get("/api/restaurants/:id/marketplaces", auth, rest, (req, res) => res.json({ platforms: mktStatus(), accounts: mktAccounts(req.rest.id) }));
app.post("/api/restaurants/:id/marketplaces", auth, rest, staff, (req, res) => {
  const platform = str(req.body?.platform, 20), ext = str(req.body?.external_id, 80);
  if (!PLATFORMS[platform]) return fail(res, 400, "Marketplace desconhecido.");
  if (!/^[A-Za-z0-9-]{6,80}$/.test(ext)) return fail(res, 400, "Informe o ID da loja no marketplace (merchantId).");
  const other = db.prepare("SELECT r.name FROM mkt_accounts a JOIN restaurants r ON r.id = a.restaurant_id WHERE a.platform = ? AND a.external_id = ?").get(platform, ext);
  if (other) return fail(res, 409, `Essa loja já está ligada ao restaurante ${other.name}.`);
  const { lastInsertRowid } = db.prepare("INSERT INTO mkt_accounts (restaurant_id, platform, external_id, name) VALUES (?,?,?,?)").run(req.rest.id, platform, ext, str(req.body?.name, 120) || null);
  PLATFORMS[platform].mod.dropTokens?.(); // token novo já leva a permissão da loja recém-aprovada
  syncAccount(Number(lastInsertRowid)).catch(e => console.error("[marketplaces]", e.message));
  res.json({ accounts: mktAccounts(req.rest.id) });
});
app.delete("/api/restaurants/:id/marketplaces/:aid", auth, rest, staff, (req, res) => {
  db.prepare("DELETE FROM mkt_accounts WHERE id = ? AND restaurant_id = ?").run(Number(req.params.aid), req.rest.id);
  res.json({ accounts: mktAccounts(req.rest.id) });
});
app.post("/api/restaurants/:id/marketplaces/:aid/sync", auth, rest, staff, (req, res) => {
  const a = db.prepare("SELECT id FROM mkt_accounts WHERE id = ? AND restaurant_id = ?").get(Number(req.params.aid), req.rest.id);
  if (!a) return fail(res, 404, "Conta não encontrada.");
  if (limited(`mktsync:${a.id}`, 6, 3600e3)) return fail(res, 429, "Muitas sincronizações seguidas. Espere um pouco.");
  syncAccount(a.id, { force: true }).catch(e => console.error("[marketplaces]", e.message));
  res.json({ ok: true });
});
app.get("/api/restaurants/:id/marketplaces/report", auth, rest, (req, res) => res.json({ ...mktReport(req.rest.id, req.query), platforms: mktStatus(), accounts: mktAccounts(req.rest.id) }));
app.get("/api/restaurants/:id/marketplaces/reviews", auth, rest, (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const f = String(req.query.filter || "");
  const where = ["r.restaurant_id = ?", "r.day >= ?"], a = [req.rest.id, brtDay(-(days - 1))];
  if (PLATFORMS[req.query.platform]) { where.push("r.platform = ?"); a.push(req.query.platform); }
  if (f === "low") where.push("r.score <= 2");
  if (f === "unreplied") where.push("r.reply IS NULL AND r.comment IS NOT NULL");
  if (f === "comment") where.push("r.comment IS NOT NULL");
  const list = db.prepare(`SELECT r.id, r.platform, r.created_at, r.score, r.comment, r.customer, r.order_short_id, r.status, r.reply, r.replied_at
    FROM mkt_reviews r WHERE ${where.join(" AND ")} ORDER BY r.created_at DESC LIMIT 200`).all(...a);
  res.json({ reviews: list.map(x => ({ ...x, label: PLATFORMS[x.platform]?.label || x.platform })) });
});
app.post("/api/restaurants/:id/marketplaces/reviews/:rvid/reply", auth, rest, async (req, res) => {
  const r = db.prepare("SELECT r.*, a.external_id AS merchant FROM mkt_reviews r JOIN mkt_accounts a ON a.id = r.account_id WHERE r.id = ? AND r.restaurant_id = ?").get(Number(req.params.rvid), req.rest.id);
  if (!r) return fail(res, 404, "Avaliação não encontrada.");
  const text = str(req.body?.text, 300);
  if (text.length < 10) return fail(res, 400, "A resposta precisa ter de 10 a 300 caracteres.");
  try {
    await PLATFORMS[r.platform].mod.replyReview(r.merchant, r.external_id, text);
    db.prepare("UPDATE mkt_reviews SET reply = ?, replied_at = ?, status = 'REPLIED', updated_at = datetime('now') WHERE id = ?").run(text, new Date().toISOString(), r.id);
    res.json({ ok: true });
  } catch (x) {
    if (x.status === 409 || x.status === 422) return fail(res, 409, "O iFood não aceitou: essa avaliação já foi respondida ou não pode mais receber resposta.");
    mktFail(res, x);
  }
});
/* --- iFood: loja, BI, finanças detalhadas, conciliação e registro de chamadas --- */
const mktAcc = (req, res) => {
  const a = db.prepare("SELECT * FROM mkt_accounts WHERE id = ? AND restaurant_id = ?").get(Number(req.params.aid), req.rest.id);
  if (!a) { fail(res, 404, "Loja não encontrada."); return null; }
  return a;
};
const mktFail = (res, x) => fail(res, x.status >= 400 && x.status < 500 && x.status !== 401 ? x.status : x.code === "NOT_CONFIGURED" ? 400 : 502, x.message);
app.patch("/api/restaurants/:id/marketplaces/:aid", auth, rest, staff, (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  if (typeof req.body?.homolog === "boolean") db.prepare("UPDATE mkt_accounts SET homolog = ? WHERE id = ?").run(req.body.homolog ? 1 : 0, a.id);
  res.json({ accounts: mktAccounts(req.rest.id) });
});
// Loja no iFood: dados, status, pausas e horários (cada parte com seu próprio erro, para a tela mostrar o que deu certo)
app.get("/api/restaurants/:id/marketplaces/:aid/store", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  const M = PLATFORMS[a.platform].mod, out = { policy: M.POLICY_URL || null };
  for (const [k, fn] of [["details", M.merchantDetails], ["status", M.merchantStatus], ["interruptions", M.interruptions], ["hours", M.openingHours]]) {
    try { out[k] = fn ? await fn(a.external_id) : null; } catch (x) { out[k] = null; out[`${k}_error`] = x.message; }
  }
  res.json(out);
});
app.get("/api/restaurants/:id/marketplaces/:aid/store/status", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  if (limited(`mkst:${a.id}`, 4, 60e3)) return fail(res, 429, "Status consultado há pouco; o iFood pede no mínimo 30 s entre consultas.");
  try { res.json({ status: await PLATFORMS[a.platform].mod.merchantStatus(a.external_id) }); } catch (x) { mktFail(res, x); }
});
app.post("/api/restaurants/:id/marketplaces/:aid/interruptions", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  const start = new Date(req.body?.start), end = new Date(req.body?.end);
  if (isNaN(start) || isNaN(end) || end <= start) return fail(res, 400, "Informe início e fim da pausa (o fim depois do início).");
  try {
    const r = await PLATFORMS[a.platform].mod.createInterruption(a.external_id, { description: str(req.body?.description, 200) || "Pausa programada", start: start.toISOString(), end: end.toISOString() });
    res.status(201).json(r || { ok: true });
  } catch (x) { if (x.status === 409) return fail(res, 409, "Já existe uma pausa nesse horário (as pausas não podem se sobrepor)."); mktFail(res, x); }
});
app.delete("/api/restaurants/:id/marketplaces/:aid/interruptions/:iid", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  try { await PLATFORMS[a.platform].mod.deleteInterruption(a.external_id, req.params.iid); res.status(204).end(); } catch (x) { mktFail(res, x); }
});
const DAYS_EN = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
app.put("/api/restaurants/:id/marketplaces/:aid/hours", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  const shifts = (Array.isArray(req.body?.shifts) ? req.body.shifts : []).slice(0, 50).map(s => ({ dayOfWeek: String(s.dayOfWeek), start: String(s.start || ""), duration: Math.round(Number(s.duration)) }));
  for (const s of shifts) if (!DAYS_EN.includes(s.dayOfWeek) || !/^\d{2}:\d{2}(:\d{2})?$/.test(s.start) || !(s.duration > 0 && s.duration <= 1440)) return fail(res, 400, "Turno inválido: confira o dia, a hora de início e a duração.");
  // Turnos do mesmo dia não podem se sobrepor (o iFood devolve 400; avisamos antes)
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  for (const d of DAYS_EN) {
    const list = shifts.filter(s => s.dayOfWeek === d).sort((x, y) => mins(x.start) - mins(y.start));
    for (let i = 1; i < list.length; i++) if (mins(list[i].start) < mins(list[i - 1].start) + list[i - 1].duration) return fail(res, 400, "Há turnos que se sobrepõem no mesmo dia.");
  }
  try { await PLATFORMS[a.platform].mod.setOpeningHours(a.external_id, shifts.map(s => ({ ...s, start: s.start.length === 5 ? s.start + ":00" : s.start }))); res.status(201).json({ shifts: await PLATFORMS[a.platform].mod.openingHours(a.external_id) }); }
  catch (x) { mktFail(res, x); }
});
// Avaliação completa (perguntas e respostas) direto do iFood
app.get("/api/restaurants/:id/marketplaces/reviews/:rvid", auth, rest, async (req, res) => {
  const r = db.prepare("SELECT r.*, a.external_id AS merchant FROM mkt_reviews r JOIN mkt_accounts a ON a.id = r.account_id WHERE r.id = ? AND r.restaurant_id = ?").get(Number(req.params.rvid), req.rest.id);
  if (!r) return fail(res, 404, "Avaliação não encontrada.");
  try { res.json({ review: await PLATFORMS[r.platform].mod.reviewDetail(r.merchant, r.external_id), policy: PLATFORMS[r.platform].mod.POLICY_URL }); } catch (x) { mktFail(res, x); }
});
// BI (Analytics, D-1): guarda o resultado por 30 min (o iFood só atualiza uma vez por dia)
const biCache = new Map();
app.get("/api/restaurants/:id/marketplaces/:aid/bi", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  const M = PLATFORMS[a.platform].mod;
  if (!M.biDashboard || !M.configured().bi) return fail(res, 400, "O app de BI do iFood não está configurado.");
  const yesterday = brtDay(-1), re = /^\d{4}-\d{2}-\d{2}$/;
  let to = re.test(req.query.to) ? req.query.to : yesterday; if (to > yesterday) to = yesterday;
  let from = re.test(req.query.from) ? req.query.from : brtDay(-30); if (from > to) from = to;
  const key = `${a.id}:${from}:${to}`, hit = biCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60e3) return res.json(hit.data);
  try { const data = { ...(await M.biDashboard(a.external_id, from, to, { homolog: mktHomolog(a) })), homolog: mktHomolog(a), upTo: yesterday }; biCache.set(key, { at: Date.now(), data }); res.json(data); }
  catch (x) { mktFail(res, x); }
});
// Vendas (lista), eventos financeiros e conciliação
app.get("/api/restaurants/:id/marketplaces/sales", auth, rest, (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365), page = Math.max(Number(req.query.page) || 1, 1), size = 50;
  const w = ["restaurant_id = ?", "day >= ?"], args = [req.rest.id, brtDay(-(days - 1))];
  if (PLATFORMS[req.query.platform]) { w.push("platform = ?"); args.push(req.query.platform); }
  if (["concluded", "cancelled", "open"].includes(req.query.status)) { w.push("status = ?"); args.push(req.query.status); }
  if (req.query.q) { w.push("short_id LIKE ?"); args.push(`%${str(req.query.q, 20)}%`); }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM mkt_orders WHERE ${w.join(" AND ")}`).get(...args).n;
  const rows = db.prepare(`SELECT id, platform, short_id, created_at, status, raw_status, channel, delivery_by, payment, payment_liability, gross_items, delivery_fee, service_fee,
    discount_store, discount_platform, fee_commission, fee_payment, fee_delivery, fee_other, net, cancel_reason FROM mkt_orders WHERE ${w.join(" AND ")} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...args, size, (page - 1) * size);
  res.json({ total, page, pages: Math.max(1, Math.ceil(total / size)), sales: rows });
});
app.get("/api/restaurants/:id/marketplaces/events", auth, rest, (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365), page = Math.max(Number(req.query.page) || 1, 1), size = 50;
  const w = ["restaurant_id = ?", "day >= ?"], args = [req.rest.id, brtDay(-(days - 1))];
  if (req.query.impact !== "all") w.push("transfer_impact = 1"); // padrão: só o que mexe no repasse
  const where = w.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) AS n, SUM(CASE WHEN value > 0 THEN value END) AS credit, SUM(CASE WHEN value < 0 THEN value END) AS debit FROM mkt_fin_events WHERE ${where}`).get(...args);
  const byName = db.prepare(`SELECT name, COUNT(*) AS n, SUM(value) AS total FROM mkt_fin_events WHERE ${where} GROUP BY name ORDER BY ABS(SUM(value)) DESC LIMIT 20`).all(...args);
  const rows = db.prepare(`SELECT name, description, trigger, at, competence, period_start, period_end, ref_type, ref_id, transfer_impact, value, expected_date, payment_method, liability
    FROM mkt_fin_events WHERE ${where} ORDER BY at DESC LIMIT ? OFFSET ?`).all(...args, size, (page - 1) * size);
  const shortIds = Object.fromEntries(db.prepare(`SELECT external_id, short_id FROM mkt_orders WHERE restaurant_id = ? AND external_id IN (${rows.map(() => "?").join(",") || "''"})`).all(req.rest.id, ...rows.map(r => r.ref_id || "")).map(x => [x.external_id, x.short_id]));
  res.json({ total: total.n, credit: total.credit || 0, debit: total.debit || 0, byName, page, pages: Math.max(1, Math.ceil(total.n / size)), events: rows.map(r => ({ ...r, order: shortIds[r.ref_id] || null })) });
});
app.get("/api/restaurants/:id/marketplaces/:aid/reconciliations", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  if (db.prepare("SELECT 1 FROM mkt_reconciliations WHERE account_id = ? AND status IN ('requested','created','enqueue') AND updated_at < datetime('now','-20 seconds')").get(a.id)) await mktPollRecon(a).catch(() => {});
  res.json({ list: db.prepare("SELECT id, competence, status, file IS NOT NULL AS ready, error, requested_at, updated_at FROM mkt_reconciliations WHERE account_id = ? ORDER BY competence DESC").all(a.id) });
});
app.post("/api/restaurants/:id/marketplaces/:aid/reconciliations", auth, rest, async (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  const comp = str(req.body?.competence, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(comp) || comp > brtDay().slice(0, 7)) return fail(res, 400, "Escolha um mês válido (até o mês atual).");
  try { res.json({ item: await mktRequestRecon(a, comp) }); } catch (x) { mktFail(res, x); }
});
app.get("/api/restaurants/:id/marketplaces/:aid/reconciliations/:rid/file", auth, rest, (req, res) => {
  const a = mktAcc(req, res); if (!a) return;
  const r = db.prepare("SELECT * FROM mkt_reconciliations WHERE id = ? AND account_id = ?").get(Number(req.params.rid), a.id);
  if (!r?.file) return fail(res, 404, "Arquivo ainda não está pronto.");
  res.download(path.join(MKT_RECON_DIR, r.file), `conciliacao-ifood-${req.rest.slug}-${r.competence}${path.extname(r.file)}`);
});
// Registro das chamadas ao iFood (para depurar e para a homologação)
app.get("/api/marketplaces/logs", auth, staff, (req, res) => {
  const errorsOnly = req.query.errors === "1";
  res.json({ logs: db.prepare(`SELECT at, platform, app, method, path, status, ms, error FROM mkt_logs ${errorsOnly ? "WHERE status >= 400 OR status = 0" : ""} ORDER BY id DESC LIMIT 300`).all() });
});

app.get("/api/restaurants/:id/marketplaces/orders.csv", auth, rest, (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const rows = db.prepare(`SELECT platform, short_id, created_at, status, raw_status, channel, delivery_by, payment, gross_items, delivery_fee, service_fee, discount_store, discount_platform,
    fee_commission, fee_payment, fee_delivery, fee_other, net, cancel_reason FROM mkt_orders WHERE restaurant_id = ? AND day >= ? ORDER BY created_at`).all(req.rest.id, brtDay(-(days - 1)));
  const head = ["marketplace", "pedido", "data_hora", "situacao", "situacao_original", "canal", "entrega", "pagamento", "itens", "taxa_entrega", "taxa_servico", "desconto_loja", "desconto_marketplace", "comissao", "taxa_pagamento", "entrega_marketplace", "outras_taxas", "liquido", "motivo_cancelamento"];
  const cell = v => { if (v == null) return ""; if (typeof v === "number") return String(v).replace(".", ","); const s = String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const local = iso => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  const ST = { concluded: "concluído", cancelled: "cancelado", open: "em andamento" }, DV = { platform: "entregador do marketplace", store: "entrega própria", pickup: "retirada", other: "outro" };
  const PY = { CREDIT: "crédito", DEBIT: "débito", MEAL_VOUCHER: "vale-refeição", FOOD_VOUCHER: "vale-alimentação", PIX: "pix", CASH: "dinheiro", DIGITAL_WALLET: "carteira digital", MIXED: "mais de uma forma" };
  const csv = [head.join(";"), ...rows.map(r => Object.values({ ...r, platform: PLATFORMS[r.platform]?.label || r.platform, created_at: local(r.created_at),
    status: ST[r.status] || r.status, delivery_by: DV[r.delivery_by] || r.delivery_by, payment: PY[r.payment] || r.payment }).map(cell).join(";"))].join("\n");
  res.set("Content-Disposition", `attachment; filename="marketplaces-${req.rest.slug}-${days}d.csv"`).type("text/csv; charset=utf-8").send("﻿" + csv);
});

/* ---------- QR Codes ---------- */
const qrUtm = (src, target) => `?utm_source=${encodeURIComponent(src)}&utm_medium=qr&utm_campaign=${target === "hub" ? "links" : target}`;
app.get("/api/restaurants/:id/qr.svg", auth, rest, async (req, res) => {
  const target = ["hub", "cardapio", "wifi", "reservas", "marmita", "avaliar", "salao"].includes(req.query.target) ? req.query.target : "cardapio";
  const url = restUrl(req.rest) + (target === "hub" ? "" : `/${target}`) + qrUtm(str(req.query.src, 30) || "qrcode", target);
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  res.type("image/svg+xml").send(svg);
});

/* ---------- Display de acrílico (PDF) ---------- */
const PLAQUE_TARGETS = ["salao", "cardapio", "wifi", "hub", "reservas", "marmita", "avaliar"];
const savePlaque = (r, patch) => {
  const s = settingsOf(r);
  const next = cleanSettings({ ...s, plaque: { ...s.plaque, ...patch } }, r.name);
  db.prepare("UPDATE restaurants SET settings = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(next), r.id);
  return next.plaque;
};
const plaqueOut = (r, p) => {
  const s = settingsOf(r);
  const texts = Object.fromEntries(PLAQUE_TARGETS.map(t => {
    const d = PLAQUE_DEFAULTS[t], own = p.texts[t];
    const dt = t === "hub" ? r.name.toUpperCase() : d[0];
    const dx = t === "avaliar" && s.avaliacao.gift_on ? `${s.avaliacao.gift_teaser} Escaneie e avalie` : d[1];
    return [t, { title: own ? own.title : dt, text: own ? own.text : dx, def_title: dt, def_text: dx }];
  }));
  const backs = Object.fromEntries(PLAQUE_TARGETS.map(t => [t, p.backs?.[t] || "same"]));
  return { ...p, backs, bg_url: p.bg ? `/u/${p.bg}` : "", cover_url: r.cover ? `/u/${r.cover}` : "", texts, sizes: Object.fromEntries(Object.entries(PLAQUE_SIZES).map(([k, v]) => [k, v.label])) };
};
app.get("/api/restaurants/:id/plaque", auth, rest, (req, res) => res.json(plaqueOut(req.rest, settingsOf(req.rest).plaque)));
app.put("/api/restaurants/:id/plaque", auth, rest, staff, (req, res) => {
  const b = req.body || {}, cur = settingsOf(req.rest).plaque, patch = {};
  for (const k of ["size", "overlay", "bleed", "use_cover", "mirror"]) if (k in b) patch[k] = b[k];
  if (PLAQUE_TARGETS.includes(b.target)) patch.texts = { ...cur.texts, [b.target]: { title: b.title, text: b.text } };
  if (PLAQUE_TARGETS.includes(b.target) && "back" in b) {
    patch.backs = { ...cur.backs, [b.target]: b.back };
    if (PLAQUE_TARGETS.includes(b.back) && b.back !== b.target && "back_title" in b) patch.texts = { ...(patch.texts || cur.texts), [b.back]: { title: b.back_title, text: b.back_text } };
  }
  if (b.reset && PLAQUE_TARGETS.includes(b.target)) { const t = { ...cur.texts }; delete t[b.target]; patch.texts = t; }
  res.json(plaqueOut(req.rest, savePlaque(req.rest, patch)));
});
app.post("/api/restaurants/:id/plaque-bg", auth, rest, staff, upload.single("file"), async (req, res) => {
  if (!req.file) return fail(res, 400, "Envie uma imagem.");
  try {
    const name = await saveImage(req.file.buffer, { size: 2600 });
    removeFile(settingsOf(req.rest).plaque.bg);
    res.json(plaqueOut(req.rest, savePlaque(req.rest, { bg: name, use_cover: true })));
  } catch { fail(res, 400, "Não foi possível ler a imagem."); }
});
app.post("/api/restaurants/:id/plaque-bg/ai", auth, rest, staff, async (req, res) => {
  if (limited(`ai|${req.user.id}`, 40, 3600e3)) return fail(res, 429, "Muitos pedidos à IA. Aguarde um pouco.");
  try {
    const s = settingsOf(req.rest);
    const { buffer, cost } = await plaqueBackground({ rid: req.rest.id, uid: req.user.id }, { restaurant: req.rest.name, prompt: str(req.body?.prompt, 400), style: [s.tagline, s.description].filter(Boolean).join(". ") });
    const name = await saveImage(buffer, { size: 2600 });
    removeFile(s.plaque.bg);
    res.json({ ...plaqueOut(req.rest, savePlaque(req.rest, { bg: name, use_cover: true })), cost });
  } catch (e) { fail(res, e instanceof AiError ? 422 : 500, e instanceof AiError ? e.message : "Falha ao gerar o fundo."); }
});
app.delete("/api/restaurants/:id/plaque-bg", auth, rest, staff, (req, res) => {
  removeFile(settingsOf(req.rest).plaque.bg);
  res.json(plaqueOut(req.rest, savePlaque(req.rest, { bg: "", use_cover: req.query.cover === "1" })));
});
app.get("/api/restaurants/:id/plaque.pdf", auth, rest, async (req, res) => {
  const r = req.rest, s = settingsOf(r), p = s.plaque;
  const target = PLAQUE_TARGETS.includes(req.query.target) ? req.query.target : "salao";
  const def = plaqueOut(r, p).texts[target];
  const q = k => (req.query[k] == null ? null : str(req.query[k], k === "text" ? 160 : 60));
  const bgFile = p.bg || (p.use_cover && r.cover) || "";
  const read = f => (f && /^[a-f0-9]{16}\.webp$/.test(f) ? fs.promises.readFile(path.join(UPLOAD_DIR, f)).catch(() => null) : null);
  const page = (t, title, text) => { const link = restUrl(r) + (t === "hub" ? "" : `/${t}`); return { url: link + qrUtm("plaquinha", t), footer: link.replace(/^https:\/\//, ""), title, text }; };
  const front = page(target, q("title") ?? def.title, q("text") ?? def.text);
  const all = plaqueOut(r, p);
  const back = ["same", "none", ...PLAQUE_TARGETS].includes(req.query.back) ? req.query.back : all.backs[target];
  const pages = [front];
  if (back === "same" || back === target) pages.push({ ...front });
  else if (PLAQUE_TARGETS.includes(back)) pages.push(page(back, q("back_title") ?? all.texts[back].title, q("back_text") ?? all.texts[back].text));
  const mirror = req.query.mirror ? (req.query.mirror === "none" ? "none" : "back") : p.mirror;
  pages.forEach((pg, i) => { pg.mirror = mirror === "back" && i === 1; });
  try {
    const pdf = await plaquePdf({
      pages,
      size: PLAQUE_SIZES[req.query.size] ? req.query.size : p.size, bleed: req.query.bleed != null ? req.query.bleed === "1" : p.bleed,
      overlay: req.query.overlay != null ? +req.query.overlay : p.overlay, bg: await read(bgFile), logo: await read(r.logo), theme: s.theme,
    });
    res.set("Content-Type", "application/pdf").set("Cache-Control", "no-store")
      .set("Content-Disposition", `${req.query.download ? "attachment" : "inline"}; filename="display-${r.slug}-${target}.pdf"`).send(pdf);
  } catch (e) { console.warn("[plaque.pdf]", e); fail(res, 500, "Não foi possível gerar o PDF."); }
});

/* ---------- Central de ajuda (só logado; cada perfil vê a sua parte) ---------- */
app.get("/api/ajuda", auth, (req, res) => res.set("Cache-Control", "no-cache").json(ajudaPara(req.user.role, siteOf(req))));
app.use("/api/ajuda/img", auth, express.static(path.join(AJUDA_DIR, "img"), { index: false, setHeaders: r => r.setHeader("Cache-Control", "private, max-age=2592000, immutable") }));
app.get("/api/ajuda/manual", auth, (req, res) => {
  const f = path.join(AJUDA_DIR, `manual-${["cliente", "equipe", "admin"][nivelDe(req.user.role)]}.pdf`);
  if (!fs.existsSync(f)) return fail(res, 404, "Manual ainda não gerado.");
  res.set({ "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="manual-food.pdf"', "Cache-Control": "private, no-cache" });
  fs.createReadStream(f).pipe(res);
});

/* ---------- Painel (estático) ---------- */
const noStale = res => res.setHeader("Cache-Control", "no-cache");
// No endereço do marketplace o painel é só de marketplaces: a gestão dos restaurantes fica no food.
app.get(["/painel", "/painel/", "/painel/index", "/painel/index.html", "/painel/usuarios"], (req, res, next) => (siteOf(req) === "marketplace" ? res.redirect(302, "/painel/marketplaces") : next()));
app.use("/painel", express.static(path.resolve("public/painel"), { extensions: ["html"], index: "index.html", setHeaders: noStale }));
app.use("/assets", express.static(path.resolve("public/assets"), { setHeaders: noStale }));
app.get("/health", (req, res) => res.json({ ok: true }));
app.get("/robots.txt", (req, res) => res.type("text").send(`User-agent: *\nDisallow: /painel\nDisallow: /api\nDisallow: /a/\nDisallow: /*/wifi\nDisallow: /*/salao\n\nSitemap: https://${DOMAIN}/sitemap.xml\n`));
/** Sitemap: páginas públicas indexáveis dos restaurantes publicados (no domínio próprio verificado, só as dele). */
function sitemapXml(list, origin, own) {
  const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const urls = [];
  for (const r of list) {
    const s = settingsOf(r), base = own ? origin : `${origin}/${r.slug}`, lm = String(r.updated_at || "").slice(0, 10);
    const pages = [["", "1.0"], [s.modules.menu ? "/cardapio" : null, "0.9"], [s.modules.site && s.modules.hub ? "/links" : null, "0.5"],
      [s.modules.reservas ? "/reservas" : null, "0.6"], [s.modules.marmita ? "/marmita" : null, "0.6"]];
    for (const [p, pr] of pages) if (p !== null) urls.push(`<url><loc>${esc(base + p)}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ""}<priority>${pr}</priority></url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
app.get("/sitemap.xml", (req, res) => {
  const list = db.prepare("SELECT * FROM restaurants WHERE published = 1 AND NOT (custom_domain IS NOT NULL AND custom_domain != '' AND domain_ok = 1) ORDER BY id").all();
  res.type("application/xml").send(sitemapXml(list, `https://${DOMAIN}`, false));
});
app.get("/", (req, res) => res.redirect(302, MARKET_DOMAIN && hostOf(req) === MARKET_DOMAIN ? "/painel/marketplaces" : "/painel"));

/* ---------- Páginas públicas ---------- */
// Logo com fundo transparente: as páginas tiram o disco branco e usam sombra (logo clara não some no fundo)
const logoAlphaCache = new Map();
async function logoHasAlpha(file) {
  if (!file) return false;
  if (logoAlphaCache.has(file)) return logoAlphaCache.get(file);
  const v = await sharp(path.join(UPLOAD_DIR, file)).stats().then(st => !st.isOpaque).catch(() => false);
  logoAlphaCache.set(file, v);
  return v;
}

async function sendPublic(req, res, r, page, base) {
  const s = settingsOf(r);
  const ctx = { base, canonical: restUrl(r) };
  const go = to => res.redirect(302, to + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "")); // redireciona sem perder o UTM
  r = { ...r, origin: `${req.protocol}://${req.get("host")}`, logo_alpha: await logoHasAlpha(r.logo) };
  const cacheable = () => { if (r.published) res.set("Cache-Control", "public, max-age=60"); };
  if (page === "hub" && s.modules.site) {
    const featured = loadMenu(r.id, true).flatMap(c => c.items.filter(it => it.featured).map(it => ({ ...it, image: it.image || c.image })));
    cacheable(); return res.type("html").send(renderSite(r, s, featured, ctx));
  }
  if (page === "hub" || page === "links") {
    if (!s.modules.hub) return page === "links" ? go(base || "/") : go(`${base}/cardapio`);
    // Fileira de fotos do modelo Vitrine: fotos do espaço; sem elas, fotos dos pratos (destaques primeiro)
    let photos = (s.site.photos || []).slice(0, 3);
    if (s.hub.layout === "vitrine" && photos.length < 3)
      photos = [...photos, ...db.prepare("SELECT image FROM menu_items WHERE restaurant_id = ? AND active = 1 AND image IS NOT NULL ORDER BY featured DESC, sort LIMIT 3").all(r.id).map(x => `/u/${x.image}`)].slice(0, 3);
    cacheable(); return res.type("html").send(renderHub(r, s, ctx, photos));
  }
  if (page === "cardapio") {
    if (!s.modules.menu) return res.status(404).type("html").send(notFoundHtml());
    cacheable(); return res.type("html").send(renderMenu(r, s, loadMenu(r.id, true), ctx));
  }
  if (page === "wifi") {
    if (!s.modules.wifi) return go(base || "/");
    cacheable(); return res.type("html").send(renderWifi(r, s, ctx));
  }
  if (page === "reservas") {
    if (!s.modules.reservas) return go(base || "/");
    cacheable(); return res.type("html").send(renderReservas(r, s, ctx));
  }
  if (page === "marmita") {
    if (!s.modules.marmita) return go(base || "/");
    res.set("Cache-Control", "no-store"); // cardápio muda por dia e por horário
    return res.type("html").send(renderMarmita(r, s, ctx, marmitaState(s)));
  }
  if (page === "salao") { cacheable(); return res.type("html").send(renderSalao(r, s, ctx)); }
  if (page === "avaliar") {
    if (!s.modules.avaliacao) return go(base || "/");
    cacheable(); return res.type("html").send(renderAvaliar(r, s, ctx));
  }
  if (page === "privacidade") { cacheable(); return res.type("html").send(renderPrivacy(r, s, ctx)); }
  res.status(404).type("html").send(notFoundHtml());
}
// Pré-visualização no painel: mostra mesmo sem publicar (só para quem está logado).
const bySlug = db.prepare("SELECT * FROM restaurants WHERE slug = ?");
app.get(["/:slug", "/:slug/:page"], (req, res) => {
  const r = bySlug.get(req.params.slug);
  const page = req.params.page || "hub";
  if (!r || !["hub", "links", "cardapio", "wifi", "reservas", "marmita", "avaliar", "salao", "privacidade"].includes(page)) return res.status(404).type("html").send(notFoundHtml());
  if (!r.published) {
    const u = loadSession(req);
    if (!u || !canSee(u, r.id)) return res.status(404).type("html").send(notFoundHtml());
    res.set("Cache-Control", "no-store");
  }
  sendPublic(req, res, r, page, `/${r.slug}`);
});
app.use((req, res) => res.status(404).type("html").send(notFoundHtml()));

startMarketplaces();
app.listen(PORT, () => console.log(`Food rodando na porta ${PORT} (domínio ${DOMAIN})`));
