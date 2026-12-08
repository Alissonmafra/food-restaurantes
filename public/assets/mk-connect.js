// Janela "Conectar loja": situação dos apps do iFood, lojas que autorizaram e ID manual.
import { api, esc, $$, toast, busy } from "/assets/common.js";

const ST = { ok: ["ok", "Funcionando"], waiting: ["warn", "Sem loja autorizada"], bad: ["warn", "Chave recusada"], error: ["warn", "Erro"], missing: ["", "Sem chave"] };
const APP_PT = { fin: "Finanças", review: "Avaliações", catalog: "Catálogo", bi: "BI", test: "Teste" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** rid = restaurante já escolhido (aba do restaurante) ou null (escolher o cliente na janela). */
export async function connectDialog({ rid = null, onDone } = {}) {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog" class="mk-cx"><h2>Conectar loja de marketplace</h2>
    <div id="cx-client"></div>
    <h3><span class="n">1</span>Apps do iFood <button type="button" class="btn sm ghost" id="cx-retest" style="margin-left:auto">Testar de novo</button></h3>
    <div id="cx-apps"><p class="hint"><span class="spin"></span> Conferindo os apps…</p></div>
    <h3><span class="n">2</span>Lojas que autorizaram os apps</h3>
    <div id="cx-stores"><p class="hint"><span class="spin"></span> Buscando lojas…</p></div>
    <h3><span class="n">3</span>Ou informe o ID da loja</h3>
    <div class="mk-cx-manual"><label class="f">ID da loja no iFood (merchantId)<input id="cx-ext" placeholder="ex.: 11111111-2222-4333-8444-555555555555" autocomplete="off" spellcheck="false"></label><button class="btn" type="button" id="cx-man">Conectar</button></div>
    <span class="hint">Está no Portal do Parceiro do iFood (Perfil da loja) ou na aba Permissões do app no Portal do Desenvolvedor. Use quando a loja ainda não aparece na lista acima.</span>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" value="x">Fechar</button></div></form>`;
  document.body.append(d); d.showModal(); d.addEventListener("close", () => d.remove());
  const q = s => d.querySelector(s);

  // Cliente (quando a janela é aberta fora de um restaurante)
  let clients = [];
  if (!rid) {
    try { clients = await api("/api/restaurants"); } catch {}
    q("#cx-client").innerHTML = `<label class="f">Cliente (restaurante)<select id="cx-rid"><option value="">Escolha o cliente…</option>${clients.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></label>`;
  }
  const chosen = () => rid || Number(q("#cx-rid")?.value) || 0;
  const link = async (external_id, name) => {
    const r = chosen();
    if (!r) { toast("Escolha o cliente primeiro.", true); q("#cx-rid")?.focus(); return; }
    await api(`/api/restaurants/${r}/marketplaces`, { method: "POST", body: { platform: "ifood", external_id, name } });
    d.close(); toast("Loja conectada. Baixando os últimos 90 dias…");
    dispatchEvent(new CustomEvent("mk:changed"));
    if (onDone) onDone(r); else if (!location.search.includes(`id=${r}`)) location.href = `/painel/restaurante?id=${r}#marketplaces`;
  };
  q("#cx-man").onclick = e => {
    const v = q("#cx-ext").value.trim();
    if (!UUID.test(v)) { toast("O ID da loja tem o formato 8-4-4-4-12 letras e números (ex.: 11111111-2222-4333-8444-555555555555).", true); return; }
    busy(e.currentTarget, async () => { try { await link(v, ""); } catch (x) { toast(x.message, true); } });
  };

  const loadApps = async (refresh = false) => {
    q("#cx-apps").innerHTML = `<p class="hint"><span class="spin"></span> Conferindo os apps…</p>`;
    try {
      const { platforms } = await api(`/api/marketplaces/apps${refresh ? "?refresh=1" : ""}`);
      const apps = platforms.find(p => p.id === "ifood")?.apps || [];
      const anyOk = apps.some(a => a.state === "ok"), waiting = apps.some(a => a.state === "waiting");
      q("#cx-apps").innerHTML = `<div class="mk-cx-apps">${apps.map(a => { const [c, t] = ST[a.state] || ST.error;
        return `<div class="mk-cx-app"><b>${esc(a.label)}</b><span class="pill ${c}">${t}</span>${a.state === "bad" || a.state === "error" ? `<span class="hint">${esc(a.message)}</span>` : ""}</div>`; }).join("")}</div>
        ${!anyOk && waiting ? `<p class="note info" style="margin-top:8px">As chaves estão certas, mas o iFood só libera o acesso de um app depois que <b>pelo menos uma loja</b> o autoriza. Enquanto os apps não forem homologados, só o app de <b>Teste</b> (ligado à loja de teste) funciona.</p>` : ""}`;
    } catch (x) { q("#cx-apps").innerHTML = `<p class="note warn">${esc(x.message)}</p>`; }
  };
  const loadStores = async () => {
    try {
      const { platforms } = await api("/api/marketplaces");
      const p = platforms.find(x => x.id === "ifood") || { merchants: [] };
      const ms = p.merchants || [];
      q("#cx-stores").innerHTML = `${p.error ? `<p class="note warn">${esc(p.error)}</p>` : ""}
        ${ms.length ? `${ms.length > 5 ? `<input type="search" id="cx-q" placeholder="Buscar loja" style="width:100%;margin-bottom:8px">` : ""}
          <div class="mk-cx-list">${ms.map(m => `<div class="mk-acc" data-txt="${esc((m.name + " " + (m.corporate || "") + " " + m.id).toLowerCase())}"><div><b>${esc(m.name)}</b><div class="muted small">${esc(m.corporate || "")}</div>
            <div class="row" style="gap:4px;flex-wrap:wrap;margin-top:4px">${m.test ? `<span class="pill warn nodot">loja de teste</span>` : ""}${(m.apps || []).map(a => `<span class="pill ok">${APP_PT[a] || a}</span>`).join("")}</div></div>
            ${m.linked ? `<span class="pill">${m.linked.id === chosen() ? "Já conectada aqui" : `Conectada a ${esc(m.linked.name)}`}</span>` : `<button class="btn sm primary" type="button" data-m="${esc(m.id)}" data-n="${esc(m.name)}">Conectar</button>`}</div>`).join("")}</div>`
        : `<div class="note">Nenhuma loja autorizou os apps ainda. Para conectar uma loja de cliente:
            <ol class="mk-cx-steps"><li>No <a href="https://developer.ifood.com.br" target="_blank" rel="noopener">Portal do Desenvolvedor</a> → Meus aplicativos → app → aba <b>Permissões</b>, busque a loja pelo ID ou CNPJ e envie o pedido (precisa do app homologado).</li>
            <li>O dono da loja aprova no <a href="https://portal.ifood.com.br" target="_blank" rel="noopener">Portal do Parceiro</a>.</li>
            <li>Espere até 10 minutos e clique em <b>Testar de novo</b>: a loja aparece aqui.</li></ol></div>`}`;
      $$("[data-m]", d).forEach(b => b.onclick = () => busy(b, async () => { try { await link(b.dataset.m, b.dataset.n); } catch (x) { toast(x.message, true); } }));
      const sq = q("#cx-q"); if (sq) sq.oninput = () => { const t = sq.value.trim().toLowerCase(); $$(".mk-cx-list .mk-acc", d).forEach(r => { r.hidden = !!t && !r.dataset.txt.includes(t); }); };
    } catch (x) { q("#cx-stores").innerHTML = `<p class="note warn">${esc(x.message)}</p>`; }
  };
  q("#cx-retest").onclick = e => busy(e.currentTarget, async () => { await loadApps(true); await loadStores(); });
  await loadApps();
  await loadStores();
}
