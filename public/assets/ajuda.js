// Central de Ajuda (/painel/ajuda) e ajuda dentro da tela (botão ?). Conteúdo: /api/ajuda.
import { api, esc, $, $$, toast } from "/assets/common.js";

let dados;
export const carregar = () => (dados ||= api("/api/ajuda").catch(e => { dados = null; throw e; }));
const IMG = src => `/api/ajuda/${src}`;
export const semAcento = s => String(s || "").replace(/<[^>]+>/g, " ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// palavras que as pessoas usam com o mesmo sentido
const SINONIMOS = ["prato produto item", "mesa salao", "reserva agendamento mesa", "nota nps avaliacao satisfacao", "brinde presente", "preco valor", "plaquinha display acrilico qr", "pedido delivery","mudar trocar alterar editar ajustar", "duas dois varias varios mais", "apagar excluir remover tirar deletar", "foto imagem", "zap whats whatsapp", "cor cores paleta", "criar nova novo adicionar colocar incluir", "ordem posicao mover arrastar", "numeros relatorio estatistica visitas", "publicar online ar"].map(l => l.split(" "));
const VAZIAS = new Set("a o as os de da do das dos e em no na nos nas um uma para pra por com que como eu meu minha se ao".split(" "));
const raiz = p => (p.length > 5 ? p.slice(0, -2) : p.length > 4 ? p.slice(0, -1) : p);
const formas = p => [p, ...(SINONIMOS.find(l => l.includes(p)) || [])];

/** Guias que combinam com a busca, do mais parecido para o menos. */
export function buscar(D, q, exato = 0.5) {
  const todas = semAcento(q).split(/[^a-z0-9@#+]+/).filter(Boolean), ps = todas.filter(p => !VAZIAS.has(p));
  if (!ps.length) return [];
  const tem = (txt, p) => txt.some(w => w.startsWith(p));
  const peso = (txt, p) => { const [orig, ...sin] = formas(p).map(raiz); return tem(txt, orig) ? 1 : sin.some(x => tem(txt, x)) ? 0.7 : 0; };
  const nota = a => {
    const sep = x => semAcento(x).split(/[^a-z0-9@#+]+/), t = sep(a.t), k = sep(`${a.kw || ""} ${a.s}`), c = sep(a.steps.map(s => `${s.t} ${s.d}`).join(" "));
    let n = 0, achou = 0;
    for (const p of ps) { const x = Math.max(6 * peso(t, p), 4 * peso(k, p), 1 * peso(c, p)); if (x) achou++; n += x; }
    return achou >= Math.ceil(ps.length * exato) ? n * (achou / ps.length) : 0;
  };
  return D.artigos.map(a => [nota(a), a]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
/** Perguntas de Problemas comuns que combinam com a busca. */
export function buscarFaq(D, q) {
  return buscar({ artigos: D.faq.map(f => ({ t: f.q, s: "", steps: [], f })) }, q, 1).map(x => x.f).filter((_, i) => i < 2);
}

export function figura(img, alt) {
  if (!img) return "";
  return `<figure class="aj-fig${img.cel ? " cel" : ""}"><div class="aj-im" data-zoom><img src="${IMG(img.src)}" width="${img.w}" height="${img.h}" alt="${esc(alt)}" loading="lazy">
    ${(img.marks || []).map((m, i) => `<i style="left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%"><b>${i + 1}</b></i>`).join("")}</div></figure>`;
}
/** Imagem ampliada com as marcações. */
export function ligarZoom(root) {
  root.addEventListener("click", e => {
    const z = e.target.closest("[data-zoom]");
    if (!z) return;
    const d = document.createElement("dialog");
    d.className = "aj-zoom";
    d.innerHTML = `<button class="btn sm" aria-label="Fechar">Fechar ✕</button>`;
    const c = z.cloneNode(true); c.removeAttribute("data-zoom"); if (z.closest(".cel")) c.style.cssText = "width:min(420px,86vw)";
    d.append(c); document.body.append(d); d.showModal();
    c.querySelector("i")?.scrollIntoView({ block: "nearest", inline: "center" });
    d.onclick = ev => { if (ev.target === d || ev.target.closest("button")) d.close(); };
    d.onclose = () => d.remove();
  });
}

/* ---------- ajuda dentro da tela ---------- */
const telaAtual = () => {
  const p = location.pathname.replace(/\/+$/, "").split("/").pop();
  const tela = p === "painel" || p === "index" ? "lista" : p;
  return [tela, $("#tabs button.on")?.dataset.t || null];
};
const visivel = el => !!el && el.getClientRects().length > 0;

let painel;
export function botaoAjuda() {
  const b = document.createElement("button");
  b.id = "ajuda-btn"; b.type = "button"; b.title = "Ajuda desta tela"; b.setAttribute("aria-label", "Ajuda desta tela"); b.textContent = "?";
  b.onclick = () => (painel ? fechar() : abrir());
  document.body.append(b);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && painel && !$("dialog[open]")) fechar(); });
}
function fechar() { painel?.remove(); painel = null; document.body.classList.remove("aj-aberta"); $("#ajuda-btn").classList.remove("on"); $("#ajuda-btn").focus(); }

async function abrir(guia) {
  if (!painel) {
    painel = document.createElement("aside");
    painel.className = "aj-painel"; painel.setAttribute("aria-label", "Ajuda");
    document.body.append(painel);
    document.body.classList.add("aj-aberta"); // em tela larga a página encolhe e nada fica atrás da ajuda
    ligarZoom(painel);
    $("#ajuda-btn").classList.add("on");
  }
  painel.innerHTML = `<p class="muted" style="padding:20px">Carregando…</p>`;
  try { const D = await carregar(); if (painel) (guia ? mostrarGuia(D, guia) : mostrarLista(D)); }
  catch (x) { if (painel) painel.innerHTML = `<p class="note warn" style="margin:16px">${esc(x.message)}</p>`; }
}
const topo = (t, voltar) => `<div class="aj-topo">${voltar ? `<button class="btn sm ghost" data-voltar>← Voltar</button>` : ""}<h2>${t}</h2><button class="btn sm ghost" data-fechar aria-label="Fechar">✕</button></div>`;
const item = a => `<button class="aj-item" data-guia="${a.id}"><b>${a.t}</b><span>${a.s}</span></button>`;

function mostrarLista(D) {
  const [tela, aba] = telaAtual();
  const pesos = D.artigos.map(a => {
    const n = a.steps.filter(s => s.onde && s.onde[0] === tela && (!s.onde[1] || !aba || s.onde[1] === aba)).length;
    return [n / a.steps.length, a];
  });
  const daqui = pesos.filter(x => x[0] >= 0.5).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  const atlas = D.atlas.find(s => s.onde && s.onde[0] === tela && (!s.onde[1] || s.onde[1] === aba));
  painel.innerHTML = `${topo("Ajuda")}<div class="aj-corpo">
    <input type="search" id="aj-q" placeholder="O que você quer fazer?" aria-label="Buscar na ajuda">
    <div id="aj-lista"></div>
    <div class="aj-links">${atlas ? `<a href="/painel/ajuda#/atlas/${atlas.id}" target="_blank">Ver esta tela no Atlas</a>` : ""}<a href="/painel/ajuda" target="_blank">Abrir a Central de Ajuda</a></div></div>`;
  const lista = q => { const r = q ? buscar(D, q).slice(0, 12) : daqui; $("#aj-lista").innerHTML = `<p class="aj-sub">${q ? "Resultados" : "Guias desta tela"}</p>` + (r.map(item).join("") || `<p class="muted small">Nada encontrado. Tente outra palavra.</p>`); };
  lista("");
  $("#aj-q").oninput = e => lista(e.target.value);
  ligar(D);
}
function mostrarGuia(D, id) {
  const a = D.artigos.find(x => x.id === id);
  if (!a) return mostrarLista(D);
  painel.innerHTML = `${topo(a.t, true)}<div class="aj-corpo"><p class="muted">${a.s}</p>
    ${a.steps.map((s, i) => `<section class="aj-passo"><h3><span>${i + 1}</span>${s.t}</h3><p>${s.d}</p>${figura(s.img, s.t)}
      ${podeMostrar(s) ? `<button class="btn sm aj-mostrar" data-passo="${i}">Mostrar na tela</button>` : ""}</section>`).join("")}
    ${(a.dicas || []).map(d => `<p class="aj-dica">${d}</p>`).join("")}
    ${a.rel.length ? `<p class="aj-sub">Veja também</p>${a.rel.map(r => item(D.artigos.find(x => x.id === r))).join("")}` : ""}
    <div class="aj-links"><a href="/painel/ajuda#/guia/${a.id}" target="_blank">Abrir na Central de Ajuda</a></div></div>`;
  painel.querySelectorAll('.aj-corpo a[href^="#/"]').forEach(l => { l.href = "/painel/ajuda" + l.getAttribute("href"); l.target = "_blank"; });
  ligar(D, a);
}
// só oferece quando o passo é desta página (no editor, troca de aba sozinho)
function podeMostrar(s) {
  if (!s.onde || !s.m?.length || s.onde[0] !== telaAtual()[0]) return false;
  return !!s.onde[1] || s.m.some(m => { try { return document.querySelector(m); } catch { return false; } });
}
const clicar = sel => { const b = $(sel); if (b && !b.classList.contains("on")) b.click(); };
async function mostrar(s) {
  const [, aba, sub] = s.onde;
  if (aba && !$(`#tabs [data-t="${aba}"]`)) return toast("Seu perfil não tem essa aba.");
  if (aba) clicar(`#tabs [data-t="${aba}"]`);
  $$(".aj-alvo").forEach(x => x.classList.remove("aj-alvo"));
  let alvos = [];
  for (let i = 0; i < 12 && !alvos.length; i++) { // a aba carrega do servidor: espera os campos aparecerem
    await new Promise(r => setTimeout(r, i ? 250 : 60));
    if (sub && !alvos.length) sub.split(" >> ").forEach(clicar);
    alvos = s.m.map(m => $$(m).find(visivel)).filter(Boolean);
  }
  if (!alvos.length) return toast("Abra o item ou a janela na tela e clique de novo.");
  alvos[0].scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  alvos.forEach(x => x.classList.add("aj-alvo"));
  if (innerWidth < 1100) fechar();
  setTimeout(() => alvos.forEach(x => x.classList.remove("aj-alvo")), 5000);
}
function ligar(D, a) {
  painel.onclick = e => {
    const g = e.target.closest("[data-guia]"); if (g) return mostrarGuia(D, g.dataset.guia);
    if (e.target.closest("[data-voltar]")) return mostrarLista(D);
    if (e.target.closest("[data-fechar]")) return fechar();
    const p = e.target.closest("[data-passo]"); if (p) mostrar(a.steps[p.dataset.passo]);
  };
  painel.scrollTop = 0; const c = $(".aj-corpo", painel); if (c) c.scrollTop = 0;
}
