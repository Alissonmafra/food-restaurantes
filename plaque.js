// Display de acrílico em PDF (estilo "CARDÁPIO ONLINE"): fundo com foto, logo, título grande, QR Code e texto.
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import sharp from "sharp";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const FONT = {
  title: require.resolve("@fontsource/anton/files/anton-latin-400-normal.woff"),
  bold: require.resolve("@fontsource/montserrat/files/montserrat-latin-700-normal.woff"),
  semi: require.resolve("@fontsource/montserrat/files/montserrat-latin-500-normal.woff"),
};
const MM = 72 / 25.4;
export const PLAQUE_SIZES = {
  a5: { label: "15 × 21 cm (A5) — display de acrílico padrão", w: 148, h: 210 },
  "10x15": { label: "10 × 15 cm — display pequeno", w: 100, h: 150 },
  a4: { label: "21 × 29,7 cm (A4)", w: 210, h: 297 },
};
export const PLAQUE_DEFAULTS = {
  salao: ["CARDÁPIO ONLINE", "Escaneie e acesse o cardápio, o Wi-Fi grátis e avalie a gente"],
  cardapio: ["CARDÁPIO ONLINE", "Escaneie e acesse nosso cardápio digital"],
  wifi: ["WI-FI GRÁTIS", "Escaneie, cadastre-se e receba a senha"],
  hub: ["", "Escaneie: cardápio, delivery, Wi-Fi e mais"],
  marmita: ["MARMITA DO DIA", "Escaneie, monte sua marmita e peça pelo WhatsApp"],
  reservas: ["RESERVE SUA MESA", "Escaneie e faça sua reserva. A confirmação chega no WhatsApp"],
  avaliar: ["COMO FOI HOJE?", "Escaneie e conte para a gente. Leva 30 segundos"],
};

const lum = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const darken = (hex, f) => "#" + [16, 8, 0].map(s => Math.round(((parseInt(hex.slice(1), 16) >> s) & 255) * f).toString(16).padStart(2, "0")).join("");

/**
 * @param {object} o { url, title, text, footer, pages: [{url,title,text,footer}] (frente e verso), size, bleed, overlay (0-100), bg: Buffer|null, logo: Buffer|null, theme }
 * @returns {Promise<Buffer>}
 */
