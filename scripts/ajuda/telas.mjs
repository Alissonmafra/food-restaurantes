// Como chegar em cada tela fotografada. Devolve { p: página, fixa: não rolar até o passo, cel: celular }.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import QRCode from "qrcode";

const ir = async (p, url) => { await p.goto("about:blank"); await p.goto(url); await p.waitForLoadState("load"); await p.waitForTimeout(500); };
const CANTINA = "cantina-da-praca";
const aba = async (x, t, { p = x.admin, slug = CANTINA, espera } = {}) => {
  await ir(p, `${x.BASE}/painel/restaurante?id=${x.rid[slug]}#${t}`);
  await p.waitForSelector(`#tabs button.on[data-t="${t}"]`);
  if (espera) await p.waitForSelector(espera);
  await p.waitForTimeout(1400);
  return p;
};
const celular = async (x, caminho, espera) => { const p = await x.novo(null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await p.addInitScript(() => { try { sessionStorage.setItem("wifi_seen", "1"); } catch { /* */ } }); await ir(p, x.BASE + caminho); if (espera) await p.waitForSelector(espera); await p.waitForTimeout(1600); return p; };

/** O que depende de serviços de fora é simulado: WhatsApp, iFood e o PDF (o navegador sem tela não abre PDF). */
export async function simular(p) {
  p.wa = { available: true, connected: false };
  await p.route(/\/api\/restaurants\/\d+\/whatsapp$/, r => r.fulfill({ json: p.wa }));
  await p.route(/\/whatsapp\/connect$/, async r => {
    const b = r.request().postDataJSON() || {};
    r.fulfill({ json: b.number ? { pairingCode: "K7P2M4WX" } : { qrcode: await QRCode.toDataURL("exemplo-da-central-de-ajuda", { width: 260, margin: 1 }) } });
  });
  await p.route(/\/api\/restaurants\/\d+\/reservations\?/, async r => { const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, whatsapp: true } }); });
  await p.route(/\/whatsapp\/disconnect$/, r => r.fulfill({ json: { ok: true } }));
  await p.route(/\/plaque\.pdf\?(?!.*download)/, async r => {
    try {
      const pdf = await (await r.fetch()).body(), d = fs.mkdtempSync(path.join(os.tmpdir(), "plq-"));
      fs.writeFileSync(path.join(d, "a.pdf"), pdf); execFileSync("pdftoppm", ["-png", "-r", "90", path.join(d, "a.pdf"), path.join(d, "a")]);
      const im = fs.readdirSync(d).filter(f => f.endsWith(".png")).sort().map(f => `<img src="data:image/png;base64,${fs.readFileSync(path.join(d, f)).toString("base64")}">`).join("");
      fs.rmSync(d, { recursive: true, force: true });
      await r.fulfill({ contentType: "text/html", body: `<style>body{margin:0;background:#525659;display:flex;gap:24px;justify-content:center;align-items:flex-start;padding:26px}img{height:calc(100vh - 60px);max-height:720px;max-width:46%;object-fit:contain;box-shadow:0 8px 24px rgba(0,0,0,.4)}</style>${im}` });
    } catch { await r.continue(); }
  });
  const apps = { fin: true, review: true, bi: true, merchant: true };
  await p.route(/\/api\/restaurants\/\d+\/marketplaces(\/report\?.*)?$/, async r => { if (r.request().method() !== "GET") return r.continue(); const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, platforms: (j.platforms || []).map(x => ({ ...x, apps })) } }); });
  await p.route(/\/api\/marketplaces\/overview/, async r => { const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, platforms: j.platforms.map(x => ({ ...x, apps })) } }); });
  await p.route(/\/api\/marketplaces$/, r => r.fulfill({ json: { platforms: [{ id: "ifood", label: "iFood", apps, error: null, merchants: [{ id: "6b487a27-0000-4000-8000-c4fc00000000", name: "Burger do Bairro — Delivery", corporate: "Burger do Bairro Exemplo Ltda.", apps: ["fin", "review"], linked: null }, { id: "91aa0c13-0000-4000-8000-77de00000000", name: "Cantina da Praça — Delivery", corporate: "Cantina da Praça Exemplo Ltda.", linked: { id: -1, name: "Cantina da Praça" } }] }] } }));
  const turnos = ["TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"].map(d => ({ dayOfWeek: d, start: "18:00:00", duration: 300 }));
  const status = [{ operation: "DELIVERY", salesChannel: "ifood-app", state: "OK", validations: [] }];
  await p.route(/\/marketplaces\/\d+\/store$/, r => r.fulfill({ json: { details: { name: "Cantina da Praça — Delivery", corporateName: "Cantina da Praça Exemplo Ltda.", address: { street: "Praça da Sé", number: "100", district: "Sé", city: "São Paulo", state: "SP" }, operations: [{ name: "DELIVERY" }, { name: "TAKEOUT" }] }, status, hours: turnos, interruptions: [{ id: "1", description: "Manutenção do forno", start: new Date(Date.now() + 864e5).toISOString(), end: new Date(Date.now() + 864e5 + 72e5).toISOString() }] } }));
  await p.route(/\/store\/status$/, r => r.fulfill({ json: { status } }));
  const hoje = new Date(Date.now() - 864e5).toISOString().slice(0, 10), antes = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  await p.route(/\/marketplaces\/\d+\/bi\?/, r => r.fulfill({ json: { from: antes, to: hoje, upTo: hoje, totals: { gmv: 31240.5, gmvNoDelivery: 28110.2, ticket: 73.2, concluded: 427, cancelled: 19, cancelledGmv: 1320.4, cancelRate: 4.3 }, salesChannel: [{ key: "IFOOD", orders: 391, gmv: 28900 }, { key: "DIGITAL_CATALOG", orders: 36, gmv: 2340.5 }], orderStatus: [{ key: "CONCLUDED", orders: 427, gmv: 31240.5 }, { key: "CANCELLED", orders: 19, gmv: 1320.4 }], paymentMethod: [{ key: "PIX", orders: 190, gmv: 13400 }, { key: "CREDIT", orders: 160, gmv: 12100 }, { key: "MEAL_VOUCHER", orders: 77, gmv: 5740 }], deliveredBy: [{ key: "IFOOD_DELIVERY", orders: 310, gmv: 22800 }, { key: "MERCHANT_DELIVERY", orders: 117, gmv: 8440 }] } }));
}
const mk = async (x, secao, espera) => {
  const p = x.mkt;
  await ir(p, `${x.MKT}/painel/restaurante?id=${x.rid[CANTINA]}#marketplaces`);
  await p.waitForSelector("#mk-sec");
  if (secao !== "resumo") await p.click(`#mk-sec [data-s="${secao}"]`);
  if (espera) await p.waitForSelector(espera);
  await p.waitForTimeout(900);
  return p;
};

