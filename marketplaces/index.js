// Sincronização dos marketplaces: baixa os dados de cada conta e grava no formato único (mkt_*).
// Para entrar um marketplace novo (99Food, Keeta): criar marketplaces/<nome>.js com as mesmas funções
// (configured, listMerchants, sales, payouts, reviews, reviewSummary, replyReview, customersDay) e registrar em PLATFORMS.
import { db } from "../db.js";
import * as ifood from "./ifood.js";

export const PLATFORMS = {
  ifood: { label: "iFood", mod: ifood },
};
export { MarketplaceError } from "./ifood.js";

const BACKFILL_DAYS = 90;     // histórico baixado ao vincular a loja
const REFRESH_HOURS = 3;      // atualização normal
const DEEP_DAYS = 15;         // pedido concluído pode virar cancelado até 15 dias depois
const parse = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };
const brtNow = () => new Date(Date.now() - 3 * 3600e3);
export const brtDay = (offset = 0) => new Date(Date.now() - 3 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

export function status() {
  return Object.entries(PLATFORMS).map(([id, p]) => ({ id, label: p.label, apps: p.mod.configured() }));
}

/* ---------- gravação ---------- */
const upOrder = db.prepare(`INSERT INTO mkt_orders (account_id, restaurant_id, platform, external_id, short_id, created_at, day, hour, weekday, status, raw_status, channel, delivery_by, payment,
  gross_items, delivery_fee, service_fee, discount_store, discount_platform, discount_other, fee_commission, fee_payment, fee_delivery, fee_other, net, cancel_reason, cancel_origin, entries, payment_liability)
  VALUES (:account_id, :restaurant_id, :platform, :external_id, :short_id, :created_at, :day, :hour, :weekday, :status, :raw_status, :channel, :delivery_by, :payment,
  :gross_items, :delivery_fee, :service_fee, :discount_store, :discount_platform, :discount_other, :fee_commission, :fee_payment, :fee_delivery, :fee_other, :net, :cancel_reason, :cancel_origin, :entries, :payment_liability)
  ON CONFLICT(account_id, external_id) DO UPDATE SET short_id = excluded.short_id, status = excluded.status, raw_status = excluded.raw_status, channel = excluded.channel,
  delivery_by = excluded.delivery_by, payment = excluded.payment, gross_items = excluded.gross_items, delivery_fee = excluded.delivery_fee, service_fee = excluded.service_fee,
  discount_store = excluded.discount_store, discount_platform = excluded.discount_platform, discount_other = excluded.discount_other, fee_commission = excluded.fee_commission,
  fee_payment = excluded.fee_payment, fee_delivery = excluded.fee_delivery, fee_other = excluded.fee_other, net = excluded.net, cancel_reason = excluded.cancel_reason,
  cancel_origin = excluded.cancel_origin, entries = excluded.entries, payment_liability = excluded.payment_liability, updated_at = datetime('now')`);
const upEvent = db.prepare(`INSERT INTO mkt_fin_events (account_id, restaurant_id, ukey, name, description, trigger, product, at, day, competence, period_start, period_end, ref_type, ref_id, ref_date, transfer_impact, value, base_value, expected_date, payment_method, liability)
  VALUES (:account_id, :restaurant_id, :ukey, :name, :description, :trigger, :product, :at, :day, :competence, :period_start, :period_end, :ref_type, :ref_id, :ref_date, :transfer_impact, :value, :base_value, :expected_date, :payment_method, :liability)
  ON CONFLICT(account_id, ukey) DO UPDATE SET transfer_impact = excluded.transfer_impact, expected_date = excluded.expected_date, description = excluded.description`);
const upPayout = db.prepare(`INSERT INTO mkt_payouts (account_id, restaurant_id, platform, external_id, type, status, amount, payment_date, period_start, period_end, bank)
  VALUES (:account_id, :restaurant_id, :platform, :external_id, :type, :status, :amount, :payment_date, :period_start, :period_end, :bank)
  ON CONFLICT(account_id, external_id) DO UPDATE SET type = excluded.type, status = excluded.status, amount = excluded.amount, payment_date = excluded.payment_date,
  period_start = COALESCE(excluded.period_start, period_start), period_end = COALESCE(excluded.period_end, period_end), bank = excluded.bank, updated_at = datetime('now')`);
const upReview = db.prepare(`INSERT INTO mkt_reviews (account_id, restaurant_id, platform, external_id, created_at, day, score, comment, customer, order_short_id, status, reply, replied_at)
  VALUES (:account_id, :restaurant_id, :platform, :external_id, :created_at, :day, :score, :comment, :customer, :order_short_id, :status, :reply, :replied_at)
  ON CONFLICT(account_id, external_id) DO UPDATE SET score = excluded.score, comment = excluded.comment, status = excluded.status,
  reply = COALESCE(excluded.reply, reply), replied_at = COALESCE(excluded.replied_at, replied_at), updated_at = datetime('now')`);
const upDaily = db.prepare(`INSERT INTO mkt_daily (account_id, day, kind, data) VALUES (?,?,?,?) ON CONFLICT(account_id, day, kind) DO UPDATE SET data = excluded.data`);

function tx(fn) { db.exec("BEGIN"); try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } }
const base = acc => ({ account_id: acc.id, restaurant_id: acc.restaurant_id, platform: acc.platform });
/** Loja de teste/homologação: manda o header x-request-homologation em Finanças e Analytics. */
export const homologOf = acc => !!acc.homolog || (acc.platform === "ifood" && !!acc.external_id && acc.external_id === ifood.TEST_MERCHANT());

