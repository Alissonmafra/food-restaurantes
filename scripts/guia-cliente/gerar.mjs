// Guia do restaurante: PDF passo a passo + vídeo com legendas (reservas, WhatsApp e cardápio).
// Sobe o Food com um restaurante de exemplo, faz o roteiro como o dono faria e grava tudo.
//   FFMPEG=/caminho/ffmpeg node scripts/guia-cliente/gerar.mjs [pasta de saída]
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);
const OUT = path.resolve(process.argv[2] || path.join(os.homedir(), "Downloads"));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "guia-food-"));
const DATA = path.join(TMP, "data");
fs.mkdirSync(DATA);
process.env.DATA_DIR = DATA;
const { semear, GENTE, SENHA } = await import("../ajuda/demo.mjs");
const { simular } = await import("../ajuda/telas.mjs");
const { rid } = await semear();
const PORT = 3297, BASE = `http://localhost:${PORT}`, R = rid["cantina-da-praca"];
const limpo = Object.fromEntries(["PATH", "HOME", "TMPDIR", "LANG"].map(k => [k, process.env[k]]));
const srv = spawn(process.execPath, ["server.js"], { env: { ...limpo, PORT: String(PORT), DATA_DIR: DATA, DOMAIN: "food.example.com", SESSION_SECRET: "demonstracao" }, stdio: "ignore" });
process.on("exit", () => { try { srv.kill(); } catch { /* */ } fs.rmSync(TMP, { recursive: true, force: true }); });
const esperar = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; ; i++) { try { if ((await fetch(`${BASE}/health`)).ok) break; } catch { /* subindo */ } if (i > 40) throw new Error("servidor não subiu"); await esperar(250); }

