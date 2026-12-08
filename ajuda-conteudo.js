// Texto da Central de Ajuda, do Atlas, da ajuda na tela e dos manuais em PDF (fonte única).
// Passo: { t: título, d: texto, tela: de onde sai a imagem (scripts/ajuda/telas.mjs), m: [o que marcar], full: tela inteira }
// As imagens são geradas por "npm run ajuda", que acusa botão que sumiu ou mudou. min: 0 restaurante (cliente) · 1 equipe · 2 administrador.

export const CATS = [
  ["inicio", "Comece aqui", "flame", "Entrar, conhecer o painel e colocar o primeiro restaurante no ar"],
  ["dados", "Dados e visual", "palette", "Contato, horários, logo, capa e cores"],
  ["links", "Página de links e salão", "link", "Botões, modelos e a página do QR da mesa"],
  ["site", "Site do restaurante", "globe", "Fotos do espaço, topo, seções e IA"],
  ["cardapio", "Cardápio", "utensils", "Itens, preços, fotos e importação"],
  ["marmita", "Marmita do dia", "soup", "Cardápios da semana, pedidos e produção"],
  ["reservas", "Reservas e WhatsApp", "calendar-check", "Aprovar, configurar e conectar o WhatsApp"],
  ["avaliacoes", "Avaliações e brinde", "message-square-heart", "Pesquisa interna, Google e notas baixas"],
  ["clientes", "Wi-Fi e clientes", "wifi", "Cadastro com LGPD e base unificada"],
  ["divulgar", "QR Codes e divulgação", "megaphone", "QR da mesa, display em PDF e links com UTM"],
  ["relatorio", "Relatórios", "trending-up", "Visitas, cliques e de onde vieram"],
  ["admin", "Publicação e acessos", "shield-check", "Publicar, domínio, usuários e links de acesso"],
  ["marketplaces", "Marketplaces", "shopping-bag", "Vendas, taxas e avaliações do iFood"],
];

// Em que parte do sistema fica cada tela (usado pela ajuda dentro da tela): [página, aba, sub-aba para clicar]
const RT = (aba, sub) => ["restaurante", aba, sub];
const MK = s => RT("marketplaces", `#mk-sec [data-s="${s}"]`);
export const ONDE = {
  login: ["login"], lista: ["lista"], "lista-busca": ["lista"], novo: ["lista"], senha: RT("reservas"), "ajuda-tela": RT("reservas"), "ajuda-guia": RT("reservas"),
  topo: RT("dados"), rascunho: RT("inicio"), inicio: RT("inicio"), utm: RT("inicio"), acesso: RT("inicio"), dados: RT("dados"), "dados-ia": RT("dados"), visual: RT("visual"), links: RT("links"),
  site: RT("site"), "site-secao": RT("site"), wifi: RT("wifi"), publicacao: RT("publicacao"), dominio: RT("publicacao"),
  cardapio: RT("cardapio"), "cardapio-massas": RT("cardapio"), "cardapio-config": RT("cardapio"), "cardapio-busca": RT("cardapio"), categoria: RT("cardapio"), item: RT("cardapio"), "item-topo": RT("cardapio"),
  "importar-ia": RT("cardapio"), "importar-criar": RT("cardapio"), "importar-link": RT("cardapio"), "importar-texto": RT("cardapio"), "cli-cardapio": RT("cardapio"),
  "marmita-pedidos": RT("marmita", '#mm-mode [data-m="pedidos"]'), "marmita-config": RT("marmita", '#mm-mode [data-m="config"]'), "marmita-hoje": RT("marmita", '#mm-mode [data-m="config"]'),
  reservas: RT("reservas", '#res-mode [data-m="agenda"]'), "reservas-wa": RT("reservas"), "reservas-config": RT("reservas", '#res-mode [data-m="config"]'), "reserva-nova": RT("reservas", '#res-mode [data-m="agenda"]'), "wa-qr": RT("reservas"), "wa-codigo": RT("reservas"), "fechar-data": RT("reservas", '#res-mode [data-m="agenda"]'), "cli-reservas": RT("reservas"),
  avaliacoes: RT("avaliacoes", '#fb-mode [data-m="painel"]'), "avaliacoes-config": RT("avaliacoes", '#fb-mode [data-m="config"]'), clientes: RT("clientes"), "cliente-ficha": RT("clientes"), relatorio: RT("relatorio"),
  plaquinha: ["plaquinha"], "plaquinha-verso": ["plaquinha"], "plaquinha-dob": ["plaquinha"], usuarios: ["usuarios"], "usuario-novo": ["usuarios"], "usuario-cliente": ["usuarios"],
  "mk-lista": ["marketplaces"], "mk-resumo": MK("resumo"), "mk-ligar": MK("resumo"), "mk-loja": MK("loja"), "mk-pausa": MK("loja"), "mk-horario": MK("loja"), "mk-vendas": MK("vendas"), "mk-financeiro": MK("financeiro"), "mk-bi": MK("bi"), "mk-avaliacoes": MK("avaliacoes"), "mk-responder": MK("avaliacoes"),
};

const A = (id, cat, min, t, s, steps, extra = {}) => ({ id, cat, min, t, s, steps, ...extra });
// atalhos para os seletores mais usados
const aba = t => `#tabs [data-t="${t}"]`;
const K = k => `label:has([data-k="${k}"])`;
const C = sel => `section.card:has(${sel})`;

