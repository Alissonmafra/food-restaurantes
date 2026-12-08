// Importa um restaurante completo de um JSON normalizado. Uso: node scripts/import.js arquivo.json
// Formato: { restaurant: {name, slug, settings, logo_url, cover_url, published},
//            categories: [{name, description, image_url, items: [{name, description, subgroup, prices:[{label,price}], tags, image_url, active}]}],
//            contacts: [{name, phone (só dígitos, com 55), marketing, source, version, user_agent, created_at}] }
// As fotos são baixadas das URLs e convertidas para webp. Não sobrescreve: falha se o slug já existir.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { db, UPLOAD_DIR } from "../db.js";
import { cleanSettings, defaultSettings, cleanPrices, cleanTags } from "../settings.js";

const file = process.argv[2];
if (!file) { console.error("Uso: node scripts/import.js arquivo.json"); process.exit(1); }
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const R = data.restaurant;
if (db.prepare("SELECT 1 FROM restaurants WHERE slug = ?").get(R.slug)) { console.error(`Já existe um restaurante com o endereço /${R.slug}.`); process.exit(1); }

async function image(url, opts = {}) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const name = `${crypto.randomBytes(8).toString("hex")}.webp`;
    let img = sharp(buf, { failOn: "none" }).rotate();
    img = opts.square ? img.resize(opts.size, opts.size, { fit: "cover" }) : img.resize(opts.size || 1200, opts.size || 1200, { fit: "inside", withoutEnlargement: true });
    await img.webp({ quality: 82 }).toFile(path.join(UPLOAD_DIR, name));
    return name;
  } catch (e) { console.warn(`  foto falhou (${e.message}): ${url.slice(0, 90)}`); return null; }
}

// Fotos do site: hero_image_url, cards[].image_url e image_urls[] viram arquivos locais
const site = R.settings?.site;
if (site) {
  if (site.hero_image_url) site.hero_image = await image(site.hero_image_url, { size: 1800 }).then(n => n ? `/u/${n}` : "");
  for (const sec of site.sections || []) {
    for (const c of sec.cards || []) if (c.image_url) c.image = await image(c.image_url).then(n => n ? `/u/${n}` : "");
    if (sec.image_urls) sec.images = (await Promise.all(sec.image_urls.map(u => image(u)))).filter(Boolean).map(n => `/u/${n}`);
  }
}
const settings = cleanSettings({ ...defaultSettings(R.name), ...R.settings }, R.name);
const logo = await image(R.logo_url, { size: 400, square: true });
const cover = await image(R.cover_url, { size: 1800 });
const rid = Number(db.prepare("INSERT INTO restaurants (slug,name,published,logo,cover,settings) VALUES (?,?,?,?,?,?)")
  .run(R.slug, R.name, R.published ? 1 : 0, logo, cover, JSON.stringify(settings)).lastInsertRowid);
console.log(`Restaurante ${R.name} criado (id ${rid}).`);

let nItems = 0, nPhotos = 0;
const insCat = db.prepare("INSERT INTO menu_categories (restaurant_id,name,description,image,sort) VALUES (?,?,?,?,?)");
const insItem = db.prepare(`INSERT INTO menu_items (restaurant_id,category_id,name,description,subgroup,prices,tags,image,active,sort) VALUES (?,?,?,?,?,?,?,?,?,?)`);
for (const [ci, c] of (data.categories || []).entries()) {
  const cid = Number(insCat.run(rid, String(c.name).slice(0, 80), c.description || null, await image(c.image_url), ci).lastInsertRowid);
  // fotos em paralelo, 6 por vez
  const items = c.items || [];
  const imgs = [];
  for (let i = 0; i < items.length; i += 6) imgs.push(...await Promise.all(items.slice(i, i + 6).map(it => image(it.image_url))));
  items.forEach((it, ii) => {
    insItem.run(rid, cid, String(it.name).slice(0, 120), it.description || null, it.subgroup || null,
      JSON.stringify(cleanPrices(it.prices)), JSON.stringify(cleanTags(it.tags)), imgs[ii], it.active === false ? 0 : 1, ii);
    nItems++; if (imgs[ii]) nPhotos++;
  });
  console.log(`  ${c.name}: ${items.length} itens`);
}

let nContacts = 0;
const upsert = db.prepare(`INSERT INTO contacts (restaurant_id, phone, name, marketing, marketing_at, sources, first_seen, last_seen)
  VALUES (?, ?, ?, ?, CASE WHEN ? THEN ? END, json_array(?), ?, ?)
  ON CONFLICT (restaurant_id, phone) DO UPDATE SET name = excluded.name, last_seen = excluded.last_seen, visits = contacts.visits + 1,
    marketing = MAX(contacts.marketing, excluded.marketing), marketing_at = COALESCE(contacts.marketing_at, excluded.marketing_at)
  RETURNING id`);
const insConsent = db.prepare(`INSERT INTO consents (restaurant_id, contact_id, source, name, phone, terms, marketing, version, user_agent, created_at) VALUES (?,?,?,?,?,1,?,?,?,?)`);
for (const c of data.contacts || []) {
  const phone = String(c.phone).replace(/\D/g, "");
  if (!/^55\d{10,11}$/.test(phone)) { console.warn(`  telefone ignorado: ${phone.slice(0, 4)}…`); continue; }
  const ts = new Date(c.created_at).toISOString().replace("T", " ").slice(0, 19);
  const id = upsert.get(rid, phone, c.name, c.marketing ? 1 : 0, c.marketing ? 1 : 0, ts, c.source || "wifi", ts, ts).id;
  insConsent.run(rid, id, c.source || "wifi", c.name, phone, c.marketing ? 1 : 0, c.version || "importado", c.user_agent || null, ts);
  nContacts++;
}
const uniq = db.prepare("SELECT COUNT(*) AS n FROM contacts WHERE restaurant_id = ?").get(rid).n;
console.log(`Pronto: ${nItems} itens (${nPhotos} com foto), ${nContacts} cadastros importados → ${uniq} clientes únicos.`);
