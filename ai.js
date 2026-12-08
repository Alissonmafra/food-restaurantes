// IA do cardápio (OpenAI). Configuração no .env: OPENAI_API_KEY, OPENAI_MODEL (padrão gpt-5.5), OPENAI_IMAGE_MODEL (padrão gpt-image-2).
// Sem chave, as funções de IA ficam desligadas e o painel mostra só as opções manuais.
import { db } from "./db.js";
import { MENU_TAGS } from "./settings.js";

const KEY = () => process.env.OPENAI_API_KEY || "";
const BASE = () => (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const MODEL = () => process.env.OPENAI_MODEL || "gpt-5.5";
const IMAGE_MODEL = () => process.env.OPENAI_IMAGE_MODEL || "gpt-image-2";
export const aiEnabled = () => !!KEY();

// US$ por 1M de tokens: entrada, saída (mesma tabela do LinkBio, conferida em 2026-10-17). Imagem: custo fixo estimado por foto 1024² qualidade média.
const PRICES = { "gpt-5.5": [5, 30], "gpt-5.4-mini": [0.75, 4.5], "gpt-4.1": [2, 8] };
const IMAGE_COST = Number(process.env.AI_IMAGE_COST || 0.053);
const priceOf = m => PRICES[m] || PRICES[String(m).replace(/-\d{4}-\d{2}-\d{2}$/, "")] || null;
const logUse = db.prepare("INSERT INTO ai_usage (restaurant_id, user_id, kind, model, input_tokens, output_tokens, cost_usd, ok, error) VALUES (?,?,?,?,?,?,?,?,?)");
function record(ctx, kind, model, inTok, outTok, cost, err) {
  try { logUse.run(ctx.rid ?? null, ctx.uid ?? null, kind, model, inTok, outTok, cost, err ? 0 : 1, err ? String(err).slice(0, 300) : null); } catch { /* o log não pode quebrar a IA */ }
}
export class AiError extends Error {}

async function chat(ctx, kind, { system, content, schema, name }) {
  if (!aiEnabled()) throw new AiError("A IA não está configurada no servidor.");
  const res = await fetch(`${BASE()}/chat/completions`, {
    method: "POST", signal: AbortSignal.timeout(180000),
    headers: { Authorization: `Bearer ${KEY()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL(), messages: [{ role: "system", content: system }, { role: "user", content }],
      response_format: { type: "json_schema", json_schema: { name, schema, strict: true } } }),
  });
  const j = await res.json().catch(() => ({}));
  const u = j.usage || {};
  const p = priceOf(j.model || MODEL());
  const cost = p ? ((u.prompt_tokens || 0) * p[0] + (u.completion_tokens || 0) * p[1]) / 1e6 : 0;
  if (!res.ok) {
    const msg = j.error?.message || `erro ${res.status}`;
    record(ctx, kind, MODEL(), 0, 0, 0, msg);
    if (res.status === 429) throw new AiError("A IA está ocupada ou sem crédito. Tente de novo em instantes.");
    throw new AiError(`A IA não respondeu (${msg.slice(0, 120)}).`);
  }
  const ch = j.choices?.[0];
  if (ch?.message?.refusal) { record(ctx, kind, MODEL(), u.prompt_tokens, u.completion_tokens, cost, "recusa"); throw new AiError("A IA recusou este pedido."); }
  if (ch?.finish_reason === "length") { record(ctx, kind, MODEL(), u.prompt_tokens, u.completion_tokens, cost, "incompleta"); throw new AiError("A resposta da IA veio incompleta. Tente com menos páginas por vez."); }
  record(ctx, kind, MODEL(), u.prompt_tokens || 0, u.completion_tokens || 0, cost, null);
  return { data: JSON.parse(ch.message.content), cost };
}

/* ---------- Montar cardápio ---------- */
const TAG_IDS = MENU_TAGS.map(t => t.id);
const MENU_SCHEMA = {
  type: "object", additionalProperties: false, required: ["categories", "notes"],
  properties: {
    notes: { type: "string", description: "Avisos curtos para quem vai revisar (preços ilegíveis, itens duvidosos). Vazio se nada." },
    categories: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["name", "description", "items"],
      properties: {
        name: { type: "string" }, description: { type: "string" },
        items: { type: "array", items: {
          type: "object", additionalProperties: false, required: ["name", "description", "subgroup", "prices", "tags", "image_url", "photo"],
          properties: {
            name: { type: "string" }, description: { type: "string" }, subgroup: { type: "string" },
            image_url: { type: "string", description: "URL da foto DESTE item, copiada exatamente da lista de imagens da página; vazio se não houver" },
            photo: { type: "object", additionalProperties: false, required: ["img", "x", "y", "w", "h"], description: "Onde está a foto DESTE prato nas imagens enviadas. img=-1 se não houver foto.",
              properties: { img: { type: "integer", description: "Número da imagem (0 = primeira); -1 = sem foto" }, x: { type: "number" }, y: { type: "number" }, w: { type: "number" }, h: { type: "number" } } },
            prices: { type: "array", items: { type: "object", additionalProperties: false, required: ["label", "price"],
              properties: { label: { type: "string", description: "Vazio para preço único; senão o tamanho/variação (P, M, G, Meia, Inteira, 1 pessoa…)" }, price: { type: "number" } } } },
            tags: { type: "array", items: { type: "string", enum: TAG_IDS } },
          } } },
      } } },
  },
};
const MENU_RULES = `Você monta cardápios digitais de restaurantes brasileiros para a agência.
Regras:
- Escreva em português do Brasil. Nomes com a grafia correta e capitalização normal (não tudo em maiúsculas).
- PREÇOS: nunca invente. Use só os preços que aparecem no material. Preço ilegível ou ausente = lista de preços vazia (e avise em notes).
- Vários tamanhos/variações viram vários preços com label (ex.: Meia/Inteira, P/M/G, 1 pessoa/2 pessoas). Promoção: use o preço promocional.
- Agrupe em categorias na ordem em que aparecem (ou na ordem natural: entradas, pratos, lanches, porções, sobremesas, bebidas).
- subgroup: só quando o material agrupa itens dentro da categoria (ex.: "Cervejas long neck"); senão vazio.
- tags: só quando for evidente (vegetariano, vegano, sem glúten, picante; carne/frango/peixe/frutos-do-mar pelo ingrediente principal).
- Não repita o mesmo item. Ignore informações que não são do cardápio (endereço, telefone, taxa de entrega, avaliações).
- photo: quando as imagens enviadas (prints/fotos do cardápio) mostram a FOTO do prato junto do item, informe img (número da imagem) e a caixa só da foto do prato
  (x, y = canto superior esquerdo; w, h = largura e altura), em frações de 0 a 1 do tamanho da imagem. Sem texto, preço ou botões dentro da caixa.
  Item sem foto visível → img = -1 e o resto 0. Se o mesmo prato aparece em mais de um print, use a foto mais nítida.
- Prints de aplicativos (iFood, Anota AI etc.) costumam repetir itens na rolagem: não duplique.
- image_url: só quando houver lista de imagens da página e uma delas for claramente a foto do item (pelo texto alternativo ou pela posição). Copie a URL exatamente; nunca invente. Logo, banner e ícones não são foto de item.`;

export async function buildMenu(ctx, { files = [], text = "", pageText = "", mode = "extract", improve = false, restaurant = "", style = "" }) {
  const parts = [];
  const task = mode === "create"
    ? `Crie uma SUGESTÃO de cardápio para o restaurante "${restaurant}"${style ? ` (${style})` : ""} a partir da descrição abaixo. Itens coerentes com o tipo de casa, descrições apetitosas e curtas. Deixe os preços vazios, a não ser que a descrição informe. Em notes, diga que é uma sugestão para revisar.`
    : `Extraia o cardápio completo do material abaixo (fotos/PDF do cardápio impresso, texto ou página da web) para o restaurante "${restaurant}" (o material pode trazer outro nome de loja ou marca; não comente isso).${improve ? " Para itens SEM descrição, escreva uma descrição curta e apetitosa (até 120 caracteres) usando só o que o nome indica, sem inventar ingredientes improváveis. Itens que já têm descrição: mantenha o sentido, só corrija a escrita." : " Mantenha as descrições como estão no material (só corrija erros óbvios); item sem descrição fica com descrição vazia."}`;
  parts.push({ type: "text", text: task });
  if (text) parts.push({ type: "text", text: `Texto informado:\n${text.slice(0, 40000)}` });
  if (pageText) parts.push({ type: "text", text: `Conteúdo da página:\n${pageText.slice(0, 130000)}` });
  for (const [n, f] of files.entries()) {
    parts.push({ type: "text", text: `Imagem ${n}:` });
    if (f.mime === "application/pdf") parts.push({ type: "file", file: { filename: f.name || "cardapio.pdf", file_data: `data:application/pdf;base64,${f.data.toString("base64")}` } });
    else parts.push({ type: "image_url", image_url: { url: `data:${f.mime};base64,${f.data.toString("base64")}`, detail: "high" } });
  }
  const { data, cost } = await chat(ctx, mode === "create" ? "cardapio_criar" : "cardapio_extrair", { system: MENU_RULES, content: parts, schema: MENU_SCHEMA, name: "cardapio" });
  return { ...data, cost };
}

/* ---------- Descrição de um item ---------- */
export async function describeItem(ctx, { name, category, description, restaurant, style }) {
  const schema = { type: "object", additionalProperties: false, required: ["description"], properties: { description: { type: "string" } } };
  const { data, cost } = await chat(ctx, "descricao", {
    name: "descricao", schema,
    system: "Você escreve descrições de cardápio em português do Brasil: curtas (até 140 caracteres), apetitosas, concretas, sem exageros, sem emojis, sem preço. Não invente ingredientes que o nome não sugira; se houver descrição atual, mantenha os ingredientes dela.",
    content: [{ type: "text", text: `Restaurante: ${restaurant}${style ? ` (${style})` : ""}\nCategoria: ${category || "-"}\nItem: ${name}\nDescrição atual: ${description || "(nenhuma)"}` }],
  });
  return { description: String(data.description || "").slice(0, 600), cost };
}

/* ---------- Foto de um item ---------- */
export async function photoItem(ctx, { name, category, description, style }) {
  if (!aiEnabled()) throw new AiError("A IA não está configurada no servidor.");
  const prompt = `Fotografia gastronômica profissional de "${name}"${category ? ` (${category})` : ""}${description ? `: ${description}` : ""}. ${style ? `Ambiente: ${style}. ` : ""}Servido de forma apetitosa e realista, como no restaurante, louça adequada ao prato, luz natural suave, foco nítido, ângulo de 45°, estilo editorial de revista de gastronomia, cores vivas. Sem texto, sem letras, sem logotipo, sem marca d'água, sem pessoas.`;
  const res = await fetch(`${BASE()}/images/generations`, {
    method: "POST", signal: AbortSignal.timeout(180000),
    headers: { Authorization: `Bearer ${KEY()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: IMAGE_MODEL(), prompt, size: "1024x1024", quality: "medium" }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.data?.[0]?.b64_json) {
    const msg = j.error?.message || `erro ${res.status}`;
    record(ctx, "foto", IMAGE_MODEL(), 0, 0, 0, msg);
    if (res.status === 429) throw new AiError("A IA está ocupada ou sem crédito. Tente de novo em instantes.");
    throw new AiError(`Não foi possível gerar a foto (${msg.slice(0, 120)}).`);
  }
  record(ctx, "foto", IMAGE_MODEL(), 0, 0, IMAGE_COST, null);
  return { buffer: Buffer.from(j.data[0].b64_json, "base64"), cost: IMAGE_COST };
}

/* ---------- Fundo da plaquinha / display ---------- */
export async function plaqueBackground(ctx, { restaurant, prompt, style }) {
  if (!aiEnabled()) throw new AiError("A IA não está configurada no servidor.");
  const full = `Foto vertical para o fundo de um display de mesa do restaurante "${restaurant}". ${prompt || "Os pratos da casa em destaque, ambiente acolhedor."} ${style ? `Estilo da casa: ${style}. ` : ""}Fotografia gastronômica profissional, iluminação dramática e quente, fundo escuro com profundidade de campo (bokeh), composição com o assunto principal na parte de baixo e área mais limpa no centro, cores ricas. Sem texto, sem letras, sem logotipo, sem QR Code, sem marca d'água, sem pessoas.`;
  const res = await fetch(`${BASE()}/images/generations`, {
    method: "POST", signal: AbortSignal.timeout(180000),
    headers: { Authorization: `Bearer ${KEY()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: IMAGE_MODEL(), prompt: full, size: "1024x1536", quality: "high" }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.data?.[0]?.b64_json) {
    const msg = j.error?.message || `erro ${res.status}`;
    record(ctx, "fundo_plaquinha", IMAGE_MODEL(), 0, 0, 0, msg);
    if (res.status === 429) throw new AiError("A IA está ocupada ou sem crédito. Tente de novo em instantes.");
    throw new AiError(`Não foi possível gerar o fundo (${msg.slice(0, 120)}).`);
  }
  const cost = IMAGE_COST * 4;
  record(ctx, "fundo_plaquinha", IMAGE_MODEL(), 0, 0, cost, null);
  return { buffer: Buffer.from(j.data[0].b64_json, "base64"), cost };
}

/* ---------- Dados do restaurante ---------- */
import { LINK_TYPES, FONTS, SECTION_TYPES } from "./settings.js";
const LINK_IDS = LINK_TYPES.map(t => t.type);
const DADOS_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["tagline", "description", "phone", "whatsapp", "instagram", "email", "address", "maps_query", "hours", "hours_note", "company", "cnpj", "seo_title", "seo_description", "links", "notes"],
  properties: {
    tagline: { type: "string", description: "Frase curta e marcante (até 80 caracteres)" },
    description: { type: "string", description: "1 a 2 frases sobre a casa (até 280 caracteres)" },
    phone: { type: "string" }, whatsapp: { type: "string", description: "Só se aparecer no material" },
    instagram: { type: "string", description: "Só o @usuario, sem link" }, email: { type: "string" },
    address: { type: "string", description: "Rua, número — bairro, cidade/UF" },
    maps_query: { type: "string", description: "Nome do restaurante + cidade, para achar no Google Maps" },
    hours: { type: "array", items: { type: "object", additionalProperties: false, required: ["days", "time"], properties: { days: { type: "string" }, time: { type: "string" } } } },
    hours_note: { type: "string" }, company: { type: "string", description: "Razão social, se aparecer" }, cnpj: { type: "string" },
    seo_title: { type: "string", description: "Até 60 caracteres: nome + o que é + bairro/cidade" },
    seo_description: { type: "string", description: "Até 155 caracteres, convidativa" },
    links: { type: "array", items: { type: "object", additionalProperties: false, required: ["type", "url", "label"], properties: { type: { type: "string", enum: LINK_IDS }, url: { type: "string" }, label: { type: "string" } } } },
    notes: { type: "string", description: "O que não foi encontrado e precisa ser preenchido à mão" },
  },
};
export async function aiDados(ctx, { restaurant, sources, text }) {
  const parts = [{ type: "text", text: `Preencha os dados do restaurante "${restaurant}" a partir das fontes abaixo.` }];
  for (const s of sources) parts.push({ type: "text", text: `Fonte (${s.label}):\n${s.content.slice(0, 30000)}` });
  if (text) parts.push({ type: "text", text: `Informações digitadas pela agência:\n${text.slice(0, 8000)}` });
  const { data, cost } = await chat(ctx, "dados", {
    name: "dados", schema: DADOS_SCHEMA, content: parts,
    system: `Você preenche o cadastro de restaurantes da agência, em português do Brasil.
Regras: NUNCA invente contato, endereço, horário, CNPJ ou link: use só o que está nas fontes; o que não estiver lá fica vazio e vai em notes.
Frase curta, descrição e SEO você PODE escrever (convidativos, sem exagero, sem emojis), baseados no que as fontes dizem da casa.
Horários: agrupe dias iguais ("Segunda a sexta" / "11h às 15h"). Links: só os que aparecem (iFood → ifood, cardápio próprio/CardápioWeb → delivery_proprio, WhatsApp → whatsapp, grupo → grupo_vip, reservas → reserva), com o texto do botão (ex.: "Pedir no iFood"). Inclua também o link de "avaliar no Google" (g.page/…/review) se existir; o link do Google Maps não precisa.`,
  });
  return { ...data, cost };
}

/* ---------- Visual ---------- */
const VISUAL_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["bg", "surface", "text", "primary", "primary_text", "accent", "header_bg", "header_text", "heading_font", "body_font", "explanation"],
  properties: {
    bg: { type: "string", description: "Fundo da página, #rrggbb" }, surface: { type: "string", description: "Fundo dos cartões, #rrggbb" },
    text: { type: "string", description: "Texto principal, contraste alto com bg e surface" },
    primary: { type: "string", description: "Cor dos botões principais e destaques" }, primary_text: { type: "string", description: "Texto sobre primary" },
    accent: { type: "string", description: "Cor de apoio (selos, preços em fundo escuro, detalhes)" },
    header_bg: { type: "string", description: "Fundo do topo e das faixas escuras" }, header_text: { type: "string", description: "Texto sobre header_bg" },
    heading_font: { type: "string", enum: FONTS }, body_font: { type: "string", enum: FONTS },
    explanation: { type: "string", description: "1 frase explicando a escolha" },
  },
};
export async function aiVisual(ctx, { restaurant, prompt, about, logo }) {
  const parts = [{ type: "text", text: `Restaurante: ${restaurant}${about ? `\nSobre: ${about}` : ""}\nPedido do visual: ${prompt || "(nenhum: use a logo e o tipo de casa)"}${logo ? "\nA logo vai em anexo: use as cores dela como base da paleta." : ""}` }];
  if (logo) parts.push({ type: "image_url", image_url: { url: `data:image/png;base64,${logo.toString("base64")}`, detail: "low" } });
  const { data, cost } = await chat(ctx, "visual", {
    name: "visual", schema: VISUAL_SCHEMA, content: parts,
    system: `Você é designer de marcas de restaurantes. Crie a paleta e as fontes do site, do cardápio digital e da página de links.
Regras: cores em #rrggbb; contraste de leitura alto (texto x fundo ≥ 4.5:1; texto do botão x botão ≥ 4.5:1); visual coerente com o tipo de casa e com o pedido;
fundo claro e limpo ou escuro e sofisticado conforme o pedido; fonte de título com personalidade e fonte de texto muito legível (escolha só da lista).`,
  });
  return { theme: data, cost };
}

/* ---------- Site ---------- */
export async function aiSite(ctx, { restaurant, prompt, info, targets, items, galleryCount }) {
  const SEC_ENUM = SECTION_TYPES.map(t => t.type);
  const cta = { type: "object", additionalProperties: false, required: ["label", "target"], properties: { label: { type: "string" }, target: { type: "string", enum: ["", ...targets] } } };
  const schema = {
    type: "object", additionalProperties: false, required: ["eyebrow", "title", "text", "cta1", "cta2", "sections", "seo_title", "seo_description"],
    properties: {
      eyebrow: { type: "string", description: "Texto pequeno acima do título (bairro · cidade, ou tipo de casa)" },
      title: { type: "string", description: "Título do topo: forte, até 70 caracteres" }, text: { type: "string", description: "1 a 2 frases" },
      cta1: cta, cta2: cta, seo_title: { type: "string" }, seo_description: { type: "string" },
      sections: { type: "array", items: { type: "object", additionalProperties: false, required: ["type", "nav", "title", "text", "dark", "cta", "item_ids", "card_texts"],
        properties: { type: { type: "string", enum: SEC_ENUM }, nav: { type: "string", description: "Nome curto no menu do topo, ou vazio" }, title: { type: "string" }, text: { type: "string" },
          dark: { type: "boolean" }, cta: cta,
          item_ids: { type: "array", items: { type: "integer" }, description: "Só para type=cards: ids de itens do cardápio COM FOTO (3 ou 4)" },
          card_texts: { type: "array", items: { type: "string" }, description: "Só para type=cards: frase curta para cada item, na mesma ordem" } } } },
    },
  };
  const { data, cost } = await chat(ctx, "site", {
    name: "site", schema,
    content: [{ type: "text", text: `Restaurante: ${restaurant}\nDados: ${info}\nPedido: ${prompt || "(livre)"}\nFotos do espaço disponíveis: ${galleryCount}\nItens do cardápio (id | categoria | nome | tem foto):\n${items || "(cardápio vazio)"}` }],
    system: `Você monta sites de uma página para restaurantes (agência), em português do Brasil, com foco em fazer a pessoa pedir, reservar ou visitar.
Estrutura recomendada (adapte ao pedido): "highlights" logo depois do topo (deixe card_texts vazio: os ícones saem sozinhos), 1-2 seções "cards" com pratos que têm foto
(item_ids reais da lista, 3 ou 4 por seção), "about" se houver história/diferencial, "gallery" e um "banner" (frase forte + botão) SÓ se houver fotos do espaço,
"order" se houver links de pedido, "location", "review". Use dark=true em 1 ou 2 seções para alternar o ritmo (nunca em highlights/banner).
Botões: use só os destinos da lista; "sec:N" rola até a N-ésima seção (0 = primeira). O botão principal do topo leva ao pedido ou à reserva quando existirem.
Não invente fatos (prêmios, anos de história, ingredientes). Textos curtos, calorosos e concretos. Sem emojis.`,
  });
  return { ...data, cost };
}