export const ARTIGOS = [
  /* ---------------- Comece aqui ---------------- */
  A("entrar", "inicio", 0, "Entrar no painel", "Com e-mail e senha ou pelo link de acesso.", [
    { t: "Digite e-mail e senha", d: "Abra <b>food.example.com/painel</b> e use os dados que a Sua Agência cadastrou.", tela: "login", m: ["input[name=email]", "input[name=password]"] },
    { t: "Clique em Entrar", d: "O acesso fica salvo neste navegador.", tela: "login", m: ["form .btn.primary"] },
  ], { kw: "login acesso senha entrar painel", dicas: ["Recebeu um <b>link de acesso</b>? É só abrir: ele entra sozinho, sem senha. Não repasse o link: quem tiver ele entra no painel."], rel: ["trocar-senha", "restaurante-painel"] }),
  A("primeiro", "inicio", 1, "Primeiro restaurante em 6 passos", "Do zero até as páginas no ar.", [
    { t: "Crie o restaurante", d: "Na lista, clique em <b>Novo restaurante</b>, escreva o nome, escolha um estilo e clique em <b>Criar</b>.", tela: "novo", m: ["#new-dlg [name=name]", "#new-dlg select", "#new-dlg .btn.primary"] },
    { t: "Preencha os dados", d: "Na aba <b>Dados</b>, cole os links da casa e clique em <b>Preencher dados com IA</b>, ou digite à mão.", tela: "dados", m: [C("#ai-d-go")] },
    { t: "Envie a logo e a capa", d: "Na aba <b>Visual</b>. As cores saem da logo sozinhas.", tela: "visual", m: [".logo-box", ".cover-box"] },
    { t: "Monte o cardápio", d: "Na aba <b>Cardápio</b>, clique em <b>Importar</b> para trazer de um link, de fotos ou de texto.", tela: "cardapio", m: ["#m-import", "#i-add"] },
    { t: "Escolha os botões", d: "Na aba <b>Links e pedidos</b>, adicione iFood, delivery, WhatsApp e Instagram.", tela: "links", m: [".lk-quick"] },
    { t: "Publique", d: "Clique em <b>Publicar</b> no topo. Depois imprima os QR Codes na aba <b>Início</b>.", tela: "rascunho", m: ["#pub-btn"] },
  ], { kw: "passo a passo tutorial comecar novo cliente", dicas: ["Enquanto está em <b>Rascunho</b>, só quem está logado no painel consegue ver as páginas."], rel: ["novo", "dados", "importar-link", "publicar"] }),
  A("conhecer", "inicio", 1, "Conhecer a lista de restaurantes", "O que cada cartão mostra.", [
    { t: "O menu do topo", d: "<b>Restaurantes</b> é a lista. <b>Usuários</b> aparece só para administradores. <b>Ajuda</b> abre esta central.", tela: "lista", m: [".nav", ".user-chip"] },
    { t: "O cartão de cada cliente", d: "Mostra se está <b>No ar</b> ou em <b>Rascunho</b>, o endereço, o que está ligado e os números dos últimos 7 dias.", tela: "lista", m: [".lb-card:nth-child(1)"] },
    { t: "Os botões do cartão", d: "<b>Abrir</b> edita o restaurante, <b>Clientes</b> vai direto à base e <b>Ver</b> abre a página.", tela: "lista", m: [".lb-card:nth-child(1) .foot"] },
    { t: "Ache um restaurante", d: "Digite parte do nome na busca.", tela: "lista-busca", m: ["#q", "#list"] },
  ], { kw: "lista cartao menu buscar procurar restaurante", rel: ["abas", "novo"] }),
  A("novo", "inicio", 1, "Criar um restaurante", "Nome e estilo inicial.", [
    { t: "Clique em Novo restaurante", d: "Fica no canto de cima, à direita.", tela: "lista", m: ["#new-btn"] },
    { t: "Escreva o nome e escolha o estilo", d: "O estilo é só um ponto de partida de cores e fontes. Dá para mudar tudo depois.", tela: "novo", m: ["#new-dlg [name=name]", "#new-dlg select"] },
    { t: "Clique em Criar", d: "O restaurante abre como <b>Rascunho</b>.", tela: "novo", m: ["#new-dlg .btn.primary"] },
  ], { kw: "criar novo adicionar restaurante cliente", rel: ["primeiro", "publicar"] }),
  A("abas", "inicio", 1, "Conhecer o editor do restaurante", "As abas, o salvar e a prévia.", [
    { t: "As abas", d: "Cada aba cuida de uma parte. Quem é do restaurante vê só Início, Cardápio, Marmitas, Reservas, Avaliações, Clientes e Relatório.", tela: "topo", m: ["#tabs"] },
    { t: "A barra de salvar", d: "<b>Alterações não salvas</b> aparece quando falta salvar. <b>Publicar / Tirar do ar</b> muda a situação.", tela: "topo", m: [".savebar"] },
    { t: "A prévia", d: "Mostra a página como no celular. Escolha qual página ver nos botões de cima. Ela atualiza <b>depois de salvar</b>.", tela: "topo", m: [".prev"], full: true },
  ], { kw: "abas previa salvar tela editar", dicas: ["Atalho para salvar: <kbd>Ctrl</kbd> + <kbd>S</kbd> (no Mac, <kbd>⌘</kbd> + <kbd>S</kbd>).", "No Cardápio e nas janelas de item, o salvamento é na hora, sem o botão do topo."], rel: ["primeiro", "publicar"] }),
  A("restaurante-painel", "inicio", 0, "O painel do restaurante", "O que o dono e a equipe da casa podem fazer.", [
    { t: "Suas abas", d: "<b>Início</b> (links e QR Codes), <b>Cardápio</b>, <b>Marmitas</b>, <b>Reservas</b>, <b>Avaliações</b>, <b>Clientes</b> e <b>Relatório</b>. Dados, visual e site ficam com a agência.", tela: "cli-reservas", m: ["#tabs"] },
    { t: "Comece pelas reservas", d: "O painel abre em Reservas. Confirme ou recuse o que está <b>Aguardando</b>.", tela: "cli-reservas", m: [".res-row"] },
    { t: "Mude preços e produtos", d: "Na aba <b>Cardápio</b>, clique no lápis do item. A mudança aparece na página em até 1 minuto.", tela: "cli-cardapio", m: [".item-row:nth-child(1)"] },
  ], { kw: "dono gerente garcom recepcao restaurante acesso", rel: ["reservas-dia", "item", "ajuda-tela"] }),
  A("ajuda-tela", "inicio", 0, "Usar a ajuda dentro da tela", "O botão ? mostra os guias da tela em que você está.", [
    { t: "Clique no ?", d: "Fica no canto de baixo, à direita, em todas as telas do painel.", tela: "cli-reservas", m: ["#ajuda-btn"], full: true },
    { t: "Escolha um guia ou busque", d: "A lista mostra primeiro os guias desta tela.", tela: "ajuda-tela", m: ["#aj-q", "#aj-lista"], full: true },
    { t: "Peça para mostrar", d: "<b>Mostrar na tela</b> abre a aba certa e destaca o botão.", tela: "ajuda-guia", m: [".aj-mostrar"], full: true },
  ], { kw: "ajuda duvida interrogacao mostrar", rel: ["restaurante-painel"] }),
  A("trocar-senha", "inicio", 0, "Trocar a sua senha", "Para quem entra com e-mail e senha.", [
    { t: "Clique em Senha", d: "No topo, ao lado do seu nome. Quem entra por link de acesso não tem senha.", tela: "senha", m: ["dialog[open]"] },
    { t: "Preencha e salve", d: "Digite a senha atual e a nova, com no mínimo 8 caracteres.", tela: "senha", m: ["dialog [name=current]", "dialog [name=next]", "dialog .btn.primary"] },
  ], { kw: "senha mudar", rel: ["entrar"] }),

  /* ---------------- Dados e visual ---------------- */
  A("dados", "dados", 1, "Preencher os dados da casa", "Nome, contato, endereço e Google.", [
    { t: "Nome, frase e descrição", d: "A frase curta aparece abaixo do nome. A descrição vai na página de links e no Google.", tela: "dados", m: [K("R.name"), K("tagline"), K("description")] },
    { t: "Contato", d: "WhatsApp com DDD, telefone, Instagram e e-mail.", tela: "dados", m: [C('[data-k="whatsapp"]')] },
    { t: "Endereço", d: "Use <b>Rua, número — bairro, cidade/UF</b>. O bairro e a cidade entram no título que o Google mostra.", tela: "dados", m: [K("address"), K("maps_query")] },
    { t: "Link para avaliar no Google", d: "No Perfil da Empresa, clique em <b>Pedir avaliações</b> e copie o link.", tela: "dados", m: [K("google_review_url")] },
    { t: "Política de privacidade", d: "Razão social, CNPJ e e-mail aparecem na política (LGPD).", tela: "dados", m: [C('[data-k="legal.cnpj"]')] },
  ], { kw: "nome contato telefone whatsapp endereco instagram cnpj lgpd google", rel: ["dados-ia", "horarios", "seo"] }),
  A("dados-ia", "dados", 1, "Preencher os dados com IA", "A IA lê os links da casa e você revisa.", [
    { t: "Cole os links", d: "CardápioWeb, site ou link do Google Maps, um por linha. Se quiser, escreva informações extras.", tela: "dados-ia", m: ["#ai-d-urls", "#ai-d-text"] },
    { t: "Clique em Preencher dados com IA", d: "Leva cerca de 30 segundos. A IA só usa contato, endereço e horário que estiverem nas fontes.", tela: "dados-ia", m: ["#ai-d-go"] },
    { t: "Revise e salve", d: "O aviso mostra o que foi preenchido e o que faltou. Nada vale antes de <b>Salvar</b>.", tela: "dados-ia", m: ["#ai-res"] },
  ], { kw: "ia inteligencia artificial automatico preencher", rel: ["dados", "visual-ia"] }),
  A("horarios", "dados", 1, "Cadastrar o horário de funcionamento", "Uma linha por grupo de dias.", [
    { t: "Clique em + Linha", d: "Escreva os dias à esquerda e o horário à direita. Ex.: <b>Terça a sexta</b> · <b>18h às 23h</b>.", tela: "dados", m: ["#h-add", "#hours"] },
    { t: "Observação", d: "Use para feriados e dias fechados.", tela: "dados", m: [K("hours_note")] },
  ], { kw: "horario funcionamento aberto fechado feriado", dicas: ["Este horário é só informativo. O das reservas fica em <b>Reservas → Configurar</b>."], rel: ["reservas-horarios", "dados"] }),
  A("seo", "dados", 1, "Aparecer no Google", "Título, descrição, GTM e o que é automático.", [
    { t: "Título e descrição", d: "Opcionais. Em branco, o sistema monta com o nome, o bairro, a cidade e os pratos.", tela: "dados", m: [K("seo_title"), K("seo_description")] },
    { t: "Google Tag Manager", d: "Cole o código <b>GTM-XXXXXXX</b> do cliente para medir pixels e conversões.", tela: "dados", m: [K("gtm_id")] },
  ], { kw: "google seo buscar ranquear gtm pixel tag", dicas: ["O sistema já envia ao Google o cardápio com pratos, fotos e preços, e mantém o mapa do site em <b>food.example.com/sitemap.xml</b>.", "Coloque o endereço <b>/cardapio</b> no campo Cardápio do Perfil da Empresa: é o que mais ajuda.", "Cardápio vazio não ajuda a ranquear: cadastre os pratos antes de divulgar."], rel: ["dados", "utm"] }),
  A("logo", "dados", 1, "Enviar logo e capa", "Tamanhos certos e cores automáticas.", [
    { t: "Logo", d: "Quadrada, 500 × 500 px. Ao enviar, as cores da página saem da logo sozinhas.", tela: "visual", m: [".logo-box"] },
    { t: "Capa do computador", d: "Horizontal, 1920 × 1080 px.", tela: "visual", m: [".cover-box:not(.m)"] },
    { t: "Capa para celular", d: "Quadrada, 1080 × 1080 px, sem texto. É onde vem a maioria dos acessos.", tela: "visual", m: [".cover-box.m"] },
    { t: "Confira os tamanhos", d: "Se a imagem for pequena ou do formato errado, o painel avisa.", tela: "visual", m: [".sizes"] },
  ], { kw: "logo capa foto imagem tamanho celular", dicas: ["Não gostou das cores automáticas? Clique em <b>Desfazer</b> no aviso logo depois do envio.", "O texto por cima da capa sempre ganha um fundo escurecido para continuar legível."], rel: ["cores", "visual-ia"] }),
  A("visual-ia", "dados", 1, "Refazer as cores com IA", "Sempre a partir da logo.", [
    { t: "Escreva o ajuste (opcional)", d: "Ex.: mais escuro e elegante, fundo preto, mais alegre.", tela: "visual", m: ["#ai-v-p"] },
    { t: "Clique em Refazer cores", d: "O contraste é conferido automaticamente. Depois clique em <b>Salvar</b> para ver na prévia.", tela: "visual", m: ["#ai-v-go"] },
  ], { kw: "ia cor cores paleta tema", rel: ["cores", "logo"] }),
  A("cores", "dados", 1, "Mudar cores e fontes", "Estilos prontos ou ajuste fino.", [
    { t: "Use um estilo pronto", d: "Um clique troca cores e fontes.", tela: "visual", m: [".presets"] },
    { t: "Ajuste cada cor", d: "Clique no quadrado ou digite o código da cor.", tela: "visual", m: [C('[data-c="primary"]')] },
    { t: "Escolha as fontes", d: "Uma para títulos e outra para o texto.", tela: "visual", m: [C('[data-k="theme.heading_font"]')] },
    { t: "Salve", d: "A prévia atualiza depois de salvar.", tela: "visual", m: [".prev"], full: true },
  ], { kw: "cor cores fonte letra estilo tema", rel: ["visual-ia", "logo"] }),

  /* ---------------- Links e salão ---------------- */
  A("links", "links", 1, "Montar a página de links", "Botões de pedido, contato e redes.", [
    { t: "Adicione um botão", d: "Clique no tipo: iFood, delivery próprio, WhatsApp, Instagram, TikTok, YouTube e outros.", tela: "links", m: [".lk-quick"] },
    { t: "Preencha texto e link", d: "No WhatsApp, só o número com DDD. No Instagram e no TikTok, só o @. Botão sem link não aparece.", tela: "links", m: ["#lks .lk:has(.lk-url)"] },
    { t: "Botões automáticos", d: "Cardápio, marmita, reservas, Wi-Fi e avaliação aparecem sozinhos. Se algo estiver desligado, a linha diz onde ligar.", tela: "links", m: ["#lks .lk.auto"] },
    { t: "Salve", d: "Confira a ordem na prévia depois de salvar.", tela: "links", m: [".prev"], full: true },
  ], { kw: "botao link ifood delivery whatsapp instagram tiktok youtube pedido", rel: ["links-ordem", "links-modelo", "pedir"] }),
  A("links-ordem", "links", 1, "Ligar, desligar e ordenar botões", "Escolha o que aparece e onde.", [
    { t: "Mude a ordem", d: "As setas sobem e descem o botão.", tela: "links", m: ["#lks .lk:nth-child(1) .mv"] },
    { t: "Mostre ou esconda", d: "A chave desligada tira o botão da página sem apagar.", tela: "links", m: ["#lks .lk:nth-child(1) .switch"] },
    { t: "Destaque", d: "A ★ deixa o botão na cor forte.", tela: "links", m: ["#lks [data-hi]"] },
    { t: "Estilo do botão", d: "Cheio, contorno colorido ou contorno.", tela: "links", m: ["#lks .sty-sel"] },
    { t: "Apague", d: "A lixeira remove o link de vez.", tela: "links", m: ["#lks [data-del]"] },
  ], { kw: "ordem posicao mover esconder desativar destaque estrela apagar", rel: ["links", "links-modelo"] }),
  A("links-modelo", "links", 1, "Trocar o modelo da página de links", "Clássico ou Vitrine.", [
    { t: "Escolha o modelo", d: "<b>Clássico</b>: faixa com a capa e logo redonda. <b>Vitrine</b>: logo grande e fileira de 3 fotos.", tela: "links", m: [".style-pick"] },
    { t: "Blocos de baixo", d: "Ligue ou desligue o horário e o mapa.", tela: "links", m: [C('[data-k="hub.show_hours"]')] },
    { t: "Como fica no celular", d: "A pessoa vê os botões na ordem que você escolheu.", tela: "pub-links", m: [".main .btn"] },
  ], { kw: "modelo layout vitrine classico mapa horario", dicas: ["O Vitrine fica melhor com fundo escuro e logo em PNG sem fundo."], rel: ["links", "logo"] }),
  A("pedir", "links", 1, "Botão Pedir no cardápio", "Leva do cardápio do salão para o delivery.", [
    { t: "Escolha o link", d: "O botão aparece no topo do cardápio, fixo no canto e dentro de cada prato.", tela: "links", m: [K("menu.order_link")] },
    { t: "Como fica", d: "No celular, o botão acompanha a rolagem.", tela: "pub-cardapio", m: [".fabs"] },
  ], { kw: "pedir delivery botao cardapio ifood", rel: ["links", "cardapio-config"] }),
  A("salao", "links", 1, "Página do salão (QR da mesa)", "Cardápio, Wi-Fi e avaliações num QR só.", [
    { t: "Título e texto", d: "A saudação que o cliente vê ao escanear.", tela: "links", m: [K("salao.title"), K("salao.text")] },
    { t: "O que aparece", d: "Ligue ou desligue cada cartão. Se algo estiver faltando, o painel mostra onde ligar.", tela: "links", m: [K("salao.show_menu"), K("salao.show_wifi"), K("salao.show_avaliar"), K("salao.show_google")] },
    { t: "Como o cliente vê", d: "Os cartões ficam grandes, para tocar com o dedo.", tela: "pub-salao", m: [".sl-grid"] },
  ], { kw: "salao mesa qr wifi cardapio avaliacao", rel: ["display", "qr", "brinde"] }),

  /* ---------------- Site ---------------- */
  A("site-ligar", "site", 1, "Ligar o site e escolher o estilo", "O endereço principal passa a abrir o site.", [
    { t: "Ligue o site", d: "A página de links continua em <b>/links</b>, boa para a bio do Instagram.", tela: "site", m: [K("modules.site")] },
    { t: "Escolha o estilo", d: "<b>Imersivo</b>, <b>Clássico</b> ou <b>Editorial</b>.", tela: "site", m: [".style-pick"] },
    { t: "Como fica", d: "Veja no celular e no computador pelos botões acima da prévia.", tela: "pub-site", m: [] , full: true },
  ], { kw: "site ligar estilo modelo", rel: ["site-fotos", "site-ia"] }),
  A("site-fotos", "site", 1, "Fotos do espaço", "Carrossel, galeria e banner usam estas fotos.", [
    { t: "Envie várias de uma vez", d: "Horizontais, 1920 × 1080 px. Até 40 fotos.", tela: "site", m: ["#photos .gal-add"] },
    { t: "Ordene", d: "A 1ª abre o site. Use ‹ e › para mudar e a lixeira para remover.", tela: "site", m: ["#photos figure"] },
  ], { kw: "foto imagem galeria carrossel espaco", rel: ["site-secoes", "site-ligar"] }),
  A("site-ia", "site", 1, "Montar o site com IA", "Descreva e a IA monta topo, seções e textos.", [
    { t: "Descreva o site", d: "Diga o público, o que destacar e o tom.", tela: "site", m: ["#ai-s-p"] },
    { t: "Clique em Montar site com IA", d: "Leva cerca de 30 segundos. <b>Substitui o topo e as seções</b>; as fotos ficam.", tela: "site", m: ["#ai-s-go"] },
    { t: "Revise e salve", d: "Nada vale antes de salvar. Se não gostar, recarregue a página.", tela: "site", m: ["#secs"] },
  ], { kw: "ia automatico montar site texto", rel: ["site-secoes", "site-topo"] }),
  A("site-topo", "site", 1, "Primeira tela do site", "Título, texto e os dois botões.", [
    { t: "Textos", d: "O título em branco mostra o nome do restaurante.", tela: "site", m: [K("site.eyebrow"), K("site.title"), K("site.text")] },
    { t: "Botões", d: "Escreva o texto e escolha para onde leva: cardápio, reservas, mapa ou um dos links.", tela: "site", m: [K("site.cta1.label"), K("site.cta1.target")] },
    { t: "Barra fixa no celular", d: "Deixa o botão de pedido e o <b>Como chegar</b> sempre visíveis.", tela: "site", m: [K("site.bottom_bar")] },
  ], { kw: "topo titulo botao barra fixa", rel: ["site-secoes", "site-fotos"] }),
  A("site-secoes", "site", 1, "Seções do site", "Adicionar, editar e ordenar.", [
    { t: "Adicione uma seção", d: "São 9 tipos: diferenciais, destaques, pratos, história, galeria, banner, onde pedir, localização e avaliação.", tela: "site", m: [".sec-pick"] },
    { t: "Ordene e ligue", d: "Setas mudam a ordem, a chave mostra ou esconde e a lixeira apaga.", tela: "site", m: ["#secs .b-item:nth-child(2) .b-head"] },
    { t: "Edite", d: "Clique na seção para abrir. O <b>Nome no menu</b> em branco tira a seção do menu do topo.", tela: "site-secao", m: ["#secs .b-body:not(.hidden)"] },
  ], { kw: "secao bloco site galeria historia banner", dicas: ["A seção <b>Pratos do cardápio</b> mostra os itens marcados com <b>Destaque no site</b>."], rel: ["item", "site-topo"] }),

  /* ---------------- Cardápio ---------------- */
  A("categorias", "cardapio", 0, "Categorias do cardápio", "Criar, editar, ordenar e apagar.", [
    { t: "Crie com +", d: "Ex.: Entradas, Pizzas, Bebidas.", tela: "cardapio", m: ["#c-add"] },
    { t: "Ordene", d: "As setas mudam a ordem na página.", tela: "cardapio", m: [".cat-row:nth-child(2) .mv"] },
    { t: "Edite", d: "Clique na categoria e em <b>Categoria</b>.", tela: "cardapio-massas", m: [".cat-row.on", "#c-edit"] },
    { t: "Nome, foto e visibilidade", d: "A foto da categoria aparece como <b>foto ilustrativa</b> nos itens sem foto. <b>Excluir</b> apaga também os itens dela.", tela: "categoria", m: ["dialog [name=name]", "#cimg", "dialog [name=active]", "#cdel"] },
  ], { kw: "categoria grupo secao criar apagar ordem", rel: ["item", "item-novo"] }),
  A("item-novo", "cardapio", 0, "Adicionar um prato", "Nome, categoria, preço e foto.", [
    { t: "Clique em Novo item", d: "O item entra na categoria aberta.", tela: "cardapio-massas", m: ["#i-add"] },
    { t: "Nome, categoria e descrição", d: "<b>Escrever com IA</b> sugere a descrição.", tela: "item-topo", m: ["dialog [name=iname]", "dialog [name=category]", "dialog [name=description]"] },
    { t: "Preço", d: "Um preço sem nome é preço único.", tela: "item-topo", m: ["#prices"] },
    { t: "Salve", d: "O prato aparece na página em até 1 minuto.", tela: "item-topo", m: ["dialog .btn.primary"] },
  ], { kw: "novo prato produto item adicionar criar", rel: ["item", "item-foto"] }),
  A("item", "cardapio", 0, "Mudar preço, descrição ou esconder um prato", "As mudanças do dia a dia.", [
    { t: "Esconda na hora", d: "Acabou o prato? Desligue a chave. Ele sai da página e continua cadastrado.", tela: "cardapio-massas", m: [".item-row:nth-child(1) .switch"] },
    { t: "Abra para editar", d: "Clique no lápis.", tela: "cardapio-massas", m: [".item-row:nth-child(3) [data-ied]"] },
    { t: "Mude o preço", d: "Para tamanhos, dê nome a cada preço: Broto e Grande, 1 e 2 pessoas. <b>+ Preço</b> adiciona outro.", tela: "item", m: ["#prices", "#p-add"] },
    { t: "Etiquetas", d: "Vegetariano, sem glúten, mais pedido… O cliente consegue filtrar por elas.", tela: "item", m: [".tag-pick"] },
    { t: "Destaque no site", d: "Coloca o prato na seção <b>Pratos do cardápio</b> do site.", tela: "item", m: ["dialog [name=featured]"] },
    { t: "Salve ou exclua", d: "<b>Excluir</b> apaga de vez.", tela: "item", m: ["dialog .btn.primary", "#idel"] },
  ], { kw: "preco valor mudar editar esconder acabou esgotado tamanho etiqueta excluir", rel: ["item-foto", "ordem-itens", "item-novo"] }),
  A("item-foto", "cardapio", 0, "Fotos dos pratos", "Enviar ou gerar com IA.", [
    { t: "Envie a foto", d: "Clique em <b>Enviar foto</b> ou <b>Trocar foto</b>.", tela: "item-topo", m: ["#iimg"] },
    { t: "Gere com IA", d: "Cria uma foto ilustrativa pelo nome e pela descrição. Confira se parece com o prato servido antes de salvar.", tela: "item-topo", m: ["#ai-photo"] },
    { t: "Várias de uma vez", d: "<b>Fotos com IA</b> gera para todos os itens sem foto da categoria e mostra o custo antes.", tela: "cardapio-massas", m: ["#ai-bulk"] },
  ], { kw: "foto imagem ia gerar prato", rel: ["item", "categorias"] }),
  A("ordem-itens", "cardapio", 0, "Ordenar e buscar pratos", "Setas e busca.", [
    { t: "Ordene", d: "As setas mudam a ordem dentro da categoria.", tela: "cardapio-massas", m: [".item-row:nth-child(2) .mv"] },
    { t: "Busque", d: "Procura em todas as categorias.", tela: "cardapio-busca", m: ["#m-q", "#items"] },
  ], { kw: "ordem mover buscar procurar", rel: ["item", "categorias"] }),
  A("importar-link", "cardapio", 0, "Importar por link", "CardápioWeb, LiveMenu e outros.", [
    { t: "Clique em Importar", d: "Na aba Cardápio.", tela: "cardapio", m: ["#m-import"] },
    { t: "Cole o link e leia", d: "Escolha <b>Link do cardápio</b>. CardápioWeb e LiveMenu vêm completos. Em outros sites, a IA lê a página.", tela: "importar-link", m: ['#im-tab [data-t="link"]', "#im-url", "#im-read"] },
    { t: "Escolha o que trazer", d: "Marque as categorias. <b>Adicionar</b> junta ao que existe. <b>Substituir</b> apaga o cardápio atual.", tela: "importar-link", m: ["#im-cats", '.switch-radio:has([value="append"])', '.switch-radio:has([value="replace"])'] },
    { t: "Clique em Importar", d: "As fotos baixam aos poucos. Depois confira os preços.", tela: "importar-link", m: ["#im-go"] },
  ], { kw: "importar copiar link cardapioweb livemenu goomer", dicas: ["O iFood, o Anota AI e o Pigz bloqueiam a leitura por link. Use <b>Importar com IA</b> (prints) ou <b>Colar texto</b>."], rel: ["importar-ia", "importar-texto"] }),
  A("importar-ia", "cardapio", 0, "Importar com IA (prints, fotos ou PDF)", "Copia o cardápio inteiro com fotos.", [
    { t: "Escolha Com IA", d: "Deixe em <b>Ler um cardápio que já existe</b>.", tela: "importar-ia", m: ['#im-tab [data-t="ai"]', "#ai-mode"] },
    { t: "Envie os prints", d: "Até 10 imagens ou PDF. Funciona com iFood e Anota AI: role a tela no celular e tire prints de cima a baixo.", tela: "importar-ia", m: ["#ai-drop"] },
    { t: "Monte o cardápio", d: "A IA lê itens, descrições e preços e recorta a foto de cada prato. <b>Nunca inventa preço.</b>", tela: "importar-ia", m: ["#ai-go"] },
    { t: "Ou crie do zero", d: "<b>Criar sugestão do zero</b> monta categorias e pratos sem preço, pela descrição da casa.", tela: "importar-criar", m: ['#ai-mode [data-m="create"]', "#ai-text"] },
  ], { kw: "ia importar print foto pdf ifood anota ai criar", rel: ["importar-link", "importar-texto"] }),
  A("importar-texto", "cardapio", 0, "Importar colando texto", "iFood, Pigz, PDF ou Word.", [
    { t: "Cole o texto", d: "No iFood pelo computador: role até o fim, selecione tudo, copie e cole aqui.", tela: "importar-texto", m: ["#im-paste"] },
    { t: "Organize", d: "<b>Organizar com IA</b> separa categorias, pratos e preços. <b>Converter sem IA</b> serve para textos simples.", tela: "importar-texto", m: ["#im-conv-ai", "#im-conv"] },
    { t: "Confira a lista", d: "Cada linha é <code>Nome | Descrição | Preço | Etiquetas</code>. <code># Nome</code> é categoria e <code>## Nome</code> é subgrupo.", tela: "importar-texto", m: ["#im-simple", "#im-sum"] },
    { t: "Importe", d: "As fotos são colocadas depois, em cada item.", tela: "importar-texto", m: ["#im-go2"] },
  ], { kw: "colar texto importar ifood pdf word", rel: ["importar-ia", "item-foto"] }),
  A("cardapio-config", "cardapio", 1, "Configurar o cardápio", "Título, preços e convite para avaliar.", [
    { t: "Abra Configurar o cardápio", d: "Fica no alto da aba.", tela: "cardapio-config", m: [".menu-cfg summary"] },
    { t: "Textos e preços", d: "Desligue <b>Mostrar preços</b> para um cardápio sem valores.", tela: "cardapio-config", m: [K("menu.title"), K("menu.intro"), K("menu.show_prices")] },
    { t: "Convite para avaliar", d: "Google, avaliação interna ou nenhum. O botão fixo acompanha a rolagem.", tela: "cardapio-config", m: [K("menu.review"), K("menu.review_sticky"), K("menu.review_card")] },
    { t: "Como fica", d: "O cliente busca, filtra e toca no prato para ver os detalhes.", tela: "pub-cardapio", m: [".mh", ".srch"] },
  ], { kw: "configurar preco esconder avaliar google fixo", rel: ["pedir", "avaliacao-config"] }),

  /* ---------------- Marmita ---------------- */
  A("marmita-pedidos", "marmita", 0, "Ver os pedidos de marmita", "Produção e situação de cada pedido.", [
    { t: "Cardápio do dia", d: "Mostra o que está valendo hoje. <b>Alterar</b> abre a configuração.", tela: "marmita-pedidos", m: [C("#mm-edit")] },
    { t: "Produção do dia", d: "Quantas marmitas levam cada item, os adicionais e os tamanhos.", tela: "marmita-pedidos", m: ["#mm-body > section:nth-of-type(2)"] },
    { t: "Cada pedido", d: "Horário, cliente, endereço, pagamento e itens. O WhatsApp abre a conversa.", tela: "marmita-pedidos", m: [".res-row"] },
    { t: "Feito ou Cancelar", d: "Cancelado sai da produção e do total. <b>Reabrir</b> volta atrás.", tela: "marmita-pedidos", m: ['[data-ms$=":feito"]', '[data-ms$=":cancelado"]'] },
    { t: "Outros dias", d: "Escolha a data para ver pedidos anteriores.", tela: "marmita-pedidos", m: ["#mm-day"] },
  ], { kw: "marmita pedido producao cozinha feito cancelar", dicas: ["A lista atualiza sozinha a cada minuto."], rel: ["marmita-semana", "marmita-hoje"] }),
  A("marmita-semana", "marmita", 0, "Cardápios da semana", "Cada cardápio entra sozinho no dia certo.", [
    { t: "Abra Cardápios e preços", d: "No alto da aba Marmitas.", tela: "marmita-config", m: ['#mm-mode [data-m="config"]'] },
    { t: "Novo cardápio", d: "Dê um nome, marque os dias e escreva um prato por linha.", tela: "marmita-config", m: ["#mm-menus > .card:nth-child(1)"] },
    { t: "Mais um cardápio", d: "<b>Novo cardápio</b> cria outro em branco.", tela: "marmita-config", m: ["#mm-add"] },
    { t: "Confira a semana", d: "Dia sem cardápio mostra <b>Hoje não tem marmita</b>. O ⚠️ avisa quando há mais de um no mesmo dia.", tela: "marmita-config", m: ["#mm-week"] },
    { t: "Salve", d: "O botão fica no fim da página e no topo.", tela: "marmita-config", m: ["#mm-save"] },
  ], { kw: "marmita cardapio semana dia prato", rel: ["marmita-hoje", "marmita-precos"] }),
  A("marmita-hoje", "marmita", 0, "Trocar o cardápio só de hoje", "Amanhã volta o da semana.", [
    { t: "Clique em Trocar o cardápio só de hoje", d: "Ou use um cardápio salvo na lista ao lado.", tela: "marmita-config", m: ["#mm-today-on", "#mm-today-pick"] },
    { t: "Edite os pratos", d: "Um por linha. Depois salve.", tela: "marmita-hoje", m: ["#mm-today-txt"] },
    { t: "Voltou atrás?", d: "<b>Voltar ao cardápio da semana</b> desfaz.", tela: "marmita-hoje", m: ["#mm-today-off"] },
  ], { kw: "marmita hoje trocar mudar", rel: ["marmita-semana"] }),
  A("marmita-precos", "marmita", 0, "Tamanhos, adicionais e entrega", "Preços, taxa, horário e pagamento.", [
    { t: "Tamanhos e preços", d: "Sem tamanho, o pedido vai sem preço e o valor é combinado no WhatsApp.", tela: "marmita-config", m: ["#mm-sizes", "#mm-size-add"] },
    { t: "Adicionais", d: "Itens cobrados à parte.", tela: "marmita-config", m: ["#mm-extras", "#mm-extra-add"] },
    { t: "Entrega e horário limite", d: "Taxa, aviso de região e até que horas aceita pedidos.", tela: "marmita-config", m: [K("marmita.delivery"), "#mm-fee", K("marmita.order_until")] },
    { t: "Pagamento e WhatsApp", d: "Formas separadas por vírgula. O WhatsApp em branco usa o da aba Dados.", tela: "marmita-config", m: ["#mm-pays", K("marmita.whatsapp")] },
    { t: "O que o cliente vê", d: "Ele monta a marmita, informa os dados e o pedido abre pronto no WhatsApp.", tela: "pub-marmita", m: ["#sizes", "#dishes"] },
  ], { kw: "marmita preco tamanho adicional entrega taxa pagamento pix", rel: ["marmita-semana", "marmita-ligar"] }),
  A("marmita-ligar", "marmita", 1, "Ligar a marmita e divulgar", "A página, o botão e o link.", [
    { t: "Ligue os pedidos", d: "Cria a página <b>/marmita</b> e o botão na página de links.", tela: "marmita-config", m: [K("modules.marmita")] },
    { t: "Copie o link", d: "Já sai com rastreio de WhatsApp, bom para mensagem e status.", tela: "marmita-pedidos", m: ["#mm-copy"] },
  ], { kw: "ligar ativar marmita link whatsapp", rel: ["marmita-semana", "marmita-precos"] }),

  /* ---------------- Reservas ---------------- */
  A("reservas-dia", "reservas", 0, "Aprovar ou recusar reservas", "O trabalho de todo dia.", [
    { t: "Veja o que está aguardando", d: "O filtro <b>Aguardando</b> mostra quantas faltam.", tela: "reservas", m: ["#res-f"] },
    { t: "Confirmar ou Recusar", d: "O cliente recebe a mensagem no WhatsApp. Ao recusar, escreva o motivo: ele vai na mensagem.", tela: "reservas", m: ['[data-rs$=":confirmed"]', '[data-rs$=":declined"]'] },
    { t: "No dia", d: "Marque <b>Chegou</b> ou <b>Não veio</b>. Isso entra no histórico do cliente.", tela: "reservas", m: ['[data-rs$=":seated"]', '[data-rs$=":no_show"]'] },
    { t: "Fale com o cliente", d: "Toque no número para abrir o WhatsApp.", tela: "reservas", m: [".res-row .who a"] },
  ], { kw: "reserva confirmar recusar aprovar chegou nao veio cancelar", dicas: ["<b>Cancelar</b> não avisa o cliente automaticamente.", "A agenda atualiza sozinha a cada minuto."], rel: ["reserva-nova", "wa-conectar"] }),
  A("fechar-data", "reservas", 0, "Fechar uma data cheia", "Ninguém consegue pedir reserva nela.", [
    { t: "Clique em Fechar uma data", d: "Fica no cartão <b>Datas fechadas</b>, na aba Reservas.", tela: "reservas", m: ["#closed-add"] },
    { t: "Escolha a data e o que fechar", d: "<b>Dia inteiro</b> ou <b>Só alguns horários</b>. O aviso aparece para o cliente que tentar reservar.", tela: "fechar-data", m: ["dialog [name=cdate]", "#cl-mode", "dialog [name=cnote]"] },
    { t: "Reabra quando quiser", d: "<b>Reabrir</b> libera a data de novo. Datas que já passaram somem sozinhas da lista.", tela: "reservas", m: ["#closed-card .closed-row"] },
    { t: "Como o cliente vê", d: "A data aparece como agenda cheia e os horários lotados ficam riscados.", tela: "pub-reservas-cheia", m: ["#times"] },
  ], { kw: "fechar data cheia lotado bloquear dia feriado evento agenda", dicas: ["As reservas que já existem na data continuam valendo: fechar só impede pedidos novos."], rel: ["reservas-dia", "reservas-horarios"] }),
  A("reserva-nova", "reservas", 0, "Lançar uma reserva por telefone", "Entra já confirmada.", [
    { t: "Clique em Nova reserva", d: "Para pedidos por telefone ou no balcão.", tela: "reservas", m: ["#res-new"] },
    { t: "Preencha e salve", d: "Entra confirmada e <b>sem mensagem automática</b>.", tela: "reserva-nova", m: ["dialog [name=rname]", "dialog [name=date]", "dialog [name=time]", "dialog [name=people]", "dialog .btn.primary"] },
  ], { kw: "reserva telefone balcao nova lancar", rel: ["reservas-dia"] }),
  A("reservas-ligar", "reservas", 1, "Ligar e configurar as reservas", "Regras, textos e avisos.", [
    { t: "Ligue", d: "Cria a página <b>/reservas</b> e o botão na página de links.", tela: "reservas-config", m: [K("modules.reservas")] },
    { t: "Limites", d: "Intervalo entre horários, antecedência, quantos dias à frente e máximo de pessoas.", tela: "reservas-config", m: [K("reservas.step"), K("reservas.min_hours"), K("reservas.max_days"), K("reservas.max_people")] },
    { t: "Textos e regras", d: "As regras aparecem na página antes de enviar.", tela: "reservas-config", m: [K("reservas.title"), K("reservas.rules")] },
    { t: "Como o cliente vê", d: "Ele escolhe data, pessoas e horário, e aceita a política de privacidade.", tela: "pub-reservas", m: ["#times"] },
  ], { kw: "reserva configurar ligar regra antecedencia limite", rel: ["reservas-horarios", "reservas-mensagens"] }),
  A("reservas-horarios", "reservas", 1, "Horários de reserva por dia", "Dias diferentes e dois turnos.", [
    { t: "Abra ou feche o dia", d: "A chave mostra <b>Aberto</b> ou <b>Fechado</b>.", tela: "reservas-config", m: [".sched-row:nth-child(2) .switch"] },
    { t: "Primeiro e último horário", d: "Se terminar depois da meia-noite, o sistema avisa e aceita até 23h59 do dia.", tela: "reservas-config", m: [".sched-row:nth-child(2) .shift"] },
    { t: "Almoço e jantar", d: "<b>+ 2º turno</b> cria outro período.", tela: "reservas-config", m: [".sched-row:nth-child(6) .shifts"] },
    { t: "Copie para todos", d: "Usa o mesmo horário em todos os dias abertos.", tela: "reservas-config", m: [".sched-row:nth-child(2) [data-scopy]"] },
    { t: "Confira o resumo", d: "Verde é aberto, cinza é fechado. Depois salve.", tela: "reservas-config", m: ["#sched-sum"] },
  ], { kw: "horario dia semana turno almoco jantar fechado aberto", rel: ["reservas-ligar", "horarios"] }),
  A("reservas-mensagens", "reservas", 1, "Mensagens e avisos da reserva", "Para o gerente e para o cliente.", [
    { t: "WhatsApp do gerente", d: "Recebe cada pedido novo. Separe vários números por vírgula.", tela: "reservas-config", m: [K("reservas.alert_phones")] },
    { t: "Mensagens automáticas", d: "Pedido recebido, confirmação e recusa.", tela: "reservas-config", m: [K("reservas.send_whatsapp"), K("reservas.wa_fallback")] },
    { t: "Edite os textos", d: "Use as variáveis entre chaves, como <code>{nome}</code> e <code>{hora}</code>.", tela: "reservas-config", m: [K("reservas.msg_confirmed"), K("reservas.msg_declined")] },
  ], { kw: "mensagem whatsapp aviso gerente texto variavel", rel: ["wa-conectar", "reservas-ligar"] }),
  A("wa-conectar", "reservas", 0, "Conectar o WhatsApp do restaurante", "As confirmações saem do número da casa.", [
    { t: "Clique em Conectar WhatsApp", d: "Na aba Reservas.", tela: "reservas", m: ["#wa-card"] },
    { t: "Pelo computador: QR Code", d: "No celular da casa: <b>Aparelhos conectados → Conectar aparelho</b> e aponte para o código.", tela: "wa-qr", m: ['#wa-mode [data-m="qr"]', "#wa-qr"] },
    { t: "Pelo próprio celular: código", d: "Digite o número, clique em <b>Gerar código</b> e escreva as 8 letras no WhatsApp.", tela: "wa-codigo", m: ['#wa-mode [data-m="code"]', "#wa-num", ".wa-code"] },
    { t: "Teste", d: "Conectado, clique em <b>Enviar teste</b>.", tela: "reservas-wa", m: ["#wa-test"] },
  ], { kw: "whatsapp conectar qr codigo numero celular", dicas: ["Enquanto não conecta, as mensagens saem pelo número da Sua Agência.", "Não feche a janela antes de aparecer <b>Conectado</b>."], rel: ["wa-enviar", "reservas-mensagens"] }),
  A("wa-enviar", "reservas", 1, "Mandar o link de conexão para o restaurante", "Ele conecta sozinho, sem senha.", [
    { t: "Gere o link", d: "Na aba <b>Início</b>, clique em <b>Gerar link para o restaurante conectar o WhatsApp</b>.", tela: "inicio", m: ["#al-wa"] },
    { t: "Envie", d: "Copie ou mande pelo WhatsApp com a mensagem pronta. Ele também fica na lista para copiar depois.", tela: "acesso", m: ["#al-new-box"] },
  ], { kw: "whatsapp link conectar cliente enviar", rel: ["wa-conectar", "acesso"] }),

  /* ---------------- Avaliações ---------------- */
  A("avaliacoes", "avaliacoes", 0, "Ler e responder avaliações", "NPS, temas e notas baixas.", [
    { t: "Os números", d: "<b>NPS</b> vai de −100 a 100. <b>Notas baixas sem resposta</b> são as de 0 a 6 ainda novas.", tela: "avaliacoes", m: [".kpis"] },
    { t: "Por tema", d: "Mostra onde a casa vai bem e onde precisa melhorar.", tela: "avaliacoes", m: [".rep-grid"] },
    { t: "Filtre", d: "Por período, tipo de nota e situação.", tela: "avaliacoes", m: ["#fb-days", "#fb-type", "#fb-status"] },
    { t: "Trate cada uma", d: "Mude para <b>Vista</b> ou <b>Resolvida</b>, anote o que foi feito e chame no WhatsApp quem deixou contato.", tela: "avaliacoes", m: [".fb-row:nth-child(2)"] },
  ], { kw: "avaliacao nps nota reclamacao responder detrator", rel: ["brinde-conferir", "avaliacao-config"] }),
  A("brinde-conferir", "avaliacoes", 0, "Conferir o brinde de um cliente", "O código precisa bater com o painel.", [
    { t: "O cliente mostra a tela", d: "No fim da avaliação aparece o brinde, um código de 5 letras, a data e a hora.", tela: "pub-brinde", m: ["#gift"] },
    { t: "Confira no painel", d: "O mesmo código aparece na avaliação, com 🎁.", tela: "avaliacoes", m: [".fb-row:nth-child(1) .pill[title^='Código']"] },
  ], { kw: "brinde codigo garcom conferir presente", rel: ["brinde", "avaliacoes"] }),
  A("avaliacao-config", "avaliacoes", 1, "Ligar e configurar a avaliação", "Perguntas, textos e alerta.", [
    { t: "Ligue", d: "Cria a página <b>/avaliar</b>.", tela: "avaliacoes-config", m: [K("modules.avaliacao")] },
    { t: "Perguntas", d: "A nota de 0 a 10 é sempre a primeira. Depois vêm as estrelas dos temas marcados.", tela: "avaliacoes-config", m: ["#fb-q", K("avaliacao.ask_contact")] },
    { t: "Textos", d: "Agradecimentos diferentes para quem dá 9 ou 10 e para os demais.", tela: "avaliacoes-config", m: [K("avaliacao.thanks_promoter"), K("avaliacao.thanks_other")] },
    { t: "Alerta de nota baixa", d: "O gerente recebe no WhatsApp quando a nota for até o limite escolhido.", tela: "avaliacoes-config", m: [K("avaliacao.alert_phones"), K("avaliacao.alert_max")] },
    { t: "Como o cliente vê", d: "Leva cerca de 30 segundos.", tela: "pub-avaliar", m: ["#nps"] },
  ], { kw: "avaliacao pergunta alerta nota baixa configurar", dicas: ["O link do Google aparece para todo mundo, como o Google exige. Para nota 9 ou 10 ele vem em destaque."], rel: ["brinde", "avaliacoes"] }),
  A("brinde", "avaliacoes", 1, "Oferecer brinde a quem avaliar", "Só para a avaliação interna.", [
    { t: "Ligue o brinde", d: "Aparece na avaliação, na página do salão e no convite do cardápio.", tela: "avaliacoes-config", m: [K("avaliacao.gift_on")] },
    { t: "Escreva os textos", d: "Chamada, brinde e regras.", tela: "avaliacoes-config", m: [K("avaliacao.gift_teaser"), K("avaliacao.gift_text"), K("avaliacao.gift_rules")] },
  ], { kw: "brinde presente sobremesa avaliar ganhar", dicas: ["<b>Nunca ofereça brinde por avaliação no Google.</b> É proibido e pode derrubar avaliações do perfil. Este brinde vale para qualquer nota da avaliação interna."], rel: ["brinde-conferir", "avaliacao-config"] }),

  /* ---------------- Wi-Fi e clientes ---------------- */
  A("wifi", "clientes", 1, "Wi-Fi com cadastro", "O cliente deixa nome e WhatsApp e recebe a senha.", [
    { t: "Ligue e preencha a rede", d: "A senha fica guardada no servidor e só aparece depois do cadastro.", tela: "wifi", m: [K("modules.wifi"), K("wifi.ssid"), K("wifi.password")] },
    { t: "Abrir sozinho no cardápio", d: "Uma vez por visita. Quem já se cadastrou não vê de novo.", tela: "wifi", m: [K("wifi.popup")] },
    { t: "Textos", d: "A opção de promoções vem sempre desmarcada, como pede a LGPD.", tela: "wifi", m: [K("wifi.title"), K("wifi.marketing_text")] },
    { t: "Como o cliente vê", d: "Nome, WhatsApp e aceite da política.", tela: "pub-wifi", m: [".wifi-form"] },
  ], { kw: "wifi senha rede internet cadastro lgpd", rel: ["clientes", "salao"] }),
  A("clientes", "clientes", 0, "Consultar a base de clientes", "Wi-Fi, reservas, marmitas e avaliações num lugar só.", [
    { t: "Os números", d: "Total, quem aceita promoções, novos e fiéis.", tela: "clientes", m: ["#ct-kpis"] },
    { t: "Filtre", d: "Combine vários filtros. <b>Limpar filtros</b> volta ao começo.", tela: "clientes", m: ["#ct-seg"] },
    { t: "Busque e ordene", d: "Por nome ou WhatsApp.", tela: "clientes", m: ["#ct-q", "#ct-order"] },
    { t: "Exporte", d: "<b>Planilha</b> baixa a lista. <b>Copiar WhatsApps</b> traz só quem aceita promoções.", tela: "clientes", m: ["#ct-copy", "#ct-csv"] },
  ], { kw: "cliente base contato lista whatsapp planilha exportar", rel: ["cliente-ficha", "lgpd"] }),
  A("cliente-ficha", "clientes", 0, "Ver a ficha de um cliente", "Histórico, anotação e contato.", [
    { t: "Clique no nome", d: "Na lista de clientes.", tela: "clientes", m: ["#ct-rows tr:nth-child(1)"] },
    { t: "Histórico", d: "Cadastros, reservas, avaliações e marmitas, do mais novo para o mais antigo.", tela: "cliente-ficha", m: ["dialog .kpis", "dialog .timeline"] },
    { t: "Anotação interna", d: "Só a equipe vê. Salve ao terminar.", tela: "cliente-ficha", m: ["dialog [name=notes]", "dialog .btn.primary"] },
  ], { kw: "ficha historico cliente anotacao", rel: ["clientes", "lgpd"] }),
  A("lgpd", "clientes", 0, "Atender pedidos da LGPD", "Parar promoções ou apagar os dados.", [
    { t: "Abra a ficha", d: "O cadastro guarda data, versão da política e aceite.", tela: "cliente-ficha", m: ["dialog .timeline"] },
    { t: "Parar promoções", d: "Tira o cliente da lista de promoções e guarda o registro.", tela: "cliente-ficha", m: ["#c-optout"] },
    { t: "Excluir", d: "<b>Excluir (LGPD)</b> apaga o cadastro do cliente. Não dá para desfazer.", tela: "cliente-ficha", m: ["#c-del"] },
  ], { kw: "lgpd excluir apagar dados privacidade promocao", dicas: ["Só mande promoção para quem marcou <b>sim</b> na coluna Promoções."], rel: ["clientes", "dados"] }),

  /* ---------------- Divulgação ---------------- */
  A("qr", "divulgar", 0, "Baixar QR Codes", "Um para cada página.", [
    { t: "Escolha o QR", d: "Para a mesa, use <b>Salão</b>: cardápio, Wi-Fi e avaliação num QR só.", tela: "inicio", m: [".qr-card:nth-child(1)"] },
    { t: "Confira a UTM", d: "Todo QR já sai com origem, meio e campanha gravados. Eles aparecem no relatório.", tela: "inicio", m: [".qr-card:nth-child(1) .qr-utm"] },
    { t: "SVG ou display", d: "<b>SVG</b> baixa o código para a arte. <b>Display PDF / plaquinha</b> abre a arte pronta.", tela: "inicio", m: [".qr-card:nth-child(1) .row"] },
  ], { kw: "qr code codigo baixar mesa imprimir", dicas: ["Os acessos chegam no relatório como <b>qrcode</b> (QR solto) ou <b>plaquinha</b> (display)."], rel: ["display", "salao"] }),
  A("display", "divulgar", 1, "Fazer o display de acrílico em PDF", "Arte pronta para a gráfica.", [
    { t: "Textos da frente", d: "O título fica grande, em até 2 linhas.", tela: "plaquinha", m: ["#a-title", "#a-text"] },
    { t: "Fundo", d: "Envie uma foto em pé, use a capa do site ou gere com IA.", tela: "plaquinha", m: [".bg-row", "#a-ai-box"] },
    { t: "Escurecer", d: "Aumente se o texto estiver difícil de ler.", tela: "plaquinha", m: [".range"] },
    { t: "Tamanho e sangria", d: "15 × 21, 10 × 15 ou A4. Ligue a sangria só para gráfica.", tela: "plaquinha", m: ["#a-size", "label:has(#a-bleed)"] },
    { t: "Baixe o PDF", d: "A prévia à direita mostra como sai.", tela: "plaquinha", m: ["#a-dl"] },
  ], { kw: "display acrilico plaquinha pdf mesa grafica imprimir", dicas: ["Imprima <b>um</b> e confira no acrílico antes de mandar vários."], rel: ["display-verso", "qr"] }),
  A("display-verso", "divulgar", 1, "Frente e verso do display", "Mesmo QR ou outro atrás.", [
    { t: "O que vai atrás", d: "Igual à frente, outro QR (Wi-Fi, avaliação…) ou sem verso.", tela: "plaquinha-verso", m: ["#a-back"] },
    { t: "Textos do verso", d: "Quando é outro QR, ele tem título e texto próprios.", tela: "plaquinha-verso", m: ["#a-back-fields"] },
    { t: "Posição do verso", d: "<b>Espelho</b> vira o verso de ponta-cabeça. <b>Normal</b> deixa na mesma posição da frente.", tela: "plaquinha-verso", m: ["label:has(#a-mirror)"] },
    { t: "Confira as 2 páginas", d: "Na impressora, escolha frente e verso pela borda longa.", tela: "plaquinha-verso", m: [".prev"], full: true },
    { t: "Dobrável A4", d: "O outro modelo: uma folha A4 dobrada ao meio, impressa na hora.", tela: "plaquinha-dob", m: [".tools"], full: true },
  ], { kw: "frente verso espelho duas paginas dobravel a4", rel: ["display"] }),
  A("utm", "divulgar", 0, "Links com rastreio (UTM)", "Saiba de onde vem cada visita.", [
    { t: "Escolha onde vai divulgar", d: "Instagram, Facebook, TikTok, WhatsApp, Perfil da Empresa, anúncios, panfleto…", tela: "utm", m: ["#utm-ch"] },
    { t: "Campanha (opcional)", d: "Ex.: Festival de massas. Vira parte do link.", tela: "utm", m: ["#utm-camp"] },
    { t: "Copie", d: "O link já sai com a origem.", tela: "utm", m: ["#utm-lines"] },
  ], { kw: "utm rastreio link origem campanha anuncio instagram bio", dicas: ["Nos anúncios do Meta e do Google, os campos entre chaves são preenchidos sozinhos pela plataforma.", "Os botões que saem das páginas (iFood, delivery, Instagram) também levam a origem da visita. WhatsApp, mapa e avaliação do Google não aceitam UTM."], rel: ["relatorio-utm", "qr"] }),

  /* ---------------- Relatórios ---------------- */
  A("relatorio", "relatorio", 0, "Ler o relatório", "Visitas, cliques, pratos e aparelhos.", [
    { t: "Período", d: "7, 30 ou 90 dias, sempre comparado ao período anterior.", tela: "relatorio", m: ["#rd"] },
    { t: "Resumo", d: "Visitas, pessoas, visitas ao cardápio e cadastros no Wi-Fi.", tela: "relatorio", m: [".kpis"] },
    { t: "Dia a dia", d: "O ponto verde marca dias com cadastro no Wi-Fi.", tela: "relatorio", m: [".chart"] },
    { t: "Botões, pratos, páginas e aparelhos", d: "Mostra o que as pessoas mais procuram.", tela: "relatorio", m: [".rep-grid"] },
  ], { kw: "relatorio numeros visitas cliques pratos estatistica", rel: ["relatorio-utm"] }),
  A("relatorio-utm", "relatorio", 0, "De onde vieram as visitas", "A tabela de origem.", [
    { t: "Origem, meio e campanha", d: "Cada linha mostra visitas, pessoas, cliques, Wi-Fi, reservas, marmitas e avaliações.", tela: "relatorio", m: [".utm-t"] },
    { t: "Sem UTM", d: "Links antigos e acessos diretos. Abra a lista para ver de que site vieram.", tela: "relatorio", m: ["section:has(.utm-t) details"] },
  ], { kw: "origem utm instagram anuncio campanha de onde veio", rel: ["relatorio", "utm"] }),

  /* ---------------- Publicação e acessos ---------------- */
  A("publicar", "admin", 1, "Publicar ou tirar do ar", "Um botão no topo.", [
    { t: "Publique", d: "Salva tudo e abre as páginas para todos.", tela: "rascunho", m: ["#pub-btn"] },
    { t: "Tire do ar", d: "O mesmo botão. Os links passam a mostrar <b>Página não encontrada</b>.", tela: "inicio", m: ["#pub-btn"] },
    { t: "Ligue ou desligue partes", d: "Página de links, cardápio e Wi-Fi ficam na aba <b>Publicação</b>.", tela: "publicacao", m: [C('[data-k="modules.hub"]')] },
  ], { kw: "publicar ar online rascunho modulo desligar", rel: ["endereco", "dominio"] }),
  A("endereco", "admin", 1, "Mudar o endereço", "O final do link.", [
    { t: "Edite o endereço padrão", d: "Use letras minúsculas e hífen.", tela: "publicacao", m: ['label.f:has([data-k="R.slug"])'] },
  ], { kw: "endereco link slug url", dicas: ["Mudar o endereço <b>desativa o link antigo</b> e os QR Codes já impressos. Só mude antes de divulgar."], rel: ["dominio", "qr"] }),
  A("dominio", "admin", 1, "Usar domínio próprio", "Ex.: cardapio.restaurante.com.br.", [
    { t: "Digite o domínio", d: "Crie no DNS do cliente um registro <b>A</b> apontando para o IP mostrado na tela.", tela: "dominio", m: [K("R.custom_domain")] },
    { t: "Verifique", d: "Quando aparecer <b>Verificado</b>, o HTTPS sai em até 5 minutos.", tela: "dominio", m: ["#dns-btn", "#dns-st"] },
  ], { kw: "dominio dns proprio https", rel: ["endereco", "publicar"] }),
  A("acesso", "admin", 1, "Dar acesso ao restaurante", "Link sem senha para o dono e a equipe.", [
    { t: "Gere o link", d: "Escreva para quem é e clique em <b>Gerar link de acesso</b>.", tela: "acesso", m: ["#al-new", "#al-label"] },
    { t: "Copie ou envie", d: "<b>Copiar</b> ou <b>Enviar no WhatsApp</b>, com a mensagem pronta. O link fica na lista para copiar de novo depois.", tela: "acesso", m: ["#al-new-box"] },
    { t: "Desative quando precisar", d: "Quem estiver usando perde o acesso na hora.", tela: "acesso", m: ["#al-list"] },
  ], { kw: "acesso link dono gerente recepcao senha", rel: ["wa-enviar", "usuarios"] }),
  A("usuarios", "admin", 2, "Cadastrar usuários", "Equipe, cliente e administrador.", [
    { t: "Clique em + Usuário", d: "Nome, e-mail, perfil e senha.", tela: "usuario-novo", m: ["#dlg [name=name]", "#dlg [name=role]", "#dlg [name=password]"] },
    { t: "Perfis", d: "<b>Equipe</b> edita todos. <b>Cliente</b> vê só os restaurantes marcados. <b>Administrador</b> também cuida de usuários.", tela: "usuarios", m: ["#rows"] },
    { t: "Restaurantes do cliente", d: "Marque o que ele pode acessar.", tela: "usuario-cliente", m: ["#pages"] },
    { t: "Desative", d: "Desligue <b>Acesso ativo</b> para bloquear sem apagar.", tela: "usuario-cliente", m: ["#active-box"] },
  ], { kw: "usuario equipe cliente administrador perfil bloquear", rel: ["acesso"] }),
  A("excluir", "admin", 2, "Excluir um restaurante", "Não dá para desfazer.", [
    { t: "Clique em Excluir", d: "Na aba Publicação. Digite o nome para confirmar. Apaga cardápio, clientes e relatórios.", tela: "publicacao", m: ["#del-btn"] },
  ], { kw: "excluir apagar deletar restaurante", dicas: ["Quer só parar de mostrar? Use <b>Tirar do ar</b>."], rel: ["publicar"] }),
  A("gasto-ia", "admin", 2, "Ver o gasto com IA", "No fim da lista de restaurantes.", [
    { t: "Role até o fim da lista", d: "Mostra o uso e o custo do mês e o total.", tela: "lista", m: ["main > p.hint"] },
  ], { kw: "ia custo gasto dolar", rel: ["item-foto", "site-ia"] }),

  /* ---------------- Marketplaces ---------------- */
  A("mk-geral", "marketplaces", 0, "Visão geral dos restaurantes", "Todos numa tabela só.", [
    { t: "Abra marketplace.example.com", d: "Use o mesmo e-mail e senha do Food.", tela: "mk-lista", m: [".ov-sum"] },
    { t: "Compare", d: "Clique no título da coluna para ordenar e na linha para abrir o restaurante.", tela: "mk-lista", m: [".ov-table"] },
    { t: "Período", d: "7, 30 ou 90 dias.", tela: "mk-lista", m: ["#days"] },
  ], { kw: "marketplace ifood vendas geral todos", rel: ["mk-resumo"] }),
  A("mk-resumo", "marketplaces", 0, "Resumo da loja", "Quanto vende e quanto sobra.", [
    { t: "Os números", d: "Faturamento bruto, o que a loja recebe, taxas, pedidos, ticket e cancelados.", tela: "mk-resumo", m: [".mk-kpis"] },
    { t: "Para onde vai o dinheiro", d: "Comissão, taxa de pagamento, entrega e descontos.", tela: "mk-resumo", m: [".rep-grid"] },
    { t: "Troque de seção", d: "Loja, Vendas, Financeiro, BI e Avaliações.", tela: "mk-resumo", m: ["#mk-sec"] },
  ], { kw: "ifood faturamento taxa comissao liquido", rel: ["mk-vendas", "mk-financeiro"] }),
  A("mk-ligar", "marketplaces", 1, "Conectar uma loja do iFood", "Depois que o dono aprova o app.", [
    { t: "Clique em + Conectar loja", d: "Na lateral esquerda ou na seção Resumo do restaurante.", tela: "mk-resumo", m: ["#mk-add"] },
    { t: "Confira os apps e escolha a loja", d: "No passo 1 aparece a situação de cada app; no passo 2, só as lojas cujo dono aprovou o app no Portal do Parceiro. Se a loja ainda não aparece, informe o ID dela no passo 3.", tela: "mk-ligar", m: ["dialog #cx-apps", "dialog #cx-stores"] },
    { t: "Aguarde o histórico", d: "O sistema baixa os últimos 90 dias sozinho.", tela: "mk-resumo", m: [".mk-acc"] },
  ], { kw: "ligar conectar ifood loja app aprovar", rel: ["mk-resumo"] }),
  A("mk-loja", "marketplaces", 0, "Status, pausas e horários no iFood", "Mexe direto na loja do iFood.", [
    { t: "Status", d: "Atualiza a cada 30 segundos e mostra por que a loja está fechada.", tela: "mk-loja", m: ["#mk-st"] },
    { t: "Pausar", d: "Escolha motivo, início e fim. Na pausa, a loja não recebe pedidos.", tela: "mk-pausa", m: ["#ip-desc", "#ip-s", "#ip-e", "#ip-ok"] },
    { t: "Horário", d: "Até 2 turnos por dia. Salva no iFood.", tela: "mk-horario", m: ["#h-ok"] },
  ], { kw: "pausar fechar abrir horario ifood status", dicas: ["Pausas e horários <b>valem na hora para os clientes do iFood</b>."], rel: ["mk-resumo"] }),
  A("mk-vendas", "marketplaces", 0, "Lista de vendas", "Pedido por pedido.", [
    { t: "Filtre", d: "Por período, situação e número do pedido.", tela: "mk-vendas", m: ["#sv-d", "#sv-s", "#sv-q"] },
    { t: "Confira os valores", d: "Bruto, comissão, taxas, desconto da loja e líquido.", tela: "mk-vendas", m: [".mk-sales"] },
  ], { kw: "venda pedido lista planilha", rel: ["mk-financeiro", "mk-resumo"] }),
  A("mk-financeiro", "marketplaces", 0, "Financeiro e conciliação", "Eventos, repasses e o arquivo do mês.", [
    { t: "Créditos e débitos", d: "O que entra e o que o iFood cobra.", tela: "mk-financeiro", m: [".mk-kpis"] },
    { t: "Eventos", d: "Veja só o que mexe no repasse ou todos.", tela: "mk-financeiro", m: ["#fv-i"] },
    { t: "Conciliação", d: "Escolha o mês e clique em <b>Gerar relatório</b>. A lista avisa quando fica pronto.", tela: "mk-financeiro", m: ["#rc-m", "#rc-go"] },
  ], { kw: "repasse conciliacao financeiro evento", dicas: ["Os dados financeiros do iFood fecham por semana e podem levar semanas para completar."], rel: ["mk-vendas"] }),
  A("mk-bi", "marketplaces", 0, "BI do iFood", "Dados até ontem.", [
    { t: "Escolha as datas", d: "O iFood atualiza uma vez por dia, até as 9h.", tela: "mk-bi", m: ["#bi-f", "#bi-t", "#bi-go"] },
    { t: "Leia os grupos", d: "Por canal, situação, pagamento e logística.", tela: "mk-bi", m: [".rep-grid"] },
  ], { kw: "bi analytics gmv canal", rel: ["mk-resumo"] }),
  A("mk-avaliacoes", "marketplaces", 0, "Avaliações do iFood", "Ler e responder.", [
    { t: "Filtre", d: "Com comentário, sem resposta ou notas 1 e 2.", tela: "mk-avaliacoes", m: ["#mk-rf"] },
    { t: "Responda", d: "De 10 a 300 letras. A resposta aparece para o cliente no iFood.", tela: "mk-responder", m: ["#mk-rt", "#mk-rs"] },
  ], { kw: "avaliacao ifood responder nota", rel: ["mk-resumo"] }),
];

