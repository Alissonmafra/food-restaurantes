// Documentação automática: sobe o Food com restaurantes fictícios, fotografa as telas, mede onde está cada botão citado em
// ajuda-conteudo.js e gera em ajuda/ as imagens, o Atlas, as novidades e os manuais em PDF.
//   npm run ajuda            gera tudo e acusa o que sumiu
//   npm run ajuda:conferir   só confere se a ajuda está em dia com o sistema (o deploy usa)
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);
const OUT = path.join(ROOT, "ajuda"), IMG = path.join(OUT, "img"), INDEX = path.join(OUT, "ajuda.json");
const PORT = 3293, BASE = `http://localhost:${PORT}`, MKT = `http://127.0.0.1:${PORT}`, VP = { width: 1440, height: 940 }, DPR = 1.5;
const anterior = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, "utf8")) : null;

// versão = tudo o que muda uma tela ou um texto da ajuda
const lista = d => fs.readdirSync(d).filter(f => !f.startsWith(".")).sort().map(f => `${d}/${f}`);
const versao = () => { const h = crypto.createHash("sha1"); for (const f of [...lista("public/painel"), ...lista("public/assets"), ...lista("scripts/ajuda"), "render.js", "site.js", "settings.js", "plaque.js", "ajuda-conteudo.js"]) h.update(f).update(fs.readFileSync(f)); return h.digest("hex").slice(0, 12); };
if (process.argv.includes("--conferir")) {
  const falta = !anterior ? ["ajuda ainda não gerada"] : [...(anterior.versao !== versao() ? ["o sistema mudou depois das últimas imagens"] : []), ...anterior.problemas];
  console.log(falta.length ? `✘ Ajuda desatualizada:\n - ${falta.join("\n - ")}` : `✔ Ajuda em dia (${anterior.gerado.slice(0, 10)})`);
  process.exit(falta.length ? 1 : 0);
}

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "food-ajuda-"));
process.env.DATA_DIR = DATA;
const { semear, GENTE, SENHA } = await import("./demo.mjs");
const { TELAS, simular } = await import("./telas.mjs");
const C = await import("../../ajuda-conteudo.js");
const { LINK_TYPES, FONTS, MENU_TAGS, SECTION_TYPES, THEME_PRESETS, FB_QUESTIONS } = await import("../../settings.js");
const { CHANNELS } = await import("../../public/assets/canais.js");
const problemas = [], avisos = [];
const { rid } = await semear();

// servidor de demonstração, sem nenhuma chave real (a IA é simulada no navegador)
const limpo = Object.fromEntries(["PATH", "HOME", "TMPDIR", "LANG"].map(k => [k, process.env[k]]));
const srv = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...limpo, PORT: String(PORT), DATA_DIR: DATA, DOMAIN: "food.example.com", MARKET_DOMAIN: "127.0.0.1", SERVER_IP: "203.0.113.10", OPENAI_API_KEY: "demonstracao", OPENAI_MODEL: "gpt-5.5", SESSION_SECRET: "demonstracao" }, stdio: ["ignore", "pipe", "pipe"] });
let log = ""; srv.stdout.on("data", x => (log += x)); srv.stderr.on("data", x => (log += x));
process.on("exit", () => { try { srv.kill(); } catch { /* já saiu */ } fs.rmSync(DATA, { recursive: true, force: true }); });
process.on("SIGINT", () => process.exit(1));
const esperar = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; ; i++) { try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* subindo */ } if (i > 40) { console.error(log); process.exit(1); } await esperar(250); }

const browser = await chromium.launch({ args: ["--lang=pt-BR"] });
const extras = [];
async function novo(quem, opts = {}) {
  const c = await browser.newContext({ viewport: VP, deviceScaleFactor: opts.isMobile ? 2 : DPR, locale: "pt-BR", timezoneId: "America/Sao_Paulo", ...Object.fromEntries(Object.entries(opts).filter(([k]) => k !== "mkt")) });
  await c.route(/googletagmanager\.com/, r => r.abort());
  const p = await c.newPage();
  p.setDefaultTimeout(15000);
  p.on("dialog", d => d.accept());
  await simular(p);
  if (quem) { const r = await c.request.post(`${opts.mkt ? MKT : BASE}/api/auth/login`, { data: { email: GENTE[quem][1], password: SENHA }, headers: { "X-Requested-With": "food" } }); if (!r.ok()) throw new Error(`login ${quem}: ${r.status()}`); }
  else extras.push(p);
  return p;
}
const ctx = { BASE, MKT, rid, novo, admin: await novo("admin"), cliente: await novo("cliente"), mkt: await novo("admin", { mkt: true }) };

