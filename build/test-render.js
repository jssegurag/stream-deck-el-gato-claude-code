"use strict";
// Renderiza las teclas con métricas simuladas y arma un HTML para rasterizar con Chrome.
const fs = require("fs");
const path = require("path");
const PLUGIN = path.join(__dirname, "..", "plugin", "com.claudecat.claudecode.sdPlugin");
const { buildImage } = require(path.join(PLUGIN, "render.js"));
const mascots = JSON.parse(fs.readFileSync(path.join(PLUGIN, "mascots.json"), "utf8"));
const OUT = process.argv[2] || "/tmp/render.html";

const now = 1000000;
const base = {
  updated_at: now, model: "Opus 4.8", context_pct: 28, cost_usd: 0.42,
  duration_ms: 750000, lines_added: 156, lines_removed: 23,
  rl5h_pct: 23, rl7d_pct: 41, effort: "xhigh",
};

const row1 = ["brand", "context", "cost", "session"].map(s => buildImage(s, base, mascots, now));
const row2 = ["rate5h", "rate7d", "lines", "status"].map(s => buildImage(s, base, mascots, now));

// variantes dinámicas de contexto
const ctx = [45, 78, 92, 97].map(p =>
  buildImage("context", { ...base, context_pct: p }, mascots, now));
// estado inactivo (archivo viejo)
const idle = buildImage("status", { ...base, updated_at: now - 999 }, mascots, now);

function imgs(arr) {
  return arr.map(d => `<img src="${d}">`).join("");
}
const html = `<!doctype html><meta charset="utf8">
<style>
  body{margin:0;background:#141413;padding:20px;font:13px Arial;color:#F0EEE6}
  .row{display:flex;gap:14px;margin:6px 0}
  img{width:144px;height:144px;image-rendering:auto}
  h4{margin:14px 0 4px;color:#8C8A84;font-weight:normal}
</style>
<h4>Las 8 teclas (metricas simuladas)</h4>
<div class="row">${imgs(row1)}</div>
<div class="row">${imgs(row2)}</div>
<h4>Tecla CONTEXTO segun % — 45 / 78 / 92 / 97 &nbsp;+&nbsp; ESTADO inactivo</h4>
<div class="row">${imgs(ctx)}${idle ? `<img src="${idle}">` : ""}</div>`;
fs.writeFileSync(OUT, html);
console.log("HTML ->", OUT);