/* ---------------- Atlas ---------------- */
// Cada tela e para que serve cada parte. "npm run ajuda" mede a posição e acrescenta sozinho o que ninguém explicou.
export const FLUXO = [
  ["1. Entrar", 0, ["login", "lista", "cli"]],
  ["2. Montar", 1, ["inicio", "dados", "visual", "links", "site"]],
  ["3. Cardápio", 0, ["cardapio", "item", "importar", "marmita", "marmita-config"]],
  ["4. Atender", 0, ["reservas", "reservas-config", "avaliacoes", "avaliacoes-config", "wifi"]],
  ["5. Acompanhar", 0, ["clientes", "ficha", "relatorio"]],
  ["6. Divulgar", 1, ["display", "publicacao", "usuarios"]],
  ["O que o cliente vê", 0, ["p-links", "p-site", "p-cardapio", "p-prato", "p-salao", "p-wifi", "p-reservas", "p-marmita", "p-avaliar", "p-brinde"]],
  ["Marketplaces", 0, ["mk-lista", "mk-resumo", "mk-loja", "mk-vendas", "mk-financeiro", "mk-bi", "mk-avaliacoes"]],
];
// presentes em várias telas: não precisam de explicação em cada uma
export const COMUNS = ['main .head a[href^="/painel"]', "#save-btn", "#pub-btn", "#ajuda-btn", 'a[href="javascript:history.back()"]', "dialog .actions .btn", "dialog [data-x]", ".menu-cfg"];
const P = (sel, t, d, a) => ({ sel, t, d, a });
const abaP = P("#tabs", "Abas", "As partes do restaurante.", "abas");
export const ATLAS = [
  { id: "login", min: 0, t: "Entrar", d: "Porta de entrada do painel.", tela: "login", pts: [P("input[name=email]", "E-mail", "O cadastrado pela Sua Agência.", "entrar"), P("input[name=password]", "Senha", "Quem tem link de acesso não precisa.", "entrar"), P("form .btn.primary", "Entrar", "Abre o painel.", "entrar")] },
  { id: "lista", min: 1, t: "Restaurantes", d: "Todos os clientes food.", tela: "lista", pts: [P(".nav", "Menu", "Restaurantes, Usuários e Ajuda.", "conhecer"), P("#pw-btn", "Senha", "Troca a sua senha.", "trocar-senha"), P("#logout-btn", "Sair", "Encerra a sessão.", "entrar"), P("#q", "Busca", "Por nome.", "conhecer"), P("#new-btn", "Novo restaurante", "Cria um rascunho.", "novo"), P(".lb-card:nth-child(1) .pill", "Situação", "No ar ou Rascunho.", "publicar"), P(".lb-card:nth-child(1) .stats", "Resumo", "Visitas, cadastros, clientes e itens.", "relatorio"), P(".lb-card:nth-child(1) .foot .primary", "Abrir", "Edita o restaurante.", "abas"), P(".lb-card:nth-child(1) .foot a:nth-child(2)", "Clientes", "Vai direto à base.", "clientes"), P(".lb-card:nth-child(1) .foot a:nth-child(3)", "Ver", "Abre a página.", "publicar"), P("main > p.hint", "Gasto com IA", "Só administrador.", "gasto-ia"), P("#ajuda-btn", "Ajuda da tela", "Guias desta tela.", "ajuda-tela")] },
  { id: "cli", min: 0, t: "Painel do restaurante", d: "O que o dono e a equipe da casa veem.", tela: "cli-reservas", pts: [P("#tabs", "Abas", "Só o que o restaurante usa no dia a dia.", "restaurante-painel"), P("#wa-card", "WhatsApp", "Conecta o número da casa.", "wa-conectar"), P("#res-f", "Filtros", "Hoje, 30 dias, aguardando e passadas.", "reservas-dia"), P("#res-new", "Nova reserva", "Para telefone e balcão.", "reserva-nova"), P('[data-rs$=":confirmed"]', "Confirmar", "Avisa o cliente.", "reservas-dia"), P('[data-rs$=":declined"]', "Recusar", "Com motivo.", "reservas-dia")] },
  { id: "inicio", min: 1, t: "Início", d: "Endereços, acessos e QR Codes.", tela: "inicio", pts: [abaP, P("#pub-btn", "Publicar / Tirar do ar", "Muda a situação.", "publicar"), P("#utm-ch", "Onde vai divulgar", "Define a origem do link.", "utm"), P("#utm-camp", "Campanha", "Opcional.", "utm"), P("#utm-lines", "Endereços", "Copie já com rastreio.", "utm"), P("#al-label", "Para quem é", "Identifica o link de acesso.", "acesso"), P("#al-new", "Gerar link de acesso", "Entrada sem senha.", "acesso"), P("#al-wa", "Link do WhatsApp", "Para o restaurante conectar.", "wa-enviar"), P("#al-list", "Links criados", "Desative quando precisar.", "acesso"), P(".qr-card:nth-child(1)", "QR Codes", "SVG ou display em PDF.", "qr")] },
  { id: "dados", min: 1, t: "Dados", d: "Informações da casa.", tela: "dados", pts: [abaP, P(C("#ai-d-go"), "Preencher com IA", "Lê os links da casa.", "dados-ia"), P(C('[data-k="tagline"]'), "Restaurante", "Nome, frase e descrição.", "dados"), P(C('[data-k="whatsapp"]'), "Contato", "", "dados"), P(K("address"), "Endereço", "Rua, número — bairro, cidade/UF.", "dados"), P(K("maps_query"), "Busca no Maps", "Opcional.", "dados"), P(K("google_review_url"), "Avaliar no Google", "Link do Perfil da Empresa.", "dados"), P(C("#hours"), "Horários", "Informativo.", "horarios"), P(C('[data-k="legal.cnpj"]'), "Privacidade", "LGPD.", "dados"), P(C('[data-k="gtm_id"]'), "SEO e GTM", "Google e pixels.", "seo"), P(".prev", "Prévia", "Atualiza ao salvar.", "abas")] },
  { id: "visual", min: 1, t: "Visual", d: "Logo, capa, cores e fontes.", tela: "visual", pts: [abaP, P(C("#ai-v-go"), "Cores com IA", "A partir da logo.", "visual-ia"), P(".logo-box", "Logo", "500 × 500 px.", "logo"), P(".cover-box:not(.m)", "Capa", "1920 × 1080 px.", "logo"), P(".cover-box.m", "Capa para celular", "1080 × 1080 px.", "logo"), P(".presets", "Estilos prontos", "Um clique troca tudo.", "cores"), P(C('[data-c="primary"]'), "Cores", "Ajuste fino.", "cores"), P(C('[data-k="theme.heading_font"]'), "Fontes", "", "cores"), P(".prev", "Prévia", "Atualiza ao salvar.", "abas")] },
  { id: "links", min: 1, t: "Links e pedidos", d: "Página de links, salão e botão de pedido.", tela: "links", pts: [abaP, P(".style-pick", "Modelo", "Clássico ou Vitrine.", "links-modelo"), P("#lks .lk.auto", "Botão automático", "Vem do que está ligado.", "links"), P("#lks .lk:has(.lk-url)", "Link", "Texto e endereço.", "links"), P("#lks .lk:nth-child(1) .mv", "Ordem", "Sobe e desce.", "links-ordem"), P("#lks .sty-sel", "Estilo", "Cheio ou contorno.", "links-ordem"), P("#lks [data-hi]", "Destaque", "Cor forte.", "links-ordem"), P(".lk-quick", "Adicionar link", "Escolha o tipo.", "links"), P(C('[data-k="salao.title"]'), "Página do salão", "QR da mesa.", "salao"), P(C('[data-k="hub.show_hours"]'), "Blocos de baixo", "Horário e mapa.", "links-modelo"), P(K("menu.order_link"), "Botão Pedir", "No cardápio.", "pedir")] },
  { id: "site", min: 1, t: "Site", d: "O site do restaurante.", tela: "site", pts: [abaP, P(C("#ai-s-go"), "Montar com IA", "Topo, seções e textos.", "site-ia"), P(K("modules.site"), "Site ligado", "", "site-ligar"), P(".style-pick", "Estilo", "3 modelos.", "site-ligar"), P("#photos", "Fotos do espaço", "Até 40.", "site-fotos"), P(C('[data-k="site.title"]'), "Topo", "Primeira tela.", "site-topo"), P("#secs", "Seções", "Clique para editar.", "site-secoes"), P(".sec-pick", "Adicionar seção", "9 tipos.", "site-secoes"), P("#pv-dev", "Prévia", "Celular ou computador.", "site-ligar")] },
  { id: "cardapio", min: 0, t: "Cardápio", d: "Categorias e pratos.", tela: "cardapio-massas", pts: [abaP, P(".cat-list", "Categorias", "Clique para abrir.", "categorias"), P("#c-add", "Nova categoria", "", "categorias"), P("#m-q", "Busca", "Em todo o cardápio.", "ordem-itens"), P("#ai-bulk", "Fotos com IA", "Para itens sem foto.", "item-foto"), P("#c-edit", "Editar categoria", "", "categorias"), P("#m-import", "Importar", "Link, IA ou texto.", "importar-link"), P("#i-add", "Novo item", "", "item-novo"), P(".item-row:nth-child(1) .mv", "Ordem", "", "ordem-itens"), P(".item-row:nth-child(1) .switch", "Aparece no cardápio", "Desligue se acabou.", "item"), P(".item-row:nth-child(1) [data-ied]", "Editar", "Preço, foto e texto.", "item")] },
  { id: "item", min: 0, t: "Editar item", d: "A janela do prato.", tela: "item-topo", pts: [P("dialog [name=iname]", "Nome", "", "item-novo"), P("dialog [name=category]", "Categoria", "", "item-novo"), P("#ai-desc", "Escrever com IA", "Sugere a descrição.", "item-novo"), P("dialog [name=description]", "Descrição", "", "item"), P("dialog [name=subgroup]", "Subgrupo", "Agrupa dentro da categoria.", "item"), P("#prices", "Preços", "Um ou vários tamanhos.", "item"), P(".tag-pick", "Etiquetas", "Viram filtros.", "item"), P("#iimg", "Foto", "Enviar, trocar ou remover.", "item-foto"), P("#ai-photo", "Gerar foto com IA", "Ilustrativa.", "item-foto"), P("dialog label:has([name=active])", "Aparece no cardápio", "", "item"), P("dialog label:has([name=featured])", "Destaque no site", "", "site-secoes"), P("#idel", "Excluir", "Apaga de vez.", "item"), P("dialog .btn.primary", "Salvar", "Vale na hora.", "item")] },
  { id: "importar", min: 0, t: "Importar cardápio", d: "Três jeitos de trazer um cardápio.", tela: "importar-link", pts: [P("#im-tab", "Jeitos", "IA, link ou texto.", "importar-ia"), P("#im-url", "Link", "", "importar-link"), P("#im-read", "Ler cardápio", "", "importar-link"), P("#im-cats", "Categorias", "Marque as que quer.", "importar-link"), P('.switch-radio:has([value="append"])', "Adicionar", "Junta ao que existe.", "importar-link"), P('.switch-radio:has([value="replace"])', "Substituir", "Apaga o cardápio atual.", "importar-link"), P("#im-go", "Importar", "", "importar-link")] },
  { id: "marmita", min: 0, t: "Marmitas · Pedidos", d: "Pedidos e produção do dia.", tela: "marmita-pedidos", pts: [abaP, P("#mm-mode", "Pedidos ou cardápios", "", "marmita-semana"), P("#mm-copy", "Copiar link", "Com rastreio.", "marmita-ligar"), P("#mm-edit", "Alterar", "Abre os cardápios.", "marmita-semana"), P("#mm-day", "Dia", "Pedidos anteriores.", "marmita-pedidos"), P(".res-row", "Pedido", "Itens, endereço e pagamento.", "marmita-pedidos"), P('[data-ms$=":feito"]', "Feito", "", "marmita-pedidos"), P('[data-ms$=":cancelado"]', "Cancelar", "Sai da produção.", "marmita-pedidos"), P('a[href$="/marmita"]', "Página da marmita", "Como o cliente vê.", "marmita-ligar")] },
  { id: "marmita-config", min: 0, t: "Marmitas · Cardápios e preços", d: "Semana, tamanhos e entrega.", tela: "marmita-config", pts: [abaP, P(K("modules.marmita"), "Ligar", "Só a agência.", "marmita-ligar"), P("#mm-today", "Cardápio de hoje", "Troca só hoje.", "marmita-hoje"), P("#mm-week", "Resumo da semana", "", "marmita-semana"), P("#mm-menus", "Cardápios", "", "marmita-semana"), P("#mm-add", "Novo cardápio", "", "marmita-semana"), P("#mm-sizes", "Tamanhos", "", "marmita-precos"), P("#mm-size-add", "+ Tamanho", "", "marmita-precos"), P("#mm-extra-add", "+ Adicional", "", "marmita-precos"), P(C('[data-k="marmita.title"]'), "Página", "Título e texto.", "marmita-ligar"), P("#mm-extras", "Adicionais", "", "marmita-precos"), P(C("#mm-fee"), "Entrega e pagamento", "", "marmita-precos"), P("#mm-save", "Salvar", "", "marmita-semana")] },
  { id: "reservas", min: 0, t: "Reservas · Agenda", d: "Pedidos e confirmações.", tela: "reservas", pts: [abaP, P("#wa-card", "WhatsApp", "Conectar o número da casa.", "wa-conectar"), P('a[href$="/reservas"]', "Página de reservas", "Como o cliente vê.", "reservas-ligar"), P("#res-mode", "Agenda ou configurar", "", "reservas-ligar"), P(C(".sched-sum"), "Dias abertos", "", "reservas-horarios"), P("#closed-card", "Datas fechadas", "Agenda cheia ou evento.", "fechar-data"), P("#res-f", "Filtros", "", "reservas-dia"), P("#res-new", "Nova reserva", "", "reserva-nova"), P(".res-row", "Reserva", "Cliente, pessoas e observação.", "reservas-dia"), P('[data-rs$=":confirmed"]', "Confirmar", "", "reservas-dia"), P('[data-rs$=":declined"]', "Recusar", "", "reservas-dia")] },
  { id: "reservas-config", min: 1, t: "Reservas · Configurar", d: "Horários, limites e mensagens.", tela: "reservas-config", pts: [abaP, P(K("modules.reservas"), "Ligar", "", "reservas-ligar"), P("#sched-sum", "Resumo da semana", "Verde = aberto.", "reservas-horarios"), P("#res-sched", "Horários por dia", "", "reservas-horarios"), P(K("reservas.step"), "Intervalo", "", "reservas-ligar"), P(K("reservas.min_hours"), "Antecedência", "", "reservas-ligar"), P(C('[data-k="reservas.title"]'), "Página", "Título, texto e regras.", "reservas-ligar"), P(C('[data-k="reservas.alert_phones"]'), "Avisos no WhatsApp", "", "reservas-mensagens")] },
  { id: "avaliacoes", min: 0, alt: 1500, t: "Avaliações · Respostas", d: "NPS e comentários.", tela: "avaliacoes", pts: [abaP, P("#fb-mode", "Respostas ou configurar", "", "avaliacao-config"), P(".kpis", "Números", "", "avaliacoes"), P(".rep-grid", "Por tema", "", "avaliacoes"), P("#fb-days", "Período", "", "avaliacoes"), P("#fb-type", "Tipo de nota", "", "avaliacoes"), P("#fb-status", "Situação", "", "avaliacoes"), P(".fb-row:nth-child(2)", "Avaliação", "Nota, temas e comentário.", "avaliacoes"), P("[data-fst]", "Situação", "Nova, vista ou resolvida.", "avaliacoes"), P("[data-fnote]", "Anotar", "Só a equipe vê.", "avaliacoes")] },
  { id: "avaliacoes-config", min: 1, t: "Avaliações · Configurar", d: "Perguntas, brinde e alerta.", tela: "avaliacoes-config", pts: [abaP, P(K("modules.avaliacao"), "Ligar", "", "avaliacao-config"), P(C("#fb-q"), "Perguntas", "", "avaliacao-config"), P(C('[data-k="avaliacao.thanks_promoter"]'), "Textos", "", "avaliacao-config"), P(C('[data-k="avaliacao.gift_on"]'), "Brinde", "", "brinde"), P(C('[data-k="avaliacao.alert_max"]'), "Alerta", "", "avaliacao-config")] },
  { id: "wifi", min: 1, t: "Wi-Fi", d: "Cadastro com LGPD.", tela: "wifi", pts: [abaP, P(K("modules.wifi"), "Ligar", "", "wifi"), P(K("wifi.ssid"), "Rede", "", "wifi"), P(K("wifi.password"), "Senha", "", "wifi"), P(K("wifi.popup"), "Abrir sozinho", "", "wifi"), P(C('[data-k="wifi.title"]'), "Textos", "", "wifi")] },
  { id: "clientes", min: 0, t: "Clientes", d: "Base unificada.", tela: "clientes", pts: [abaP, P("#ct-kpis", "Números", "", "clientes"), P("#ct-seg", "Filtros", "", "clientes"), P("#ct-q", "Busca", "", "clientes"), P("#ct-order", "Ordem", "", "clientes"), P("#ct-copy", "Copiar WhatsApps", "Só quem aceita.", "clientes"), P("#ct-csv", "Planilha", "", "clientes"), P("#ct-prev", "Anteriores", "", "clientes"), P("#ct-next", "Próximos", "", "clientes"), P("#ct-rows tr:nth-child(1)", "Cliente", "Clique para abrir.", "cliente-ficha")] },
  { id: "ficha", min: 0, t: "Ficha do cliente", d: "Tudo sobre um cliente.", tela: "cliente-ficha", pts: [P("dialog .btn.ok", "WhatsApp", "Abre a conversa.", "cliente-ficha"), P("dialog .kpis", "Resumo", "", "cliente-ficha"), P("dialog [name=cname]", "Nome", "", "cliente-ficha"), P("dialog [name=notes]", "Anotação", "", "cliente-ficha"), P("dialog .timeline", "Histórico", "", "cliente-ficha"), P("#c-optout", "Parar promoções", "Tira da lista de promoções.", "lgpd"), P("#c-del", "Excluir (LGPD)", "", "lgpd")] },
  { id: "relatorio", min: 0, t: "Relatório", d: "Os números do restaurante.", tela: "relatorio", pts: [abaP, P("#rd", "Período", "", "relatorio"), P(".kpis", "Resumo", "", "relatorio"), P(".chart", "Dia a dia", "", "relatorio"), P(".utm-t", "Origem", "UTM.", "relatorio-utm"), P(".rep-grid", "Detalhes", "Botões, pratos, páginas.", "relatorio")] },
  { id: "display", min: 1, t: "Display e plaquinha", d: "A arte do QR em PDF.", tela: "plaquinha", pts: [P(".top-bar .seg", "Modelo", "PDF ou dobrável.", "display-verso"), P("#a-title", "Título", "", "display"), P("#a-reset", "Texto padrão", "Volta ao original.", "display"), P("#a-text", "Texto", "", "display"), P("#a-back", "Verso", "", "display-verso"), P("label:has(#a-mirror)", "Posição do verso", "", "display-verso"), P(".bg-row", "Fundo", "", "display"), P("#a-ai-box", "Fundo com IA", "", "display"), P(".range", "Escurecer", "", "display"), P("#a-size", "Tamanho", "", "display"), P("label:has(#a-bleed)", "Sangria", "Só gráfica.", "display"), P("#a-dl", "Baixar PDF", "", "display"), P(".acr .prev", "Prévia", "", "display")] },
  { id: "publicacao", min: 1, t: "Publicação", d: "Módulos, endereço e domínio.", tela: "publicacao", pts: [abaP, P(C('[data-k="modules.hub"]'), "Módulos", "", "publicar"), P('label.f:has([data-k="R.slug"])', "Endereço", "", "endereco"), P(K("R.custom_domain"), "Domínio próprio", "", "dominio"), P("#dns-btn", "Verificar DNS", "", "dominio"), P("#del-btn", "Excluir", "Só administrador.", "excluir")] },
  { id: "usuarios", min: 2, t: "Usuários", d: "Quem entra no painel.", tela: "usuarios", pts: [P("#new", "+ Usuário", "", "usuarios"), P("#rows tr:nth-child(1) td:nth-child(3)", "Perfil", "", "usuarios"), P("#rows tr:nth-child(2) td:nth-child(4)", "Restaurantes", "O que o cliente enxerga.", "usuarios"), P("#rows tr:nth-child(1) [data-edit]", "Editar", "", "usuarios")] },
  { id: "p-links", min: 0, t: "Página de links", d: "O endereço da bio do Instagram.", tela: "pub-links", pts: [P(".hero", "Logo e capa", "Aba Visual.", "logo"), P(".main .btn", "Botões", "Aba Links e pedidos.", "links"), P(".main .card.info", "Horário", "Aba Dados.", "horarios"), P(".map", "Mapa", "Aba Links e pedidos.", "links-modelo")] },
  { id: "p-site", min: 0, t: "Site", d: "Aba Site.", tela: "pub-site", pts: [P("h1", "Título", "Topo do site.", "site-topo"), P("section", "Seções", "", "site-secoes")] },
  { id: "p-cardapio", min: 0, t: "Cardápio", d: "O que abre no QR da mesa.", tela: "pub-cardapio", pts: [P(".mh", "Topo", "Configurar o cardápio.", "cardapio-config"), P(".srch", "Busca", "", "cardapio-config"), P("#flt", "Filtros", "Vêm das etiquetas.", "item"), P("#chips", "Categorias", "", "categorias"), P(".it", "Prato", "Toque para abrir.", "item"), P(".rv-band", "Convite para avaliar", "", "cardapio-config"), P(".fabs", "Botões fixos", "Pedir e avaliar.", "pedir")] },
  { id: "p-prato", min: 0, t: "Prato aberto", d: "Foto, descrição e preços.", tela: "pub-item", pts: [P("#mdc", "Detalhes", "Vêm do item.", "item")] },
  { id: "p-salao", min: 0, t: "Página do salão", d: "O QR da mesa.", tela: "pub-salao", pts: [P(".sl-top", "Saudação", "", "salao"), P(".sl-t.first", "Cardápio", "", "salao"), P(".sl-gift", "Brinde", "Quando está ligado.", "brinde"), P(".sl-t.google", "Google", "", "salao")] },
  { id: "p-wifi", min: 0, t: "Wi-Fi", d: "Cadastro para receber a senha.", tela: "pub-wifi", pts: [P(".wifi-form [name=name]", "Nome", "", "wifi"), P(".wifi-form [name=phone]", "WhatsApp", "", "wifi"), P(".wifi-form label:has([name=terms])", "Aceite", "Obrigatório.", "wifi"), P(".wifi-form label:has([name=marketing])", "Promoções", "Opcional.", "lgpd")] },
  { id: "p-reservas", min: 0, t: "Reservas", d: "O pedido de mesa.", tela: "pub-reservas", pts: [P("[name=date]", "Data", "", "reservas-horarios"), P("[name=people]", "Pessoas", "", "reservas-ligar"), P("#times", "Horário", "", "reservas-horarios"), P("[name=notes]", "Observações", "", "reservas-dia")] },
  { id: "p-marmita", min: 0, t: "Marmita do dia", d: "O cliente monta e pede.", tela: "pub-marmita", pts: [P("#sizes", "Tamanho", "", "marmita-precos"), P("#dishes", "Pratos", "", "marmita-semana"), P("#extras", "Adicionais", "", "marmita-precos"), P("#another", "Outra marmita", "", "marmita-pedidos"), P("#mode", "Entrega ou retirada", "", "marmita-precos"), P("#pays", "Pagamento", "", "marmita-precos")] },
  { id: "p-avaliar", min: 0, t: "Avaliação", d: "A pesquisa de 30 segundos.", tela: "pub-avaliar", pts: [P(".gift-band", "Brinde", "", "brinde"), P("#nps", "Nota", "0 a 10.", "avaliacao-config")] },
  { id: "p-brinde", min: 0, t: "Fim da avaliação", d: "Brinde e convite do Google.", tela: "pub-brinde", pts: [P("#gift", "Brinde", "", "brinde"), P("#gift-code", "Código", "Confira no painel.", "brinde-conferir"), P("#gbox", "Google", "Em destaque para 9 e 10.", "avaliacao-config")] },
  { id: "mk-lista", min: 0, t: "Marketplaces", d: "Todos os restaurantes com loja ligada.", tela: "mk-lista", pts: [P("#days", "Período", "", "mk-geral"), P(".ov-sum", "Totais", "", "mk-geral"), P(".ov-table", "Tabela", "Clique para ordenar.", "mk-geral")] },
  { id: "mk-resumo", min: 0, t: "Resumo", d: "Vendas e taxas.", tela: "mk-resumo", pts: [P("#mk-sec", "Seções", "", "mk-resumo"), P("#mk-d", "Período", "", "mk-resumo"), P("a[href*='orders.csv']", "Planilha", "Baixa as vendas.", "mk-vendas"), P("#mk-add", "+ Conectar loja", "Só a agência.", "mk-ligar"), P(".mk-acc", "Loja conectada", "", "mk-ligar"), P(".mk-kpis", "Números", "", "mk-resumo"), P(".chart", "Por dia", "", "mk-resumo"), P(".rep-grid", "Para onde vai o dinheiro", "", "mk-resumo")] },
  { id: "mk-loja", min: 0, t: "Loja", d: "Status, pausas e horários.", tela: "mk-loja", pts: [P("#mk-st", "Status", "", "mk-loja"), P("#mk-int-add", "Pausar", "", "mk-loja"), P("#mk-hours-ed", "Editar horário", "", "mk-loja")] },
  { id: "mk-vendas", min: 0, alt: 1300, t: "Vendas", d: "Pedido por pedido.", tela: "mk-vendas", pts: [P("#sv-d", "Período", "", "mk-vendas"), P("#sv-s", "Situação", "", "mk-vendas"), P("#sv-q", "Nº do pedido", "", "mk-vendas"), P(".mk-sales", "Lista", "", "mk-vendas")] },
  { id: "mk-financeiro", min: 0, alt: 1400, t: "Financeiro", d: "Eventos e conciliação.", tela: "mk-financeiro", pts: [P("#fv-d", "Período", "", "mk-financeiro"), P(".mk-kpis", "Saldo", "", "mk-financeiro"), P("#fv-i", "Filtro", "", "mk-financeiro"), P("#rc-m", "Mês", "", "mk-financeiro"), P("#rc-go", "Gerar relatório", "", "mk-financeiro")] },
  { id: "mk-bi", min: 0, t: "BI (iFood)", d: "Dados até ontem.", tela: "mk-bi", pts: [P("#bi-f", "De", "", "mk-bi"), P("#bi-t", "Até", "", "mk-bi"), P("#bi-go", "Aplicar", "", "mk-bi"), P(".mk-kpis", "Números", "", "mk-bi"), P(".rep-grid", "Grupos", "", "mk-bi")] },
  { id: "mk-avaliacoes", min: 0, alt: 1200, t: "Avaliações", d: "Notas do iFood.", tela: "mk-avaliacoes", pts: [P("#av-d", "Período", "", "mk-avaliacoes"), P("#mk-rf", "Filtro", "", "mk-avaliacoes"), P(".mk-rv", "Avaliação", "Clique para ver tudo.", "mk-avaliacoes"), P("[data-rp]", "Responder", "", "mk-avaliacoes")] },
];