fs.mkdirSync(IMG, { recursive: true });
const R = { telas: {}, passos: {}, atlas: {} };
const lab = await (await browser.newContext()).newPage();
async function webp(buf, clip, nome, q = 0.82) {
  const o = await lab.evaluate(async ([b64, c, q]) => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const k = c || { x: 0, y: 0, w: im.width, h: im.height }; const cv = document.createElement("canvas"); cv.width = Math.round(k.w); cv.height = Math.round(k.h); cv.getContext("2d").drawImage(im, k.x, k.y, k.w, k.h, 0, 0, cv.width, cv.height); return { d: cv.toDataURL("image/webp", q).split(",")[1], w: cv.width, h: cv.height }; }, [buf.toString("base64"), clip, q]);
  const bin = Buffer.from(o.d, "base64"), f = `${nome}-${crypto.createHash("sha1").update(bin).digest("hex").slice(0, 8)}.webp`;
  fs.writeFileSync(path.join(IMG, f), bin);
  return { src: "img/" + f, w: o.w, h: o.h };
}
async function caixa(p, sel, area) {
  const l = p.locator(sel), n = Math.min(await l.count(), 12);
  for (let i = 0; i < n; i++) {
    const b = await l.nth(i).boundingBox().catch(() => null);
    if (!b || b.width < 2 || b.height < 2) continue;
    const x = Math.max(0, b.x), y = Math.max(0, b.y), x2 = Math.min(area.width, b.x + b.width), y2 = Math.min(area.height, b.y + b.height);
    if (x2 - x > 3 && y2 - y > 3) return { x, y, w: x2 - x, h: y2 - y };
  }
  return null;
}
const pct = (b, r) => ({ x: +((b.x - r.x) / r.w * 100).toFixed(2), y: +((b.y - r.y) / r.h * 100).toFixed(2), w: +(b.w / r.w * 100).toFixed(2), h: +(b.h / r.h * 100).toFixed(2) });
const folga = (b, r, f = 6) => { const x = Math.max(r.x, b.x - f), y = Math.max(r.y, b.y - f); return { x, y, w: Math.min(r.x + r.w, b.x + b.w + f) - x, h: Math.min(r.y + r.h, b.y + b.h + f) - y }; };
function recorte(bs, vp, janela, coluna) {
  if (janela) bs = [...bs, janela];
  // marcação dentro do formulário do editor: mostra a coluna inteira, sem cortar textos no meio
  else if (coluna && bs.every(b => b.x >= coluna.x - 4 && b.x + b.w <= coluna.x + coluna.w + 4)) bs = [...bs, { x: coluna.x, y: bs[0].y, w: coluna.w, h: 1 }];
  const pad = 44, x1 = Math.min(...bs.map(b => b.x)) - pad, y1 = Math.min(...bs.map(b => b.y)) - pad, x2 = Math.max(...bs.map(b => b.x + b.w)) + pad, y2 = Math.max(...bs.map(b => b.y + b.h)) + pad;
  const w = Math.min(vp.width, Math.max(x2 - x1, 780)); let h = Math.min(vp.height, Math.max(y2 - y1, 330));
  if (w / h > 2.5) h = Math.min(vp.height, w / 2.5);
  return { x: Math.max(0, Math.min((x1 + x2) / 2 - w / 2, vp.width - w)), y: Math.max(0, Math.min((y1 + y2) / 2 - h / 2, vp.height - h)), w, h };
}
const limpa = p => p.evaluate(() => { document.querySelector(".toasts")?.remove(); getSelection()?.removeAllRanges(); document.activeElement?.blur?.(); });
// centraliza na tela tudo o que o passo marca
const rolar = (p, sels) => p.evaluate(ss => {
  const es = ss.map(s => [...document.querySelectorAll(s)].find(e => e.getClientRects().length)).filter(Boolean);
  if (!es.length) return;
  if (document.querySelector("dialog[open]")) return es.forEach(e => e.scrollIntoView({ block: "nearest" }));
  const r = es.map(e => e.getBoundingClientRect()), t = Math.min(...r.map(x => x.top)), b = Math.max(...r.map(x => x.bottom)), alt = b - t;
  scrollTo({ top: scrollY + (alt > innerHeight - 160 ? t - 100 : (t + b) / 2 - innerHeight / 2), behavior: "instant" });
}, sels);

