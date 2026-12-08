// Lateral esquerda do painel de marketplaces: lojas conectadas, agrupadas por cliente. Sempre visível.
import { api, esc, $, $$ } from "/assets/common.js";

const DOT = { ok: ["#12b76a", "Atualizada"], waiting: ["#f79009", "Aguardando a loja autorizar os apps no iFood"], running: ["#e8590c", "Atualizando…"], error: ["#f04438", "Com erro"], pending: ["#98a2b3", "Aguardando a primeira leitura"] };
let filter = "";

export async function mkSidebar() {
  if (!document.querySelector('link[href="/assets/mk.css"]')) document.head.insertAdjacentHTML("beforeend", '<link rel="stylesheet" href="/assets/mk.css">');
  let aside = $(".mk-side");
  if (!aside) {
    aside = document.createElement("aside");
    aside.className = "mk-side";
    document.body.classList.add("mk-has-side");
    $("main.wrap")?.before(aside);
    const fit = () => { const h = $("header.top")?.offsetHeight || 58; aside.style.setProperty("--top", `${h}px`); };
    fit(); addEventListener("resize", fit);
    addEventListener("mk:changed", () => mkSidebar());
  }
  let d;
  try { d = await api("/api/marketplaces/sidebar"); } catch (x) { aside.innerHTML = `<p class="hint" style="padding:16px">${esc(x.message)}</p>`; return; }
  const cur = location.pathname.startsWith("/painel/restaurante") ? Number(new URLSearchParams(location.search).get("id")) : 0;
  const total = d.groups.reduce((a, g) => a + g.stores.length, 0);
  aside.innerHTML = `<div class="mk-side-head">
      <a href="/painel/marketplaces" class="mk-side-all ${!cur ? "on" : ""}">Visão geral</a>
      ${d.staff ? `<button class="btn sm primary" id="mk-side-add" title="Conectar a loja de um cliente">+ Conectar loja</button>` : ""}
    </div>
    <div class="mk-side-title"><span>Lojas conectadas</span><span class="pill nodot">${total}</span></div>
    ${total > 6 ? `<input type="search" id="mk-side-q" placeholder="Buscar cliente ou loja" value="${esc(filter)}">` : ""}
    <nav class="mk-side-list">${d.groups.length ? d.groups.map(g => `<div class="mk-side-g ${g.id === cur ? "on" : ""}" data-txt="${esc((g.name + " " + g.stores.map(s => s.name).join(" ")).toLowerCase())}">
      <a class="mk-side-client" href="/painel/restaurante?id=${g.id}#marketplaces">${g.logo ? `<img src="${esc(g.logo)}" alt="">` : `<span class="ph">${esc(g.name.slice(0, 1))}</span>`}<span>${esc(g.name)}</span></a>
      ${g.stores.map(s => { const [c, t] = DOT[s.state] || DOT.pending; return `<a class="mk-side-store" href="/painel/restaurante?id=${g.id}#marketplaces" title="${esc(s.error || t)}"><i style="background:${c}"></i><b>${esc(s.label)}</b><span>${esc(s.name)}</span></a>`; }).join("")}
    </div>`).join("") : `<p class="hint" style="padding:4px 16px">Nenhuma loja conectada ainda.${d.staff ? " Use “+ Conectar loja”." : ""}</p>`}</nav>`;
  const q = $("#mk-side-q");
  const apply = () => $$(".mk-side-g", aside).forEach(g => { g.hidden = !!filter && !g.dataset.txt.includes(filter); });
  if (q) { q.oninput = () => { filter = q.value.trim().toLowerCase(); apply(); }; apply(); }
  const add = $("#mk-side-add");
  if (add) add.onclick = async () => { const m = await import("/assets/mk-connect.js"); m.connectDialog({ rid: cur || null }); };
  // Atualiza sozinha enquanto alguma loja estiver baixando dados
  clearTimeout(aside._t);
  if (d.groups.some(g => g.stores.some(s => s.state === "running" || s.state === "pending"))) aside._t = setTimeout(() => mkSidebar(), 15e3);
}
