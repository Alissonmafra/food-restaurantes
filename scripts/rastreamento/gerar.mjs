// Guia de rastreamento (Google Tag Manager) das páginas do Food: eventos, botões, campos e como configurar.
//   node scripts/rastreamento/gerar.mjs [pasta de saída]   (padrão: ~/Downloads)
import { chromium } from "playwright";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
process.chdir(ROOT);
const { LINK_TYPES } = await import("../../settings.js");
const { CHANNELS } = await import("../../public/assets/canais.js");
const OUT = path.resolve(process.argv[2] || path.join(os.homedir(), "Downloads"), "rastreamento-food-gtm.pdf");
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const code = s => `<code>${esc(s)}</code>`;
const tabela = (cab, linhas) => `<table><thead><tr>${cab.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

const PEDIDO = LINK_TYPES.filter(t => t.group === "pedido").map(t => t.type);
const REGEX_PEDIDO = `^(${PEDIDO.join("|")})$`;

// valores de click_target que não vêm de links cadastrados
const AUTOMATICOS = [
  ["menu", "Cardápio do salão / Ver cardápio", "Página de links, site, salão, Wi-Fi, reserva"],
  ["marmita", "Pedir marmita do dia", "Página de links e site"],
  ["reservas", "Reservar mesa", "Página de links, site e menu do site"],
  ["wifi", "Wi-Fi grátis", "Página de links, salão e site"],
  ["wifi_open", "Wi-Fi (abre o cadastro na própria página)", "Cardápio: topo e rodapé"],
  ["avaliar", "Avalie sua experiência (avaliação interna)", "Página de links, salão, cardápio"],
  ["google_review", "Avaliar no Google", "Links, salão, cardápio, Wi-Fi, fim da avaliação, site"],
  ["maps", "Como chegar / Abrir no Google Maps", "Página de links e site (botão e barra fixa)"],
  ["links", "Página de links (botão do site)", "Site"],
  ["secao", "Rolar até uma seção do site", "Site"],
];
const SUFIXOS = [["(cardápio)", "botão no topo do cardápio"], ["(botão flutuante)", "botão fixo que acompanha a rolagem no cardápio"], ["(item)", "dentro da janela de um prato"], ["(cardápio topo)", "convite para avaliar no topo do cardápio"], ["(fixo)", "convite para avaliar fixo na tela do cardápio"], ["(cardápio fim)", "cartão de avaliação no fim do cardápio"], ["(salão)", "página do QR da mesa"], ["(site)", "seções do site"], ["(topo)", "primeira tela do site"], ["(barra)", "barra fixa do site no celular"], ["(menu do site)", "menu de navegação do site"], ["(localização)", "bloco Onde estamos"], ["(rodapé)", "rodapé"], ["(Wi-Fi)", "tela do Wi-Fi depois do cadastro"], ["(reserva)", "tela de reserva enviada"], ["(pós-NPS)", "fim da avaliação interna, para nota 9 ou 10"], ["(pós-NPS, discreto)", "fim da avaliação, para as outras notas"]];

const EVENTOS = [
  ["food_click", "Clique em qualquer botão ou link rastreado de qualquer página", "click_target, click_label, click_url", "Base para os gatilhos de clique (pedido, WhatsApp, rotas…)."],
  ["wifi_lead", "Cliente se cadastrou no Wi-Fi", "marketing_optin (true/false)", "Meta: CompleteRegistration · GA4: sign_up"],
  ["reserva_solicitada", "Pedido de reserva enviado (antes da confirmação do restaurante)", "reserva_pessoas", "Meta: Schedule · GA4: generate_lead (tipo = reserva) · Google Ads: conversão Reserva"],
  ["marmita_pedido", "Pedido de marmita enviado para o WhatsApp do restaurante", "marmita_qtd, value, currency (BRL)", "Meta: Purchase com valor · GA4: purchase · Google Ads: conversão com valor"],
  ["menu_item_view", "Cliente abriu um prato no cardápio", "item_name, item_category", "Meta: ViewContent · GA4: view_item"],
  ["avaliacao_enviada", "Avaliação interna (NPS) enviada", "nps (0 a 10)", "Evento personalizado (pesquisa de satisfação)"],
];
const VARS = [
  ["food_restaurante", "Endereço curto do restaurante (ex.: cantina-da-praca)", "todas"],
  ["food_restaurante_nome", "Nome do restaurante", "todas"],
  ["food_pagina", "links, cardapio, site, salao, wifi, reservas, marmita, avaliar", "todas"],
  ["click_target", "Tipo do botão (tabela do capítulo 4)", "food_click"],
  ["click_label", "Texto do botão + onde ele fica, ex.: Pedir no iFood (cardápio)", "food_click"],
  ["click_url", "Endereço de destino (já com UTM)", "food_click"],
  ["marketing_optin", "Aceitou receber promoções", "wifi_lead"],
  ["reserva_pessoas", "Quantidade de pessoas", "reserva_solicitada"],
  ["marmita_qtd", "Quantidade de marmitas", "marmita_pedido"],
  ["value", "Total do pedido em reais, com a taxa de entrega quando houver (vazio se a marmita não tiver preço cadastrado)", "marmita_pedido"],
  ["currency", "BRL", "marmita_pedido"],
  ["item_name", "Nome do prato", "menu_item_view"],
  ["item_category", "Categoria do prato", "menu_item_view"],
  ["nps", "Nota de 0 a 10", "avaliacao_enviada"],
  ["user_data", "Objeto pronto para as Conversões Otimizadas do Google Ads (telefone, nome e sobrenome em SHA-256)", "formulários (cap. 8)"],
  ["user_data.sha256_phone_number", "WhatsApp em SHA-256, formato do Google (+5531…)", "formulários"],
  ["user_data.address.sha256_first_name", "Primeiro nome em SHA-256", "formulários"],
  ["user_data.address.sha256_last_name", "Último sobrenome em SHA-256", "formulários"],
  ["meta_user_data.ph", "WhatsApp em SHA-256, formato da Meta (5531…, sem +)", "formulários"],
  ["meta_user_data.fn", "Primeiro nome em SHA-256", "formulários"],
  ["meta_user_data.ln", "Último sobrenome em SHA-256", "formulários"],
  ["meta_user_data.country", "País (br) em SHA-256", "formulários"],
];
const GATILHOS = [
  ["Food · Clique para pedir", "Evento personalizado", "food_click", `click_target · corresponde à regex · ${code(REGEX_PEDIDO)}`],
  ["Food · Clique no WhatsApp", "Evento personalizado", "food_click", `click_target · é igual a · ${code("whatsapp")}`],
  ["Food · Como chegar", "Evento personalizado", "food_click", `click_target · é igual a · ${code("maps")}`],
  ["Food · Avaliar no Google", "Evento personalizado", "food_click", `click_target · é igual a · ${code("google_review")}`],
  ["Food · Redes sociais", "Evento personalizado", "food_click", `click_target · corresponde à regex · ${code("^(instagram|tiktok|youtube)$")}`],
  ["Food · Ligou", "Evento personalizado", "food_click", `click_target · é igual a · ${code("telefone")}`],
  ["Food · Grupo VIP", "Evento personalizado", "food_click", `click_target · é igual a · ${code("grupo_vip")}`],
  ["Food · Cadastro Wi-Fi", "Evento personalizado", "wifi_lead", "Todos os eventos personalizados"],
  ["Food · Reserva solicitada", "Evento personalizado", "reserva_solicitada", "Todos os eventos personalizados"],
  ["Food · Pedido de marmita", "Evento personalizado", "marmita_pedido", "Todos os eventos personalizados"],
  ["Food · Prato aberto", "Evento personalizado", "menu_item_view", "Todos os eventos personalizados"],
  ["Food · Avaliação enviada", "Evento personalizado", "avaliacao_enviada", "Todos os eventos personalizados"],
];
const TAGS = [
  ["Clique para pedir", "InitiateCheckout", "clique_pedido (params: plataforma = {{DLV - click_target}}, botao = {{DLV - click_label}})", "Clique para pedir"],
  ["Clique no WhatsApp", "Contact", "contato_whatsapp", "WhatsApp (secundária)"],
  ["Reserva solicitada", "Schedule", "generate_lead (tipo = reserva, pessoas = {{DLV - reserva_pessoas}})", "Reserva"],
  ["Pedido de marmita", "Purchase (value = {{DLV - value}}, currency = BRL)", "purchase (value, currency)", "Pedido de marmita (com valor)"],
  ["Cadastro Wi-Fi", "CompleteRegistration", "sign_up (method = wifi)", "Opcional"],
  ["Prato aberto", "ViewContent (content_name = {{DLV - item_name}})", "view_item", "—"],
  ["Como chegar", "FindLocation", "como_chegar", "Opcional (visita à loja)"],
  ["Avaliar no Google / Avaliação enviada", "evento personalizado", "avaliacao_google / avaliacao_enviada", "—"],
];
const CAMPOS = [
  ["Wi-Fi (/wifi e janela no cardápio)", "Nome · WhatsApp · Aceite da política (obrigatório) · Aceito promoções (opcional)", "wifi_lead", "Nome e WhatsApp criptografados · marketing_optin"],
  ["Reservas (/reservas)", "Data · Pessoas · Horário · Nome · WhatsApp · Observações · Aceite da política · Aceito promoções", "reserva_solicitada", "Nome e WhatsApp criptografados · reserva_pessoas"],
  ["Marmita do dia (/marmita)", "Tamanho · Pratos · Adicionais · Observação · Quantidade · Nome · WhatsApp · Entrega ou retirada · Rua e número · Bairro · Referência · Pagamento · Troco", "marmita_pedido", "Nome e WhatsApp criptografados · marmita_qtd · value · currency"],
  ["Avaliação (/avaliar)", "Nota 0–10 · Estrelas por tema (comida, atendimento…) · Comentário · Nome · WhatsApp · Autorização de contato · Aceito promoções", "avaliacao_enviada", "nps; nome e WhatsApp criptografados só se o cliente autorizar o contato"],
];

const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;font:10.5pt/1.5 Arial,Helvetica,sans-serif;color:#1d2433}
h1{font-size:28pt;line-height:1.1;margin:0}h2{font-size:17pt;color:#c2410c;margin:9mm 0 2mm;break-after:avoid}h3{font-size:12pt;margin:5mm 0 1.5mm;break-after:avoid}
.capa{height:250mm;display:flex;flex-direction:column;justify-content:center;gap:5mm;padding:0 4mm;background:linear-gradient(160deg,#fff7ed,#fff 60%)}
.capa .tag{background:#e8590c;color:#fff;font-weight:700;padding:1.5mm 4mm;border-radius:2mm;width:max-content}.capa p{font-size:13pt;color:#475467;margin:0}
.capa ol{font-size:12pt;padding-left:7mm;margin:4mm 0 0}.pb{break-before:page}
table{width:100%;border-collapse:collapse;margin:2mm 0 4mm;font-size:9.5pt;break-inside:auto}th{text-align:left;background:#fff1e6;color:#7c2d12;padding:2mm;border-bottom:.4mm solid #fdba74}td{padding:1.8mm 2mm;border-bottom:.25mm solid #e4e7ec;vertical-align:top}tr{break-inside:avoid}
code{font:9pt Menlo,Consolas,monospace;background:#f2f4f7;border:.2mm solid #e4e7ec;border-radius:1mm;padding:0 1mm;white-space:nowrap}
.passo{display:flex;gap:3mm;margin:2.5mm 0;break-inside:avoid}.passo span{flex:none;width:7mm;height:7mm;border-radius:50%;background:#e8590c;color:#fff;font-weight:700;display:grid;place-items:center;font-size:10pt}
.dica{background:#fff7ed;border-left:1.4mm solid #e8590c;padding:2.5mm 4mm;border-radius:1.5mm;margin:3mm 0;break-inside:avoid}.alerta{background:#fef3f2;border-left-color:#f04438}
pre{background:#101828;color:#e4e7ec;font:8.8pt/1.45 Menlo,Consolas,monospace;padding:3mm 4mm;border-radius:2mm;white-space:pre-wrap;break-inside:avoid}</style><body>
<section class="capa"><span class="tag">Food</span><h1>Rastreamento das páginas dos restaurantes</h1>
<p>Eventos, botões, campos e o passo a passo para configurar o Google Tag Manager (GA4, Meta Pixel e Google Ads).</p>
<ol><li>Como o rastreamento funciona</li><li>Ligar o GTM no restaurante</li><li>Eventos enviados</li><li>Todos os botões (click_target)</li><li>Variáveis para criar no GTM</li><li>Gatilhos prontos</li><li>Tags sugeridas</li><li>Formulários, campos e contato criptografado</li><li>UTM dos links</li><li>Como testar e checklist</li></ol>
<p style="font-size:10pt;margin-top:8mm">Gerado a partir do código do sistema em ${new Date().toLocaleDateString("pt-BR")}. Vale para todas as páginas públicas: página de links, site, cardápio, salão, Wi-Fi, reservas, marmita e avaliação.</p></section>

<h2 class="pb">1. Como o rastreamento funciona</h2>
<p>Cada página do restaurante envia eventos para a <b>camada de dados</b> (${code("dataLayer")}) do Google Tag Manager. O GTM do cliente pega esses eventos e dispara o GA4, o Pixel da Meta e as conversões do Google Ads.</p>
<div class="passo"><span>1</span><div>Ao abrir qualquer página, o sistema envia ${code("food_restaurante")}, ${code("food_restaurante_nome")} e ${code("food_pagina")}. Essas três variáveis ficam disponíveis em todos os eventos seguintes.</div></div>
<div class="passo"><span>2</span><div>Todo clique em botão rastreado envia ${code("food_click")} com ${code("click_target")} (tipo), ${code("click_label")} (texto e posição) e ${code("click_url")} (destino).</div></div>
<div class="passo"><span>3</span><div>Ações completas (cadastro no Wi-Fi, reserva, pedido de marmita, avaliação, prato aberto) enviam um evento próprio.</div></div>
<div class="dica">O sistema também conta visitas e cliques sozinho, sem cookies, na aba <b>Relatório</b> do painel. O GTM serve para levar esses sinais ao GA4 e às plataformas de anúncio.</div>
<div class="dica alerta"><b>Nome e WhatsApp vão para o GTM só criptografados (SHA-256)</b>, nunca em texto. É o formato que a Meta e o Google Ads pedem para cruzar conversões. Em texto puro eles iriam contra as regras do GA4 (que pode suspender a conta) e da LGPD. Endereço, observações e comentários não vão. Os dados completos ficam só na base do painel.</div>

<h2>2. Ligar o GTM no restaurante</h2>
<div class="passo"><span>1</span><div>No GTM do cliente, copie o ID do contêiner (formato ${code("GTM-XXXXXXX")}).</div></div>
<div class="passo"><span>2</span><div>No painel do Food, abra o restaurante → aba <b>Dados</b> → <b>SEO e rastreamento</b> → campo <b>Google Tag Manager</b>. Cole o ID e clique em <b>Salvar</b>.</div></div>
<div class="passo"><span>3</span><div>O contêiner passa a carregar em todas as páginas públicas do restaurante, inclusive no domínio próprio. Ele não carrega no painel.</div></div>
<div class="passo"><span>4</span><div>Logo abaixo, deixe ligada a opção <b>Enviar nome e WhatsApp criptografados</b> (vem ligada). Com ela, os eventos de formulário levam o contato criptografado, e os textos de aceite e a política de privacidade passam a avisar o cliente.</div></div>
<div class="dica">Use um contêiner por restaurante. Se o mesmo contêiner atender vários, separe pelos valores de ${code("food_restaurante")} nos gatilhos.</div>

<h2 class="pb">3. Eventos enviados</h2>
${tabela(["Evento (nome exato)", "Quando dispara", "Variáveis", "Sugestão de uso"], EVENTOS.map(([e, q, v, u]) => [code(e), q, v.split(", ").map(x => code(x.replace(/ \(.*/, ""))).join(" ") + (v.includes("(") ? `<br><small>${esc(v.match(/\(.*\)/g).join(" "))}</small>` : ""), u]))}
<h3>Exemplo do que chega no dataLayer</h3>
<pre>{ "food_restaurante": "cantina-da-praca", "food_restaurante_nome": "Cantina da Praça", "food_pagina": "cardapio" }
{ "event": "food_click", "click_target": "ifood", "click_label": "Pedir no iFood (botão flutuante)",
  "click_url": "https://www.ifood.com.br/delivery/...?utm_source=food_agenciaads&amp;utm_medium=cardapio..." }
{ "event": "reserva_solicitada", "reserva_pessoas": 4,
  "user_data": { "sha256_phone_number": "2202c18e…", "address": { "sha256_first_name": "d147147c…", "sha256_last_name": "d24e913a…", "country": "BR" } },
  "meta_user_data": { "ph": "d3447a26…", "fn": "d147147c…", "ln": "d24e913a…", "country": "885036a0…" } }
{ "event": "marmita_pedido", "marmita_qtd": 2, "value": 51.8, "currency": "BRL" }</pre>

<h2 class="pb">4. Todos os botões (click_target)</h2>
<p>O valor de ${code("click_target")} diz o tipo do botão. O ${code("click_label")} traz o texto que o cliente vê e, entre parênteses, onde o botão fica.</p>
<h3>Links que a agência cadastra (aba Links e pedidos)</h3>
${tabela(["click_target", "Tipo", "Grupo", "Texto padrão do botão"], LINK_TYPES.map(t => [code(t.type), esc(t.label), t.group === "pedido" ? "<b>pedido</b>" : esc(t.group), esc(t.button)]))}
<h3>Botões automáticos do sistema</h3>
${tabela(["click_target", "Botão", "Onde aparece"], AUTOMATICOS.map(([t, b, o]) => [code(t), esc(b), esc(o)]))}
<h3>Final do click_label: onde o botão fica</h3>
${tabela(["Final do texto", "Posição"], SUFIXOS.map(([s, p]) => [code(s), esc(p)]))}
<div class="dica">Botões da página de links não têm final: o ${code("click_label")} é só o texto do botão. Use ${code("food_pagina")} para saber de que página veio o clique.</div>

<h2 class="pb">5. Variáveis para criar no GTM</h2>
<p>No GTM: <b>Variáveis → Variáveis definidas pelo usuário → Nova → Variável da camada de dados</b>. Em <b>Nome da variável da camada de dados</b>, digite exatamente o nome da primeira coluna. Sugestão de nome no GTM: ${code("DLV - nome")}.</p>
${tabela(["Nome na camada de dados", "O que traz", "Em quais eventos"], VARS.map(([n, o, e]) => [code(n), esc(o), esc(e)]))}

<h2 class="pb">6. Gatilhos prontos</h2>
<p>No GTM: <b>Acionadores → Novo → Evento personalizado</b>. Preencha o <b>Nome do evento</b> e, quando houver condição, marque <b>Alguns eventos personalizados</b>.</p>
${tabela(["Nome do acionador", "Tipo", "Nome do evento", "Condição"], GATILHOS.map(([a, b, c, d]) => [esc(a), b, code(c), d]))}
<div class="dica">Os botões de pedido hoje são: ${PEDIDO.map(code).join(" ")}. A regex do gatilho “Clique para pedir” já inclui todos.</div>

<h2>7. Tags sugeridas</h2>
<p>Uma tag para cada gatilho. Na Meta, use a tag do Pixel (modelo da galeria ou HTML personalizado com ${code("fbq('track', …)")}). No GA4, use <b>Evento do Google Analytics: GA4</b> com o ID de medição. No Google Ads, use <b>Acompanhamento de conversões</b> com o ID e o rótulo da conversão.</p>
${tabela(["Gatilho", "Meta (Pixel)", "GA4 (evento)", "Google Ads"], TAGS.map(([g, m, ga, ad]) => [esc(g), esc(m), esc(ga), esc(ad)]))}
<div class="dica"><b>Pedido de marmita:</b> o pedido é enviado pronto ao WhatsApp e o pagamento é combinado lá. Se preferir não marcar como compra, use ${code("Lead")} com o mesmo valor.</div>
<div class="dica"><b>Base:</b> crie também a tag de configuração do GA4 e a tag base do Pixel no acionador <b>Inicialização – Todas as páginas</b>.</div>

<h2 class="pb">8. Formulários e campos</h2>
<p>O que o cliente preenche em cada página, o evento que dispara ao enviar e o que chega ao GTM.</p>
${tabela(["Página", "Campos", "Evento ao enviar", "Vai para o GTM"], CAMPOS.map(([p, c, e, g]) => [esc(p), esc(c), code(e), esc(g)]))}
<h3>Nome e WhatsApp (criptografados) no GTM</h3>
<p>Nos eventos ${code("wifi_lead")}, ${code("reserva_solicitada")}, ${code("marmita_pedido")} e ${code("avaliacao_enviada")} vêm dois objetos. Eles saem do próprio navegador já criptografados, depois do aceite do cliente:</p>
${tabela(["Objeto", "Para quê", "Campos"], [[code("user_data"), "Google Ads: Conversões Otimizadas", `${code("sha256_phone_number")} ${code("address.sha256_first_name")} ${code("address.sha256_last_name")} ${code("address.country")}`], [code("meta_user_data"), "Meta: Correspondência Avançada (Pixel)", `${code("ph")} ${code("fn")} ${code("ln")} ${code("country")}`]])}
<div class="passo"><span>1</span><div><b>Google Ads.</b> Crie a variável ${code("DLV - user_data")} (camada de dados, nome ${code("user_data")}). Crie a variável <b>Dados fornecidos pelo usuário</b> → tipo <b>Código</b> → escolha ${code("{{DLV - user_data}}")}. Na tag de conversão (Reserva, Pedido de marmita…), marque <b>Incluir dados fornecidos pelo usuário do seu site</b> e escolha essa variável. Ative as Conversões Otimizadas na conta do Google Ads.</div></div>
<div class="passo"><span>2</span><div><b>Meta.</b> Crie as variáveis ${code("DLV - meta_user_data.ph")}, ${code(".fn")}, ${code(".ln")} e ${code(".country")}. Na tag do Pixel do evento (ex.: Schedule), preencha os campos de correspondência avançada com elas (no modelo da galeria: <b>Advanced Matching</b>). Em HTML personalizado:<br><code style="white-space:normal">${esc("fbq('init', 'ID_DO_PIXEL', {ph: {{DLV - meta_user_data.ph}}, fn: {{DLV - meta_user_data.fn}}, ln: {{DLV - meta_user_data.ln}}, country: {{DLV - meta_user_data.country}}}); fbq('track', 'Schedule');")}</code></div></div>
<div class="passo"><span>3</span><div><b>GA4.</b> Não mande esses objetos como parâmetro de evento do GA4: os relatórios não usam e o Google pode tratar como dado pessoal.</div></div>
<div class="dica">Os códigos são calculados do jeito que Google e Meta pedem: WhatsApp com DDI 55 (o Google com “+”, a Meta sem), nome e sobrenome em minúsculas, sem espaços nas pontas. Se o cliente não informar o contato (avaliação sem autorização), o evento vai sem esses objetos.</div>

<h2>9. UTM dos links</h2>
<p>Todos os links que saem das páginas (iFood, delivery, Instagram…) levam UTM. Se a visita chegou com UTM, como um anúncio, a mesma origem segue até o destino. Senão vai ${code("utm_source=food_agenciaads")}, ${code("utm_medium=<página>")}, ${code("utm_campaign=<restaurante>")} e ${code("utm_content=<botão>")}. WhatsApp, Google Maps e avaliação do Google não recebem UTM.</p>
<h3>Links para divulgar (painel → Início → Endereços com rastreio)</h3>
${tabela(["Canal", "utm_source", "utm_medium", "utm_campaign"], CHANNELS.map(c => [esc(c[1]), code(c[2]), code(c[3]), c[4] ? code(c[4]) : "nome da página ou a campanha digitada"]))}
<p>QR Codes: ${code("utm_source=qrcode")} (SVG) ou ${code("plaquinha")} (display em PDF), ${code("utm_medium=qr")}, ${code("utm_campaign=<página>")}.</p>

<h2 class="pb">10. Como testar e checklist</h2>
<div class="passo"><span>1</span><div>No GTM, clique em <b>Visualizar</b> e abra a página <b>publicada</b> do restaurante (a prévia do painel não serve).</div></div>
<div class="passo"><span>2</span><div>Clique nos botões e preencha um formulário de teste. Confira no Tag Assistant se o evento aparece com as variáveis e se a tag disparou.</div></div>
<div class="passo"><span>3</span><div>Meta: use o <b>Meta Pixel Helper</b> ou <b>Testar eventos</b> no Gerenciador de Eventos. GA4: <b>DebugView</b>. Google Ads: status da conversão depois de algumas horas.</div></div>
<div class="passo"><span>4</span><div>Apague no painel os cadastros, reservas e avaliações de teste (aba Clientes e Reservas).</div></div>
<h3>Checklist</h3>
${tabela(["Item", "Feito"], [["ID do GTM salvo na aba Dados", "☐"], ["Variáveis da camada de dados criadas (incluindo user_data e meta_user_data)", "☐"], ["Conversões Otimizadas (Google Ads) e Correspondência Avançada (Meta) configuradas", "☐"], ["Gatilhos de pedido, WhatsApp, reserva, marmita e Wi-Fi criados", "☐"], ["Tag base do GA4 e do Pixel em todas as páginas", "☐"], ["Tags de conversão ligadas aos gatilhos", "☐"], ["Teste no modo Visualizar com a página publicada", "☐"], ["Contêiner publicado no GTM", "☐"], ["Links com UTM trocados na bio, no Perfil da Empresa e nos anúncios", "☐"]])}
</body></html>`;

const b = await chromium.launch();
const p = await (await b.newContext()).newPage();
await p.setContent(html, { waitUntil: "load" });
await p.pdf({ path: OUT, format: "A4", printBackground: true, margin: { top: "14mm", bottom: "16mm", left: "13mm", right: "13mm" }, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="width:100%;font:8px Arial;color:#888;padding:0 13mm;display:flex;justify-content:space-between"><span>Rastreamento das páginas · Food</span><span class="pageNumber"></span></div>' });
await b.close();
console.log(OUT);
