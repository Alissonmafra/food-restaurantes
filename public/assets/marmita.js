// Página /marmita: monta a marmita, junta os dados do cliente e abre o WhatsApp do restaurante com o pedido.
(function () {
  var C = JSON.parse(document.getElementById("mm-cfg").textContent);
  var f = document.getElementById("mf"), E = f.elements;
  var $ = function (s) { return document.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var brl = function (n) { return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  var KEY = "mm:" + C.slug;
  var cart = [];          // marmitas já fechadas (quando o cliente pede mais de uma diferente)
  var cur = { size: C.sizes.length === 1 ? 0 : -1, items: [], extras: [], qty: 1 };
  var mode = C.delivery ? "entrega" : "retirada", pay = -1;

  /* ---------- montar ---------- */
  function paintBuild() {
    $$("[data-dish]").forEach(function (el) { el.classList.toggle("on", cur.items.indexOf(+el.dataset.dish) >= 0); });
    $$("[data-extra]").forEach(function (el) { el.classList.toggle("on", cur.extras.indexOf(+el.dataset.extra) >= 0); });
    $$("[data-size]").forEach(function (el) { el.classList.toggle("on", +el.dataset.size === cur.size); });
    $("#qn").textContent = cur.qty;
    var all = $("#all"); if (all) all.textContent = cur.items.length === C.items.length ? "Desmarcar tudo" : "Marcar tudo";
    total();
  }
  var toggle = function (list, i) { var k = list.indexOf(i); if (k >= 0) list.splice(k, 1); else list.push(i); };
  $$("[data-dish]").forEach(function (el) { el.onclick = function (e) {
    e.preventDefault(); var i = +el.dataset.dish;
    if (C.max && cur.items.indexOf(i) < 0 && cur.items.length >= C.max) return err("Você pode escolher até " + C.max + " opções.");
    toggle(cur.items, i); err(""); paintBuild(); }; });
  $$("[data-extra]").forEach(function (el) { el.onclick = function (e) { e.preventDefault(); toggle(cur.extras, +el.dataset.extra); paintBuild(); }; });
  $$("[data-size]").forEach(function (el) { el.onclick = function (e) { e.preventDefault(); cur.size = +el.dataset.size; paintBuild(); }; });
  var all = $("#all"); if (all) all.onclick = function () { cur.items = cur.items.length === C.items.length ? [] : C.items.map(function (_, i) { return i; }); paintBuild(); };
  $("#qminus").onclick = function () { cur.qty = Math.max(1, cur.qty - 1); paintBuild(); };
  $("#qplus").onclick = function () { cur.qty = Math.min(30, cur.qty + 1); paintBuild(); };

  function curOut() {
    return { size: cur.size >= 0 ? C.sizes[cur.size].label : "", qty: cur.qty, notes: $("#obs").value.trim(),
      items: C.items.filter(function (_, i) { return cur.items.indexOf(i) >= 0; }),
      extras: C.extras.filter(function (_, i) { return cur.extras.indexOf(i) >= 0; }).map(function (x) { return x.name; }) };
  }
  function checkCur() {
    if (C.sizes.length && cur.size < 0) return "Escolha o tamanho da marmita.";
    if (!cur.items.length) return "Escolha o que vai na marmita.";
    return "";
  }
  function unit(x) {
    var z = C.sizes.filter(function (s) { return s.label === x.size; })[0];
    if (!z || z.price == null) return null;
    return C.extras.filter(function (e) { return x.extras.indexOf(e.name) >= 0; }).reduce(function (a, e) { return a + (e.price || 0); }, z.price);
  }
  $("#another").onclick = function () {
    var m = checkCur(); if (m) return err(m, true);
    cart.push(curOut());
    cur = { size: C.sizes.length === 1 ? 0 : -1, items: [], extras: [], qty: 1 }; $("#obs").value = ""; err("");
    paintBuild(); paintCart();
    $("#build").scrollIntoView({ behavior: "smooth" });
  };
  function paintCart() {
    $("#cartbox").hidden = !cart.length;
    $("#cart").innerHTML = cart.map(function (x, i) {
      var u = unit(x);
      return '<div class="cart-it"><div><b>' + x.qty + "x Marmita" + (x.size ? " " + esc(x.size) : "") + (u != null ? " · " + brl(u * x.qty) : "") + "</b><small>" + esc(x.items.join(", ")) +
        (x.extras.length ? "<br>+ " + esc(x.extras.join(", ")) : "") + (x.notes ? "<br>Obs.: " + esc(x.notes) : "") + '</small></div><button type="button" data-rm="' + i + '" aria-label="Tirar">✕</button></div>';
    }).join("") + '<p class="muted" style="font-size:13.5px;margin-top:8px">A marmita que está sendo montada acima também entra no pedido.</p>';
    $$("[data-rm]").forEach(function (b) { b.onclick = function () { cart.splice(+b.dataset.rm, 1); paintCart(); total(); }; });
    total();
  }
  function fullCart() { return cur.items.length ? cart.concat([curOut()]) : cart.slice(); }
  function total() {
    var list = fullCart(), q = list.reduce(function (a, x) { return a + x.qty; }, 0) || cur.qty;
    $("#tq").textContent = q + (q > 1 ? " marmitas" : " marmita");
    var known = list.length && list.every(function (x) { return unit(x) != null; });
    var sum = known ? list.reduce(function (a, x) { return a + unit(x) * x.qty; }, 0) : null;
    if (sum != null && mode === "entrega" && C.fee) sum += C.fee;
    $("#tv").textContent = sum != null ? brl(sum) : list.length ? "Pedido pronto" : "Monte sua marmita";
  }

  /* ---------- dados ---------- */
  $$("[data-mode]").forEach(function (el) { el.onclick = function (e) { e.preventDefault(); mode = el.dataset.mode;
    $$("[data-mode]").forEach(function (x) { x.classList.toggle("on", x === el); }); $("#addr").hidden = mode !== "entrega"; total(); }; });
  $$("[data-pay]").forEach(function (el) { el.onclick = function (e) { e.preventDefault(); pay = +el.dataset.pay;
    $$("[data-pay]").forEach(function (x) { x.classList.toggle("on", x === el); }); var ch = $("#chg"); if (ch) ch.hidden = !/dinheiro/i.test(C.payments[pay]); }; });
  var mask = function (v) { var d = v.replace(/\D/g, "").slice(0, 11); if (d.length < 3) return d; if (d.length < 7) return "(" + d.slice(0, 2) + ") " + d.slice(2); if (d.length < 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6); return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7); };
  E.phone.addEventListener("input", function () { E.phone.value = mask(E.phone.value); });

  // Dados lembrados neste aparelho (só no navegador do cliente)
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved) {
      ["name", "street", "district", "ref"].forEach(function (k) { if (saved[k] && E[k]) E[k].value = saved[k]; });
      if (saved.phone) E.phone.value = mask(saved.phone);
      if (saved.mode && C.delivery && C.pickup) { var mb = $('[data-mode="' + saved.mode + '"]'); if (mb) mb.click(); }
      if (saved.pay) { var pi = C.payments.indexOf(saved.pay); if (pi >= 0) $('[data-pay="' + pi + '"]').click(); }
    }
  } catch (e) { /* sem armazenamento */ }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function err(m, scroll) { var el = $("#err"); el.textContent = m; el.hidden = !m; if (m && scroll) alert(m); }

  /* ---------- enviar ---------- */
  $("#send").onclick = function () {
    var list = fullCart();
    if (!list.length) { err(checkCur() || "Escolha o que vai na marmita.", false); $("#build").scrollIntoView({ behavior: "smooth" }); return flash(); }
    if (cur.items.length) { var m = checkCur(); if (m) { $("#build").scrollIntoView({ behavior: "smooth" }); return err(m, true); } }
    var name = E["name"].value.trim(), ph = E.phone.value.replace(/\D/g, "");
    var fail = function (msg, el) { err(msg); if (el) { el.focus(); el.scrollIntoView({ behavior: "smooth", block: "center" }); } };
    if (name.length < 2) return fail("Informe seu nome.", E["name"]);
    if (!/^\d{10,11}$/.test(ph)) return fail("Informe um WhatsApp válido com DDD.", E.phone);
    var address = "";
    if (mode === "entrega") {
      if (E.street.value.trim().length < 4) return fail("Informe a rua e o número para a entrega.", E.street);
      if (E.district.value.trim().length < 2) return fail("Informe o bairro.", E.district);
      address = E.street.value.trim() + " - " + E.district.value.trim() + (E.ref.value.trim() ? " (" + E.ref.value.trim() + ")" : "");
    }
    if (C.payments.length && pay < 0) return fail("Escolha a forma de pagamento.", $("#pays"));
    var btn = $("#send"); btn.disabled = true; err("");
    try {
      if (E.remember.checked) localStorage.setItem(KEY, JSON.stringify({ name: name, phone: ph, street: E.street ? E.street.value.trim() : "", district: E.district ? E.district.value.trim() : "", ref: E.ref ? E.ref.value.trim() : "", mode: mode, pay: pay >= 0 ? C.payments[pay] : "" }));
      else localStorage.removeItem(KEY);
    } catch (e) { /* sem armazenamento */ }
    fetch("/api/public/marmita", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      r: C.r, cart: list, name: name, phone: ph, mode: mode, address: address, payment: pay >= 0 ? C.payments[pay] : "",
      change_for: E.change ? E.change.value : "", marketing: E.marketing.checked }) })
      .then(function (x) { return x.json().then(function (j) { if (!x.ok) throw new Error(j.error || "Não foi possível enviar."); return j; }); })
      .then(function (j) {
        var enviado = window.__push ? window.__push({ event: "marmita_pedido", marmita_qtd: j.qty, value: j.total || undefined, currency: "BRL" }, name, ph) : Promise.resolve();
        window.__track && window.__track({ k: "c", t: "marmita", l: "Pedido de marmita" });
        f.hidden = true; document.querySelector(".bar").hidden = true;
        var ok = $("#ok"); ok.hidden = false; $("#ok-wa").href = j.wa || "#"; window.scrollTo(0, 0);
        // espera o evento sair para o GTM antes de abrir o WhatsApp
        if (j.wa) Promise.race([enviado, new Promise(function (r) { setTimeout(r, 900); })]).then(function () { setTimeout(function () { location.href = j.wa; }, 350); });
      })
      .catch(function (x) { fail(x.message); })
      .finally(function () { btn.disabled = false; });
  };
  function flash() { var b = $("#dishes"); if (!b) return; b.animate && b.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 300 }); }

  paintBuild();
})();
