// Importação de cardápio de fontes externas.
// - CardápioWeb: API pública do cardápio (a mesma que o site deles usa), com fotos.
// - Texto colado (iFood, Anota AI, PDF…): convertido no navegador para o "formato simples" e enviado já estruturado.
import crypto from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { UPLOAD_DIR } from "./db.js";

const UA = "Mozilla/5.0 (compatible; FoodApp/1.0; +https://food.example.com)";
const CW_API = "https://integracao.cardapioweb.com/api/menu/company";

export class ImportError extends Error {}

/** Identifica a origem do link. */
export function detectSource(raw) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { throw new ImportError("Link inválido."); }
  const host = u.hostname.toLowerCase();
  if (/(^|\.)ifood\.com\.br$/.test(host)) return { kind: "ifood" };
  // Pigz: o cardápio só aparece no navegador e a API deles exige autorização
  if (/(^|\.)pigz\.(com\.br|app)$/.test(host)) return { kind: "pigz", slug: u.pathname.split("/").filter(Boolean)[0] || "" };
  // LiveMenu (Tagme): livemenu.app/menu/<id da casa>
  if (/(^|\.)livemenu\.app$/.test(host)) {
    const vid = (u.pathname.match(/\/menu\/([a-f0-9]{24})/i) || [])[1];
    if (!vid) throw new ImportError("Cole o link do cardápio do LiveMenu, por exemplo livemenu.app/menu/62225a…");
    return { kind: "livemenu", venue: vid };
  }
  if (host === "app.cardapioweb.com" || host === "cardapioweb.com" || host === "www.cardapioweb.com") {
    const slug = u.pathname.split("/").filter(Boolean)[0];
    if (!slug) throw new ImportError("Cole o link completo do cardápio, por exemplo app.cardapioweb.com/nome_da_loja.");
    return { kind: "cardapioweb", slug, hostname: "app.cardapioweb.com" };
  }
  // Domínio próprio de loja CardápioWeb (a API resolve pelo hostname)
  return { kind: "cardapioweb", slug: "", hostname: host, guess: true };
}

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) return { status: res.status, data: null };
  return { status: res.status, data: await res.json() };
}

const round2 = n => Math.round(Number(n) * 100) / 100;
function cwPrices(it) {
  const base = it.promotional_price_active && Number(it.promotional_price) > 0 ? Number(it.promotional_price) : Number(it.price) || 0;
  if (base > 0) return [{ label: "", price: round2(base) }];
  // Preço 0 com escolha obrigatória (tamanhos, sabores): cada opção vira um preço
  const group = (it.add_ons || []).find(g => g.status === "ACTIVE" && g.minimum_quantity >= 1 && (g.subitems || []).some(x => Number(x.price) > 0));
  if (group) return group.subitems.filter(x => x.status === "ACTIVE" && Number(x.price) > 0).slice(0, 8).map(x => ({ label: String(x.name).slice(0, 40), price: round2(x.price) }));
  return [];
}

/** Lê o cardápio de uma loja CardápioWeb. Devolve { store, categories:[{name, description, image_url, items:[...]}] }. */
export async function fetchCardapioWeb(src) {
  const q = new URLSearchParams({ company: src.slug, hostname: src.hostname });
  const prof = await getJson(`${CW_API}/profile?${q}`);
  if (!prof.data?.id) throw new ImportError(src.guess ? "Não reconheci esse link. Use o link do CardápioWeb (app.cardapioweb.com/…) ou cole o texto do cardápio." : "Loja não encontrada no CardápioWeb. Confira o link.");
  const p = prof.data;
  // Domínio próprio: só aceita se a loja do CardápioWeb tiver exatamente esse domínio cadastrado
  if (src.guess && String(p.custom_domain || "").toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "") !== src.hostname.replace(/^www\./, ""))
    throw new ImportError("Não reconheci esse link. Use o link do CardápioWeb (app.cardapioweb.com/…) ou cole o texto do cardápio.");
  const cats = await getJson(`${CW_API}/categories?only_available_for=delivery&origin=catalogo`, { "Company-ID": String(p.id), company: p.url_name });
  if (!Array.isArray(cats.data)) throw new ImportError(`O CardápioWeb não devolveu o cardápio (erro ${cats.status}). Tente de novo em instantes.`);
  return {
    store: { name: p.name, logo: p.logo || "", cover: p.image || "", description: p.description || "", instagram: p.instagram || "",
      whatsapp: p.order_whatsapp || "", address: [p.street && `${p.street}, ${p.address_number}`.trim(), p.neighborhood, p.city && `${p.city}/${p.state}`].filter(Boolean).join(" — "),
      url: `https://app.cardapioweb.com/${p.url_name}` },
    categories: cats.data.filter(c => c.status !== "INACTIVE" && (c.items || []).length).map(c => ({
      name: String(c.name).trim().slice(0, 80), description: c.description || "", image_url: c.image_url || "",
      items: (c.items || []).filter(it => it.status !== "DELETED").map(it => ({
        name: String(it.name).trim().slice(0, 120), description: (it.description || "").trim().slice(0, 600),
        prices: cwPrices(it), image_url: it.image_url || "", featured: !!it.highlighted, active: it.status === "ACTIVE",
      })),
    })),
  };
}