/* ---------- sincronização de uma conta ---------- */
const running = new Set();
export const isRunning = id => running.has(id);

export async function syncAccount(accId, { force = false } = {}) {
  const acc = db.prepare("SELECT * FROM mkt_accounts WHERE id = ?").get(accId);
  if (!acc || !acc.active) return null;
  const P = PLATFORMS[acc.platform];
  if (!P) return null;
  if (running.has(acc.id)) return { busy: true };
  running.add(acc.id);
  const M = P.mod, apps = M.configured(), sync = parse(acc.sync, {}), today = brtDay(), b = base(acc), opt = { homolog: homologOf(acc) };
  const stamp = (part, fn) => fn().then(n => { sync[part] = { ...sync[part], at: new Date().toISOString(), error: null, n }; }, e => {
    sync[part] = { ...sync[part], error: e.message || String(e), code: e.code || null, error_at: new Date().toISOString() };
  });
  try {
    if (apps.fin) {
      await stamp("orders", async () => {
        const deepDue = !sync.orders?.deep_at || Date.now() - Date.parse(sync.orders.deep_at) > 20 * 3600e3;
        const days = !acc.backfilled ? BACKFILL_DAYS : deepDue || force ? DEEP_DAYS : 3;
        let n = 0;
        for (let end = today; end >= addDays(today, -(days - 1)); end = addDays(end, -7)) {
          const start = [addDays(end, -6), addDays(today, -(days - 1))].sort().at(-1);
          for await (const page of M.sales(acc.external_id, start, end, opt)) tx(() => { for (const o of page) { upOrder.run({ ...b, ...o, entries: JSON.stringify(o.entries) }); n++; } });
        }
        if (days >= DEEP_DAYS) sync.orders = { ...sync.orders, deep_at: new Date().toISOString() };
        return n;
      });
      await stamp("payouts", async () => {
        const list = await M.payouts(acc.external_id, addDays(today, acc.backfilled ? -45 : -BACKFILL_DAYS), addDays(today, 35), opt);
        tx(() => list.forEach(p => upPayout.run({ ...b, ...p })));
        return list.length;
      });
      if (M.financialEvents) await stamp("events", async () => {
        const deepDue = !sync.events?.deep_at || Date.now() - Date.parse(sync.events.deep_at) > 20 * 3600e3;
        const days = !acc.backfilled ? BACKFILL_DAYS : deepDue || force ? 35 : 7;
        let n = 0;
        for await (const page of M.financialEvents(acc.external_id, addDays(today, -(days - 1)), today, opt)) tx(() => { for (const e of page) { upEvent.run({ account_id: b.account_id, restaurant_id: b.restaurant_id, ...e }); n++; } });
        if (days >= 35) sync.events = { ...sync.events, deep_at: new Date().toISOString() };
        return n;
      });
      if (M.getReconciliation) await pollReconciliations(acc, M, opt).catch(() => {});
    }
    if (apps.review) {
      await stamp("reviews", async () => {
        const list = await M.reviews(acc.external_id, addDays(today, acc.backfilled ? -DEEP_DAYS : -BACKFILL_DAYS), today);
        tx(() => list.forEach(r => upReview.run({ ...b, ...r })));
        const sum = await M.reviewSummary(acc.external_id).catch(() => null);
        if (sum) sync.reviews = { ...sync.reviews, score: sum.score ?? null, total: sum.totalReviewsCount ?? null, valid: sum.validReviewsCount ?? null };
        return list.length;
      });
    }
    // Analytics é D-1 e sai até as 9h: busca os dias que faltam (e refaz os 3 últimos, que ainda mudam).
    if (apps.bi && M.customersDay) {
      await stamp("customers", async () => {
        const have = new Set(db.prepare("SELECT day FROM mkt_daily WHERE account_id = ? AND kind = 'customers'").all(acc.id).map(r => r.day));
        const lastReady = brtNow().getUTCHours() >= 10 ? addDays(today, -1) : addDays(today, -2);
        let n = 0;
        for (let i = 0; i < (acc.backfilled ? 30 : BACKFILL_DAYS); i++) {
          const day = addDays(lastReady, -i);
          if (have.has(day) && i >= 3) continue;
          upDaily.run(acc.id, day, "customers", JSON.stringify(await M.customersDay(acc.external_id, day, opt)));
          if (++n >= 40) break; // no máximo 40 chamadas por rodada; o resto vem na próxima
        }
        return n;
      });
    }
    const ok = ["orders", "reviews"].some(k => sync[k] && !sync[k].error);
    db.prepare("UPDATE mkt_accounts SET sync = ?, backfilled = CASE WHEN ? THEN 1 ELSE backfilled END WHERE id = ?").run(JSON.stringify({ ...sync, last: new Date().toISOString() }), ok ? 1 : 0, acc.id);
    return sync;
  } finally { running.delete(acc.id); }
}