/* ---------------- Dicionário ---------------- */
export const TIPOS = {
  ifood: "Link da loja no iFood.", rappi: "Link da loja no Rappi.", aiqfome: "Link da loja no aiqfome.", "99food": "Link da loja no 99Food.", reserva: "Use só se a reserva for em outro sistema.", grupo_vip: "Link de convite do grupo.", telefone: "Número com DDD.", site: "Endereço do site.", outro: "Qualquer endereço.",
};
export const VARS = { nome: "Nome do cliente", data: "Data da reserva", hora: "Horário", pessoas: "Quantidade de pessoas", restaurante: "Nome do restaurante", codigo: "Código da reserva", motivo: "Motivo da recusa", observacoes: "O que o cliente escreveu" };
export const MEDIDAS = [["Logo", "Quadrada, 500 × 500 px"], ["Capa do computador", "1920 × 1080 px"], ["Capa para celular", "1080 × 1080 px, sem texto"], ["Fotos do espaço", "1920 × 1080 px, deitadas"], ["Fundo do display", "Em pé, 2000 px ou mais de altura"]];
export const PAGINAS = [["/", "Página de links, ou o site se estiver ligado"], ["/links", "Página de links quando o site está ligado"], ["/cardapio", "Cardápio do salão"], ["/salao", "Página do QR da mesa"], ["/wifi", "Cadastro do Wi-Fi"], ["/reservas", "Pedido de reserva"], ["/marmita", "Marmita do dia"], ["/avaliar", "Avaliação interna"], ["/privacidade", "Política de privacidade"]];
export const GTM = [["food_click", "Clique em qualquer botão", "click_target, click_label, click_url"], ["wifi_lead", "Cadastro no Wi-Fi", ""], ["menu_item_view", "Prato aberto no cardápio", ""]];
export const PALAVRAS = [
  ["Rascunho", "Só quem está logado vê."], ["No ar", "Aberto para todos."], ["Módulo", "Parte que liga e desliga: cardápio, Wi-Fi, reservas…"], ["Salão", "Página do QR da mesa."], ["NPS", "Promotores (9 e 10) menos detratores (0 a 6), de −100 a 100."], ["Promotor", "Deu nota 9 ou 10."], ["Detrator", "Deu nota de 0 a 6."], ["UTM", "Marcação no link que diz de onde veio a visita."], ["Sangria", "Sobra de 3 mm que a gráfica corta."], ["LGPD", "Lei que protege os dados dos clientes."], ["GTM", "Google Tag Manager, onde ficam os pixels."], ["Ticket médio", "Faturamento dividido pelos pedidos."], ["Repasse", "O dinheiro que o marketplace deposita."],
];

