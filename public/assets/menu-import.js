// Importar cardápio: link do CardápioWeb (com fotos) ou texto colado (iFood, Anota AI, PDF…).
import { api, esc, $, $$, toast, busy, brl } from "/assets/common.js";
const ICON_UP = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>';

/* ---------- Texto colado → formato simples ---------- */
const PRICE = /R\$\s*([\d.]+,\d{2}|\d+)/gi;
const NOISE = /^(adicionar|ver mais|ver tudo|esgotado|indispon[ií]vel|grátis|gr[aá]tis|novo|novidade|destaque|promo[cç][aã]o|mais pedido|-?\d+\s?%( off)?|\d+\s*-\s*\d+\s*min|\d,\d|\d+(,\d)?\s*km|•|·|\+)$/i;
const CAT_WORDS = /^(bebidas?|por[cç][oõ]es|lanches|pizzas?|sobremesas?|combos?|entradas?|pratos?( .*)?|executivos?|drinks?|cervejas?|sucos?|refrigerantes?|doces|salgados|a[cç]a[ií]|hamb[uú]rgueres|burgers?|massas|saladas|especiais|promo[cç][oõ]es|kids|infantil|adicionais|guarni[cç][oõ]es|acompanhamentos|carnes|peixes|frutos do mar|temakis?|pokes?|sushis?|yakisoba|sopas|caldos|marmit(as|ex)|caf[eé]s?|ch[aá]s|vinhos|destilados|petiscos|tira-gostos|espetinhos|grelhados|frango|sandu[ií]ches|beirutes|esfihas|pastéis|past[eé]is|crepes|tapiocas|wraps|bowls|destaques|os mais pedidos|mais pedidos)\b/i;
const toNum = s => Number(String(s).replace(/\./g, "").replace(",", "."));
const fmtNum = n => n.toFixed(2).replace(".", ",");

export function pastedToSimple(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(l => l && !NOISE.test(l));
  const out = [];
  let cat = null, written = null, buf = [], last = null;
  const isCatLike = l => l.length <= 32 && !/[.,;:!?]$/.test(l) && (CAT_WORDS.test(l) || (l === l.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(l)));
  const flushCat = c => { if (c) cat = c; };
  for (const l of lines) {
    const prices = [...l.matchAll(PRICE)].map(m => toNum(m[1])).filter(n => n > 0);
    if (!prices.length) { buf.push(l); continue; }
    const rest = l.replace(PRICE, "").replace(/\b(a partir de|por|de)\b\s*$/i, "").replace(/[|•·-]+\s*$/, "").trim();
    let parts = [...buf];
    if (rest && !/^(a partir de|por|de|cada)$/i.test(rest)) parts.push(rest);
    buf = [];
    if (!parts.length) {
      // linha só com preço logo depois de um item: preço promocional (fica o menor)
      if (last) { last.price = Math.min(last.price, ...prices); out[last.i] = `${last.head} | ${fmtNum(last.price)}`; }
      continue;
    }
    if (parts.length >= 3 || (parts.length === 2 && isCatLike(parts[0]) && parts[1].length <= 45)) {
      // as linhas antes do nome do item são título(s) de categoria
      while (parts.length > 2 || (parts.length === 2 && isCatLike(parts[0]) && parts[1].length <= 45)) {
        const c = parts.shift();
        if (parts.length >= 2 && parts[0].length > 45) { parts.unshift(c); break; }
        flushCat(c);
      }
    }
    if (!cat) flushCat("Cardápio");
    const name = parts.shift();
    const desc = parts.join(" ").replace(/\|/g, "/");
    if (cat !== written) { out.push(`\n# ${cat}`); written = cat; }
    const head = `${name.replace(/\|/g, "/")} | ${desc}`;
    last = { i: out.length, head, price: Math.min(...prices) };
    out.push(`${head} | ${fmtNum(last.price)}`);
  }
  return out.join("\n").trim();
}

/* ---------- Formato simples → categorias ---------- */
// Etiquetas aceitas na 4ª coluna (pelo nome ou pelo código)
const TAGS = [["carne", "Carne"], ["frango", "Frango"], ["peixe", "Peixe"], ["frutos-do-mar", "Frutos do mar"], ["vegetariano", "Vegetariano"], ["vegano", "Vegano"],
  ["sem-gluten", "Sem glúten"], ["sem-lactose", "Sem lactose"], ["picante", "Picante"], ["novidade", "Novidade"], ["mais-pedido", "Mais pedido"], ["compartilhar", "Para compartilhar"]];
