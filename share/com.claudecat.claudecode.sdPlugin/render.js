"use strict";
// Construye la imagen (SVG -> data URI) de cada tecla a partir de las métricas.

const CORAL = "#D97757";
const AMBER = "#E0A343";
const RED = "#BF4D43";
const CREAM = "#F0EEE6";
const MUTED = "#8C8A84";
const BG = "#262624";
const TRACK = "#46443F";
const OK = "#7FB383";

const SIZE = 144;

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function colorFor(pct) {
  if (pct == null) return MUTED;
  return pct < 70 ? CORAL : pct < 90 ? AMBER : RED;
}
function fmtDuration(ms) {
  const s = Math.floor((ms || 0) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}
function fmtCost(v) {
  v = v || 0;
  return v < 10 ? `$${v.toFixed(2)}` : `$${v.toFixed(1)}`;
}
function fmtMoney(v) {
  v = v || 0;
  if (v < 100) return `$${v.toFixed(2)}`;
  if (v < 1000) return `$${v.toFixed(0)}`;
  if (v < 1e6) return `$${(v / 1000).toFixed(1)}k`;
  return `$${(v / 1e6).toFixed(1)}M`;
}
function fmtTok(t) {
  t = t || 0;
  if (t >= 1e9) return `${(t / 1e9).toFixed(1)}B`;
  if (t >= 1e6) return `${(t / 1e6).toFixed(0)}M`;
  if (t >= 1e3) return `${(t / 1e3).toFixed(0)}k`;
  return `${t}`;
}
function shortModel(name) {
  return String(name || "?").replace(/^claude-/, "");
}

// primitivas SVG -------------------------------------------------------------
function bgRect() {
  return `<rect x="0" y="0" width="${SIZE}" height="${SIZE}" rx="18" fill="${BG}"/>`;
}
function label(txt) {
  return `<text x="${SIZE / 2}" y="20" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="bold" font-size="14" letter-spacing="0.5" fill="${MUTED}">${esc(txt)}</text>`;
}
function mascotImg(uri, cy = 60, box = 72) {
  if (!uri) return "";
  const x = (SIZE - box) / 2;
  const y = cy - box / 2;
  // href (SVG2) + xlink:href (SVG1.1) por compatibilidad con el renderer de SD
  return `<image href="${uri}" xlink:href="${uri}" x="${x}" y="${y}" width="${box}" height="${box}" preserveAspectRatio="xMidYMid meet"/>`;
}
function bar(pct, y = 100, color) {
  const x0 = 16, w = SIZE - 32, h = 12;
  const p = Math.max(0, Math.min(100, pct == null ? 0 : pct));
  const fw = Math.round((w * p) / 100);
  let out = `<rect x="${x0}" y="${y}" width="${w}" height="${h}" rx="6" fill="${TRACK}"/>`;
  if (fw >= h) out += `<rect x="${x0}" y="${y}" width="${fw}" height="${h}" rx="6" fill="${color || colorFor(pct)}"/>`;
  return out;
}
function fmtCountdown(reset, now) {
  if (!reset) return "—";
  const s = Math.max(0, reset - now);
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
  const h = Math.floor(s / 3600), mn = Math.floor((s % 3600) / 60);
  return `${h}h ${String(mn).padStart(2, "0")}m`;
}
// nombre de proyecto -> hasta 2 líneas (parte por separadores), ellipsis si sobra
function wrapName(name, maxChars, maxLines) {
  maxChars = maxChars || 12; maxLines = maxLines || 2;
  const words = String(name || "?").split(/[-_ .]+/).filter(Boolean);
  const lines = []; let cur = "";
  for (const w of words) {
    const cand = cur ? cur + " " + w : w;
    if (cand.length <= maxChars) { cur = cand; }
    else { if (cur) lines.push(cur); cur = w.slice(0, maxChars); if (lines.length >= maxLines) break; }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === 0) lines.push(String(name).slice(0, maxChars));
  return lines.slice(0, maxLines);
}
function bigText(txt, y, size = 22, fill = CREAM) {
  return `<text x="${SIZE / 2}" y="${y}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="bold" font-size="${size}" fill="${fill}">${esc(txt)}</text>`;
}

function svg(inner) {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${bgRect()}${inner}</svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(s).toString("base64");
}

// selección de mascota según estado -----------------------------------------
function contextMascot(m, pct) {
  if (pct == null) return m.ctx_mid;
  if (pct < 70) return m.ctx_ok;
  if (pct < 90) return m.ctx_mid;
  if (pct < 95) return m.ctx_high;
  return m.ctx_crit;
}
function statusInfo(m, data, stale) {
  const eff = (data.effort || "").toLowerCase();
  if (stale) return { uri: m.status_idle, txt: "inactivo", dot: MUTED };
  if (eff === "xhigh" || eff === "max") return { uri: m.status_heavy, txt: data.effort, dot: CORAL };
  return { uri: m.status_active, txt: data.effort || "activo", dot: OK };
}

// API principal --------------------------------------------------------------
// short: brand|context|cost|session|rate5h|rate7d|lines|status
function buildImage(short, data, mascots, now) {
  const m = mascots;
  const stale = !data || !data.updated_at || (now - data.updated_at) > 15;
  data = data || {};

  switch (short) {
    case "brand": {
      const model = data.model || "Claude";
      const size = model.length > 9 ? 18 : 22;
      return svg(label("CLAUDE CODE") + mascotImg(m.brand) + bigText(model, 118, size));
    }
    case "context": {
      const pct = data.context_pct;
      const uri = contextMascot(m, pct);
      const val = pct == null ? "—" : `${Math.round(pct)}%`;
      return svg(label("CONTEXTO") + mascotImg(uri) + bar(pct) + bigText(val, 132, 20));
    }
    case "cost":
      return svg(label("COSTO") + mascotImg(m.cost) + bigText(fmtCost(data.cost_usd), 118));
    case "session":
      return svg(label("SESIÓN") + mascotImg(m.session) + bigText(fmtDuration(data.duration_ms), 118, 20));
    case "rate5h": {
      const pct = data.rl5h_pct;
      const val = pct == null ? "—" : `${Math.round(pct)}%`;
      return svg(label("LÍMITE 5h") + mascotImg(m.rl5h) + bar(pct) + bigText(val, 132, 20));
    }
    case "rate7d": {
      const pct = data.rl7d_pct;
      const val = pct == null ? "—" : `${Math.round(pct)}%`;
      return svg(label("LÍMITE 7d") + mascotImg(m.rl7d) + bar(pct) + bigText(val, 132, 20));
    }
    case "lines": {
      const a = data.lines_added || 0, r = data.lines_removed || 0;
      const inner = `<text x="${SIZE / 2}" y="118" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="bold" font-size="20">` +
        `<tspan fill="${CORAL}">+${a}</tspan><tspan fill="${MUTED}"> −${r}</tspan></text>`;
      return svg(label("LÍNEAS") + mascotImg(m.lines) + inner);
    }
    case "status": {
      const s = statusInfo(m, data, stale);
      const dot = `<circle cx="${SIZE / 2 - 34}" cy="112" r="5" fill="${s.dot}"/>`;
      return svg(label("ESTADO") + mascotImg(s.uri) + bigText(s.txt, 118, 18) + dot);
    }
    // --- página GEEK: telemetría (data = metrics.json) ---
    case "tel-cache": {
      const p = data.cache_hit_pct;
      const val = p == null ? "—" : `${Math.round(p)}%`;
      return svg(label("CACHÉ") + mascotImg(m.lightbulb) + bar(p, 100, CORAL) + bigText(val, 132, 20));
    }
    case "tel-costhr": {
      const hrs = (data.duration_ms || 0) / 3600000;
      const rate = hrs > 0 ? (data.cost_usd || 0) / hrs : 0;
      return svg(label("COSTE/H") + mascotImg(m.cost) + bigText(fmtMoney(rate) + "/h", 118, 20));
    }
    case "tel-reset5h":
      return svg(label("RESET 5h") + mascotImg(m.rl5h) + bigText(fmtCountdown(data.rl5h_reset, now), 116, 20) +
        bigText(data.rl5h_pct != null ? `${Math.round(data.rl5h_pct)}% usado` : "", 132, 11, MUTED));
    case "tel-reset7d":
      return svg(label("RESET 7d") + mascotImg(m.rl7d) + bigText(fmtCountdown(data.rl7d_reset, now), 116, 20) +
        bigText(data.rl7d_pct != null ? `${Math.round(data.rl7d_pct)}% usado` : "", 132, 11, MUTED));

    // --- página GEEK: launchers VSCode (data = projects.json) ---
    case "proj1": return projKey(m.magnifier, (data.projects || [])[0]);
    case "proj2": return projKey(m.magnifier, (data.projects || [])[1]);
    case "proj3": return projKey(m.magnifier, (data.projects || [])[2]);
    case "proj4": return projKey(m.magnifier, (data.projects || [])[3]);

    // --- página "Consumo total" (data = objeto usage.json) ---
    case "usage-today":
      return usageKey("HOY", m.rl5h, data.today);
    case "usage-month":
      return usageKey("ESTE MES", m.rl7d, data.month);
    case "usage-30d":
      return usageKey("30 DÍAS", m.lines, data.d30);
    case "usage-total":
      return usageKey("HISTÓRICO", m.brand, data.total);
    case "usage-model1":
      return modelKey(m.cost, (data.models || [])[0]);
    case "usage-model2":
      return modelKey(m.cost, (data.models || [])[1]);
    case "usage-model3":
      return modelKey(m.cost, (data.models || [])[2]);
    case "usage-updated": {
      let t = "—";
      if (data.updated_at) {
        const mins = Math.floor(Math.max(0, now - data.updated_at) / 60);
        t = mins < 1 ? "recién" : mins < 60 ? `hace ${mins}m` : `hace ${Math.floor(mins / 60)}h`;
      }
      return svg(label("ACTUALIZADO") + mascotImg(m.session) + bigText(t, 116, 18) +
        bigText("estim. API", 132, 11, MUTED));
    }
    default:
      return svg(label(short));
  }
}

function usageKey(lbl, uri, d) {
  d = d || { cost: 0, tokens: 0 };
  return svg(label(lbl) + mascotImg(uri) + bigText(fmtMoney(d.cost), 116, 20) +
    bigText(fmtTok(d.tokens) + " tok", 132, 11, MUTED));
}
function modelKey(uri, entry) {
  if (!entry) return svg(label("—") + mascotImg(uri));
  return svg(label(shortModel(entry.model)) + mascotImg(uri) +
    bigText(fmtMoney(entry.cost), 116, 18) + bigText(fmtTok(entry.tokens) + " tok", 132, 11, MUTED));
}
function projKey(uri, entry) {
  if (!entry || !entry.name) return svg(label("VS CODE") + mascotImg(uri, 60, 60) + bigText("—", 116, 18, MUTED));
  const lines = wrapName(entry.name, 12, 2);
  const y0 = lines.length > 1 ? 96 : 108;
  let names = "";
  lines.forEach((ln, i) => { names += bigText(ln, y0 + i * 20, 15, CREAM); });
  return svg(label("VS CODE") + mascotImg(uri, 50, 56) + names);
}

// ---- Pantalla táctil del Stream Deck + (segmentos 200×100, apaisados) ----
function encImg(uri, cx, cy, box) {
  if (!uri) return "";
  return `<image href="${uri}" xlink:href="${uri}" x="${cx - box / 2}" y="${cy - box / 2}" width="${box}" height="${box}" preserveAspectRatio="xMidYMid meet"/>`;
}
function encText(x, y, s, size, fill, anchor = "start") {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Arial,Helvetica,sans-serif" font-weight="bold" font-size="${size}" fill="${fill}">${esc(s)}</text>`;
}
function encBar(x, y, w, pct) {
  const h = 10;
  const p = Math.max(0, Math.min(100, pct == null ? 0 : pct));
  const fw = Math.round((w * p) / 100);
  let o = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${TRACK}"/>`;
  if (fw >= h) o += `<rect x="${x}" y="${y}" width="${fw}" height="${h}" rx="5" fill="${colorFor(pct)}"/>`;
  return o;
}
function encSvg(inner) {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" viewBox="0 0 200 100"><rect x="0" y="0" width="200" height="100" rx="12" fill="${BG}"/>${inner}</svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(s).toString("base64");
}

// short: enc-context | enc-cost | enc-today | enc-month
function buildEncoder(short, metrics, usage, mascots, now) {
  const m = mascots;
  metrics = metrics || {};
  usage = usage || {};
  const mx = 50, mcy = 50, mbox = 84, tx = 98;
  switch (short) {
    case "enc-context": {
      const pct = metrics.context_pct;
      const val = pct == null ? "—" : `${Math.round(pct)}%`;
      return encSvg(encImg(contextMascot(m, pct), mx, mcy, mbox) +
        encText(tx, 30, "CONTEXTO", 15, MUTED) +
        encText(tx, 62, val, 26, CREAM) +
        encBar(tx, 74, 90, pct));
    }
    case "enc-cost":
      return encSvg(encImg(m.cost, mx, mcy, mbox) +
        encText(tx, 36, "SESIÓN", 15, MUTED) +
        encText(tx, 72, fmtCost(metrics.cost_usd), 28, CREAM));
    case "enc-today":
      return encSvg(encImg(m.rl5h, mx, mcy, mbox) +
        encText(tx, 30, "HOY", 15, MUTED) +
        encText(tx, 62, fmtMoney((usage.today || {}).cost), 26, CREAM) +
        encText(tx, 84, fmtTok((usage.today || {}).tokens) + " tok", 12, MUTED));
    case "enc-month":
      return encSvg(encImg(m.rl7d, mx, mcy, mbox) +
        encText(tx, 30, "ESTE MES", 15, MUTED) +
        encText(tx, 62, fmtMoney((usage.month || {}).cost), 26, CREAM) +
        encText(tx, 84, fmtTok((usage.month || {}).tokens) + " tok", 12, MUTED));
    default:
      return encSvg(encText(100, 55, short, 14, CREAM, "middle"));
  }
}

module.exports = { buildImage, buildEncoder };