/** Baixa uma imagem e salva em webp. Devolve o nome do arquivo ou null. */
export async function downloadImage(url, size = 1200) {
  if (!/^https:\/\//.test(url || "")) return null;
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 15 * 1024 * 1024) return null;
    const name = `${crypto.randomBytes(8).toString("hex")}.webp`;
    await sharp(buf, { failOn: "none" }).rotate().resize(size, size, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(UPLOAD_DIR, name));
    return name;
  } catch { return null; }
}

/** Perfil público da loja no CardápioWeb (endereço, horários, WhatsApp, logo…), para preencher os dados com IA. */
export async function cardapioWebProfile(src) {
  const q = new URLSearchParams({ company: src.slug, hostname: src.hostname });
  const prof = await getJson(`${CW_API}/profile?${q}`);
  if (!prof.data?.id || src.guess) return null;
  return prof.data;
}
/** Texto legível + dados estruturados (JSON-LD, og:image) de uma página comum. */
export async function pageInfo(url) {
  const u = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36", "Accept-Language": "pt-BR" }, redirect: "follow", signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) return null;
  const html = (await r.text()).slice(0, 3_000_000);
  const meta = n => (html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']+)`, "i")) || [])[1] || "";
  const abs = v => { try { return v ? new URL(v, r.url).href : ""; } catch { return ""; } };
  const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1].trim()).join("\n").slice(0, 15000);
  const icon = (html.match(/<link[^>]+rel=["'](?:apple-touch-icon|icon)["'][^>]*href=["']([^"']+)/i) || [])[1];
  const text = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section)>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  // Links da página (texto → endereço): iFood, WhatsApp, grupo VIP, Maps… a IA só usa os que existem
  const seen = new Set();
  const links = [...html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => [abs(m[1].replace(/&amp;/g, "&")), m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)])
    .filter(([h]) => /^https?:|^tel:|^mailto:/.test(h) && !seen.has(h) && seen.add(h)).slice(0, 80).map(([h, t]) => `${t || "(sem texto)"} → ${h}`).join("\n");
  return { links, url: r.url, title: (html.match(/<title[^>]*>([^<]*)/i) || [])[1] || "", description: meta("og:description") || meta("description"),
    image: abs(meta("og:image")), icon: abs(icon), jsonld: ld, text: text.slice(0, 25000) };
}

/** Página de cardápio qualquer: texto, dados estruturados, JSON embutido e imagens (com o texto alternativo).
 *  Não tenta contornar proteção anti-robô: se o site bloquear, devolve { blocked: true }. */
export async function menuPage(url) {
  const u = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  let r;
  try { r = await fetch(u, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "pt-BR" }, redirect: "follow", signal: AbortSignal.timeout(25000) }); }
  catch { return { error: "Não consegui abrir esse link." }; }
  const html = (await r.text().catch(() => "")).slice(0, 4_000_000);
  if ([401, 403, 429, 503].includes(r.status) || /just a moment|um momento…|captcha|cf-challenge|attention required/i.test(html.slice(0, 20000))) return { blocked: true };
  if (!r.ok) return { error: `O site respondeu com erro ${r.status}.` };
  const abs = v => { try { return new URL(v.replace(/&amp;/g, "&"), r.url).href; } catch { return ""; } };
  const title = ((html.match(/<title[^>]*>([^<]*)/i) || [])[1] || "").trim();
  const jsonld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1].trim()).join("\n").slice(0, 30000);
  // JSON grande embutido (Next.js, Nuxt, estados iniciais): muitos cardápios trazem os itens aí
  const embedded = [...html.matchAll(/<script(?![^>]+src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1].trim())
    .filter(t => t.length > 2000 && /(pre[cç]o|price|valor)/i.test(t)).sort((a, b) => b.length - a.length).slice(0, 2).join("\n").slice(0, 80000);
  const images = [];
  const seen = new Set();
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = (tag.match(/\s(?:data-src|src)=["']([^"']+)["']/i) || [])[1];
    const alt = ((tag.match(/\salt=["']([^"']*)["']/i) || [])[1] || "").trim();
    const href = src && !src.startsWith("data:") ? abs(src) : "";
    if (href && /^https:/.test(href) && !seen.has(href)) { seen.add(href); images.push({ alt: alt.slice(0, 80), url: href }); }
  }
  const text = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<img\b[^>]*alt=["']([^"']+)["'][^>]*>/gi, " [foto: $1] ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section|article)>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { url: r.url, title, text: text.slice(0, 50000), jsonld, embedded, images: images.slice(0, 300) };
}


