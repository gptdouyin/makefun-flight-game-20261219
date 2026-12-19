// Aurora Runway — Dawn Patrol.
// Take off from the valley strip at sunrise, thread eight glowing rings
// around the lake and the amber fields, then bring the little monoplane
// home and land her on the centreline. Keyboard, mouse or touch.

import { PHASE, newFlight, startRun, step, grade, knots } from "./flight.js";
import { render } from "./render.js";
import { ensureAudio, engineSound, ringChime, touchdownThud, fanfare, toggleMute } from "./sound.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const panel = document.getElementById("panel");
const status = document.getElementById("status");
const $ = (id) => document.getElementById(id);

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

const flight = newFlight();
let cockpit = false;
let paused = false;
let lastRingCount = 0;
let settled = false;

const keys = new Set();
const mouse = { x: 0.5, y: 0.5, active: false };
const touch = { id: null, x: 0, y: 0, dx: 0, dy: 0 };

const KEYS_HTML =
  "<b>SHIFT / CTRL</b> throttle · <b>↑ ↓</b> climb / descend · <b>← →</b> or <b>A D</b> bank<br>" +
  "<b>Mouse</b> steer · <b>Wheel</b> throttle · <b>SPACE</b> airbrake · <b>C</b> cockpit · <b>P</b> pause · <b>M</b> mute";