/* ---------- conciliação sob demanda ---------- */
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../db.js";
export const RECON_DIR = path.join(DATA_DIR, "reconciliations");
fs.mkdirSync(RECON_DIR, { recursive: true });

/** Pede o arquivo do mês. Se o iFood responder 409 (pedido recente já existe), reaproveita o requestId salvo. */
export async function requestReconciliation(acc, competence) {
  const M = PLATFORMS[acc.platform].mod, opt = { homolog: homologOf(acc) };
  const prev = db.prepare("SELECT * FROM mkt_reconciliations WHERE account_id = ? AND competence = ?").get(acc.id, competence);
  try {
    const r = await M.requestReconciliation(acc.external_id, competence, opt);
    db.prepare(`INSERT INTO mkt_reconciliations (account_id, competence, request_id, status) VALUES (?,?,?, 'requested')
      ON CONFLICT(account_id, competence) DO UPDATE SET request_id = excluded.request_id, status = 'requested', file = NULL, error = NULL, requested_at = datetime('now'), updated_at = datetime('now')`).run(acc.id, competence, r?.requestId || null);
  } catch (e) {
    if (e.status !== 409) throw e;
    if (!prev?.request_id) throw new Error("O iFood diz que já existe um pedido recente para esse mês, feito fora deste painel. Tente de novo mais tarde.");
    db.prepare("UPDATE mkt_reconciliations SET status = CASE WHEN status = 'error' THEN 'requested' ELSE status END, updated_at = datetime('now') WHERE id = ?").run(prev.id);
  }
  await pollReconciliations(acc, M, opt);
  return db.prepare("SELECT * FROM mkt_reconciliations WHERE account_id = ? AND competence = ?").get(acc.id, competence);
}
/** Confere os pedidos em andamento e baixa o arquivo quando fica pronto. */
export async function pollReconciliations(acc, M = PLATFORMS[acc.platform].mod, opt = { homolog: homologOf(acc) }) {
  for (const r of db.prepare("SELECT * FROM mkt_reconciliations WHERE account_id = ? AND status IN ('requested','created','enqueue') AND request_id IS NOT NULL").all(acc.id)) {
    try {
      const x = await M.getReconciliation(acc.external_id, r.request_id, opt);
      const st = String(x?.status || "").toLowerCase();
      if (st === "processed" && x.downloadPath) {
        const res = await fetch(x.downloadPath, { signal: AbortSignal.timeout(120e3) });
        if (!res.ok) throw new Error(`download ${res.status}`);
        const name = `${acc.id}-${r.competence}-${r.request_id.slice(0, 8)}${/\.zip/i.test(x.downloadPath) ? ".zip" : ".csv"}`;
        fs.writeFileSync(path.join(RECON_DIR, name), Buffer.from(await res.arrayBuffer()));
        db.prepare("UPDATE mkt_reconciliations SET status = 'processed', file = ?, error = NULL, updated_at = datetime('now') WHERE id = ?").run(name, r.id);
      } else if (st) db.prepare("UPDATE mkt_reconciliations SET status = ?, updated_at = datetime('now') WHERE id = ?").run(["created", "enqueue"].includes(st) ? st : "requested", r.id);
    } catch (e) {
      db.prepare("UPDATE mkt_reconciliations SET status = 'error', error = ?, updated_at = datetime('now') WHERE id = ?").run(e.message, r.id);
    }
  }
}