const usadas = [...new Set([...C.ARTIGOS.flatMap(a => a.steps.map(s => s.tela)), ...C.ATLAS.map(a => a.tela)])];
for (const t of usadas) {
  if (!TELAS[t]) { problemas.push(`tela "${t}" citada, mas não existe em telas.mjs`); continue; }
  try {
    const { p, fixa, cel, vh } = await TELAS[t](ctx);
    const vp = p.viewportSize(), k = cel ? 2 : DPR, cheio = { x: 0, y: 0, w: vp.width, h: vp.height };
    await p.evaluate(() => document.fonts.ready);
    const semAviso = t === "gerado" ? () => {} : limpa;
    for (const a of C.ARTIGOS) for (const [i, s] of a.steps.entries()) if (s.tela === t) {
      await semAviso(p);
      if (!fixa) { if (s.full && s.m.length < 2) await p.evaluate(() => scrollTo(0, 0)); else await rolar(p, s.full ? s.m.slice(0, 1) : s.m); }
      await p.waitForTimeout(350);
      const buf = await p.screenshot(), bs = [];
      for (const m of s.m) { const b = await caixa(p, m, vp); if (b) bs.push(b); else problemas.push(`${t}: guia "${a.t}", passo ${i + 1}: não achei ${m}`); }
      const rc = s.full || !bs.length || cel ? cheio : recorte(bs, vp, await caixa(p, "dialog[open]", vp), await caixa(p, ".split > .cols, .acr > .stack", vp));
      const img = await webp(buf, rc === cheio ? null : { x: rc.x * k, y: rc.y * k, w: rc.w * k, h: rc.h * k }, `${a.id}-${i + 1}`);
      const toda = bs.length === 1 && bs[0].w * bs[0].h > rc.w * rc.h * 0.6;
      R.passos[`${a.id}-${i}`] = { ...img, ...(cel ? { cel: true } : {}), marks: toda ? [] : bs.map(b => pct(folga(b, rc), rc)) };
    }
    for (const s of C.ATLAS) if (s.tela === t) {
      const janela = await p.locator("dialog[open]").count();
      await p.evaluate(() => scrollTo(0, 0)); await semAviso(p); await p.waitForTimeout(300);
      const alt = janela ? vp.height : await p.evaluate(() => document.documentElement.scrollHeight);
      // página inteira: a janela cresce até caber tudo, para medir e fotografar no mesmo estado
      if (!janela && !vh && alt > vp.height) { await p.setViewportSize({ width: vp.width, height: alt }); await p.waitForTimeout(cel ? 2500 : 900); }
      // vh: a tela usa a altura do aparelho (site), então não pode crescer; alt: corta listas muito compridas
      const area = { width: vp.width, height: Math.min(vh ? alt : p.viewportSize().height, s.alt || 1e5) }, buf = await p.screenshot(vh ? { fullPage: true } : { clip: { x: 0, y: 0, ...area } }), ret = { x: 0, y: 0, w: area.width, h: area.height };
      const pts = [];
      for (const q of s.pts) { const b = await caixa(p, q.sel, area); if (b) pts.push({ ...pct(b, ret), t: q.t, d: q.d, a: q.a }); else problemas.push(`${t}: atlas "${s.t}": não achei ${q.t} (${q.sel})`); }
      // controles que existem na tela e ninguém explicou entram sozinhos, pelo próprio nome
      const auto = cel ? [] : await p.evaluate(([sels, maxH]) => {
        const doc = sels.flatMap(x => [...document.querySelectorAll(x)]), vistos = new Set(), out = [];
        const raiz = document.querySelector("dialog[open]") || document.querySelector("main") || document.body;
        for (const el of raiz.querySelectorAll("button,a.btn,input:not([type=hidden]):not([type=file]),select,textarea")) {
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4 || r.bottom > maxH || doc.some(d => d === el || d.contains(el) || el.contains(d))) continue;
          if (el.closest(".lb-card,#rows tr,.aj-painel,.b-item,.item-row,.cat-row,.res-row,.fb-row,#ct-rows tr,.lk,.lk-quick,.sched-row,.link-line,.qr-card,.sec-pick,.presets,.price-row,.card-ed,.hl-ed,.hours-row,#mm-menus,#mm-sizes,#mm-extras,.prev,.mk-table,.ov-table,.mk-acc,.mk-rv,.seg,.color-row,.gal-ed,#ct-seg,.tag-pick,.choice-grid,#al-list,.style-pick")) continue; // itens repetidos de lista
          const nome = (el.title || el.getAttribute("aria-label") || el.closest("label")?.childNodes[0]?.textContent || el.placeholder || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
          if (!nome || vistos.has(nome)) continue;
          vistos.add(nome); out.push({ t: nome, x: r.x, y: r.y, w: r.width, h: r.height });
        }
        return out;
      }, [[...C.COMUNS, ...C.ATLAS.filter(o => (C.ONDE[o.tela] || [o.tela])[0] === (C.ONDE[t] || [t])[0]).flatMap(o => o.pts.map(q => q.sel))], area.height]);
      for (const a of auto) avisos.push(`${s.t}: ${a.t}`);
      R.atlas[s.id] = { ...(await webp(buf, null, `atlas-${s.id}`, 0.8)), ...(cel ? { cel: true } : {}), pts, auto: auto.map(a => ({ ...pct(a, ret), t: a.t, d: "" })) };
      await p.setViewportSize(vp);
    }
    console.log("✔", t);
  } catch (e) { problemas.push(`${t}: não consegui fotografar (${String(e.message).split("\n")[0].slice(0, 140)})`); console.log("✘", t, String(e.message).slice(0, 300)); }
  for (const p of extras.splice(0)) await p.context().close().catch(() => {});
}

