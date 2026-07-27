"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const PLUGIN = path.join(__dirname, "..", "plugin", "com.claudecat.claudecode.sdPlugin");
const { buildImage } = require(path.join(PLUGIN, "render.js"));
const mascots = JSON.parse(fs.readFileSync(path.join(PLUGIN, "mascots.json"), "utf8"));
const usage = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".claude/streamdeck/usage.json"), "utf8"));
const OUT = process.argv[2] || "/tmp/render-usage.html";
const now = Math.floor(Date.now ? 0 : 0) || (usage.updated_at + 120); // ~2 min después

const keys = ["usage_today", "usage_month", "usage_30d", "usage_total",
              "usage_model1", "usage_model2", "usage_model3", "usage_updated"];
const imgs = keys.map(k => `<img src="${buildImage(k, usage, mascots, now)}">`);

const html = `<!doctype html><meta charset="utf8">
<style>body{margin:0;background:#141413;padding:20px;font:13px Arial;color:#F0EEE6}
.row{display:flex;gap:14px;margin:6px 0}img{width:144px;height:144px}
h4{margin:10px 0 4px;color:#8C8A84;font-weight:normal}</style>
<h4>Página 2 · Consumo total (datos reales de tus 927 sesiones)</h4>
<div class="row">${imgs.slice(0,4).join("")}</div>
<div class="row">${imgs.slice(4).join("")}</div>`;
fs.writeFileSync(OUT, html);
console.log("HTML ->", OUT);
