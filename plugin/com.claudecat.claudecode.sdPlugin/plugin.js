"use strict";
/*
 * Claude Code Dashboard — plugin de Stream Deck (proceso Node).
 * Lanzado por el launcher `claude-metrics`. Se conecta por WebSocket a la app
 * de Stream Deck, hace polling de ~/.claude/streamdeck/metrics.json y pinta
 * cada tecla visible con setImage.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

let WebSocket;
try { WebSocket = globalThis.WebSocket || require("ws"); }
catch (e) { WebSocket = require("ws"); }

const { buildImage, buildEncoder } = require("./render.js");

// rutas reales de los agregadores (resuelve el symlink del plugin)
let USAGE_WRITER = null, PROJECTS_WRITER = null;
try {
  const real = fs.realpathSync(__dirname); // .../claude-streamdeck/plugin/<uuid>.sdPlugin
  const sl = path.join(real, "..", "..", "statusline");
  USAGE_WRITER = fs.existsSync(path.join(sl, "usage-writer.py")) ? path.join(sl, "usage-writer.py") : null;
  PROJECTS_WRITER = fs.existsSync(path.join(sl, "projects-writer.py")) ? path.join(sl, "projects-writer.py") : null;
} catch (e) {}

const HOME = os.homedir();
const STATE_DIR = path.join(HOME, ".claude", "streamdeck");
const METRICS_FILE = path.join(STATE_DIR, "metrics.json");
const USAGE_FILE = path.join(STATE_DIR, "usage.json");
const PROJECTS_FILE = path.join(STATE_DIR, "projects.json");
const LOG_FILE = path.join(STATE_DIR, "plugin.log");
const POLL_MS = 1000;

// --- logging ----------------------------------------------------------------
try { fs.mkdirSync(STATE_DIR, { recursive: true }); } catch (e) {}
function log(...a) {
  const line = `[${new Date().toISOString()}] ${a.join(" ")}\n`;
  try {
    // recorta el log si crece demasiado
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 200000) {
      fs.writeFileSync(LOG_FILE, "");
    }
    fs.appendFileSync(LOG_FILE, line);
  } catch (e) {}
}
process.on("uncaughtException", (e) => log("UNCAUGHT", e && e.stack || e));
process.on("unhandledRejection", (e) => log("UNHANDLED", e && e.stack || e));

// --- args de Stream Deck ----------------------------------------------------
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
log("=== launch === node", process.version, "port", args.port, "uuid", args.uuid, "evt", args.registerEvent);

// --- mascotas ---------------------------------------------------------------
let mascots = {};
try {
  mascots = JSON.parse(fs.readFileSync(path.join(__dirname, "mascots.json"), "utf8"));
  log("mascots cargadas:", Object.keys(mascots).length);
} catch (e) { log("ERROR cargando mascots.json:", e.message); }

// --- métricas ---------------------------------------------------------------
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { return null; }
}
function readMetrics() { return readJson(METRICS_FILE); }
function readUsage() { return readJson(USAGE_FILE); }
function readProjects() { return readJson(PROJECTS_FILE); }

// refresca la lista de proyectos VSCode (spawn del writer)
function refreshProjects() {
  if (!PROJECTS_WRITER) return;
  try {
    const p = spawn("/usr/bin/python3", [PROJECTS_WRITER], { detached: true, stdio: "ignore" });
    p.on("error", (e) => log("projects err", e.message));
    p.unref();
  } catch (e) { log("projects spawn err", e.message); }
}

// abre un proyecto en VSCode (por índice de la tecla proj1..proj4)
function openProject(short) {
  const idx = parseInt(short.replace("proj", ""), 10) - 1;
  const data = readProjects();
  const proj = data && data.projects && data.projects[idx];
  if (!proj || !proj.path) { log("openProject: sin proyecto", short); return; }
  log("abrir VSCode:", proj.name);
  try {
    const p = spawn("/usr/bin/open", ["-a", "Visual Studio Code", proj.path], { detached: true, stdio: "ignore" });
    p.on("error", (e) => log("open err", e.message));
    p.unref();
  } catch (e) { log("open spawn err", e.message); }
}

// --- estado de las teclas visibles ------------------------------------------
// context (id de instancia SD) -> { short, lastImage }
const visible = new Map();
function shortOf(actionUuid) {
  return actionUuid ? actionUuid.split(".").pop() : null;
}

// --- WebSocket con Stream Deck ----------------------------------------------
if (!args.port) { log("FATAL: sin -port, ¿lanzado fuera de Stream Deck?"); process.exit(1); }

const ws = new WebSocket("ws://127.0.0.1:" + args.port);
const usingWsLib = typeof ws.on === "function";

function send(obj) {
  try { ws.send(JSON.stringify(obj)); } catch (e) { log("send err", e.message); }
}
function setImage(context, image) {
  send({ event: "setImage", context, payload: { image, target: 0 } });
}
function setFeedbackLayout(context, layout) {
  send({ event: "setFeedbackLayout", context, payload: { layout } });
}
function setFeedback(context, payload) {
  send({ event: "setFeedback", context, payload });
}

// recalcular consumo bajo demanda (al pulsar un dial), con anti-rebote
let lastRefresh = 0;
function refreshUsage() {
  const now = Date.now();
  if (!USAGE_WRITER || now - lastRefresh < 8000) return;
  lastRefresh = now;
  log("refresh consumo (dial)");
  try {
    const p = spawn("/usr/bin/python3", [USAGE_WRITER], { detached: true, stdio: "ignore" });
    p.on("error", (e) => log("refresh err", e.message));
    p.unref();
  } catch (e) { log("spawn err", e.message); }
}

function onOpen() {
  log("ws abierto -> register");
  send({ event: args.registerEvent, uuid: args.uuid });
  refreshProjects();                              // proyectos VSCode al arrancar
  setInterval(refreshProjects, 120000);           // y cada 2 min (se actualizan solos)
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
    log("willAppear", short, controller);
    if (controller === "Encoder") {
      setFeedbackLayout(msg.context, "layouts/segment.json");
    } else {
      send({ event: "setTitle", context: msg.context, payload: { title: "", target: 0 } });
    }
    paintOne(msg.context, readMetrics(), readUsage(), readProjects(), Date.now() / 1000, true);
  } else if (ev === "willDisappear") {
    visible.delete(msg.context);
    log("willDisappear", shortOf(msg.action));
  } else if (ev === "dialDown" || ev === "touchTap") {
    refreshUsage();
  } else if (ev === "keyDown") {
    const st = visible.get(msg.context);
    if (!st) return;
    if (st.short.indexOf("proj") === 0) openProject(st.short);
    else if (st.short.indexOf("usage_") === 0) refreshUsage();
  } else if (ev === "deviceDidConnect") {
    log("deviceDidConnect");
  }
}

// --- pintado ----------------------------------------------------------------
function dataFor(short, metrics, usage, projects) {
  if (short.indexOf("usage_") === 0) return usage;
  if (short.indexOf("proj") === 0) return projects;
  return metrics; // teclas de sesión y telemetría (tel_*)
}
function paintOne(context, metrics, usage, projects, now, force) {
  const st = visible.get(context);
  if (!st) return;
  // pantalla táctil (encoder): render apaisado + setFeedback
  if (st.controller === "Encoder") {
    let img;
    try { img = buildEncoder(st.short, metrics, usage, mascots, now); }
    catch (e) { log("enc render err", st.short, e.message); return; }
    if (force || img !== st.lastImage) {
      st.lastImage = img;
      setFeedback(context, { full: img });
    }
    return;
  }
  const data = dataFor(st.short, metrics, usage, projects);
  let image;
  try { image = buildImage(st.short, data, mascots, now); }
  catch (e) { log("render err", st.short, e.message); return; }
  if (force || image !== st.lastImage) {
    st.lastImage = image;
    setImage(context, image);
  }
}
function paint(force) {
  if (visible.size === 0) return;
  const metrics = readMetrics();
  const usage = readUsage();
  const projects = readProjects();
  const now = Date.now() / 1000;
  for (const context of visible.keys()) paintOne(context, metrics, usage, projects, now, force);
}

// enlaza eventos según API (ws lib usa EventEmitter; WebSocket global usa on*)
if (usingWsLib) {
  ws.on("open", onOpen);
  ws.on("message", onMessage);
  ws.on("error", (e) => log("ws error", e && e.message));
  ws.on("close", (c) => { log("ws close", c); process.exit(0); });
} else {
  ws.onopen = onOpen;
  ws.onmessage = (ev) => onMessage(ev.data);
  ws.onerror = (e) => log("ws error", e && (e.message || e.type));
  ws.onclose = () => { log("ws close"); process.exit(0); };
}
