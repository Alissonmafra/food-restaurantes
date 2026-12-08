// Restaurantes fictícios para as imagens da ajuda. Nenhum dado real entra aqui.
import sharp from "sharp";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import path from "node:path";

export const SENHA = "demonstracao";
export const GENTE = { admin: ["Ana Moraes", "ana@exemplo.com.br"], equipe: ["Bruno Lima", "bruno@exemplo.com.br"], cliente: ["Carla Nunes", "carla@exemplo.com.br"] };
const hex = (n = 4) => crypto.randomBytes(n).toString("hex");
let semente = 7;
const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const um = l => l[Math.floor(rnd() * l.length)];
const dia = n => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const quando = (diasAtras, h = 20) => new Date(Date.now() - diasAtras * 864e5 - (24 - h) * 6e5).toISOString().slice(0, 19).replace("T", " ");
const fone = n => `5500900${String(100000 + n * 137).slice(-6)}`;

// "fotos" desenhadas: mesa de madeira + prato
const mesa = (a, b, forma) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><defs><radialGradient id="g" cx=".5" cy=".42" r=".75"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="1200" height="900" fill="url(#g)"/><g stroke="#000" stroke-opacity=".12" stroke-width="5"><path d="M0 180H1200M0 380H1200M0 600H1200M0 790H1200"/></g><ellipse cx="600" cy="520" rx="405" ry="300" fill="#000" opacity=".28"/>${forma}</svg>`;
const prato = dentro => `<ellipse cx="600" cy="480" rx="395" ry="295" fill="#fbf7ef"/><ellipse cx="600" cy="476" rx="300" ry="218" fill="#efe6d6"/>${dentro}`;
const PRATOS = {
  pizza: prato(`<ellipse cx="600" cy="474" rx="290" ry="210" fill="#c98537"/><ellipse cx="600" cy="470" rx="255" ry="180" fill="#f2c14e"/>${[[500, 400], [680, 390], [600, 480], [470, 520], [720, 510], [600, 590], [590, 360]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="42" ry="32" fill="#b3361f"/><ellipse cx="${x - 8}" cy="${y - 6}" rx="26" ry="18" fill="#c9482c"/>`).join("")}${[[540, 450], [660, 460], [560, 550], [670, 570]].map(([x, y]) => `<path d="M${x} ${y}q26-30 52 0q-26 26-52 0z" fill="#2f7d3a"/>`).join("")}`),
  massa: prato(`<g fill="none" stroke="#e9b44c" stroke-width="26" stroke-linecap="round"><path d="M410 470c60-120 320-130 380 0s-260 160-330 60 170-150 260-60"/><path d="M450 540c90 70 250 60 300-30M430 420c70-70 260-70 330 0"/></g><path d="M500 430c60-60 190-50 210 20s-40 100-120 90-120-60-90-110z" fill="#b3361f"/><path d="M590 420q40-46 84-6q-34 46-84 6z" fill="#2f7d3a"/>`),
  burger: `<ellipse cx="600" cy="660" rx="300" ry="60" fill="#3b210c" opacity=".6"/><path d="M330 620h540c0 70-60 90-120 90H450c-60 0-120-20-120-90z" fill="#d9943f"/><rect x="320" y="560" width="560" height="66" rx="30" fill="#5d2f14"/><path d="M310 545c50-40 80 30 140-4s90 34 150 0 90 34 150 0 90 30 140 0v30H310z" fill="#f6c648"/><path d="M315 515c50-34 90 24 150 0s90 24 140 0 90 24 150 0 80 24 130 0v34H315z" fill="#4c9a3f"/><rect x="330" y="470" width="540" height="44" rx="20" fill="#c9402c"/><path d="M330 470c0-250 540-250 540 0z" fill="#e0a04a"/><g fill="#fbe7c2"><ellipse cx="470" cy="370" rx="14" ry="8"/><ellipse cx="560" cy="330" rx="14" ry="8"/><ellipse cx="660" cy="350" rx="14" ry="8"/><ellipse cx="740" cy="400" rx="14" ry="8"/><ellipse cx="590" cy="400" rx="14" ry="8"/></g>`,
  salada: prato(`${[[460, 420, "#4c9a3f"], [560, 370, "#6bb35a"], [690, 400, "#3f8a3a"], [740, 500, "#6bb35a"], [640, 560, "#4c9a3f"], [500, 560, "#3f8a3a"], [600, 470, "#7cc46a"]].map(([x, y, c]) => `<path d="M${x - 90} ${y}q90-110 180 0q-90 100-180 0z" fill="${c}"/>`).join("")}${[[520, 450], [650, 440], [600, 540], [700, 500]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="34" fill="#d8402f"/><circle cx="${x - 8}" cy="${y - 8}" r="12" fill="#f08070"/>`).join("")}`),
  doce: prato(`<path d="M440 420h320l-30 190H470z" fill="#6b3b1c"/><path d="M430 420c0-110 340-110 340 0z" fill="#fff3df"/><path d="M430 420c30 60 60-10 90 30s60-30 90 10 60-20 90 10 50-20 70-50z" fill="#fff3df"/><circle cx="600" cy="325" r="40" fill="#c8322f"/><path d="M610 290q30-50 60-40" stroke="#3f8a3a" stroke-width="8" fill="none"/>`),
  drink: `<path d="M450 250h300l-30 400c0 40-30 50-60 50H540c-30 0-60-10-60-50z" fill="#fff" opacity=".28"/><path d="M462 380h276l-20 270c0 30-30 36-54 36H536c-24 0-54-6-54-36z" fill="#f0a500"/><g fill="#fff" opacity=".55"><rect x="520" y="420" width="70" height="70" rx="12" transform="rotate(14 555 455)"/><rect x="620" y="450" width="70" height="70" rx="12" transform="rotate(-18 655 485)"/></g><circle cx="745" cy="275" r="70" fill="#7cc46a"/><circle cx="745" cy="275" r="52" fill="#d9f2c9"/><path d="M560 190l40 250" stroke="#c9402c" stroke-width="16" stroke-linecap="round"/>`,
  peixe: prato(`<path d="M400 500c60-150 330-150 400-10-70 130-320 130-400 10z" fill="#e58e5a"/><path d="M430 490c60-90 260-90 330-6" stroke="#fbe0cf" stroke-width="12" fill="none"/><path d="M470 530c60 40 200 40 250-10" stroke="#fbe0cf" stroke-width="12" fill="none"/><circle cx="720" cy="420" r="60" fill="#f3d34a"/><circle cx="720" cy="420" r="44" fill="#fbeaa0"/><path d="M430 400q60-60 120-20q-50 70-120 20z" fill="#4c9a3f"/>`),
  bolinho: prato(`${[[500, 430], [620, 400], [720, 470], [560, 520], [670, 560]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="66" fill="#b36a24"/><circle cx="${x - 14}" cy="${y - 14}" r="44" fill="#d08a3a"/>`).join("")}<ellipse cx="470" cy="580" rx="60" ry="44" fill="#fff"/><ellipse cx="470" cy="576" rx="46" ry="32" fill="#e8f0d8"/>`),
};
const salao = (a, b, luz) => `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="l"><stop stop-color="${luz}" stop-opacity=".9"/><stop offset="1" stop-color="${luz}" stop-opacity="0"/></radialGradient></defs><rect width="1920" height="1080" fill="url(#g)"/><rect y="760" width="1920" height="320" fill="#2a1709"/>${[300, 800, 1300, 1700].map(x => `<path d="M${x} 0v220" stroke="#111" stroke-width="6"/><path d="M${x - 70} 290c0-90 140-90 140 0z" fill="#111"/><circle cx="${x}" cy="300" r="230" fill="url(#l)"/>`).join("")}${[260, 900, 1520].map(x => `<rect x="${x - 170}" y="700" width="340" height="34" rx="10" fill="#8a5a2b"/><rect x="${x - 18}" y="730" width="36" height="220" fill="#5c3a18"/><rect x="${x - 290}" y="620" width="26" height="330" fill="#3b2410"/><rect x="${x + 264}" y="620" width="26" height="330" fill="#3b2410"/><circle cx="${x - 60}" cy="690" r="30" fill="#f4efe4"/><circle cx="${x + 70}" cy="690" r="30" fill="#f4efe4"/>`).join("")}</svg>`;