const TAG_BY_LABEL = Object.fromEntries(TAGS.flatMap(([id, l]) => [[id, id], [l.toLowerCase(), id]]));
const TAG_LABEL = Object.fromEntries(TAGS);
/** Resultado da IA → formato simples editável. */
export function aiToSimple(data) {
  const fmtP = p => p.map(x => `${x.label ? x.label + " " : ""}${Number(x.price).toFixed(2).replace(".", ",")}`).join("; ");
  const out = [];
  for (const c of data.categories || []) {
    out.push(`\n# ${c.name}`);
    let sub = "";
    for (const it of c.items || []) {
      if ((it.subgroup || "") !== sub) { sub = it.subgroup || ""; if (sub) out.push(`## ${sub}`); }
      const tags = (it.tags || []).map(t => TAG_LABEL[t]).filter(Boolean).join(", ");
      out.push(`${String(it.name).replace(/\|/g, "/")} | ${String(it.description || "").replace(/\|/g, "/")} | ${fmtP(it.prices || [])}${tags ? ` | ${tags}` : ""}`);
    }
  }
  return out.join("\n").trim();
}
export function parseSimple(text) {
  const cats = [];
  let cur = null, sub = "";
  const bad = [];
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const l = raw.trim();
    if (!l) return;
    if (l.startsWith("##")) { sub = l.replace(/^#+\s*/, "").slice(0, 60); return; }
    if (l.startsWith("#")) { cur = { name: l.replace(/^#+\s*/, "").slice(0, 80) || "Sem categoria", items: [] }; cats.push(cur); sub = ""; return; }
    const [name, desc = "", priceTxt = "", tagTxt = ""] = l.split("|").map(x => x.trim());
    if (!name) { bad.push(i + 1); return; }
    const prices = priceTxt.split(";").map(p => p.trim()).filter(Boolean).map(p => {
      const m = p.match(/^(.*?)\s*(?:R\$\s*)?([\d.]*\d,\d{2}|\d+(?:\.\d{2})?)$/);
      return m ? { label: m[1].trim(), price: m[2].includes(",") ? toNum(m[2]) : Number(m[2]) } : null;
    }).filter(Boolean);
    if (priceTxt && !prices.length) bad.push(i + 1);
    if (!cur) { cur = { name: "Cardápio", items: [] }; cats.push(cur); }
    const tags = tagTxt.split(",").map(t => TAG_BY_LABEL[t.trim().toLowerCase()]).filter(Boolean);
    cur.items.push({ name: name.slice(0, 120), description: desc.slice(0, 600), subgroup: sub, prices, tags });
  });
  return { categories: cats.filter(c => c.items.length), bad };
}

/* ---------- Diálogo ---------- */
export function importDialog(id, onDone, ai = false) {
  const d = document.createElement("dialog");
  d.className = "wide";
  d.innerHTML = `<div class="dlg"><div class="row" style="justify-content:space-between"><h2>Importar cardápio</h2><button class="btn sm ghost" data-x>Fechar</button></div>
    <div class="seg" id="im-tab"><button data-t="ai" class="on">✨ Com IA</button><button data-t="link">Link do cardápio</button><button data-t="text">Colar texto (iFood e outros)</button></div>
    <div id="im-body"></div></div>`;
  document.body.append(d); d.showModal();
  let poll = null;
  d.addEventListener("close", () => { clearInterval(poll); d.remove(); });
  d.querySelector("[data-x]").onclick = () => d.close();
  const modeHtml = `<div class="f"><span>Como importar</span><label class="switch-radio"><input type="radio" name="im-mode" value="append" checked> Adicionar ao cardápio atual <span class="hint">(categorias com o mesmo nome recebem os itens)</span></label>
    <label class="switch-radio"><input type="radio" name="im-mode" value="replace"> Substituir o cardápio inteiro <span class="hint">(apaga categorias, itens e fotos atuais)</span></label></div>`;
  const mode = () => d.querySelector("[name=im-mode]:checked").value;
  const confirmReplace = () => mode() !== "replace" || confirm("Substituir apaga todo o cardápio atual deste restaurante, com as fotos. Continuar?");

  /** Tela de conferência (categorias → importar com fotos). p: {token, store, categories:[{i,name,items,photos}], ai, notes} */
  const showPreview = (box, p, head = "") => {
        const tot = p.categories.reduce((a, c) => a + c.items, 0), ph = p.categories.reduce((a, c) => a + c.photos, 0);
    box.innerHTML = `${head}<div class="note info" style="margin-top:6px"><b>${esc(p.store.name)}</b> · ${p.categories.length} categorias · ${tot} itens · ${ph} fotos${p.ai ? ` · ✨ montado pela IA: <b>confira os preços depois de importar</b>${p.notes ? `<br>Avisos da IA: ${esc(p.notes)}` : ""}` : ""}</div>
      <div class="f"><span>Categorias</span><div class="choice-grid" id="im-cats">${p.categories.map(c => `<label class="choice on"><input type="checkbox" value="${c.i}" checked> ${esc(c.name)} <span class="hint">(${c.items})</span></label>`).join("")}</div></div>
      ${modeHtml}${p.ai_shots ? "" : `<label class="switch"><input type="checkbox" id="im-photos" checked> Baixar as fotos</label>`}
      <div class="actions"><button class="btn primary" id="im-go">Importar</button></div><div id="im-prog"></div>`;
    $("#im-cats", d).onchange = e => e.target.closest(".choice").classList.toggle("on", e.target.checked);
    $("#im-go", d).onclick = ev => { if (!confirmReplace()) return; busy(ev.currentTarget, async () => {
      try {
        const r = await api(`/api/restaurants/${id}/menu/import`, { method: "POST", body: { token: p.token, mode: mode(), photos: $("#im-photos", d) ? $("#im-photos", d).checked : true, categories: $$("#im-cats input:checked", d).map(i => +i.value) } });
        onDone();
        const prog = $("#im-prog", d);
        const draw = j => { prog.innerHTML = `<p class="note ${j.finished ? "ok" : "info"}">${r.items} itens importados.${j.total ? ` Fotos: ${j.done} de ${j.total}${j.finished ? ` (${j.ok} salvas)` : "…"}` : ""}${j.finished ? " Pronto!" : ""}</p>${!j.finished ? `<div class="track" style="height:8px;border-radius:4px;background:var(--soft);overflow:hidden"><div style="height:100%;width:${j.total ? j.done / j.total * 100 : 0}%;background:var(--accent)"></div></div>` : ""}`; };
        draw({ total: r.photos, done: 0, finished: !r.photos });
        ev.target.closest(".actions").remove();
        if (r.photos) poll = setInterval(async () => { const j = await api(`/api/restaurants/${id}/menu/import/${r.job}`).catch(() => null); if (!j) return; draw(j); if (j.finished) { clearInterval(poll); onDone(); } }, 1500);
      } catch (x) { toast(x.message, true); }
    }); };
  };

  const link = () => {
    $("#im-body", d).innerHTML = `<p class="hint">Cole o link de qualquer cardápio online. <b>CardápioWeb e LiveMenu</b>: vem tudo direto (fotos, preços, tamanhos). <b>Outros</b> (Goomer, Instadelivery, site próprio…): a IA lê a página e monta o cardápio com as fotos que estiverem nela. <b>iFood, Anota AI e Pigz</b> bloqueiam a leitura: use “Colar texto”.</p>
      <div class="row"><input type="url" id="im-url" placeholder="https://… link do cardápio" style="flex:1"><button class="btn primary" id="im-read">Ler cardápio</button></div><div id="im-prev"></div>`;
    $("#im-read", d).onclick = e => busy(e.currentTarget, async () => {
      $("#im-prev", d).innerHTML = /cardapioweb|livemenu/i.test($("#im-url", d).value) ? "" : `<p class="hint" style="margin-top:6px">Lendo a página… se não for CardápioWeb, a IA monta o cardápio (pode levar até 1–2 min).</p>`;
      try {
        const p = await api(`/api/restaurants/${id}/menu/import/preview`, { method: "POST", body: { url: $("#im-url", d).value } });
        showPreview($("#im-prev", d), p);
      } catch (x) {
        $("#im-prev", d).innerHTML = `<p class="note warn" style="margin-top:6px">${esc(x.message)}</p>${/Colar texto/.test(x.message) ? `<div class="row" style="margin-top:8px"><button class="btn sm" id="im-to-text">Ir para Colar texto</button></div>` : ""}`;
        const tt = $("#im-to-text", d); if (tt) tt.onclick = () => { $$("#im-tab button", d).forEach(b => b.classList.toggle("on", b.dataset.t === "text")); text(); };
      }
    });
  };

  const text = (prefill = "", note = "") => {
    $("#im-body", d).innerHTML = `${note}<p class="hint"${prefill ? " hidden" : ""}><b>iFood:</b> abra a loja no navegador do computador, role até o fim para carregar tudo, selecione a página inteira (Ctrl/Cmd + A), copie e cole abaixo. Funciona também com Pigz, Anota AI, Goomer, PDF ou Word.</p>
      <textarea id="im-paste" style="min-height:120px" placeholder="Cole aqui o texto do cardápio"${prefill ? " hidden" : ""}></textarea>
      <div class="row">${ai ? `<button class="btn primary" id="im-conv-ai"${prefill ? " hidden" : ""}>✨ Organizar com IA</button>` : ""}<button class="btn" id="im-conv"${prefill ? " hidden" : ""}>Converter sem IA</button><span class="hint">Confira a lista: cada linha é <code>Nome | Descrição | Preço | Etiquetas</code>; <code># Nome</code> é categoria e <code>## Nome</code> é subgrupo. Vários preços: <code>Meia 22,90; Inteira 35,00</code>.</span></div>
      <label class="f">Lista para importar (pode editar)<textarea id="im-simple" style="min-height:220px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px" placeholder="# Porções&#10;Batata frita | Porção de 400 g | 29,90&#10;Calabresa acebolada | | Meia 22,90; Inteira 35,00"></textarea></label>
      <p class="hint" id="im-sum"></p>${modeHtml}<div class="actions"><button class="btn primary" id="im-go2">Importar</button></div>`;
    const sum = () => {
      const r = parseSimple($("#im-simple", d).value);
      const items = r.categories.flatMap(c => c.items);
      $("#im-sum", d).innerHTML = items.length ? `${r.categories.length} categoria(s), ${items.length} item(ns)${items.filter(i => !i.prices.length).length ? `, <b>${items.filter(i => !i.prices.length).length} sem preço</b>` : ""}${r.bad.length ? ` · <span style="color:#b42318">verifique as linhas ${r.bad.slice(0, 8).join(", ")}</span>` : ""}. Ex.: ${esc(items[0].name)}${items[0].prices[0] ? ` — ${brl(items[0].prices[0].price)}` : ""}` : "";
      return r;
    };
    $("#im-simple", d).oninput = sum;
    if (prefill) { $("#im-simple", d).value = prefill; sum(); }
    $("#im-conv", d).onclick = () => { const t = pastedToSimple($("#im-paste", d).value); if (!t) return toast("Não encontrei preços (R$) no texto colado.", true); $("#im-simple", d).value = t; sum(); };
    const cai = $("#im-conv-ai", d);
    if (cai) cai.onclick = e => busy(e.currentTarget, async () => {
      const t = $("#im-paste", d).value.trim();
      if (!t) return toast("Cole o texto do cardápio primeiro.", true);
      const fd = new FormData(); fd.append("mode", "extract"); fd.append("text", t);
      try {
        const r = await api(`/api/restaurants/${id}/ai/menu`, { method: "POST", form: fd });
        const out = aiToSimple(r);
        if (!out) return toast("A IA não encontrou itens de cardápio nesse texto.", true);
        $("#im-simple", d).value = out; sum();
        toast(r.notes ? `Pronto. Avisos da IA: ${r.notes}` : "Pronto. Confira os preços antes de importar.");
      } catch (x) { toast(x.message, true); }
    }, "Organizando… até 2 min");
    $("#im-go2", d).onclick = e => {
      const r = sum();
      if (!r.categories.length) return toast("A lista está vazia.", true);
      if (!confirmReplace()) return;
      busy(e.currentTarget, async () => {
        try { const x = await api(`/api/restaurants/${id}/menu/import-text`, { method: "POST", body: { categories: r.categories, mode: mode() } }); toast(`${x.items} itens importados. Fotos: adicione pelo editor de cada item.`); onDone(); d.close(); }
        catch (x) { toast(x.message, true); }
      });
    };
  };
  const aiTab = () => {
    if (!ai) { $("#im-body", d).innerHTML = `<p class="note warn">A IA ainda não está configurada no servidor. Use o link do CardápioWeb ou cole o texto.</p>`; return; }
    let aiMode = "extract";
    const draw = () => {
      $("#im-body", d).innerHTML = `<div class="seg" id="ai-mode"><button data-m="extract" class="${aiMode === "extract" ? "on" : ""}">Ler um cardápio que já existe</button><button data-m="create" class="${aiMode === "create" ? "on" : ""}">Criar sugestão do zero</button></div>
        ${aiMode === "extract" ? `<p class="hint"><b>Copiar um cardápio inteiro com fotos</b> (até do iFood ou do Anota AI): abra o cardápio no celular e tire prints rolando a tela, de cima a baixo, e envie aqui (até 10). A IA lê itens, descrições e preços e <b>recorta a foto de cada prato</b> dos prints. Também aceita foto do cardápio impresso, PDF, texto ou link. <b>Ela nunca inventa preço:</b> o que não estiver legível fica em branco.</p>
          <label class="drop" id="ai-drop">${ICON_UP}<span>Toque para escolher fotos ou PDF</span><input type="file" id="ai-files" accept="image/*,application/pdf" multiple hidden></label><div id="ai-flist" class="hint"></div>
          <textarea id="ai-text" style="min-height:80px" placeholder="Texto do cardápio (opcional)"></textarea>
          <input type="url" id="ai-url" placeholder="Link de um site com o cardápio (opcional; o iFood não funciona aqui)">
          <label class="switch"><input type="checkbox" id="ai-improve"> Escrever descrições para os itens que não têm</label>`
        : `<p class="hint">Descreva a casa e o que ela serve. A IA monta uma sugestão de cardápio com categorias, itens e descrições, <b>sem preços</b>, para você ajustar.</p>
          <textarea id="ai-text" style="min-height:140px" placeholder="Ex.: Lanchonete de bairro em Campinas. Hambúrgueres artesanais, hot dog, porções de batata e frango, açaí, sucos naturais e refrigerantes. Público jovem, preço acessível."></textarea>`}
        <div class="actions"><button class="btn primary" id="ai-go">✨ Montar cardápio com IA</button></div>`;
      $$("#ai-mode button", d).forEach(b => b.onclick = () => { aiMode = b.dataset.m; draw(); });
      const fi = $("#ai-files", d);
      if (fi) fi.onchange = () => { $("#ai-flist", d).textContent = [...fi.files].slice(0, 10).map(f => f.name).join(" · "); };
      $("#ai-go", d).onclick = e => busy(e.currentTarget, async () => {
        const fd = new FormData();
        fd.append("mode", aiMode);
        fd.append("text", $("#ai-text", d)?.value || "");
        if (aiMode === "extract") { fd.append("url", $("#ai-url", d).value); fd.append("improve", $("#ai-improve", d).checked ? "1" : "0"); [...(fi?.files || [])].slice(0, 10).forEach(f => fd.append("files", f)); }
        try {
          const res0 = await fetch(`/api/restaurants/${id}/ai/menu`, { method: "POST", body: fd, headers: { "X-Requested-With": "food" }, credentials: "same-origin" });
          if (res0.status === 409) { const u = $("#ai-url", d).value; $$("#im-tab button", d).forEach(x => x.classList.toggle("on", x.dataset.t === "link")); link(); $("#im-url", d).value = u; $("#im-read", d).click(); return; }
          const r = res0.ok ? await res0.json() : await res0.json().then(j => { throw new Error(j.error || "Erro"); });
          const n = (r.categories || []).reduce((a, c) => a + c.items.length, 0);
          if (!n) return toast("A IA não encontrou itens de cardápio nesse material.", true);
          const asList = () => { $$("#im-tab button", d).forEach(x => x.classList.toggle("on", x.dataset.t === "text"));
            text(aiToSimple(r), `<p class="note ${r.notes ? "warn" : "ok"}">✨ A IA montou ${r.categories.length} categoria(s) e ${n} item(ns). Confira tudo antes de importar, principalmente os preços. (Nesta forma de revisão as fotos não vão.)${r.notes ? `<br><b>Avisos da IA:</b> ${esc(r.notes)}` : ""}</p>`); };
          if (r.token) {
            showPreview($("#im-body", d), { token: r.token, store: { name: "Cardápio lido pela IA" }, categories: r.summary, ai: true, ai_shots: true, notes: r.notes },
              `<p class="note ok">✨ A IA leu ${n} item(ns)${r.photos ? ` e recortou <b>${r.photos} foto(s)</b> dos prints` : ""}. Escolha as categorias e importe; depois revise os preços no cardápio. <button type="button" class="btn sm ghost" id="im-aslist">Prefiro revisar em lista antes</button></p>`);
            $("#im-aslist", d).onclick = asList;
          } else asList();
        } catch (x) { toast(x.message, true); }
      }, "A IA está trabalhando… pode levar 1–2 min");
    };
    draw();
  };
  const TABS = { ai: aiTab, link, text: () => text() };
  $$("#im-tab button", d).forEach(b => b.onclick = () => { $$("#im-tab button", d).forEach(x => x.classList.toggle("on", x === b)); TABS[b.dataset.t](); });
  aiTab();
}
