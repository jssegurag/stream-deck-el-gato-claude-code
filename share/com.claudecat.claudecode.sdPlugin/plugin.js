"use strict";
/*
 * Claude Code Dashboard — plugin de Stream Deck (portable, macOS + Windows).
 * Corre con el runtime Node de Stream Deck (campo "Nodejs" del manifest).
 * - Lee ~/.claude/streamdeck/{metrics,usage,projects}.json y pinta teclas + táctil.
 * - Se auto-configura el statusLine de Claude Code (apunta a scripts/writer.py).
 * - Agrega el consumo y refresca proyectos VSCode por su cuenta (sin launchd).
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

let WebSocket;
try { WebSocket = globalThis.WebSocket || require("ws"); }
catch (e) { WebSocket = require("ws"); }

const { buildImage, buildEncoder } = require("./render.js");

const IS_WIN = process.platform === "win32";
const IS_MAC = process.platform === "darwin";

// python del sistema (para los scripts .py bundleados)
function pyCmd() {
  if (IS_WIN) return "python";
  try { if (fs.existsSync("/usr/bin/python3")) return "/usr/bin/python3"; } catch (e) {}
  return "python3";
}
const PY = pyCmd();

const SCRIPTS = path.join(__dirname, "scripts");
const WRITER = path.join(SCRIPTS, "writer.py");
const USAGE_WRITER = path.join(SCRIPTS, "usage-writer.py");
const PROJECTS_WRITER = path.join(SCRIPTS, "projects-writer.py");

const HOME = os.homedir();
const STATE_DIR = path.join(HOME, ".claude", "streamdeck");
const METRICS_FILE = path.join(STATE_DIR, "metrics.json");
const USAGE_FILE = path.join(STATE_DIR, "usage.json");
const PROJECTS_FILE = path.join(STATE_DIR, "projects.json");
const SETTINGS_FILE = path.join(HOME, ".claude", "settings.json");
const LOG_FILE = path.join(STATE_DIR, "plugin.log");
const POLL_MS = 1000;

try { fs.mkdirSync(STATE_DIR, { recursive: true }); } catch (e) {}
function log(...a) {
  const line = `[${new Date().toISOString()}] ${a.join(" ")}\n`;
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 200000) fs.writeFileSync(LOG_FILE, "");
    fs.appendFileSync(LOG_FILE, line);
  } catch (e) {}
}
process.on("uncaughtException", (e) => log("UNCAUGHT", (e && e.stack) || e));
process.on("unhandledRejection", (e) => log("UNHANDLED", (e && e.stack) || e));

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-port") o.port = argv[++i];
    else if (a === "-pluginUUID") o.uuid = argv[++i];
    else if (a === "-registerEvent") o.registerEvent = argv[++i];
    else if (a === "-info") o.info = argv[++i];
  }
  return o;
}
const args = parseArgs(process.argv.slice(2));
log("=== launch === node", process.version, "os", process.platform, "port", args.port);

let mascots = {};
try {
  mascots = JSON.parse(fs.readFileSync(path.join(__dirname, "mascots.json"), "utf8"));
  log("mascots:", Object.keys(mascots).length);
} catch (e) { log("ERROR mascots.json:", e.message); }

// --- auto-configurar el statusLine de Claude Code -------------------------
function ensureStatusLine() {
  try {
    let s = {};
    if (fs.existsSync(SETTINGS_FILE)) {
      try { s = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8")); }
      catch (e) { log("settings.json ilegible; no lo toco"); return; }
    }
    const cmd = `${PY} "${WRITER}"`;
    const cur = s.statusLine;
    if (cur && cur.command && cur.command.indexOf("claudecat.claudecode") === -1) {
      log("hay un statusLine ajeno; respeto y no lo piso");
      return;
    }
    if (!cur || cur.command !== cmd) {
      try { fs.copyFileSync(SETTINGS_FILE, SETTINGS_FILE + ".bak-claudecode"); } catch (e) {}
      s.statusLine = { type: "command", command: cmd, refreshInterval: 3, padding: 0 };
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2));
      log("statusLine auto-configurado");
    }
  } catch (e) { log("ensureStatusLine err", e.message); }
}

// --- lectura de datos -----------------------------------------------------
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } }
function readMetrics() { return readJson(METRICS_FILE); }
function readUsage() { return readJson(USAGE_FILE); }
function readProjects() { return readJson(PROJECTS_FILE); }

// --- agregadores en segundo plano ----------------------------------------
let lastRefresh = 0;
function runPy(script) {
  try {
    const p = spawn(PY, [script], { detached: true, stdio: "ignore" });
    p.on("error", (e) => log("py err", path.basename(script), e.message));
    p.unref();
  } catch (e) { log("py spawn err", e.message); }
}
function refreshUsage() {
  const now = Date.now();
  if (now - lastRefresh < 8000) return;
  lastRefresh = now;
  runPy(USAGE_WRITER);
}
function refreshProjects() { runPy(PROJECTS_WRITER); }

// --- abrir proyecto en VSCode (cross-platform) ---------------------------
function openProject(short) {
  const idx = parseInt(short.replace("proj", ""), 10) - 1;
  const data = readProjects();
  const proj = data && data.projects && data.projects[idx];
  if (!proj || !proj.path) { log("openProject sin ruta", short); return; }
  log("abrir VSCode:", proj.name);
  let cmd, cargs;
  if (IS_MAC) { cmd = "open"; cargs = ["-a", "Visual Studio Code", proj.path]; }
  else if (IS_WIN) { cmd = "cmd"; cargs = ["/c", "code", proj.path]; }
  else { cmd = "xdg-open"; cargs = [proj.path]; }
  try {
    const p = spawn(cmd, cargs, { detached: true, stdio: "ignore" });
    p.on("error", (e) => log("open err", e.message));
    p.unref();
  } catch (e) { log("open spawn err", e.message); }
}

// --- estado de teclas visibles -------------------------------------------
const visible = new Map();
function shortOf(a) { return a ? a.split(".").pop() : null; }

// --- WebSocket con Stream Deck -------------------------------------------
if (!args.port) { log("FATAL: sin -port"); process.exit(1); }
const ws = new WebSocket("ws://127.0.0.1:" + args.port);
const usingWsLib = typeof ws.on === "function";
function send(o) { try { ws.send(JSON.stringify(o)); } catch (e) { log("send err", e.message); } }
function setImage(context, image) { send({ event: "setImage", context, payload: { image, target: 0 } }); }
function setFeedbackLayout(context, layout) { send({ event: "setFeedbackLayout", context, payload: { layout } }); }
function setFeedback(context, payload) { send({ event: "setFeedback", context, payload }); }

function onOpen() {
  log("ws abierto -> register");
  send({ event: args.registerEvent, uuid: args.uuid });
  ensureStatusLine();
  refreshUsage();
  refreshProjects();
  setInterval(() => runPy(USAGE_WRITER), 300000);   // consumo cada 5 min
  setInterval(refreshProjects, 120000);              // proyectos cada 2 min
  paint(true);
  setInterval(() => paint(false), POLL_MS);
}

function onMessage(raw) {
  let msg;
  try { msg = JSON.parse(raw.toString()); } catch (e) { return; }
  const ev = msg.event;
  if (ev === "willAppear") {
    const short = shortOf(msg.action);
    const controller = (msg.payload && msg.payload.controller) || "Keypad";
    visible.set(msg.context, { short, controller, lastImage: null });
    if (controller === "Encoder") setFeedbackLayout(msg.context, "layouts/segment.json");
    else send({ event: "setTitle", context: msg.context, payload: { title: "", target: 0 } });
    paintOne(msg.context, readMetrics(), readUsage(), readProjects(), Date.now() / 1000, true);
  } else if (ev === "willDisappear") {
    visible.delete(msg.context);
  } else if (ev === "dialDown" || ev === "touchTap") {
    refreshUsage();
  } else if (ev === "keyDown") {
    const st = visible.get(msg.context);
    if (!st) return;
    if (st.short.indexOf("proj") === 0) openProject(st.short);
    else if (st.short.indexOf("usage-") === 0) refreshUsage();
  }
}

// --- pintado --------------------------------------------------------------
function dataFor(short, metrics, usage, projects) {
  if (short.indexOf("usage-") === 0) return usage;
  if (short.indexOf("proj") === 0) return projects;
  return metrics;
}
function paintOne(context, metrics, usage, projects, now, force) {
  const st = visible.get(context);
  if (!st) return;
  if (st.controller === "Encoder") {
    let img;
    try { img = buildEncoder(st.short, metrics, usage, mascots, now); }
    catch (e) { log("enc render err", st.short, e.message); return; }
    if (force || img !== st.lastImage) { st.lastImage = img; setFeedback(context, { full: img }); }
    return;
  }
  let image;
  try { image = buildImage(st.short, dataFor(st.short, metrics, usage, projects), mascots, now); }
  catch (e) { log("render err", st.short, e.message); return; }
  if (force || image !== st.lastImage) { st.lastImage = image; setImage(context, image); }
}
function paint(force) {
  if (visible.size === 0) return;
  const metrics = readMetrics(), usage = readUsage(), projects = readProjects();
  const now = Date.now() / 1000;
  for (const context of visible.keys()) paintOne(context, metrics, usage, projects, now, force);
}

if (usingWsLib) {
  ws.on("open", onOpen);
  ws.on("message", onMessage);
  ws.on("error", (e) => log("ws error", e && e.message));
  ws.on("close", () => { log("ws close"); process.exit(0); });
} else {
  ws.onopen = onOpen;
  ws.onmessage = (ev) => onMessage(ev.data);
  ws.onerror = (e) => log("ws error", e && (e.message || e.type));
  ws.onclose = () => { log("ws close"); process.exit(0); };
}