// o que existe no sistema e ainda não tem texto
for (const t of LINK_TYPES) if (!C.TIPOS[t.type] && !t.hint) avisos.push(`tipo de link sem explicação: ${t.label}`);
for (const f of lista("public/painel").map(f => path.basename(f, ".html"))) if (f !== "ajuda" && !Object.values(C.ONDE).some(o => o[0] === (f === "index" ? "lista" : f))) problemas.push(`tela nova sem guia: ${f}.html`);
for (const [, t] of fs.readFileSync("public/assets/restaurante.js", "utf8").split("const TABS = [")[1].split("].filter")[0].matchAll(/id: "(\w+)"/g)) if (!Object.values(C.ONDE).some(o => o[0] === "restaurante" && o[1] === t)) problemas.push(`aba nova sem guia: ${t}`);

// novidades automáticas: compara com a geração anterior
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const inventario = { "Novo tipo de link": LINK_TYPES.map(t => t.label), "Nova seção do site": SECTION_TYPES.map(t => t.label), "Novo estilo pronto": Object.values(THEME_PRESETS).map(t => t.label), "Nova etiqueta do cardápio": MENU_TAGS.map(t => t.label), "Nova pergunta da avaliação": FB_QUESTIONS.map(t => t.label), "Novo canal de divulgação": CHANNELS.map(c => c[1]), "Nova fonte": FONTS };
const novidades = anterior?.novidades || [];
if (anterior?.inventario) for (const [k, l] of Object.entries(inventario)) for (const x of l) if (!(anterior.inventario[k] || []).includes(x)) novidades.unshift([hoje, `${k}: ${x}.`, 1]);

Object.assign(R, { gerado: new Date().toISOString(), versao: versao(), inventario, novidades, problemas, avisos });
fs.writeFileSync(INDEX, JSON.stringify(R));
const vivas = new Set([...Object.values(R.passos), ...Object.values(R.atlas)].map(x => path.basename(x.src)));
for (const f of fs.readdirSync(IMG)) if (!vivas.has(f)) fs.unlinkSync(path.join(IMG, f));

// manuais em PDF (JPEG menor: webp dentro de PDF fica enorme)
if (!process.env.SEM_PDF) {
  const { manual } = await import("./manual.mjs");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "manual-")), J = structuredClone(R), feitos = new Map();
  for (const x of [...Object.values(J.passos), ...Object.values(J.atlas)]) {
    if (!feitos.has(x.src)) {
      const b = await lab.evaluate(async b => { const im = new Image(); im.src = "data:image/webp;base64," + b; await im.decode(); const k = Math.min(1, 1150 / im.width); const c = document.createElement("canvas"); c.width = im.width * k; c.height = im.height * k; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.74).split(",")[1]; }, fs.readFileSync(path.join(OUT, x.src)).toString("base64"));
      const f = path.join(tmp, path.basename(x.src, ".webp") + ".jpg"); fs.writeFileSync(f, Buffer.from(b, "base64")); feitos.set(x.src, "file://" + f);
    }
    x.src = feitos.get(x.src);
  }
  for (const [n, nome] of [[0, "cliente"], [1, "equipe"], [2, "admin"]]) {
    const f = path.join(tmp, "m.html"), p = await (await browser.newContext()).newPage();
    fs.writeFileSync(f, manual(C, J, n, { LINK_TYPES }));
    await p.goto("file://" + f);
    await p.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
    await p.pdf({ path: path.join(OUT, `manual-${nome}.pdf`), format: "A4", printBackground: true, margin: { top: "16mm", bottom: "16mm", left: "15mm", right: "15mm" }, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="width:100%;font:8px Arial;color:#777;padding:0 15mm;display:flex;justify-content:space-between"><span>Manual do Food</span><span class="pageNumber"></span></div>' });
    await p.context().close();
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
await browser.close();
const tam = fs.readdirSync(IMG).reduce((s, f) => s + fs.statSync(path.join(IMG, f)).size, 0);
console.log(`\n${Object.keys(R.passos).length} imagens de passo · ${Object.keys(R.atlas).length} telas no Atlas · ${(tam / 1e6).toFixed(1)} MB`);
if (avisos.length) console.log(`\nSem explicação escrita (aparecem só com o nome):\n - ${avisos.join("\n - ")}`);
console.log(problemas.length ? `\n✘ ${problemas.length} problema(s):\n - ${problemas.join("\n - ")}` : "\n✔ Tudo o que os guias citam existe na tela.");
process.exit(problemas.length ? 1 : 0);