/* ---------- navegador com legenda, cursor e destaque ---------- */
const VP = { width: 1280, height: 720 };
const browser = await chromium.launch({ args: ["--lang=pt-BR"] });
const ctx = await browser.newContext({ viewport: VP, deviceScaleFactor: 2, locale: "pt-BR", timezoneId: "America/Sao_Paulo", recordVideo: { dir: TMP, size: VP } });
await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: GENTE.cliente[1], password: SENHA }, headers: { "X-Requested-With": "food" } });
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
await simular(p);
// a confirmação e a recusa saem no WhatsApp (simulado: no exemplo não há número conectado de verdade)
await p.route(/\/reservations\/\d+\/status$/, async r => { const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, whatsapp: { sent: true } } }); });
p.on("dialog", d => d.accept(d.type() === "prompt" ? "Estamos com a casa cheia nesse horário." : undefined));
await p.addInitScript(() => {
  const css = `#gv-leg{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483646;max-width:86%;background:rgba(17,24,39,.92);color:#fff;font:600 21px/1.35 Inter,system-ui,sans-serif;padding:12px 22px;border-radius:14px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);transition:opacity .3s}
  #gv-leg:empty{opacity:0}#gv-leg b{color:#fdba74}
  #gv-cur{position:fixed;left:640px;top:360px;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(232,89,12,.35);border:3px solid #e8590c;z-index:2147483647;pointer-events:none;transition:left .65s cubic-bezier(.4,0,.2,1),top .65s cubic-bezier(.4,0,.2,1),transform .15s}
  #gv-cur.click{transform:scale(.6);background:rgba(232,89,12,.8)}
  .gv-alvo{outline:4px solid #f04438!important;outline-offset:4px!important;border-radius:10px}
  #ajuda-btn{display:none!important}
  #gv-capa{position:fixed;inset:0;z-index:2147483645;background:linear-gradient(135deg,#7c2d12,#e8590c);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;font-family:Inter,system-ui,sans-serif;padding:40px}
  #gv-capa h1{font-size:46px;margin:0;line-height:1.15}#gv-capa p{font-size:24px;margin:0;opacity:.92}#gv-capa small{font-size:17px;opacity:.75;margin-top:18px}
  body.gv-foto #gv-leg,body.gv-foto #gv-cur{display:none}`;
  const pronto = () => {
    if (document.getElementById("gv-leg")) return;
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    const l = document.createElement("div"); l.id = "gv-leg"; l.innerHTML = sessionStorage.getItem("gv-leg") || ""; document.body.append(l);
    const c = document.createElement("div"); c.id = "gv-cur"; const pos = JSON.parse(sessionStorage.getItem("gv-cur") || "null"); if (pos) { c.style.left = pos[0] + "px"; c.style.top = pos[1] + "px"; } document.body.append(c);
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", pronto) : pronto();
  window.__gv = {
    leg: h => { sessionStorage.setItem("gv-leg", h); const l = document.getElementById("gv-leg"); if (l) l.innerHTML = h; },
    cur: (x, y) => { sessionStorage.setItem("gv-cur", JSON.stringify([x, y])); const c = document.getElementById("gv-cur"); if (c) { c.style.left = x + "px"; c.style.top = y + "px"; } },
    clique: () => { const c = document.getElementById("gv-cur"); c?.classList.add("click"); setTimeout(() => c?.classList.remove("click"), 180); },
    capa: (t, s, m) => { document.getElementById("gv-capa")?.remove(); if (!t) return; const d = document.createElement("div"); d.id = "gv-capa"; d.innerHTML = `<h1>${t}</h1>${s ? `<p>${s}</p>` : ""}${m ? `<small>${m}</small>` : ""}`; document.body.append(d); },
  };
});
const leg = async (h, ms = 2600) => { await p.evaluate(x => window.__gv.leg(x), h); await p.waitForTimeout(ms); };
const capa = async (t, s, m, ms = 3200) => { await p.evaluate(() => window.__gv.leg("")); await p.evaluate(([a, b, c]) => window.__gv.capa(a, b, c), [t, s, m]); await p.waitForTimeout(ms); await p.evaluate(() => window.__gv.capa()); };
// marca em vermelho: aceita seletor CSS ou locator do Playwright (ex.: o prato pelo nome)
async function alvo(sel, on = true) {
  await p.evaluate(() => document.querySelectorAll(".gv-alvo").forEach(e => e.classList.remove("gv-alvo")));
  if (!on || !sel) return;
  for (const x of [].concat(sel)) {
    if (typeof x === "string") await p.evaluate(q => document.querySelector(q)?.classList.add("gv-alvo"), x);
    else await x.first().evaluate(e => e.classList.add("gv-alvo"));
  }
}
async function apontar(loc) {
  const l = typeof loc === "string" ? p.locator(loc).first() : loc;
  await l.scrollIntoViewIfNeeded();
  const b = await l.boundingBox();
  await p.evaluate(([x, y]) => window.__gv.cur(x, y), [b.x + b.width / 2, b.y + b.height / 2]);
  await p.waitForTimeout(800);
  return l;
}
async function clicar(loc, depois = 900) { const l = await apontar(loc); await p.evaluate(() => window.__gv.clique()); await l.click(); await p.waitForTimeout(depois); }
async function digitar(loc, texto) { const l = await apontar(loc); await l.click(); await l.fill(""); await l.pressSequentially(texto, { delay: 55 }); await p.waitForTimeout(500); }

/* ---------- fotos para o PDF ---------- */
const FOTOS = {};
async function foto(nome, sel) {
  if (sel) await alvo(sel);
  await p.evaluate(() => document.body.classList.add("gv-foto"));
  await p.waitForTimeout(250);
  FOTOS[nome] = (await p.screenshot({ type: "jpeg", quality: 82 })).toString("base64");
  await p.evaluate(() => document.body.classList.remove("gv-foto"));
  if (sel) await alvo(null, false);
}

/* ================= ROTEIRO ================= */
await p.goto(`${BASE}/painel/restaurante?id=${R}#reservas`);
await p.waitForSelector(".res-row");
await p.waitForTimeout(900);
await capa("Como usar o painel do seu restaurante", "Reservas, WhatsApp e cardápio", "Food — as telas usam um restaurante de exemplo");

// 1. Entrar
await leg("Você entra pelo <b>link de acesso</b> que a Sua Agência enviou. Não precisa de senha.", 3000);
await alvo("#tabs");
await leg("Em cima ficam as abas. Vamos usar <b>Reservas</b> e <b>Cardápio</b>.", 3000);
await foto("abas", "#tabs");
await alvo(null, false);

// 2. WhatsApp
await capa("1. Conectar o WhatsApp", "As confirmações de reserva saem do número da casa", "", 2600);
await alvo("#wa-card");
await leg("Antes de tudo, conecte o <b>WhatsApp do restaurante</b>. Clique em <b>Conectar WhatsApp</b>.", 2800);
await foto("wa-cartao", "#wa-card");
await alvo(null, false);
await clicar("#wa-on", 1200);
await clicar('#wa-mode [data-m="code"]', 900);
await leg("Está com o painel <b>no celular da casa</b>? Digite o número com DDD e toque em <b>Gerar código</b>.", 1500);
await digitar("#wa-num", "(31) 90000-0000");
await clicar("#wa-gen", 1500);
await p.waitForSelector(".wa-code");
await leg("No WhatsApp: <b>⋮ → Aparelhos conectados → Conectar com número de telefone</b> e digite estas 8 letras.", 4200);
await foto("wa-codigo", [".wa-code", "#wa-num"]);
await clicar('#wa-mode [data-m="qr"]', 1500);
await p.waitForSelector("#wa-qr img");
await leg("Está no <b>computador</b>? Use o QR Code: no celular da casa, <b>Aparelhos conectados → Conectar aparelho</b> e aponte a câmera.", 4200);
await foto("wa-qr", "#wa-qr");
p.wa = { available: true, connected: true, number: "5531900000000" };
await p.waitForSelector("text=Conectado!", { timeout: 20000 });
await leg("Pronto! Aparece <b>Conectado</b> e a janela fecha sozinha.", 2600);
await p.waitForSelector("#wa-test", { timeout: 15000 });
await alvo("#wa-card");
await leg("O cartão fica verde. <b>Enviar teste</b> manda uma mensagem para conferir.", 3000);
await foto("wa-ok", "#wa-card");
await alvo(null, false);

// 3. Reservas
await capa("2. Aceitar as reservas", "O cliente pede pelo site e você confirma aqui", "", 2600);
await alvo(".sched-sum");
await leg("Aqui você vê os <b>dias e horários</b> em que a casa aceita reservas.", 2800);
await alvo(null, false);
await clicar('#res-f [data-f="pending"]', 1500);
await leg("O filtro <b>Aguardando</b> mostra os pedidos que ainda precisam de resposta.", 2800);
await foto("res-aguardando", ["#res-f", ".res-row"]);
const conf = p.locator('[data-rs$=":confirmed"]').first();
await apontar(conf);
await alvo('[data-rs$=":confirmed"]');
await leg("Para aceitar, clique em <b>Confirmar</b>. O cliente recebe a confirmação no WhatsApp na hora.", 2600);
await foto("res-confirmar", ['[data-rs$=":confirmed"]', '[data-rs$=":declined"]']);
await alvo(null, false);
await clicar(conf, 2200);
await leg("✅ Confirmada. A reserva sai do <b>Aguardando</b> e vai para a agenda.", 2600);
const rec = p.locator('[data-rs$=":declined"]').first();
await apontar(rec);
await leg("Não tem mesa? Clique em <b>Recusar</b> e escreva o motivo: ele vai junto na mensagem para o cliente.", 3400);
await clicar(rec, 2200);
await clicar('#res-f [data-f="next"]', 1600);
const veio = p.locator('[data-rs$=":seated"]').first();
await apontar(veio);
await alvo(['[data-rs$=":seated"]', '[data-rs$=":no_show"]']);
await leg("No dia, marque <b>Chegou</b> ou <b>Não veio</b>. Isso fica no histórico do cliente.", 3200);
await foto("res-chegou");
await alvo(null, false);
await clicar("#res-new", 1200);
await leg("Reserva por <b>telefone</b> ou no balcão? Use <b>Nova reserva</b>: ela já entra confirmada.", 1500);
await digitar("dialog [name=rname]", "Gustavo Amaral");
await digitar("dialog [name=phone]", "(31) 90000-0001");
await digitar("dialog [name=people]", "4");
await digitar("dialog [name=notes]", "Mesa na varanda");
await foto("res-nova", ["dialog [name=rname]", "dialog [name=date]", "dialog [name=time]", "dialog [name=people]"]);
await clicar("dialog .btn.primary", 1800);

// 4. Cardápio
await capa("3. Mudar preços e produtos", "Tudo que você muda aparece no cardápio em até 1 minuto", "", 2600);
await clicar('#tabs [data-t="cardapio"]', 1800);
await p.waitForSelector(".item-row");
await leg("Na aba <b>Cardápio</b>, as categorias ficam à esquerda. Clique numa para ver os pratos.", 1400);
await clicar(p.locator(".cat-row", { hasText: "Massas" }).locator(".nm"), 1600);
const esp = p.locator(".item-row", { hasText: "Espaguete" });
await apontar(esp.locator("[data-ied]"));
await alvo(esp.locator("[data-ied]"));
await leg("Para <b>mudar o preço</b>, clique no lápis do prato.", 2400);
await foto("item-lapis");
await alvo(null, false);
await clicar(esp.locator("[data-ied]"), 1400);
await alvo("#prices");
await leg("Troque o valor e clique em <b>Salvar</b>.", 1200);
await digitar('#prices [data-pp="0"]', "45,90");
await foto("item-preco", ["#prices", "dialog .btn.primary"]);
await alvo(null, false);
await clicar("dialog .btn.primary", 1800);
await leg("Pronto: o novo preço já aparece no cardápio.", 2400);
const fet = p.locator(".item-row", { hasText: "Fettuccine" });
await apontar(fet.locator(".switch"));
await alvo(fet.locator(".switch"));
await leg("Acabou um prato? <b>Desligue a chave</b>: ele some do cardápio e continua cadastrado.", 3000);
await foto("item-chave");
await alvo(null, false);
await clicar(fet.locator(".switch"), 1500);
await apontar("#i-add");
await alvo("#i-add");
await leg("Para <b>adicionar um produto</b>, clique em <b>Novo item</b>.", 2400);
await foto("item-novo-botao");
await alvo(null, false);
await clicar("#i-add", 1300);
await leg("Escreva o nome, a descrição e o preço. Se quiser, envie uma foto.", 1200);
await digitar("dialog [name=iname]", "Nhoque da casa");
await digitar("dialog [name=description]", "Nhoque de batata com molho de tomate e manjericão");
await digitar('#prices [data-pp="0"]', "48,90");
const fotoPrato = fs.readdirSync(path.join(DATA, "uploads")).map(f => path.join(DATA, "uploads", f)).filter(f => /\.webp$/.test(f)).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[2];
if (fotoPrato) { await apontar("#iimg"); await p.setInputFiles("#iimg input[type=file]", fotoPrato); await p.waitForSelector("#iimg img"); await p.waitForTimeout(900); }
await alvo(["dialog [name=iname]", "dialog [name=description]", "#prices", "#iimg"]);
await leg("Tamanhos diferentes? Use <b>+ Preço</b> e dê nome a cada um, como <b>Meia</b> e <b>Inteira</b>.", 3000);
await foto("item-novo");
await alvo(null, false);
await clicar("dialog .btn.primary", 2000);
await leg("Salvo! O prato novo entra no cardápio.", 2400);
await p.goto(`${BASE}/cantina-da-praca/cardapio?nowifi=1`);
await p.waitForSelector(".it");
await p.locator(".it", { hasText: "Nhoque" }).scrollIntoViewIfNeeded();
await p.evaluate(() => scrollBy(0, -160));
await leg("É assim que o cliente vê, no QR Code da mesa.", 3200);
await foto("cardapio-cliente");
await capa("Pronto!", "Dúvidas? Clique no botão ? no canto da tela ou fale com a Sua Agência.", "Food", 3600);

/* ---------- vídeo ---------- */
const webm = await p.video().path();
await ctx.close();
await browser.close();
const FF = process.env.FFMPEG || "ffmpeg";
const mp4 = path.join(OUT, "guia-restaurante-food.mp4");
execFileSync(FF, ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);

/* ---------- PDF ---------- */
const img = n => FOTOS[n] ? `<img src="data:image/jpeg;base64,${FOTOS[n]}">` : "";
const passo = (n, t, d, f) => `<div class="passo"><div class="pt"><span>${n}</span><div><h3>${t}</h3><p>${d}</p></div></div>${f ? img(f) : ""}</div>`;
const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;font:12pt/1.5 Arial,Helvetica,sans-serif;color:#1d2433}
.capa{height:262mm;display:flex;flex-direction:column;justify-content:center;gap:6mm;padding:0 6mm;background:linear-gradient(160deg,#fff7ed 0%,#fff 60%)}
.capa .tag{display:inline-block;background:#e8590c;color:#fff;font-weight:700;padding:2mm 4mm;border-radius:2mm;font-size:11pt;width:max-content}
.capa h1{font-size:34pt;line-height:1.1;margin:0}.capa p{font-size:15pt;margin:0;color:#475467}
.capa ol{font-size:14pt;margin:6mm 0 0;padding-left:8mm}.capa ol li{margin:2mm 0}.capa .rod{color:#667085;font-size:10pt;margin-top:14mm}
h2{break-before:page;font-size:22pt;margin:0 0 2mm;color:#c2410c}h2+.sub{color:#475467;margin:0 0 6mm;font-size:13pt}
.passo{break-inside:avoid;margin:0 0 7mm}.pt{display:flex;gap:4mm;align-items:flex-start;margin-bottom:3mm}
.pt span{flex:none;width:10mm;height:10mm;border-radius:50%;background:#e8590c;color:#fff;font-weight:700;font-size:13pt;display:grid;place-items:center}
.pt h3{margin:0;font-size:14pt}.pt p{margin:1mm 0 0;color:#344054}
.passo img{width:100%;border:.3mm solid #d0d5dd;border-radius:3mm;display:block}
.dica{background:#fff7ed;border-left:1.6mm solid #e8590c;padding:3mm 4mm;border-radius:2mm;margin:0 0 6mm;break-inside:avoid}
table{width:100%;border-collapse:collapse;font-size:11.5pt}td{border-bottom:.3mm solid #e4e7ec;padding:3mm 2mm;vertical-align:top}td:first-child{font-weight:700;width:42%}
b{color:#101828}</style><body>
<section class="capa"><span class="tag">Food</span><h1>Guia rápido do painel do restaurante</h1><p>Como aceitar reservas, conectar o WhatsApp e mudar preços e produtos do cardápio.</p>
<ol><li>Entrar no painel</li><li>Conectar o WhatsApp</li><li>Aceitar as reservas</li><li>Mudar preços e adicionar produtos</li><li>Dúvidas comuns</li></ol>
<p class="rod">As imagens usam um restaurante de exemplo. O vídeo “guia-restaurante-food.mp4” mostra tudo isso em movimento.</p></section>

<h2>1. Entrar no painel</h2><p class="sub">Você recebeu um link de acesso da Sua Agência.</p>
${passo(1, "Abra o link de acesso", "Ele entra direto, <b>sem senha</b>. Guarde o link nos favoritos do celular ou do computador. <b>Não repasse</b>: quem tiver o link entra no painel.", "")}
${passo(2, "Conheça as abas", "Em cima ficam as partes do painel. Neste guia usamos <b>Reservas</b> e <b>Cardápio</b>.", "abas")}

<h2>2. Conectar o WhatsApp</h2><p class="sub">Assim a confirmação das reservas sai do número do restaurante. Faça uma vez só.</p>
${passo(1, "Clique em Conectar WhatsApp", "Fica no alto da aba <b>Reservas</b>.", "wa-cartao")}
${passo(2, "No celular da casa: use o código", "Escolha <b>Estou no celular da casa</b>, digite o número com DDD e toque em <b>Gerar código</b>. No WhatsApp, abra <b>⋮ (ou Configurações) → Aparelhos conectados → Conectar aparelho → Conectar com número de telefone</b> e digite as 8 letras.", "wa-codigo")}
${passo(3, "No computador: use o QR Code", "Escolha <b>Estou em outro aparelho</b>. No celular da casa, abra <b>Aparelhos conectados → Conectar aparelho</b> e aponte a câmera para o código. Ele se renova sozinho.", "wa-qr")}
${passo(4, "Pronto: aparece Conectado", "O cartão fica verde. Use <b>Enviar teste</b> para conferir. Se trocar de celular, conecte de novo.", "wa-ok")}
<div class="dica">Enquanto o WhatsApp da casa não estiver conectado, as mensagens saem pelo número da Sua Agência. Não feche a janela antes de aparecer <b>Conectado</b>.</div>

<h2>3. Aceitar as reservas</h2><p class="sub">O cliente pede a mesa pelo site; você confirma ou recusa aqui.</p>
${passo(1, "Veja o que está aguardando", "Clique em <b>Aguardando</b>. O número entre parênteses mostra quantos pedidos faltam responder. A lista atualiza sozinha a cada minuto.", "res-aguardando")}
${passo(2, "Confirme ou recuse", "<b>Confirmar</b>: o cliente recebe a confirmação no WhatsApp. <b>Recusar</b>: escreva o motivo (ex.: casa cheia nesse horário); ele vai junto na mensagem.", "res-confirmar")}
${passo(3, "No dia, marque se veio", "Clique em <b>Chegou</b> ou <b>Não veio</b>. Fica no histórico do cliente, em <b>Clientes</b>.", "res-chegou")}
${passo(4, "Reserva por telefone ou no balcão", "Clique em <b>Nova reserva</b>, preencha nome, WhatsApp, data, horário e pessoas, e salve. Ela entra já confirmada e <b>sem mensagem automática</b>.", "res-nova")}
<div class="dica"><b>Cancelar</b> uma reserva confirmada não avisa o cliente sozinho: toque no número dele para abrir o WhatsApp e avisar.</div>

<h2>4. Mudar preços e adicionar produtos</h2><p class="sub">Tudo o que você salva aparece no cardápio em até 1 minuto.</p>
${passo(1, "Mudar o preço: clique no lápis", "Na aba <b>Cardápio</b>, escolha a categoria à esquerda e clique no lápis do prato.", "item-lapis")}
${passo(2, "Troque o valor e salve", "Digite o novo preço e clique em <b>Salvar</b>. Para tamanhos, clique em <b>+ Preço</b> e dê nome a cada um: <b>Meia</b> e <b>Inteira</b>, <b>P, M e G</b>, <b>1 e 2 pessoas</b>.", "item-preco")}
${passo(3, "Acabou um prato? Desligue a chave", "Ele some do cardápio na hora e continua cadastrado. Quando voltar, é só ligar de novo.", "item-chave")}
${passo(4, "Adicionar um produto: Novo item", "Clique em <b>Novo item</b>. Ele entra na categoria que estiver aberta.", "item-novo-botao")}
${passo(5, "Preencha e salve", "Nome, categoria, descrição, preço e foto (opcional). As <b>etiquetas</b> (vegetariano, mais pedido…) viram filtros para o cliente.", "item-novo")}
${passo(6, "Confira como o cliente vê", "É o mesmo cardápio do QR Code da mesa.", "cardapio-cliente")}

<h2>5. Dúvidas comuns</h2><p class="sub">E se precisar de mais ajuda, clique no botão <b>?</b> no canto de baixo da tela.</p>
<table>
<tr><td>Mudei o preço e não apareceu.</td><td>Confira se clicou em <b>Salvar</b>. A mudança leva até 1 minuto; atualize a página do cardápio.</td></tr>
<tr><td>O cliente não recebeu a confirmação.</td><td>Veja se o cartão do WhatsApp está verde (<b>Conectado</b>) e use <b>Enviar teste</b>.</td></tr>
<tr><td>Ninguém consegue reservar.</td><td>Olhe o resumo dos dias na aba Reservas. Se tudo estiver cinza (fechado), peça à Sua Agência para abrir os horários.</td></tr>
<tr><td>Quero excluir um prato de vez.</td><td>Abra o lápis do prato e clique em <b>Excluir</b>. Se for só por um tempo, prefira desligar a chave.</td></tr>
<tr><td>Troquei de celular.</td><td>Conecte o WhatsApp de novo pela aba Reservas.</td></tr>
<tr><td>O link de acesso parou de funcionar.</td><td>Ele foi desativado. Peça um novo à Sua Agência.</td></tr>
</table></body></html>`;
const pdfPath = path.join(OUT, "guia-restaurante-food.pdf");
const b2 = await chromium.launch();
const pg = await (await b2.newContext()).newPage();
await pg.setContent(html, { waitUntil: "load" });
await pg.pdf({ path: pdfPath, format: "A4", printBackground: true, margin: { top: "14mm", bottom: "16mm", left: "14mm", right: "14mm" }, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="width:100%;font:8px Arial;color:#888;padding:0 14mm;display:flex;justify-content:space-between"><span>Guia do painel do restaurante · Food</span><span class="pageNumber"></span></div>' });
await b2.close();
console.log(JSON.stringify({ pdf: pdfPath, video: mp4, fotos: Object.keys(FOTOS).length }));
process.exit(0);