/* ---------- rotina automática ---------- */
let loopOn = false;
export function startScheduler() {
  const anyConfigured = () => Object.values(PLATFORMS).some(p => Object.values(p.mod.configured()).some(Boolean));
  const tick = async () => {
    if (loopOn || !anyConfigured()) return;
    loopOn = true;
    try {
      // Pedidos de conciliação em andamento: conferir a cada rodada (com espera crescente entre 15 min e 2 h)
      for (const a of db.prepare("SELECT DISTINCT a.* FROM mkt_accounts a JOIN mkt_reconciliations r ON r.account_id = a.id WHERE r.status IN ('requested','created','enqueue') AND r.updated_at < datetime('now', '-' || MIN(120, 15 * (1 + (julianday('now') - julianday(r.requested_at)) * 24)) || ' minutes')").all())
        await pollReconciliations(a).catch(() => {});
      for (const a of db.prepare("SELECT id, sync FROM mkt_accounts WHERE active = 1").all()) {
        const last = parse(a.sync, {}).last;
        if (last && Date.now() - Date.parse(last) < REFRESH_HOURS * 3600e3) continue;
        await syncAccount(a.id).catch(e => console.error("[marketplaces] conta", a.id, e.message));
      }
    } finally { loopOn = false; }
  };
  setTimeout(tick, 60e3).unref();
  setInterval(tick, 15 * 60e3).unref();
}