/* ---------------- Perguntas comuns ---------------- */
export const FAQ = [
  [1, "O link mostra “Página não encontrada”.", "O restaurante está em <b>Rascunho</b>. Clique em <b>Publicar</b>.", "publicar"],
  [1, "Mudei e não apareceu na página.", "Confira se salvou. A mudança leva até 1 minuto; atualize a página.", "abas"],
  [1, "Um botão não aparece na página de links.", "Botão sem link ou desligado fica oculto. Nos automáticos, a linha diz o que falta ligar.", "links-ordem"],
  [1, "A capa fica cortada no celular.", "Envie a <b>capa para celular</b>, quadrada, 1080 × 1080 px.", "logo"],
  [1, "O iFood ou o Pigz não importa pelo link.", "Eles bloqueiam. Use prints na importação com IA ou cole o texto.", "importar-ia"],
  [1, "A página do salão não mostra o Wi-Fi.", "Ligue o Wi-Fi na aba Wi-Fi e a chave dele em <b>Links e pedidos</b>.", "salao"],
  [1, "O QR impresso parou de funcionar.", "O endereço foi mudado. Volte ao anterior na aba <b>Publicação</b>.", "endereco"],
  [1, "O domínio próprio não abre.", "Confira o registro A e clique em <b>Verificar DNS</b>. O HTTPS leva até 5 minutos.", "dominio"],
  [1, "Os botões de IA não aparecem.", "A IA não está configurada no servidor. Use as opções manuais e avise um administrador.", "dados-ia"],
  [1, "O texto do display está difícil de ler.", "Aumente <b>Escurecer</b> na tela do display.", "display"],
  [0, "O prato acabou. Como tiro?", "Na aba Cardápio, desligue a chave do item.", "item"],
  [0, "O cliente não recebeu a confirmação da reserva.", "Confira se o WhatsApp está conectado e use <b>Enviar teste</b>.", "wa-conectar"],
  [0, "Ninguém consegue reservar.", "Veja o resumo de dias em Reservas. Se tudo estiver cinza, peça à agência para abrir os horários.", "reservas-dia"],
  [0, "A data já está cheia. Como paro de receber pedidos?", "Na aba Reservas, use <b>Fechar uma data</b>: dia inteiro ou só alguns horários.", "fechar-data"],
  [0, "A página diz “Hoje não tem marmita”.", "Nenhum cardápio está marcado para hoje. Use <b>Trocar o cardápio só de hoje</b>.", "marmita-hoje"],
  [0, "O cliente mostrou um brinde. É verdadeiro?", "O código da tela precisa aparecer na avaliação dele no painel.", "brinde-conferir"],
  [0, "Um cliente pediu para apagar os dados.", "Abra a ficha e clique em <b>Excluir (LGPD)</b>.", "lgpd"],
  [0, "O link de acesso não entra mais.", "Ele foi desativado. Peça um novo à agência.", "entrar"],
  [0, "Por que a avaliação não vai sozinha para o Google?", "O Google não permite. O sistema leva o cliente até lá, com o comentário copiado.", "avaliacoes"],
  [0, "Os números do iFood estão diferentes.", "O financeiro do iFood fecha por semana e pode levar semanas para completar.", "mk-financeiro"],
  [2, "O cliente entra e não vê o restaurante.", "Em <b>Usuários → Editar</b>, marque o restaurante.", "usuarios"],
];
export const ATALHOS = [["Ctrl + S  ·  ⌘ + S", "Salvar no editor"], ["Esc", "Fechar janela ou ajuda"], ["/", "Ir para a busca da Central de Ajuda"]];