export const TELAS = {
  login: async x => { const p = await x.novo(null); await ir(p, `${x.BASE}/painel/login`); return { p }; },
  lista: async x => { await ir(x.admin, `${x.BASE}/painel`); await x.admin.waitForSelector(".lb-card"); return { p: x.admin }; },
  "lista-busca": async x => { const { p } = await TELAS.lista(x); await p.fill("#q", "boteco"); return { p }; },
  novo: async x => { const { p } = await TELAS.lista(x); await p.click("#new-btn"); await p.fill("#new-dlg [name=name]", "Pizzaria Forno Alto"); await p.selectOption("#new-dlg select", "pizzaria"); return { p }; },
  senha: async x => { await aba(x, "reservas", { p: x.cliente, espera: ".res-row" }); await x.cliente.click("#pw-btn"); return { p: x.cliente }; },
  "ajuda-tela": async x => { await aba(x, "reservas", { p: x.cliente, espera: ".res-row" }); await x.cliente.click("#ajuda-btn"); await x.cliente.waitForSelector(".aj-item"); return { p: x.cliente, fixa: true }; },
  "ajuda-guia": async x => { const { p } = await TELAS["ajuda-tela"](x); await p.click('.aj-item[data-guia="reservas-dia"]'); await p.waitForSelector(".aj-mostrar"); return { p, fixa: true }; },

  topo: async x => { const p = await aba(x, "dados", { espera: '[data-k="tagline"]' }); await p.fill('[data-k="tagline"]', "Massa fresca e forno a lenha"); return { p }; },
  rascunho: async x => ({ p: await aba(x, "inicio", { slug: "burger-do-bairro", espera: "#utm-lines .link-line" }) }),
  inicio: async x => ({ p: await aba(x, "inicio", { espera: "#utm-lines .link-line" }) }),
  utm: async x => { const { p } = await TELAS.inicio(x); await p.selectOption("#utm-ch", "ig_bio"); await p.fill("#utm-camp", "Festival de massas"); return { p }; },
  acesso: async x => {
    const { p } = await TELAS.inicio(x);
    await p.route(/\/access-links$/, r => (r.request().method() === "POST" ? r.fulfill({ json: { url: "https://food.example.com/a/EXEMPLO-link-de-acesso-da-ajuda" } }) : r.continue()));
    await p.fill("#al-label", "Recepção"); await p.click("#al-new"); await p.waitForSelector("#al-copy"); await p.unroute(/\/access-links$/); await p.waitForTimeout(500);
    return { p };
  },
  dados: async x => ({ p: await aba(x, "dados", { espera: "#hours .hours-row" }) }),
  "dados-ia": async x => {
    const { p } = await TELAS.dados(x);
    await p.route(/\/ai\/dados$/, r => r.fulfill({ json: { tagline: "Massa fresca desde 1987", description: "Cantina de família com massa feita na casa.", whatsapp: "(00) 90000-0000", hours: [{ days: "Terça a domingo", time: "11h30 às 23h" }], links: [], notes: "CNPJ", images: {}, skipped: [] } }));
    await p.fill("#ai-d-urls", "https://app.cardapioweb.com/exemplo\nhttps://www.exemplo.com.br"); await p.click("#ai-d-go"); await p.waitForSelector("#ai-res .note"); await p.unroute(/\/ai\/dados$/);
    return { p };
  },
  visual: async x => ({ p: await aba(x, "visual", { espera: ".presets .preset" }) }),
  links: async x => { const p = await aba(x, "links", { espera: "#lks .lk" }); await p.click('#pv-seg [data-v="links"]'); await p.waitForTimeout(1500); return { p }; },
  site: async x => ({ p: await aba(x, "site", { espera: "#secs .b-item" }) }),
  "site-secao": async x => { const { p } = await TELAS.site(x); await p.click("#secs .b-item:nth-child(3) .lbl"); await p.waitForSelector("#gal"); return { p }; },
  wifi: async x => ({ p: await aba(x, "wifi", { espera: '[data-k="wifi.ssid"]' }) }),
  publicacao: async x => ({ p: await aba(x, "publicacao", { espera: "#dns-btn" }) }),
  dominio: async x => ({ p: await aba(x, "publicacao", { slug: "peixaria-mar-aberto", espera: "#dns-btn" }) }),

  cardapio: async x => ({ p: await aba(x, "cardapio", { espera: ".item-row" }) }),
  "cardapio-massas": async x => { const { p } = await TELAS.cardapio(x); await p.click(".cat-row:nth-child(2) .nm"); await p.waitForTimeout(500); return { p }; },
  "cardapio-config": async x => { const { p } = await TELAS.cardapio(x); await p.click(".menu-cfg summary"); await p.waitForTimeout(300); return { p }; },
  "cardapio-busca": async x => { const { p } = await TELAS.cardapio(x); await p.fill("#m-q", "pizza"); await p.fill("#m-q", "ca"); await p.waitForTimeout(900); return { p }; },
  categoria: async x => { const { p } = await TELAS["cardapio-massas"](x); await p.click("#c-edit"); await p.waitForSelector("#cimg"); return { p }; },
  item: async x => { const { p } = await TELAS["cardapio-massas"](x); await p.click(".item-row:nth-child(3) [data-ied]"); await p.waitForSelector("#iimg"); return { p }; },
  "item-topo": async x => { const { p } = await TELAS["cardapio-massas"](x); await p.click(".item-row:nth-child(1) [data-ied]"); await p.waitForSelector("#iimg img"); return { p }; },
  "importar-ia": async x => { const { p } = await TELAS.cardapio(x); await p.click("#m-import"); await p.waitForSelector("#ai-drop"); return { p }; },
  "importar-criar": async x => { const { p } = await TELAS["importar-ia"](x); await p.click('#ai-mode [data-m="create"]'); await p.fill("#ai-text", "Pizzaria de bairro. Pizzas tradicionais e especiais, porções, sobremesas e bebidas."); return { p }; },
  "importar-link": async x => {
    const { p } = await TELAS["importar-ia"](x);
    await p.route(/\/menu\/import\/preview$/, r => r.fulfill({ json: { token: "exemplo", store: { name: "Cantina da Praça" }, categories: [["Entradas", 6, 6], ["Massas", 14, 12], ["Pizzas", 22, 20], ["Sobremesas", 5, 5], ["Bebidas", 18, 9]].map(([name, items, photos], i) => ({ i, name, items, photos })) } }));
    await p.click('#im-tab [data-t="link"]'); await p.fill("#im-url", "https://app.cardapioweb.com/exemplo"); await p.click("#im-read"); await p.waitForSelector("#im-cats"); await p.unroute(/\/menu\/import\/preview$/);
    return { p };
  },
  "importar-texto": async x => { const { p } = await TELAS["importar-ia"](x); await p.click('#im-tab [data-t="text"]'); await p.fill("#im-paste", "PORÇÕES\nBatata frita\nPorção de 400 g\nR$ 29,90\nCalabresa acebolada\nR$ 38,00"); await p.click("#im-conv"); await p.waitForTimeout(300); return { p }; },

  "marmita-pedidos": async x => ({ p: await aba(x, "marmita", { espera: ".res-row" }) }),
  "marmita-config": async x => { const { p } = await TELAS["marmita-pedidos"](x); await p.click('#mm-mode [data-m="config"]'); await p.waitForSelector("#mm-menus textarea"); await p.waitForTimeout(1200); return { p }; },
  "marmita-hoje": async x => { const { p } = await TELAS["marmita-config"](x); await p.click("#mm-today-on"); await p.waitForSelector("#mm-today-txt"); return { p }; },
  reservas: async x => ({ p: await aba(x, "reservas", { espera: ".res-row" }) }),
  "reservas-wa": async x => { x.admin.wa = { available: true, connected: true, number: "5500900000000" }; const p = await aba(x, "reservas", { espera: "#wa-test" }); x.admin.wa = { available: true, connected: false }; return { p }; },
  "reservas-config": async x => { const { p } = await TELAS.reservas(x); await p.click('#res-mode [data-m="config"]'); await p.waitForSelector("#res-sched .sched-row"); await p.waitForTimeout(1200); return { p }; },
  "fechar-data": async x => { const { p } = await TELAS.reservas(x); await p.click("#closed-add"); await p.click('#cl-mode [data-m="some"]'); await p.waitForSelector("#cl-times .tag-pick"); await p.locator("#cl-times label").nth(2).click(); await p.locator("#cl-times label").nth(3).click(); await p.fill("dialog [name=cnote]", "Agenda cheia nesta data. Fale com a gente no WhatsApp."); return { p }; },
  "reserva-nova": async x => { const { p } = await TELAS.reservas(x); await p.click("#res-new"); await p.fill("dialog [name=rname]", "Gustavo Amaral"); await p.fill("dialog [name=phone]", "(00) 90000-0001"); return { p }; },
  "wa-qr": async x => { const { p } = await TELAS.reservas(x); await p.click("#wa-on"); await p.click('dialog #wa-mode [data-m="qr"]'); await p.waitForSelector("#wa-qr img"); return { p }; },
  "wa-codigo": async x => { const { p } = await TELAS.reservas(x); await p.click("#wa-on"); await p.click('dialog #wa-mode [data-m="code"]'); await p.fill("#wa-num", "(00) 90000-0000"); await p.click("#wa-gen"); await p.waitForSelector(".wa-code"); return { p }; },
  avaliacoes: async x => ({ p: await aba(x, "avaliacoes", { espera: ".fb-row" }) }),
  "avaliacoes-config": async x => { const { p } = await TELAS.avaliacoes(x); await p.click('#fb-mode [data-m="config"]'); await p.waitForSelector("#fb-q"); await p.waitForTimeout(1200); return { p }; },
  clientes: async x => ({ p: await aba(x, "clientes", { espera: "#ct-rows tr[data-cid]" }) }),
  "cliente-ficha": async x => { const { p } = await TELAS.clientes(x); await p.locator("#ct-rows tr", { hasText: "Marina" }).click(); await p.waitForSelector("#c-del"); return { p }; },
  relatorio: async x => ({ p: await aba(x, "relatorio", { espera: ".utm-t" }) }),

  plaquinha: async x => { await ir(x.admin, `${x.BASE}/painel/plaquinha?id=${x.rid[CANTINA]}&target=salao`); await x.admin.waitForSelector("#a-size option", { state: "attached" }); await x.admin.waitForTimeout(3500); return { p: x.admin }; },
  "plaquinha-verso": async x => { const { p } = await TELAS.plaquinha(x); await p.selectOption("#a-back", "wifi"); await p.waitForTimeout(3500); return { p }; },
  "plaquinha-dob": async x => { const { p } = await TELAS.plaquinha(x); await p.click('.seg [data-mode="dob"]'); await p.waitForTimeout(700); return { p }; },

  usuarios: async x => { await ir(x.admin, `${x.BASE}/painel/usuarios`); await x.admin.waitForSelector("#rows tr"); return { p: x.admin }; },
  "usuario-novo": async x => { const { p } = await TELAS.usuarios(x); await p.click("#new"); await p.selectOption("#dlg [name=role]", "equipe"); await p.fill("#dlg [name=name]", "Daniela Reis"); await p.fill("#dlg [name=email]", "daniela@exemplo.com.br"); return { p }; },
  "usuario-cliente": async x => { const { p } = await TELAS.usuarios(x); await p.locator("#rows tr", { hasText: "Carla" }).locator("[data-edit]").click(); return { p }; },

  "cli-reservas": async x => ({ p: await aba(x, "reservas", { p: x.cliente, espera: ".res-row" }) }),
  "cli-cardapio": async x => ({ p: await aba(x, "cardapio", { p: x.cliente, espera: ".item-row" }) }),

  "mk-lista": async x => { await ir(x.mkt, `${x.MKT}/painel/marketplaces`); await x.mkt.waitForSelector(".ov-table tbody tr"); return { p: x.mkt }; },
  "mk-resumo": async x => ({ p: await mk(x, "resumo", ".mk-kpis") }),
  "mk-ligar": async x => { const p = await mk(x, "resumo", "#mk-add:not([disabled])"); await p.click("#mk-add"); await p.waitForSelector("dialog #cx-stores :is(.mk-acc, .note)"); return { p }; },
  "mk-loja": async x => ({ p: await mk(x, "loja", "#mk-hours-ed") }),
  "mk-pausa": async x => { const { p } = await TELAS["mk-loja"](x); await p.click("#mk-int-add"); await p.waitForSelector("#ip-desc"); return { p }; },
  "mk-horario": async x => { const { p } = await TELAS["mk-loja"](x); await p.click("#mk-hours-ed"); await p.waitForSelector("#h-ok"); return { p }; },
  "mk-vendas": async x => ({ p: await mk(x, "vendas", ".mk-sales tbody tr") }),
  "mk-financeiro": async x => ({ p: await mk(x, "financeiro", "#rc-go") }),
  "mk-bi": async x => ({ p: await mk(x, "bi", "#bi-go") }),
  "mk-avaliacoes": async x => ({ p: await mk(x, "avaliacoes", ".mk-rv") }),
  "mk-responder": async x => { const { p } = await TELAS["mk-avaliacoes"](x); await p.click("[data-rp]"); await p.fill("#mk-rt", "Olá! Obrigado pelo retorno. Já conversamos com a equipe de entrega."); return { p }; },

  "pub-links": async x => ({ p: await celular(x, `/${CANTINA}/links`), cel: true }),
  "pub-site": async x => { const p = await celular(x, `/${CANTINA}`); await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo({ top: y, behavior: "instant" }); await new Promise(r => setTimeout(r, 120)); } scrollTo({ top: 0, behavior: "instant" }); }); await p.waitForTimeout(900); return { p, cel: true, vh: true }; },
  "pub-cardapio": async x => ({ p: await celular(x, `/${CANTINA}/cardapio?nowifi=1`, ".it"), cel: true }),
  "pub-item": async x => { const p = await celular(x, `/${CANTINA}/cardapio?nowifi=1`, ".it"); await p.locator(".it").nth(3).click(); await p.waitForSelector("#md[open]"); await p.waitForTimeout(600); return { p, cel: true, fixa: true }; },
  "pub-wifi": async x => ({ p: await celular(x, `/${CANTINA}/wifi`, ".wifi-form"), cel: true }),
  "pub-salao": async x => ({ p: await celular(x, `/${CANTINA}/salao`, ".sl-t"), cel: true }),
  "pub-reservas": async x => {
    const p = await celular(x, `/${CANTINA}/reservas`, "#rf"), d = new Date(Date.now() - 3 * 3600e3 + 864e5);
    while (d.getUTCDay() !== 6) d.setTime(d.getTime() + 864e5);
    await p.fill("[name=date]", d.toISOString().slice(0, 10)); await p.dispatchEvent("[name=date]", "change"); await p.waitForTimeout(700);
    return { p, cel: true };
  },
  "pub-reservas-cheia": async x => {
    const p = await celular(x, `/${CANTINA}/reservas`, "#rf"), d = new Date(Date.now() - 3 * 3600e3 + 864e5);
    while (d.getUTCDay() !== 6) d.setTime(d.getTime() + 864e5);
    await p.fill("[name=date]", d.toISOString().slice(0, 10)); await p.dispatchEvent("[name=date]", "change"); await p.waitForTimeout(700);
    return { p, cel: true };
  },
  "pub-marmita": async x => ({ p: await celular(x, `/${CANTINA}/marmita`, "#dishes"), cel: true }),
  "pub-avaliar": async x => ({ p: await celular(x, `/${CANTINA}/avaliar`, "#nps"), cel: true }),
  "pub-brinde": async x => { const p = await celular(x, `/${CANTINA}/avaliar`, "#nps"); await p.locator("#nps button, #nps label").last().click(); await p.waitForTimeout(500); await p.locator("#ff button.block:visible").last().click(); await p.waitForSelector("#gift:visible"); await p.waitForTimeout(600); return { p, cel: true }; },
};