/* ---------- LiveMenu (Tagme) ----------
   A página do LiveMenu busca o cardápio nesta API pública (sem login), em centavos; fotos em tagmepub.azureedge.net. */
const TAGME = "https://customers.tagme.com.br/dine-in";
const TAGME_IMG = "https://tagmepub.azureedge.net/pubimg/";
const LM_TAGS = { vegetarian: "vegetariano", vegan: "vegano", gluten: "sem-gluten", lactose_free: "sem-lactose", lightly_spicy: "picante", spicy: "picante" };
const ptName = d => (d && typeof d === "object" ? d.pt || d.en || Object.values(d).find(Boolean) || "" : d || "").toString().replace(/\s+/g, " ").trim().replace(/\.$/, "");
const cents = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) / 100 : null);
function lmPrices(it) {
  const cur = o => (o.promoPriceEnabled && cents(o.promoPrice)) || cents(o.price);
  const opts = (it.options || []).filter(o => o && !o.disabled && cur(o));
  if (opts.length) {
    const out = [], seen = new Set();
    for (const o of opts) { const label = String(o.volume || "").trim().slice(0, 40), price = cur(o); const k = label + "|" + price; if (!seen.has(k)) { seen.add(k); out.push({ label, price }); } }
    return out.length === 1 && !out[0].label ? [{ label: "", price: out[0].price }] : out.slice(0, 8);
  }
  const p = cur(it);
  return p ? [{ label: "", price: p }] : [];
}
export async function fetchLiveMenu(src) {
  const venue = await getJson(`${TAGME}/Venue/${src.venue}`);
  const menu = await getJson(`${TAGME}/menu/${src.venue}/Dine-in?ignoreDisabled=1`);
  if (!Array.isArray(menu.data)) throw new ImportError(`O LiveMenu não devolveu o cardápio (erro ${menu.status}). Confira o link.`);
  const categories = [];
  for (const root of menu.data) {
    if (!root || root.disabled) continue;
    const rootName = ptName(root.name) || "Cardápio";
    const subs = (root.menus || []).filter(c => c && typeof c === "object" && !c.disabled);
    const withItems = subs.filter(c => (c.menuItems || []).some(i => i && typeof i === "object"));
    const items = [];
    for (const c of withItems) {
      const sub = withItems.length > 1 ? ptName(c.name) : "";
      for (const it of c.menuItems || []) {
        if (!it || typeof it !== "object" || it.disabled) continue;
        items.push({ name: ptName(it.name).slice(0, 120), description: ptName(it.descript).slice(0, 600), subgroup: sub.slice(0, 60), prices: lmPrices(it),
          tags: [...new Set((it.highLightFeatures || []).map(f => LM_TAGS[f?.slug]).filter(Boolean))],
          image_url: it.avatarUrl ? TAGME_IMG + String(it.avatarUrl).replace(/^\/+/, "") : "", featured: !!it.featured, active: true });
      }
    }
    if (items.length) categories.push({ name: rootName.slice(0, 80), description: ptName(root.descript).slice(0, 300), image_url: "", items });
  }
  const v = venue.data || {};
  return { store: { name: ptName(v.name) || "LiveMenu", url: `https://livemenu.app/menu/${src.venue}` }, categories };
}