/* ---------------- Novidades ---------------- */
// Tipo de link, seção, etiqueta, estilo, canal e fonte novos entram sozinhos (npm run ajuda compara com a versão anterior).
export const NOVIDADES = [
  ["2026-12-01", "Links de acesso do restaurante ficam na lista para copiar ou enviar de novo.", 1],
  ["2026-12-01", "Reservas: fechar datas ou horários que já estão cheios.", 0],
  ["2026-11-25", "Importar cardápio: Organizar com IA no “Colar texto” e aviso claro para links do Pigz.", 0],
  ["2026-11-24", "Central de Ajuda, Atlas do sistema, ajuda dentro da tela e manual em PDF.", 0],
  ["2026-11-24", "Rastreio UTM em todos os links e tabela de origem no relatório.", 0],
  ["2026-11-21", "Marketplaces: vendas, taxas e avaliações do iFood em marketplace.example.com.", 1],
  ["2026-11-16", "Cardápio preparado para o Google e mapa do site.", 1],
  ["2026-11-16", "Marmita do dia, com pedidos e produção.", 0],
  ["2026-11-13", "Display de acrílico em PDF, frente e verso.", 1],
  ["2026-11-13", "Página do salão e brinde para quem avalia.", 0],
  ["2026-11-10", "Food no ar.", 0],
];
