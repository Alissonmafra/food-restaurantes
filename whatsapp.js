// Envio de WhatsApp pela Evolution API (v2). Configuração no .env:
//   EVOLUTION_URL=https://...   EVOLUTION_APIKEY=...   EVOLUTION_INSTANCE=agencia,reserva  (várias = reserva, tenta na ordem)
// Sem configuração, nada é enviado e o painel oferece o link wa.me com a mensagem pronta.
import { db } from "./db.js";

const URL_ = (process.env.EVOLUTION_URL || "").replace(/\/+$/, "");
const KEY = process.env.EVOLUTION_APIKEY || "";
const INSTANCES = (process.env.EVOLUTION_INSTANCE || "").split(",").map(s => s.trim()).filter(Boolean);

export const whatsappReady = () => !!(URL_ && KEY && INSTANCES.length);

/** Telefone só com dígitos, com DDI 55. */
export function toE164(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : "";
}
export const waLink = (phone, text) => `https://wa.me/${toE164(phone)}?text=${encodeURIComponent(text)}`;

async function evolution(path, opts = {}) {
  const r = await fetch(`${URL_}${path}`, { ...opts, headers: { "Content-Type": "application/json", apikey: KEY }, signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch { /* texto */ }
  return { ok: r.ok, status: r.status, data, text };
}
const instanceName = rid => `food-${rid}`;
const ownNumber = item => String(item?.ownerJid || item?.owner || item?.instance?.owner || "").split("@")[0].replace(/\D/g, "") || null;
/** Estado do WhatsApp próprio do restaurante. */
export async function waStatus(r) {
  if (!whatsappReady()) return { available: false, connected: false };
  if (!r.wa_instance) return { available: true, connected: false };
  const st = await evolution(`/instance/connectionState/${encodeURIComponent(r.wa_instance)}`);
  if (st.status === 404) { db.prepare("UPDATE restaurants SET wa_instance = NULL, wa_number = NULL WHERE id = ?").run(r.id); return { available: true, connected: false }; }
  const state = st.data?.instance?.state ?? st.data?.state ?? null;
  const connected = state === "open";
  let number = r.wa_number;
  if (connected && !number) {
    const fi = await evolution(`/instance/fetchInstances?instanceName=${encodeURIComponent(r.wa_instance)}`);
    number = (Array.isArray(fi.data) ? fi.data : [fi.data]).map(ownNumber).find(Boolean) || null;
    if (number) db.prepare("UPDATE restaurants SET wa_number = ? WHERE id = ?").run(number, r.id);
  }
  return { available: true, connected, state, number: connected ? number : null };
}
/** Cria (se preciso) a instância e devolve o QR Code para ler no celular. */
export async function waConnect(r, number = "") {
  if (!whatsappReady()) throw new Error("A Evolution não está configurada no servidor.");
  const name = r.wa_instance || instanceName(r.id);
  if (!r.wa_instance) db.prepare("UPDATE restaurants SET wa_instance = ?, wa_number = NULL WHERE id = ?").run(name, r.id);
  const num = toE164(number);
  if (num) return pairingCode(name, num);
  const st = await evolution(`/instance/connectionState/${encodeURIComponent(name)}`);
  let qr = null;
  if (st.status === 404) {
    const c = await evolution("/instance/create", { method: "POST", body: JSON.stringify({ instanceName: name, qrcode: true, integration: "WHATSAPP-BAILEYS" }) });
    if (!c.ok) throw new Error(`Não consegui criar a conexão (${c.status}).`);
    qr = c.data?.qrcode?.base64 ?? c.data?.base64 ?? null;
  } else if ((st.data?.instance?.state ?? st.data?.state) === "open") return { connected: true, qrcode: null };
  if (!qr) {
    const c = await evolution(`/instance/connect/${encodeURIComponent(name)}`);
    if (!c.ok) throw new Error(`Não consegui gerar o QR Code (${c.status}).`);
    qr = c.data?.base64 ?? c.data?.qrcode?.base64 ?? null;
  }
  return { connected: false, qrcode: qr };
}
/** Código de 8 letras para "Conectar com número de telefone" (serve no próprio celular, sem escanear).
 *  A instância precisa nascer sem QR: se existir uma pendente (modo QR), é recriada. */
async function pairingCode(name, num) {
  const n = encodeURIComponent(name);
  const st = await evolution(`/instance/connectionState/${n}`);
  if ((st.data?.instance?.state ?? st.data?.state) === "open") return { connected: true };
  if (st.status !== 404) {
    await evolution(`/instance/logout/${n}`, { method: "DELETE" }).catch(() => null);
    await evolution(`/instance/delete/${n}`, { method: "DELETE" }).catch(() => null);
    // a exclusão termina em segundo plano: espera sumir antes de recriar (senão a Evolution responde 403 "nome em uso")
    for (let i = 0; i < 10; i++) { await new Promise(res => setTimeout(res, 800)); if ((await evolution(`/instance/connectionState/${n}`)).status === 404) break; }
  }
  let c;
  for (let i = 0; i < 4; i++) {
    c = await evolution("/instance/create", { method: "POST", body: JSON.stringify({ instanceName: name, qrcode: false, integration: "WHATSAPP-BAILEYS" }) });
    if (c.ok || c.status !== 403) break;
    await new Promise(res => setTimeout(res, 1500));
  }
  if (!c.ok) throw new Error(`Não consegui criar a conexão (${c.status}).`);
  for (let i = 0; i < 4; i++) {
    await new Promise(res => setTimeout(res, 2500));
    const r = await evolution(`/instance/connect/${n}?number=${num}`);
    if (r.data?.pairingCode) return { connected: false, pairingCode: String(r.data.pairingCode) };
  }
  throw new Error("O WhatsApp não devolveu o código agora. Tente de novo ou use o QR Code.");
}
export async function waDisconnect(r) {
  if (r.wa_instance && whatsappReady()) {
    const n = encodeURIComponent(r.wa_instance);
    await evolution(`/instance/logout/${n}`, { method: "DELETE" }).catch(() => null);
    await evolution(`/instance/delete/${n}`, { method: "DELETE" }).catch(() => null);
  }
  db.prepare("UPDATE restaurants SET wa_instance = NULL, wa_number = NULL WHERE id = ?").run(r.id);
}

const logMsg = db.prepare("INSERT INTO messages (restaurant_id, reservation_id, kind, phone, text, ok, error) VALUES (?,?,?,?,?,?,?)");

/** Envia um texto. Nunca lança: devolve {ok, error}. Registra em messages. */
export async function sendText({ restaurantId, reservationId = null, kind, phone, text }) {
  const number = toE164(phone);
  let ok = false, error = null;
  if (!number) error = "Telefone inválido.";
  else if (!whatsappReady()) error = "WhatsApp automático não configurado.";
  else {
    // 1º o WhatsApp do próprio restaurante (se conectado); depois as instâncias da agência, na ordem, se a reserva estiver ligada.
    const rest = db.prepare("SELECT wa_instance, settings FROM restaurants WHERE id = ?").get(restaurantId);
    let fallback = true;
    try { fallback = JSON.parse(rest?.settings || "{}")?.reservas?.wa_fallback !== false; } catch { /* padrão: com reserva */ }
    const order = [...(rest?.wa_instance ? [rest.wa_instance] : []), ...(fallback || !rest?.wa_instance ? INSTANCES : [])];
    for (const inst of order) {
      try {
        const res = await fetch(`${URL_}/message/sendText/${encodeURIComponent(inst)}`, {
          method: "POST", headers: { "Content-Type": "application/json", apikey: KEY },
          body: JSON.stringify({ number, text }), signal: AbortSignal.timeout(15000),
        });
        if (res.ok) { ok = true; error = null; break; }
        error = `${inst}: Evolution respondeu ${res.status}: ${(await res.text()).slice(0, 160)}`;
      } catch (e) { error = `${inst}: falha ao falar com a Evolution: ${e.message}`; }
    }
  }
  try { logMsg.run(restaurantId, reservationId, kind, number || String(phone), text, ok ? 1 : 0, error); } catch { /* log não pode quebrar o fluxo */ }
  if (!ok && whatsappReady()) console.warn(`[whatsapp] ${kind} para ${number}: ${error}`);
  return { ok, error };
}
