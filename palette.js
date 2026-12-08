// Cores a partir da logo, sem IA (k-means simples) — mesmo método do LinkBio. Usado quando a IA não está configurada.
import sharp from "sharp";

const hex = ([r, g, b]) => "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export function luminance(h) {
  const [r, g, b] = rgb(h).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a, b) => { const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
export const readableOn = h => (contrast(h, "#ffffff") >= contrast(h, "#111111") ? "#ffffff" : "#111111");
const sat = h => { const [r, g, b] = rgb(h).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

/** Cores dominantes (ignora transparência), as mais usadas primeiro. */
export async function extractPalette(buffer, k = 6) {
  const { data, info } = await sharp(buffer).resize(64, 64, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = [];
  for (let i = 0; i < data.length; i += info.channels) if (data[i + 3] > 160) px.push([data[i], data[i + 1], data[i + 2]]);
  if (!px.length) return [];
  let centers = Array.from({ length: Math.min(k, px.length) }, (_, i) => px[Math.floor((i * px.length) / k)]);
  let groups = [];
  for (let it = 0; it < 12; it++) {
    groups = centers.map(() => []);
    for (const p of px) { let best = 0, bd = Infinity; centers.forEach((c, i) => { const d = dist(p, c); if (d < bd) { bd = d; best = i; } }); groups[best].push(p); }
    centers = groups.map((g, i) => (g.length ? [0, 1, 2].map(ch => g.reduce((s, p) => s + p[ch], 0) / g.length) : centers[i]));
  }
  const out = centers.map((c, i) => ({ hex: hex(c), share: groups[i].length / px.length, rgb: c })).filter(c => c.share > 0.02).sort((a, b) => b.share - a.share);
  const merged = [];
  for (const c of out) if (!merged.some(m => dist(m.rgb, c.rgb) < 900)) merged.push(c);
  return merged.map(({ hex, share }) => ({ hex, share }));
}

/** Tema completo a partir da paleta: cor mais forte = botões; segunda = apoio; topo escuro derivado; fundo claro levemente tingido. */
export function themeFromPalette(colors) {
  // botões em fundo claro: prefere cor forte e com contraste com o branco (verde/azul/vermelho em vez de amarelo claro)
  const score = c => c.share * (0.5 + sat(c.hex)) * (contrast(c.hex, "#ffffff") >= 3 ? 3 : 1);
  const vivid = colors.filter(c => sat(c.hex) > 0.25 && luminance(c.hex) > 0.02 && luminance(c.hex) < 0.85).sort((a, b) => score(b) - score(a));
  const primary = vivid[0]?.hex || colors.find(c => luminance(c.hex) < 0.5)?.hex || "#2f6f4f";
  const accent = vivid.find(c => dist(rgb(c.hex), rgb(primary)) > 6000)?.hex || mix(primary, "#f2b705", 0.6);
  let header = luminance(primary) > 0.12 ? mix(primary, "#000000", 0.45) : primary;
  if (contrast(header, "#ffffff") < 7) header = mix(header, "#000000", 0.35);
  const bg = mix("#ffffff", primary, 0.05), text = mix("#111111", primary, 0.12);
  return { bg, surface: "#ffffff", text: contrast(bg, text) >= 7 ? text : "#111111", primary, primary_text: readableOn(primary), accent, header_bg: header, header_text: readableOn(header) === "#ffffff" ? mix("#ffffff", primary, 0.06) : "#111111" };
}