export async function semear() {
  const { db, UPLOAD_DIR } = await import("../../db.js");
  const { defaultSettings, cleanSettings, THEME_PRESETS } = await import("../../settings.js");
  const arq = async (svg, w = 1200) => { const f = `${hex(8)}.webp`; await sharp(Buffer.from(svg)).resize(w).webp({ quality: 84 }).toFile(path.join(UPLOAD_DIR, f)); return f; };
  const logo = (ini, a, b) => arq(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/><circle cx="300" cy="300" r="225" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="10"/><text x="300" y="365" font-family="Georgia,serif" font-size="190" font-weight="700" fill="#fff" text-anchor="middle">${ini}</text></svg>`, 600);
  const F = {};
  for (const [k, v] of Object.entries(PRATOS)) F[k] = await arq(mesa(...({ drink: ["#8a5a2b", "#2c1708"], salada: ["#b98550", "#5b3717"], peixe: ["#5f7f8f", "#24343d"] }[k] || ["#a9713a", "#4a2a12"]), v));
  const S1 = await arq(salao("#7a3b1d", "#2a120a", "#ffd58a"), 1920), S2 = await arq(salao("#33483a", "#141d17", "#ffe6a8"), 1920), S3 = await arq(salao("#6d4b2f", "#26160b", "#ffc76b"), 1920);
  const capaCel = await arq(mesa("#a9713a", "#4a2a12", PRATOS.massa), 1080);

  const uid = {};
  for (const [role, [nome, email]] of Object.entries(GENTE)) uid[role] = Number(db.prepare("INSERT INTO users (name,email,role,password_hash) VALUES (?,?,?,?)").run(nome, email, role, bcrypt.hashSync(SENHA, 4)).lastInsertRowid);

  const L = (type, label, url, o = {}) => ({ id: hex(), type, label, url, highlight: false, hidden: false, ...o });
  const ifood = L("ifood", "Pedir no iFood", "https://www.ifood.com.br/delivery/exemplo", { highlight: true }), deliv = L("delivery_proprio", "Pedir pelo delivery", "https://exemplo.com.br/delivery", { highlight: true });
  const sec = (type, title, o = {}) => ({ id: hex(), type, on: true, nav: "", title, text: "", dark: false, cards: [], images: [], cta: { label: "", target: "" }, ...o });
  const cantina = {
    ...defaultSettings("Cantina da Praça"), tagline: "Massa fresca desde 1987", description: "Cantina de família no coração do bairro, com massa feita na casa, forno a lenha e mesa na calçada.",
    phone: "(00) 3000-0000", whatsapp: "(00) 90000-0000", instagram: "cantinadapraca.exemplo", email: "contato@exemplo.com.br", address: "Praça da Sé, 100 — Sé, São Paulo/SP", maps_query: "Praça da Sé, São Paulo",
    google_review_url: "https://g.page/r/exemplo/review", hours: [{ days: "Terça a sexta", time: "11h30 às 15h · 18h às 23h" }, { days: "Sábado e domingo", time: "11h30 às 23h" }], hours_note: "Segunda: fechado",
    links: [deliv, ifood, L("whatsapp_pedido", "Pedir pelo WhatsApp", "https://wa.me/5500900000000"), L("grupo_vip", "Entrar no grupo VIP", "https://chat.whatsapp.com/exemplo"), L("instagram", "Instagram", "https://www.instagram.com/cantinadapraca.exemplo/")],
    modules: { hub: true, menu: true, wifi: true, site: true, reservas: true, avaliacao: true, marmita: true },
    salao: { title: "Bem-vindo à Cantina da Praça", text: "Escolha uma opção abaixo. Bom apetite!" },
    menu: { title: "Cardápio", intro: "Massas frescas, forno a lenha e vinhos da casa.", show_prices: true, order_link: deliv.id, note: "Taxa de serviço de 10% não incluída.", hub_label: "Cardápio do salão", review: "avaliar", review_card: true, review_sticky: true, review_text: "Gostou? Sua opinião ajuda muito a gente!" },
    wifi: { ssid: "Cantina_Clientes", password: "massafresca", popup: true, title: "Wi-Fi grátis", text: "Deixe seu nome e WhatsApp para liberar a senha da rede.", marketing_text: "Quero receber novidades e promoções pelo WhatsApp." },
    legal: { company: "Cantina da Praça Exemplo Ltda.", cnpj: "00.000.000/0001-00", contact_email: "contato@exemplo.com.br" }, gtm_id: "GTM-EXEMPLO", seo_title: "", seo_description: "",
    theme: { ...THEME_PRESETS.restaurante },
    reservas: { title: "Reserve sua mesa", text: "Faça sua reserva com antecedência. Você recebe a confirmação pelo WhatsApp.", rules: "Tolerância de 15 minutos. Para mais de 12 pessoas, fale no WhatsApp.", step: 30, min_hours: 2, max_days: 30, max_people: 12, alert_phones: "(00) 90000-0000", send_whatsapp: true, wa_fallback: true,
      closed: (() => { const d = new Date(Date.now() - 3 * 3600e3 + 864e5); while (d.getUTCDay() !== 6) d.setTime(d.getTime() + 864e5); const sab = d.toISOString().slice(0, 10); d.setTime(d.getTime() + 864e5); return [{ date: sab, times: ["19:00", "19:30", "20:00", "20:30"], note: "" }, { date: d.toISOString().slice(0, 10), times: [], note: "Agenda cheia neste domingo. Fale com a gente no WhatsApp." }]; })(),
    schedule: [0, 1, 2, 3, 4, 5, 6].map(day => ({ day, shifts: day === 1 ? [] : [0, 6].includes(day) ? [{ start: "12:00", end: "22:00" }] : [{ start: "12:00", end: "14:30" }, { start: "19:00", end: "22:00" }] })) },
    avaliacao: { title: "Como foi sua experiência?", text: "Leva 30 segundos e ajuda muito a gente a melhorar.", questions: ["comida", "atendimento", "ambiente", "tempo"], ask_contact: true, gift_on: true, gift_teaser: "Avalie e ganhe uma sobremesa!", gift_text: "Você ganhou um mini tiramisù! Mostre esta tela ao garçom.", gift_rules: "Válido hoje, 1 por mesa, no consumo no salão.", alert_phones: "(00) 90000-0000", alert_max: 6 },
    marmita: { title: "Marmita do dia", text: "Monte sua marmita, preencha seus dados e o pedido vai pronto para o nosso WhatsApp.", whatsapp: "", max_items: 0, order_until: "", delivery: true, pickup: true, delivery_fee: 5, delivery_note: "Entregamos no Centro e na Sé.", payments: ["Pix", "Dinheiro", "Cartão"], today: { date: "", items: [] },
      sizes: [{ label: "Pequena", price: 19.9 }, { label: "Grande", price: 25.9 }], extras: [{ name: "Ovo frito", price: 3 }, { name: "Bife extra", price: 7 }],
      menus: [{ id: hex(), name: "Frango assado", days: [1, 3, 5], items: ["Arroz", "Feijão", "Frango assado", "Macarrão", "Farofa", "Salada"] }, { id: hex(), name: "Carne de panela", days: [2, 4, 6], items: ["Arroz", "Feijão", "Carne de panela", "Purê", "Couve", "Vinagrete"] }, { id: hex(), name: "Domingo", days: [0], items: ["Arroz", "Lasanha", "Frango", "Maionese"] }] },
    site: { eyebrow: "Sé · São Paulo", title: "Um pedaço da Itália na sua praça", text: "Massa fresca, forno a lenha e uma mesa esperando por você.", photos: [S1, S2, S3].map(f => `/u/${f}`), style: "imersivo", cta1: { label: "Ver cardápio", target: "menu" }, cta2: { label: "Reservar mesa", target: "reservas" }, bottom_bar: true,
      sections: [sec("featured", "Os favoritos da casa", { nav: "Cardápio", cta: { label: "Ver cardápio completo", target: "menu" } }), sec("highlights", ""), sec("about", "Nossa história", { nav: "Sobre", text: "Tudo começou com a receita da nonna e quatro mesas na calçada. Hoje são três gerações na mesma cozinha." }), sec("gallery", "Venha nos conhecer", { nav: "Nosso espaço" }), sec("order", "Peça do seu jeito", { dark: true }), sec("location", "Onde estamos", { nav: "Localização" }), sec("review", "Já esteve por aqui? Conte como foi!", { text: "Sua opinião ajuda outras pessoas a nos conhecer." })] },
  };
  const outro = (nome, preset, o = {}) => ({ ...defaultSettings(nome), tagline: o.tagline || "", address: "Rua das Flores, 200 — Centro, São Paulo/SP", whatsapp: "(00) 90000-0000", theme: { ...THEME_PRESETS[preset] }, links: [L("ifood", "Pedir no iFood", "https://www.ifood.com.br/delivery/exemplo2", { highlight: true })], ...o });
  const lista = [
    ["cantina-da-praca", "Cantina da Praça", 1, null, 0, await logo("CP", "#8c2f1b", "#d9a441"), S1, capaCel, cantina],
    ["burger-do-bairro", "Burger do Bairro", 0, null, 0, await logo("BB", "#111111", "#ffb703"), F.burger, null, outro("Burger do Bairro", "hamburgueria", { tagline: "Smash na chapa" })],
    ["peixaria-mar-aberto", "Peixaria Mar Aberto", 1, "cardapio.exemplo.com.br", 0, await logo("MA", "#0f4c5c", "#5fa8d3"), F.peixe, null, outro("Peixaria Mar Aberto", "sushi", { modules: { hub: true, menu: true, wifi: true } })],
    ["boteco-estrela", "Boteco Estrela", 1, null, 0, await logo("BE", "#1f4d3a", "#f2b705"), F.bolinho, null, outro("Boteco Estrela", "boteco", { tagline: "Chopp gelado e conversa boa" })],
  ];
  const rid = {};
  for (const [slug, nome, pub, dom, domOk, lg, capa, cel, s] of lista)
    rid[slug] = Number(db.prepare("INSERT INTO restaurants (slug,name,published,custom_domain,domain_ok,logo,cover,cover_mobile,settings) VALUES (?,?,?,?,?,?,?,?,?)").run(slug, nome, pub, dom, domOk, lg, capa, cel, JSON.stringify(cleanSettings(s, nome))).lastInsertRowid);
  const R = rid["cantina-da-praca"];
  db.prepare("INSERT INTO restaurant_access (user_id,restaurant_id) VALUES (?,?)").run(uid.cliente, R);

  /* cardápio */
  const cardapio = [
    ["Entradas", "Para abrir o apetite", [["Bruschetta", "Pão italiano, tomate, manjericão e azeite", [["", 24.9]], ["vegetariano"], "bolinho", 0], ["Bolinho de risoto", "Recheado com muçarela, 6 unidades", [["", 32]], ["compartilhar"], "bolinho", 1]]],
    ["Massas", "Massa fresca feita na casa", [["Espaguete ao sugo", "Molho de tomate, manjericão e parmesão", [["", 42.9]], ["vegetariano", "mais-pedido"], "massa", 1], ["Fettuccine ao funghi", "Cogumelos frescos e creme", [["", 54.9]], [], "massa", 0], ["Lasanha da nonna", "Carne, molho branco e gratinado", [["1 pessoa", 39.9], ["2 pessoas", 72]], ["mais-pedido"], null, 0]]],
    ["Pizzas", "Forno a lenha", [["Margherita", "Muçarela, tomate e manjericão", [["Broto", 38], ["Grande", 62]], ["vegetariano"], "pizza", 1], ["Calabresa", "Calabresa artesanal e cebola", [["Broto", 39], ["Grande", 64]], ["picante"], "pizza", 0]]],
    ["Saladas", "", [["Caprese", "Tomate, muçarela de búfala e pesto", [["", 36]], ["vegetariano", "sem-gluten"], "salada", 0]]],
    ["Sobremesas", "", [["Tiramisù", "Café, mascarpone e cacau", [["", 26]], ["novidade"], "doce", 1]]],
    ["Bebidas", "", [["Soda italiana", "Limão siciliano, maçã verde ou morango", [["", 16]], [], "drink", 0], ["Suco natural", "Laranja, abacaxi ou uva", [["300 ml", 11], ["500 ml", 15]], [], "drink", 0], ["Vinho da casa", "Taça de tinto ou branco", [["Taça", 24], ["Garrafa", 98]], [], null, 0]]],
  ];
  const semearCardapio = (r, cats) => cats.forEach(([n, d, itens], i) => {
    const c = Number(db.prepare("INSERT INTO menu_categories (restaurant_id,name,description,sort) VALUES (?,?,?,?)").run(r, n, d || null, i).lastInsertRowid);
    itens.forEach(([nome, desc, precos, tags, foto, dest], k) => db.prepare("INSERT INTO menu_items (restaurant_id,category_id,name,description,prices,tags,image,featured,sort,active) VALUES (?,?,?,?,?,?,?,?,?,?)").run(r, c, nome, desc, JSON.stringify(precos.map(([label, price]) => ({ label, price }))), JSON.stringify(tags), foto ? F[foto] : null, dest, k, nome === "Vinho da casa" ? 0 : 1));
  });
  semearCardapio(R, cardapio);
  for (const s of ["burger-do-bairro", "peixaria-mar-aberto", "boteco-estrela"]) semearCardapio(rid[s], cardapio.slice(0, 2));

  /* visitas e cliques com origem */
  const ev = db.prepare("INSERT INTO events (restaurant_id,page,kind,target,label,day,ts,device,referrer,utm_source,utm_medium,utm_campaign,utm_content,visitor) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  const ORIG = [[0.24, null, "instagram.com"], [0.36, ["instagram", "bio", "links"], "instagram.com"], [0.56, ["plaquinha", "qr", "salao"], null], [0.66, ["qrcode", "qr", "cardapio"], null], [0.78, ["ig", "paid_social", "festival_de_massas"], null], [0.86, ["google", "cpc", "18822001"], "google.com"], [0.92, ["whatsapp", "mensagem", "marmita_do_dia"], null], [1, null, null]];
  const CLIQ = [["menu", "Cardápio do salão"], ["delivery_proprio", "Pedir pelo delivery"], ["ifood", "Pedir no iFood"], ["reservas", "Reservar mesa"], ["wifi", "Wi-Fi grátis"], ["instagram", "Instagram"], ["maps", "Como chegar"], ["reserva", "Reserva solicitada"], ["marmita", "Pedido de marmita"], ["avaliacao", "NPS 10"], ["wifi_lead", "Cadastro Wi-Fi"], ["google_review", "Avaliar no Google (pós-NPS)"]];
  const pratosN = cardapio.flatMap(c => c[2].map(i => i[0]));
  db.exec("BEGIN");
  for (const [slug, base] of [["cantina-da-praca", 46], ["peixaria-mar-aberto", 17], ["boteco-estrela", 23]]) for (let d = 0; d < 66; d++) {
    const day = dia(-d), wd = new Date(day).getUTCDay(), n = Math.round(base * (1 - d / 160) * (0.7 + rnd() * 0.6) * ([0, 5, 6].includes(wd) ? 1.45 : 1));
    for (let i = 0; i < n; i++) {
      const p = rnd(), [, u, ref] = ORIG.find(o => p <= o[0]), v = hex(8), ts = Date.parse(day) + i * 6e4, dev = rnd() < 0.88 ? "celular" : rnd() < 0.8 ? "computador" : "tablet", pg = um(["hub", "hub", "menu", "menu", "menu", "salao", "site", "reservas", "marmita", "wifi", "avaliar"]);
      const put = (k, t, l, page) => ev.run(rid[slug], page, k, t, l, day, ts, dev, k === "view" ? ref : null, u?.[0] ?? null, u?.[1] ?? null, u?.[2] ?? null, null, v);
      put("view", null, null, pg);
      if (rnd() < 0.62) { const c = CLIQ[Math.min(CLIQ.length - 1, Math.floor(rnd() ** 1.5 * CLIQ.length))]; put("click", c[0], c[1], pg); }
      if (pg === "menu" && rnd() < 0.7) put("click", "item", um(pratosN), "menu");
    }
  }
  db.exec("COMMIT");

  /* clientes, reservas, avaliações, marmitas */
  const NOMES = ["Marina Alves", "Paulo Teixeira", "Júlia Campos", "Rafael Dias", "Sônia Prado", "Caio Martins", "Helena Rocha", "Tiago Lopes", "Bia Fonseca", "Otávio Reis", "Lara Pires", "Vitor Sales", "Nina Barros", "Igor Melo", "Elisa Couto", "Renan Vaz", "Clara Dutra", "Davi Moura"];
  const cid = NOMES.map((n, i) => {
    const src = [["wifi"], ["wifi", "reserva"], ["reserva"], ["wifi", "avaliacao"], ["marmita"], ["wifi", "reserva", "avaliacao"]][i % 6], mk = i % 3 !== 1 ? 1 : 0, at = quando(i * 2.3 + 1);
    const c = Number(db.prepare("INSERT INTO contacts (restaurant_id,phone,name,marketing,marketing_at,sources,visits,first_seen,last_seen,notes,address) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(R, fone(i), n, mk, mk ? at : null, JSON.stringify(src), src.includes("wifi") ? 1 + (i * 7) % 6 : 1, quando(i * 5 + 20), at, i === 0 ? "Prefere mesa na calçada. Aniversário em março." : null, src.includes("marmita") ? "Rua das Flores, 45 — Centro" : null).lastInsertRowid);
    for (const s of src) db.prepare("INSERT INTO consents (restaurant_id,contact_id,source,name,phone,terms,marketing,version,created_at) VALUES (?,?,?,?,?,1,?,?,?)").run(R, c, s, n, fone(i), mk, "2026-11-10", quando(i * 1.4 + 1));
    return c;
  });
  const rs = db.prepare("INSERT INTO reservations (restaurant_id,contact_id,code,name,phone,date,time,people,notes,status,reason,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  [[0, "19:30", 4, "pending", "Aniversário, pode levar bolo?"], [1, "20:00", 2, "confirmed"], [2, "21:00", 6, "pending", "Uma cadeira de bebê"], [3, "20:30", 2, "confirmed"]].forEach(([i, h, p, st, o], k) => rs.run(R, cid[i], ["K7P2M", "R4T9B", "W3H8C", "N6D5F"][k], NOMES[i], fone(i), dia(k < 2 ? 0 : 1), h, p, o || null, st, null, quando(0.2)));
  [[5, 3, "20:00", 8, "confirmed"], [6, 4, "19:00", 3, "pending"]].forEach(([i, d, h, p, st], k) => rs.run(R, cid[i], ["B2X7J", "Y8L4Q"][k], NOMES[i], fone(i), dia(d), h, p, null, st, null, quando(0.5)));
  for (let k = 0; k < 14; k++) rs.run(R, cid[k % 18], hex(3).slice(0, 5).toUpperCase(), NOMES[k % 18], fone(k % 18), dia(-1 - k * 2), um(["12:30", "19:30", "20:00", "21:00"]), 2 + k % 5, null, um(["seated", "seated", "seated", "no_show", "declined"]), null, quando(3 + k * 2));
  const COM = ["Massa perfeita, voltaremos!", "Atendimento excelente, só demorou um pouco.", "Esperamos 50 minutos pela mesa.", "", "Melhor lasanha da cidade.", "Som muito alto para conversar.", "Ambiente lindo.", ""];
  for (let k = 0; k < 64; k++) {
    const nps = k < 6 ? [10, 5, 9, 8, 10, 3][k] : um([10, 10, 10, 9, 9, 9, 8, 8, 7, 6, 4]), n = v => Math.max(1, Math.min(5, Math.round(v + rnd() * 1.4 - 0.7)));
    db.prepare("INSERT INTO feedback (restaurant_id,contact_id,nps,ratings,comment,name,phone,source,status,note,google_clicked,token,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)").run(R, k % 2 ? cid[k % 18] : null, nps, JSON.stringify({ comida: n(nps / 2), atendimento: n(nps / 2), ambiente: n(4.4), tempo: n(nps / 2.5) }), COM[[4, 2, 0, 1, 6, 5][k] ?? k % 8], k % 2 ? NOMES[k % 18] : null, k % 2 ? fone(k % 18) : null, um(["plaquinha", "cardapio", "salao"]), k === 1 ? "new" : k === 5 ? "seen" : k < 4 ? "new" : "resolved", k === 5 ? "Liguei para o cliente e ofereci sobremesa na próxima visita." : null, nps >= 9 && rnd() < 0.5 ? 1 : 0, hex(16), quando(k * 0.45 + 0.1));
  }
  const mm = db.prepare("INSERT INTO marmita_orders (restaurant_id,contact_id,code,day,name,phone,mode,address,payment,change_for,items,qty,total,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  const base = ["Arroz", "Feijão", "Frango assado", "Salada"], mk2 = (s, p, q, it, ex = [], obs = "") => ({ size: s, price: p, qty: q, items: it, extras: ex, notes: obs });
  [[4, "entrega", "Rua das Flores, 45 — Centro", "Pix", null, [mk2("Grande", 25.9, 2, base, [{ name: "Ovo frito", price: 3 }])], 2, 62.8, "novo"], [7, "retirada", null, "Cartão", null, [mk2("Pequena", 19.9, 1, base, [], "Sem cebola")], 1, 19.9, "novo"], [10, "entrega", "Avenida do Sol, 310 — Sé", "Dinheiro", 50, [mk2("Grande", 25.9, 1, ["Arroz", "Feijão", "Frango assado", "Macarrão", "Farofa"])], 1, 30.9, "feito"]]
    .forEach(([i, m, e, pg, tr, it, q, t, st], k) => mm.run(R, cid[i], ["M3K8P", "T6R2W", "C9H4N"][k], dia(0), NOMES[i], fone(i), m, e, pg, tr, JSON.stringify(it), q, t, st, quando(0.02 * (k + 1), 24)));
  for (let k = 1; k < 9; k++) mm.run(R, cid[k], hex(3).slice(0, 5).toUpperCase(), dia(-k), NOMES[k], fone(k), "entrega", "Rua das Flores, 45 — Centro", "Pix", null, JSON.stringify([mk2("Grande", 25.9, 2, base)]), 2, 56.8, "feito", quando(k));
  db.prepare("INSERT INTO access_links (restaurant_id,user_id,token_hash,label,created_by,created_at,last_used_at,revoked) VALUES (?,?,?,?,?,?,?,0)").run(R, uid.cliente, hex(32), "Gerente", uid.admin, quando(12), quando(0.4));
  for (let k = 0; k < 9; k++) db.prepare("INSERT INTO ai_usage (restaurant_id,user_id,kind,model,input_tokens,output_tokens,cost_usd) VALUES (?,?,?,?,?,?,?)").run(R, uid.admin, um(["cardapio", "foto", "dados"]), "gpt-5.5", 2100, 700, 0.06);

  /* marketplaces (iFood) */
  const PAG = ["PIX", "CREDIT", "CREDIT", "DEBIT", "MEAL_VOUCHER", "CASH"], mkt = (slug, vol) => {
    const r = rid[slug], at = new Date(Date.now() - 40 * 6e4).toISOString();
    const a = Number(db.prepare("INSERT INTO mkt_accounts (restaurant_id,platform,external_id,name,backfilled,sync) VALUES (?,'ifood',?,?,1,?)").run(r, `${hex(4)}-0000-4000-8000-${hex(6)}`, `${lista.find(x => x[0] === slug)[1]} — Delivery`, JSON.stringify({ last: at, orders: { at }, payouts: { at }, reviews: { at }, events: { at } })).lastInsertRowid);
    const o = db.prepare("INSERT INTO mkt_orders (account_id,restaurant_id,platform,external_id,short_id,created_at,day,hour,weekday,status,raw_status,channel,delivery_by,payment,payment_liability,gross_items,delivery_fee,service_fee,discount_store,discount_platform,fee_commission,fee_payment,fee_delivery,fee_other,net,cancel_reason,cancel_origin) VALUES (?,?,'ifood',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const fe = db.prepare("INSERT INTO mkt_fin_events (account_id,restaurant_id,ukey,name,description,at,day,ref_id,transfer_impact,value,expected_date) VALUES (?,?,?,?,?,?,?,?,1,?,?)");
    let seq = 1000;
    db.exec("BEGIN");
    for (let d = 0; d < 62; d++) for (let k = 0, n = Math.round(vol * (0.7 + rnd() * 0.6) * ([0, 5, 6].includes(new Date(dia(-d)).getUTCDay()) ? 1.4 : 1)); k < n; k++) {
      const h = um([11, 12, 12, 13, 18, 19, 19, 20, 20, 20, 21, 21, 22]), bruto = Math.round((38 + rnd() * 70) * 100) / 100, canc = rnd() < 0.05, com = bruto * 0.12, pag = bruto * 0.032, desc = rnd() < 0.25 ? 8 : 0, ext = hex(8), iso = new Date(Date.parse(`${dia(-d)}T${String(h).padStart(2, "0")}:${String(Math.floor(rnd() * 59)).padStart(2, "0")}:00-03:00`)).toISOString();
      o.run(a, r, ext, String(++seq), iso, dia(-d), h, new Date(dia(-d)).getUTCDay(), canc ? "cancelled" : "concluded", canc ? "CANCELLED" : "CONCLUDED", rnd() < 0.9 ? "IFOOD" : "DIGITAL_CATALOG", um(["platform", "platform", "store", "pickup"]), um(PAG), "IFOOD", bruto, 6.9, 0.99, desc, rnd() < 0.3 ? 6 : 0, canc ? 0 : com, canc ? 0 : pag, canc ? 0 : 0, 0, canc ? 0 : Math.round((bruto + 6.9 - com - pag - desc) * 100) / 100, canc ? um(["Cliente desistiu", "Item em falta", "Demora na entrega"]) : null, canc ? um(["CUSTOMER", "MERCHANT"]) : null);
      if (d < 20 && !canc) { fe.run(a, r, hex(8), "ORDER_PAYMENT", "Pagamento do pedido", iso, dia(-d), ext, bruto, dia(10 - d)); fe.run(a, r, hex(8), "ORDER_COMMISSION", "Comissão", iso, dia(-d), ext, -com, dia(10 - d)); }
    }
    db.exec("COMMIT");
    const py = db.prepare("INSERT INTO mkt_payouts (account_id,restaurant_id,platform,external_id,type,status,amount,payment_date,period_start,period_end) VALUES (?,?,'ifood',?,?,?,?,?,?,?)");
    for (let k = -1; k < 6; k++) py.run(a, r, hex(8), "REPASSE", k < 0 ? "SCHEDULED" : "PAID", 2800 + rnd() * 1500, dia(-k * 7 - 2), dia(-k * 7 - 16), dia(-k * 7 - 10));
    const rv = db.prepare("INSERT INTO mkt_reviews (account_id,restaurant_id,platform,external_id,created_at,day,score,comment,customer,order_short_id,status,reply) VALUES (?,?,'ifood',?,?,?,?,?,?,?,'PUBLISHED',?)");
    const CR = ["Chegou quentinho!", "Muito bom, recomendo.", "Veio faltando o talher.", "Porção generosa.", "Demorou mais que o previsto.", null];
    for (let k = 0; k < 22; k++) { const sc = k === 2 ? 2 : um([5, 5, 5, 4, 4, 3]), c = CR[k % 6]; rv.run(a, r, hex(8), new Date(Date.now() - k * 30 * 36e5).toISOString(), dia(-Math.floor(k * 1.25)), sc, c, um(["Marina", "Caio", "Lara", "Igor", "Elisa"]), String(1100 + k), c && k > 5 ? "Obrigado pelo retorno! Esperamos você de novo." : null); }
  };
  mkt("cantina-da-praca", 14); mkt("boteco-estrela", 8);
  return { rid, uid };
}
