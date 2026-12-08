import fs from "node:fs";
import path from "node:path";
import * as C from "./ajuda-conteudo.js";
import { LINK_TYPES, THEME_PRESETS, FONTS, MENU_TAGS, SECTION_TYPES, FB_QUESTIONS, RES_VARS, iconSvg } from "./settings.js";
import { PLAQUE_SIZES } from "./plaque.js";
import { CHANNELS } from "./public/assets/canais.js";

export const AJUDA_DIR = path.resolve("ajuda");
const NIVEL = { cliente: 0, equipe: 1, admin: 2 };
export const nivelDe = role => NIVEL[role] ?? 0;

let cache = { mtime: 0, data: null };
function gerado() {
  try {
    const f = path.join(AJUDA_DIR, "ajuda.json"), mtime = fs.statSync(f).mtimeMs;
    if (mtime !== cache.mtime) cache = { mtime, data: JSON.parse(fs.readFileSync(f, "utf8")) };
  } catch { /* ajuda ainda não gerada: mostra só os textos */ }
  return cache.data || { telas: {}, passos: {}, atlas: {}, novidades: [] };
}

// marketplace.example.com mostra só o que é dele; no food, quem é do restaurante não vê os marketplaces
const GERAIS = new Set(["entrar", "trocar-senha", "ajuda-tela"]);
/** Tudo o que a Central de Ajuda mostra para o perfil de quem está logado. */
export function ajudaPara(role, site = "food") {
  const n = nivelDe(role), g = gerado();
  const ve = x => x.min <= n && (site === "marketplace" ? x.cat === "marketplaces" || GERAIS.has(x.id) : n > 0 || x.cat !== "marketplaces");
  const artigos = C.ARTIGOS.filter(ve).map(a => ({ ...a, steps: a.steps.map((s, i) => ({ t: s.t, d: s.d, m: s.m, onde: C.ONDE[s.tela] || null, img: g.passos[`${a.id}-${i}`] || null })) }));
  const ids = new Set(artigos.map(a => a.id));
  for (const a of artigos) a.rel = (a.rel || []).filter(r => ids.has(r));
  const atlas = C.ATLAS.filter(s => ve({ ...s, cat: s.id.startsWith("mk-") ? "marketplaces" : s.id === "login" && site === "marketplace" ? "marketplaces" : "x" })).map(s => {
    const r = g.atlas[s.id];
    return { id: s.id, t: s.t, d: s.d, onde: C.ONDE[s.tela] || null, img: r ? { src: r.src, w: r.w, h: r.h, cel: r.cel } : null, pts: (r?.pts || []).map(p => ({ ...p, a: ids.has(p.a) ? p.a : null })), auto: r?.auto || [] };
  });
  const telas = new Set(atlas.map(s => s.id));
  return {
    nivel: n, site, gerado: g.gerado || null, manual: !!n || fs.existsSync(path.join(AJUDA_DIR, "manual-cliente.pdf")),
    cats: C.CATS.map(([id, t, ic, d]) => ({ id, t, d, ic: iconSvg(ic, 22) })).filter(c => artigos.some(a => a.cat === c.id)),
    artigos, atlas,
    fluxo: C.FLUXO.filter(f => f[1] <= n).map(([t, , l]) => ({ t, telas: l.filter(x => telas.has(x)) })).filter(f => f.telas.length),
    faq: C.FAQ.filter(f => f[0] <= n && (f[3] == null || ids.has(f[3]))).map(([, q, r, a]) => ({ q, r, a: ids.has(a) ? a : null })),
    palavras: C.PALAVRAS, atalhos: C.ATALHOS,
    novidades: [...(g.novidades || []), ...C.NOVIDADES].filter(x => x[2] <= n).sort((a, b) => b[0].localeCompare(a[0])).map(([d, t]) => ({ d, t })),
    // direto do sistema: tipo de link, seção, etiqueta, estilo ou fonte novos aparecem aqui sozinhos
    dicionario: n && site === "food" ? {
      tipos: LINK_TYPES.map(t => ({ t: t.label, ic: iconSvg(t.icon, 20), d: C.TIPOS[t.type] || t.hint || "Link do destino.", pedido: t.group === "pedido" })),
      secoes: SECTION_TYPES.map(t => ({ t: t.label, d: t.hint })),
      estilos: Object.values(THEME_PRESETS).map(p => ({ t: p.label, cores: [p.header_bg, p.primary, p.accent, p.bg], f: `${p.heading_font} + ${p.body_font}` })),
      etiquetas: MENU_TAGS.map(t => t.label), perguntas: FB_QUESTIONS.map(q => q.label),
      vars: RES_VARS.map(v => [`{${v}}`, C.VARS[v] || ""]),
      canais: CHANNELS.map(c => [c[1], c[2], c[3], c[4] || "nome da página"]),
      tamanhos: Object.values(PLAQUE_SIZES).map(z => z.label), medidas: C.MEDIDAS, paginas: C.PAGINAS, gtm: C.GTM, fontes: FONTS,
    } : null,
  };
}