function showPanel({ title, text, stats = [], buttons = [], keys: showKeys = true }) {
  $("panel-title").textContent = title;
  $("panel-text").innerHTML = text;
  $("panel-stats").innerHTML = stats
    .map(([value, label]) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`)
    .join("");
  const row = $("panel-buttons");
  row.innerHTML = "";
  for (const [label, action, ghost] of buttons) {
    const btn = document.createElement("button");
    btn.textContent = label;
    if (ghost) btn.className = "ghost";
    btn.addEventListener("click", () => { ensureAudio(); action(); });
    row.appendChild(btn);
  }
  $("panel-keys").innerHTML = showKeys ? KEYS_HTML : "";
  panel.classList.remove("hidden");
}
function hidePanel() { panel.classList.add("hidden"); }

function titleScreen() {
  flight.phase = PHASE.TITLE;
  // Park the camera scene mid-valley for a living backdrop.
  Object.assign(flight, {
    x: -420, y: -1050, z: 300, heading: 0.32, pitch: 0.02, bank: -0.14,
    speed: 52, throttle: 0.62, airborne: true,
  });
  showPanel({
    title: "Aurora Runway",
    text: "Dawn patrol over Aurora Valley. Take off north, thread the " +
      "<b>eight glowing rings</b> around the lake and the amber fields, " +
      "then land back on the strip. Centre hits and a smooth touchdown score big.",
    stats: flight.best > 0 ? [[flight.best.toLocaleString(), "Best score"]] : [],
    buttons: [["✈  Start the patrol", begin]],
  });
  status.textContent = "Aurora Runway. Press Enter or the start button to fly.";
}

function begin() {
  ensureAudio();
  hidePanel();
  paused = false;
  settled = false;
  lastRingCount = 0;
  startRun(flight);
  status.textContent = "On the runway. Hold Shift for throttle, pull up at 55 knots.";
}

function settle() {
  if (settled) return;
  settled = true;
  const f = flight;
  if (f.phase === PHASE.CRASH) {
    touchdownThud(true);
    engineSound(0, 0, false);
    showPanel({
      title: "Down in the valley",
      text: `${f.crashReason}<br>The club mechanic shakes her head, then hands you the keys again.`,
      stats: [
        [`${f.ringIndex}/8`, "Rings"],
        [f.score.toLocaleString(), "Score"],
        [`${Math.floor(f.time / 60)}:${String(Math.floor(f.time % 60)).padStart(2, "0")}`, "Time"],
      ],
      buttons: [["↻  Fly again", begin], ["Title", titleScreen, true]],
    });
    status.textContent = `Crashed. ${f.crashReason}`;
    return;
  }
  // Landed.
  touchdownThud(false);
  fanfare();
  engineSound(0, 0, false);
  const td = f.touchdown || {};
  const verdict = td.field
    ? "A gentle field landing — the farmer waves, the club sends a tractor."
    : td.sink < 1.6 ? "A greaser. The clubhouse applauds over coffee."
    : td.sink < 3.5 ? "Firm but fair. She rolls out straight and true."
    : "She thumps down and stays down. Any landing you walk away from…";
  showPanel({
    title: td.field ? "Down safe" : "Home for breakfast",
    text: verdict,
    stats: [
      [f.score.toLocaleString(), "Score"],
      [grade(f), "Grade"],
      [`${f.ringIndex}/8`, "Rings"],
      [`${Math.floor(f.time / 60)}:${String(Math.floor(f.time % 60)).padStart(2, "0")}`, "Time"],
    ],
    buttons: [["↻  Fly the patrol again", begin], ["Title", titleScreen, true]],
  });
  status.textContent = `Landed. Score ${f.score}, grade ${grade(f)}.`;
}

function readInput() {
  let pitch = 0, roll = 0;
  if (keys.has("ArrowUp") || keys.has("KeyW")) pitch += 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) pitch -= 1;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) roll -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) roll += 1;
  if (pitch === 0 && roll === 0 && mouse.active && flight.airborne) {
    roll = Math.max(-1, Math.min(1, (mouse.x - 0.5) * 2.6));
    pitch = Math.max(-1, Math.min(1, (0.5 - mouse.y) * 2.4));
    if (Math.abs(roll) < 0.06) roll = 0;
    if (Math.abs(pitch) < 0.06) pitch = 0;
  }
  if (touch.id !== null) {
    roll = Math.max(-1, Math.min(1, touch.dx / 90));
    pitch = Math.max(-1, Math.min(1, -touch.dy / 90));
  }
  return {
    pitch, roll,
    throttleUp: keys.has("ShiftLeft") || keys.has("ShiftRight") || keys.has("Equal"),
    throttleDown: keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("Minus"),
    brake: keys.has("Space"),
  };
}

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  ensureAudio();
  if (e.code === "Enter") {
    if (flight.phase === PHASE.TITLE || settled) { begin(); return; }
  }
  if (e.code === "KeyC") cockpit = !cockpit;
  if (e.code === "KeyM") status.textContent = toggleMute() ? "Sound off" : "Sound on";
  if (e.code === "KeyP" && !settled && flight.phase !== PHASE.TITLE) {
    paused = !paused;
    status.textContent = paused ? "Paused" : "Flying";
  }
  if (e.code === "KeyR" && flight.phase !== PHASE.TITLE) begin();
  keys.add(e.code);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("mousemove", (e) => {
  mouse.x = e.clientX / W;
  mouse.y = e.clientY / H;
  mouse.active = true;
});
window.addEventListener("wheel", (e) => {
  if (flight.phase === PHASE.TITLE || settled) return;
  flight.throttle = Math.max(0, Math.min(1, flight.throttle - Math.sign(e.deltaY) * 0.07));
}, { passive: true });
canvas.addEventListener("touchstart", (e) => {
  ensureAudio();
  const t = e.changedTouches[0];
  touch.id = t.identifier; touch.x = t.clientX; touch.y = t.clientY;
  touch.dx = 0; touch.dy = 0;
}, { passive: true });
canvas.addEventListener("touchmove", (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === touch.id) { touch.dx = t.clientX - touch.x; touch.dy = t.clientY - touch.y; }
  }
  // Two-finger touch adds throttle, the mobile pilot's shift key.
  if (e.touches.length >= 2) flight.throttle = Math.min(1, flight.throttle + 0.012);
}, { passive: true });
canvas.addEventListener("touchend", () => { touch.id = null; touch.dx = 0; touch.dy = 0; });

// ---- deterministic screenshot scenes (?shot=cover|play|landing|end) ----
const shot = new URLSearchParams(location.search).get("shot");
function stageShot(name) {
  hidePanel();
  const f = flight;
  if (name === "cover") {
    titleScreen();
    return;
  }
  startRun(f);
  f.time = 96;
  if (name === "play") {
    Object.assign(f, {
      phase: PHASE.FLY, x: 625, y: 2125, z: 246, heading: 0.79,
      pitch: 0.05, bank: 0.34, speed: 61, vspeed: 3.1, throttle: 0.78,
      airborne: true, ringIndex: 1, score: 920,
    });
    f.rings[0] = { done: true, quality: 0.92 };
    f.message = "Dead centre! +920 · Next: Lake Mirror";
    f.messageUntil = 1e9;
  } else if (name === "landing") {
    Object.assign(f, {
      phase: PHASE.LAND, x: 130, y: -1450, z: 165, heading: 0.06,
      pitch: -0.05, bank: -0.07, speed: 39, vspeed: -3.4, throttle: 0.24,
      airborne: true, ringIndex: 8, score: 6120,
    });
    f.rings = f.rings.map(() => ({ done: true, quality: 0.8 }));
    f.message = "All eight rings! Bring her home";
    f.messageUntil = 1e9;
  } else if (name === "end") {
    Object.assign(f, {
      phase: PHASE.DONE, x: 4, y: 60, z: 0, heading: 0, pitch: 0, bank: 0,
      speed: 0, throttle: 0, airborne: false, ringIndex: 8, score: 8940, time: 214,
    });
    f.rings = f.rings.map(() => ({ done: true, quality: 0.85 }));
    f.touchdown = { sink: 1.2, speed: 34, onStrip: true, aligned: true, points: 1620, timeBonus: 1116 };
    settled = false;
    settle();
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = now / 1000;

  if (shot) {
    // Frozen, composed scenes for the dossier screenshots.
    render(ctx, flight, W, H, shot === "landing", t * 0.15 + 40);
    return;
  }

  if (!paused && flight.phase !== PHASE.TITLE) {
    // Sub-step so a slow frame cannot tunnel through a ring.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) step(flight, readInput(), dt / steps);
    if (flight.ringIndex > lastRingCount) {
      ringChime(flight.rings[flight.ringIndex - 1]?.quality ?? 0.5);
      lastRingCount = flight.ringIndex;
    }
    if ((flight.phase === PHASE.DONE || flight.phase === PHASE.CRASH) && !settled) settle();
    engineSound(flight.throttle, flight.speed, !settled);
    if (flight.phase === PHASE.ROLL && knots(flight) > 40) {
      status.textContent = `${Math.round(knots(flight))} knots — rotate soon.`;
    }
  }
  if (paused) {
    render(ctx, flight, W, H, cockpit, t);
    ctx.fillStyle = "rgba(6,10,28,0.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.font = "800 44px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Paused — P to resume", W / 2, H / 2);
    return;
  }
  render(ctx, flight, W, H, cockpit, t);
}

if (shot) stageShot(shot);
else titleScreen();
requestAnimationFrame(frame);