export async function plaquePdf(o) {
  const sz = PLAQUE_SIZES[o.size] || PLAQUE_SIZES.a5;
  const b = o.bleed ? 3 * MM : 0;
  const W = sz.w * MM, H = sz.h * MM, PW = W + 2 * b, PH = H + 2 * b;
  const doc = new PDFDocument({ size: [PW, PH], margin: 0, info: { Title: o.title || "QR Code", Producer: "Food" } });
  const chunks = []; doc.on("data", c => chunks.push(c));
  const done = new Promise(r => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.registerFont("title", FONT.title); doc.registerFont("bold", FONT.bold); doc.registerFont("semi", FONT.semi);

  // Cada página (frente, verso) é desenhada igual, com o próprio título/texto/QR
  const draw = async o => {
  doc.fillOpacity(1);
  if (o.mirror) doc.rotate(180, { origin: [PW / 2, PH / 2] }); // espelho: verso de cabeça para baixo (logo embaixo, texto em cima)
  // Fundo: foto (cobrindo a página toda, com sangria) + degradê escuro para o texto nunca sumir
  const t = o.theme || {};
  if (o.bg) {
    const px = Math.round(PW / MM / 25.4 * 220); // ~220 dpi
    const jpg = await sharp(o.bg, { failOn: "none" }).rotate().resize(px, Math.round(px * PH / PW), { fit: "cover" }).jpeg({ quality: 86 }).toBuffer();
    doc.image(jpg, 0, 0, { width: PW, height: PH });
    const k = Math.max(0, Math.min(100, o.overlay ?? 55)) / 100;
    const g = doc.linearGradient(0, 0, 0, PH);
    g.stop(0, "#000", Math.min(1, k * 1.15)).stop(0.45, "#000", k * 0.55).stop(1, "#000", Math.min(1, k * 1.35));
    doc.rect(0, 0, PW, PH).fill(g);
  } else {
    const base = [t.header_bg, t.primary, t.text].filter(c => /^#[0-9a-f]{6}$/i.test(c || "")).sort((a, c) => lum(a) - lum(c))[0] || "#1a1a1a";
    const g = doc.radialGradient(PW / 2, PH * 0.4, 0, PW / 2, PH * 0.4, PH * 0.75);
    g.stop(0, lum(base) > 0.35 ? darken(base, 0.55) : base).stop(1, darken(base, lum(base) > 0.35 ? 0.3 : 0.55));
    doc.rect(0, 0, PW, PH).fill(g);
  }

  // Medidas proporcionais à largura (vale para os 3 tamanhos); encolhe logo e QR se o texto for longo
  const cx = PW / 2, maxW = W * 0.86, gap = W * 0.055;
  const title = (o.title || "").toUpperCase().trim();
  const lg = sz => -sz * 0.38;
  doc.font("title");
  let titleSize = W * 0.2; // grande, em até 2 linhas (como "CARDÁPIO / ONLINE")
  const tH = sz => doc.fontSize(sz).heightOfString(title, { width: maxW, align: "center", lineGap: lg(sz) });
  if (title) while (titleSize > W * 0.07 && (tH(titleSize) > doc.fontSize(titleSize).heightOfString("X") * 2 + lg(titleSize) + 2 || tH(titleSize) > H * 0.24 || title.split(/\s+/).some(w => doc.fontSize(titleSize).widthOfString(w) > maxW))) titleSize -= 1;
  const titleH = title ? tH(titleSize) : 0;
  const textSize = W * 0.05, textW = W * 0.8;
  doc.font("bold").fontSize(textSize);
  const textH = o.text ? doc.heightOfString(o.text, { width: textW, align: "center", lineGap: 1 }) : 0;
  const footH = o.footer ? W * 0.09 : 0, room = H - H * 0.1 - footH;
  // Logo opaca: círculo de 27% da largura. Transparente: solta e mais larga (proporção da própria logo)
  let logoAlpha = false, logoAspect = 1;
  if (o.logo) {
    const [st, md] = await Promise.all([sharp(o.logo).stats().catch(() => ({ isOpaque: true })), sharp(o.logo).metadata().catch(() => ({}))]);
    logoAlpha = !st.isOpaque;
    logoAspect = md.width && md.height ? md.width / md.height : 1;
  }
  let k = 1, logoS, logoW, qrS, total;
  do {
    if (logoAlpha) { logoW = Math.min(W * 0.72, W * 0.4 * logoAspect) * k; logoS = logoW / logoAspect; }
    else { logoS = W * 0.27 * k; logoW = logoS; }
    qrS = W * 0.5 * k;
    total = (o.logo ? logoS + gap : 0) + (title ? titleH + gap * 0.8 : 0) + qrS + (o.text ? gap * 0.8 + textH : 0);
    k -= 0.03;
  } while (total > room && k > 0.55);
  const pad = qrS * 0.07;
  let y = b + Math.max(H * 0.05, (H - footH - total) / 2);
  // Logo: com fundo transparente vai solta (como um selo); quadrada e opaca vai num círculo com borda branca
  if (o.logo) {
    const png = await sharp(o.logo).resize(900, 900, { fit: "inside" }).png().toBuffer();
    if (!logoAlpha) {
      doc.save().circle(cx, y + logoS / 2, logoS / 2 + 1.6 * MM).fill("#ffffff").restore();
      doc.save().circle(cx, y + logoS / 2, logoS / 2).clip().image(png, cx - logoS / 2, y, { cover: [logoS, logoS], align: "center", valign: "center" }).restore();
    } else {
      // Halo escuro difuso em volta dos traços: a logo (muitas vezes branca) não some em foto clara
      const { data, info } = await sharp(png).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
      const P = 40;
      const halo = await sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } })
        .extend({ top: P, bottom: P, left: P, right: P, background: "#000000" }).blur(12).linear(3.2, 0).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
      const rgba = Buffer.alloc(halo.info.width * halo.info.height * 4);
      for (let i = 0; i < halo.data.length; i++) rgba[i * 4 + 3] = Math.round(halo.data[i] * 0.72);
      const img = await sharp(rgba, { raw: { width: halo.info.width, height: halo.info.height, channels: 4 } })
        .composite([{ input: png, top: P, left: P }]).png().toBuffer();
      const sc = logoW / info.width;
      doc.image(img, cx - (halo.info.width * sc) / 2, y - P * sc, { width: halo.info.width * sc });
    }
    y += logoS + gap;
  }

  if (title) {
    doc.font("title").fontSize(titleSize).fillColor("#ffffff");
    doc.save().fillColor("#000000").fillOpacity(0.35).text(title, cx - maxW / 2 + 0.8, y + 1.4, { width: maxW, align: "center", lineGap: lg(titleSize) }).restore(); // sombra leve
    doc.fillColor("#ffffff").fillOpacity(1).text(title, cx - maxW / 2, y, { width: maxW, align: "center", lineGap: lg(titleSize) });
    y += titleH + gap * 0.8;
  }

  // QR Code vetorial num quadro branco arredondado
  doc.roundedRect(cx - qrS / 2, y, qrS, qrS, qrS * 0.06).fill("#ffffff");
  const qr = QRCode.create(o.url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size, cell = (qrS - 2 * pad) / n, x0 = cx - qrS / 2 + pad, y0 = y + pad;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) doc.rect(x0 + c * cell, y0 + r * cell, cell + 0.15, cell + 0.15);
  doc.fill("#000000");
  y += qrS;

  if (o.text) {
    y += gap * 0.8;
    doc.font("bold").fontSize(textSize).fillColor("#ffffff").text(o.text, cx - textW / 2, y, { width: textW, align: "center", lineGap: 1 });
  }
  if (o.footer) doc.font("semi").fontSize(W * 0.03).fillColor("#ffffff").fillOpacity(0.8).text(o.footer, b, b + H - W * 0.07, { width: W, align: "center", lineBreak: false });
  };
  const pages = Array.isArray(o.pages) && o.pages.length ? o.pages : [{}];
  for (let i = 0; i < pages.length; i++) { if (i) doc.addPage({ size: [PW, PH], margin: 0 }); await draw({ ...o, ...pages[i] }); }
  doc.end();
  return done;
}
