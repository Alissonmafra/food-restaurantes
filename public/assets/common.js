// Utilitários compartilhados do painel
export async function api(path, opts = {}) {
  const init = { method: opts.method || "GET", headers: { "X-Requested-With": "food" }, credentials: "same-origin" };
  if (opts.form) init.body = opts.form;
  else if (opts.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opts.body); }
  const res = await fetch(path, init);
  if (res.status === 401 && !opts.noRedirect) { location.href = "/painel/login"; throw new Error("Sessão expirada"); }
  const type = res.headers.get("content-type") || "";
  const data = type.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
  return data;
}

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = n => Number(n || 0).toLocaleString("pt-BR");

export function toast(msg, err = false) {
  let box = $(".toasts");
  if (!box) { box = document.createElement("div"); box.className = "toasts"; document.body.append(box); }
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), err ? 6000 : 3000);
}

export async function busy(btn, fn, label) {
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span>${label ? " " + esc(label) : ""}`;
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = old; }
}

/** Monta o topo, confere a sessão e devolve {user, domain}. */
export async function boot(active) {
  const me = await api("/api/auth/me");
  const u = me.user;
  const header = document.createElement("header");
  header.className = "top";
  header.innerHTML = `<div class="top-in">
    ${me.site === "marketplace"
      ? `<a class="brand" href="/painel/marketplaces"><span class="brand-mark">MF</span>Marketplaces <span class="muted" style="font-weight:500">Sua Agência</span></a><nav class="nav"><a href="/painel/ajuda" class="${active === "ajuda" ? "on" : ""}">Ajuda</a></nav>`
      : `<a class="brand" href="/painel"><span class="brand-mark">MF</span>Food <span class="muted" style="font-weight:500">Sua Agência</span></a>
    <nav class="nav">
      <a href="/painel" class="${active === "rests" ? "on" : ""}">Restaurantes</a>
      ${u.role === "admin" ? `<a href="/painel/usuarios" class="${active === "users" ? "on" : ""}">Usuários</a>` : ""}
      <a href="/painel/ajuda" class="${active === "ajuda" ? "on" : ""}">Ajuda</a>
    </nav>`}
    <div class="spacer"></div>
    <div class="user-chip"><span>${esc(u.name)}</span>
      ${u.via_link ? "" : `<button class="btn sm ghost" id="pw-btn">Senha</button>`}
      <button class="btn sm" id="logout-btn">Sair</button></div>
  </div>`;
  document.body.prepend(header);
  $("#logout-btn").onclick = async () => { await api("/api/auth/logout", { method: "POST", body: {} }); location.href = "/painel/login"; };
  if ($("#pw-btn")) $("#pw-btn").onclick = () => passwordDialog();
  if (active !== "ajuda") import("/assets/ajuda.js").then(m => m.botaoAjuda()).catch(() => {});
  if (me.site === "marketplace" && active !== "ajuda") import("/assets/mk-sidebar.js").then(m => m.mkSidebar()).catch(() => {});
  return me;
}

function passwordDialog() {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog"><h2>Trocar senha</h2>
    <label class="f">Senha atual<input type="password" name="current" required autocomplete="current-password"></label>
    <label class="f">Nova senha<input type="password" name="next" required minlength="8" autocomplete="new-password"><span class="hint">Mínimo de 8 caracteres.</span></label>
    <div class="actions"><button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Salvar</button></div></form>`;
  document.body.append(d);
  d.showModal();
  d.querySelector("form").onsubmit = async e => {
    if (e.submitter?.value !== "ok") return;
    e.preventDefault();
    const f = new FormData(e.target);
    try { await api("/api/auth/password", { method: "POST", body: { current: f.get("current"), next: f.get("next") } }); toast("Senha alterada."); d.close(); }
    catch (err) { toast(err.message, true); }
  };
  d.addEventListener("close", () => d.remove());
}

export function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || "").join("") || "?";
}

export const ICONS = {
  plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  ext: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  copy: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  chart: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 16l4-5 4 3 5-7"/></svg>',
  edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  grip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  up: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>',
  down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  spark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg>',
  download: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
};

ICONS.wifi = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.86a10 10 0 0 1 14 0M8.5 16.43a5 5 0 0 1 7 0"/></svg>';
ICONS.menu = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>';
ICONS.users = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
ICONS.image = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>';
ICONS.qr = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg>';
ICONS.eye = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';

export const brl = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const fmtPhone = p => { const d = String(p || "").replace(/^55/, ""); return d.length === 11 ? `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}` : p; };
export const fmtDate = s => s ? new Date(s.replace(" ", "T") + "Z").toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