/* ---------- relatório ---------- */
export function report(rid, { days = 30, platform = "" } = {}) {
  days = Math.min(Math.max(Number(days) || 30, 1), 365);
  const end = brtDay(), start = addDays(end, -(days - 1)), pEnd = addDays(start, -1), pStart = addDays(start, -days);
  const pf = PLATFORMS[platform] ? platform : "";
  const W = `restaurant_id = ? AND day BETWEEN ? AND ?${pf ? " AND platform = ?" : ""}`;
  const args = (a, z) => [rid, a, z, ...(pf ? [pf] : [])];
  const totalsSql = `SELECT COUNT(*) AS orders_all, SUM(status='concluded') AS orders, SUM(status='cancelled') AS cancelled,
    SUM(CASE WHEN status='concluded' THEN gross_items + delivery_fee + service_fee END) AS gross,
    SUM(CASE WHEN status='concluded' THEN gross_items END) AS items,
    SUM(CASE WHEN status='concluded' THEN delivery_fee END) AS delivery_fee,
    SUM(CASE WHEN status='concluded' THEN service_fee END) AS service_fee,
    SUM(CASE WHEN status='concluded' THEN discount_store END) AS discount_store,
    SUM(CASE WHEN status='concluded' THEN discount_platform END) AS discount_platform,
    SUM(CASE WHEN status='concluded' THEN discount_other END) AS discount_other,
    SUM(fee_commission) AS fee_commission, SUM(fee_payment) AS fee_payment, SUM(fee_delivery) AS fee_delivery, SUM(fee_other) AS fee_other,
    SUM(net) AS net, SUM(CASE WHEN status='cancelled' THEN gross_items + delivery_fee END) AS lost
    FROM mkt_orders WHERE ${W}`;
  const totals = (a, z) => db.prepare(totalsSql).get(...args(a, z));
  const group = (col, extra = "") => db.prepare(`SELECT ${col} AS k, COUNT(*) AS n, SUM(gross_items + delivery_fee + service_fee) AS gross, SUM(net) AS net
    FROM mkt_orders WHERE ${W} AND status = 'concluded' ${extra} GROUP BY k ORDER BY n DESC`).all(...args(start, end));
  const series = db.prepare(`SELECT day, platform, SUM(status='concluded') AS orders, SUM(CASE WHEN status='concluded' THEN gross_items + delivery_fee + service_fee END) AS gross, SUM(net) AS net
    FROM mkt_orders WHERE ${W} GROUP BY day, platform ORDER BY day`).all(...args(start, end));
  const byPlatform = db.prepare(`SELECT platform AS k, COUNT(*) AS n, SUM(gross_items + delivery_fee + service_fee) AS gross, SUM(net) AS net,
    SUM(fee_commission + fee_payment + fee_delivery + fee_other) AS fees FROM mkt_orders WHERE ${W} AND status = 'concluded' GROUP BY k`).all(...args(start, end));
  const cancels = db.prepare(`SELECT COALESCE(cancel_reason, 'Sem motivo informado') AS k, cancel_origin AS origin, COUNT(*) AS n, SUM(gross_items + delivery_fee) AS gross
    FROM mkt_orders WHERE ${W} AND status = 'cancelled' GROUP BY k, origin ORDER BY n DESC LIMIT 12`).all(...args(start, end));

  const accW = `restaurant_id = ?${pf ? " AND platform = ?" : ""}`, accA = [rid, ...(pf ? [pf] : [])];
  const payouts = {
    next: db.prepare(`SELECT platform, type, status, amount, payment_date, period_start, period_end, bank FROM mkt_payouts WHERE ${accW} AND payment_date >= ? ORDER BY payment_date LIMIT 10`).all(...accA, end),
    recent: db.prepare(`SELECT platform, type, status, amount, payment_date, period_start, period_end, bank FROM mkt_payouts WHERE ${accW} AND payment_date < ? ORDER BY payment_date DESC LIMIT 10`).all(...accA, end),
    period: db.prepare(`SELECT SUM(amount) AS total, COUNT(*) AS n FROM mkt_payouts WHERE ${accW} AND payment_date BETWEEN ? AND ?`).get(...accA, start, end),
  };
  const revAgg = r => db.prepare(`SELECT COUNT(*) AS n, AVG(score) AS avg, SUM(score <= 2) AS low, SUM(reply IS NOT NULL) AS replied FROM mkt_reviews WHERE ${W}`).get(...args(...r));
  const reviews = { now: revAgg([start, end]), prev: revAgg([pStart, pEnd]),
    dist: db.prepare(`SELECT CAST(ROUND(score) AS INTEGER) AS k, COUNT(*) AS n FROM mkt_reviews WHERE ${W} AND score IS NOT NULL GROUP BY k`).all(...args(start, end)) };

  const cust = { new: { orders: 0, gmv: 0 }, returning: { orders: 0, gmv: 0 }, days: 0 };
  for (const r of db.prepare(`SELECT d.data FROM mkt_daily d JOIN mkt_accounts a ON a.id = d.account_id WHERE a.restaurant_id = ?${pf ? " AND a.platform = ?" : ""} AND d.kind = 'customers' AND d.day BETWEEN ? AND ?`).all(...accA, start, end)) {
    const x = parse(r.data, {}); cust.days++;
    for (const k of ["new", "returning"]) { cust[k].orders += x[k]?.orders || 0; cust[k].gmv += x[k]?.gmv || 0; }
  }
  return {
    days, start, end, platform: pf, totals: totals(start, end), previous: totals(pStart, pEnd), series, byPlatform,
    hours: group("hour"), weekdays: group("weekday"), delivery: group("delivery_by"), payment: group("payment"), channel: group("channel"),
    cancels, payouts, reviews, customers: cust.days ? cust : null,
  };
}
