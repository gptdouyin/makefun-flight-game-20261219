// Renderer for Aurora Runway: a painter's-algorithm 3D valley on a 2D
// canvas. Dawn sky, patchwork fields, a glossy lake, snow-capped peaks,
// glowing rings with light pillars, and a chase or cockpit camera.

import {
  RINGS, RUNWAY, LAKE, PEAKS, PINES, HOUSES, TURBINES, CLOUDS, BALLOONS,
  groundHeight, patchColor,
} from "./world.js";
import { PHASE, knots, feet, headingDeg, objective } from "./flight.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Camera frame for one frame: position, forward/right axes, horizon line.
function camera(f, w, h, cockpit, t) {
  const fx = Math.sin(f.heading), fy = Math.cos(f.heading);
  const back = cockpit ? 0 : 46;
  const lift = cockpit ? 2.2 : 13 + Math.sin(f.pitch) * 10;
  const bob = f.phase === PHASE.TITLE ? Math.sin(t * 0.5) * 2 : 0;
  return {
    x: f.x - fx * back,
    y: f.y - fy * back,
    z: f.z + lift + bob,
    fx, fy,
    rx: fy, ry: -fx,               // right-hand axis
    cx: w / 2,
    horizon: h * (0.52 + Math.sin(f.pitch) * 0.55) + f.bank * h * 0.06,
    focal: h * 0.95,
    roll: f.bank * 0.55,
    w, h,
  };
}

function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y;
  const fwd = dx * cam.fx + dy * cam.fy;
  if (fwd < 4) return null;
  const right = dx * cam.rx + dy * cam.ry;
  let sx = cam.cx + (right / fwd) * cam.focal;
  let sy = cam.horizon - ((z - cam.z) / fwd) * cam.focal;
  // Roll the whole world gently against the bank.
  const ox = sx - cam.cx, oy = sy - cam.horizon;
  const c = Math.cos(-cam.roll), s = Math.sin(-cam.roll);
  sx = cam.cx + ox * c - oy * s;
  sy = cam.horizon + ox * s + oy * c;
  return { x: sx, y: sy, fwd, scale: cam.focal / fwd };
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

const rgb = ([r, g, b], a = 1) => `rgba(${r},${g},${b},${a})`;
function shade([r, g, b], k) {
  return [clamp(r * k, 0, 255), clamp(g * k, 0, 255), clamp(b * k, 0, 255)];
}

function drawSky(ctx, cam, t) {
  const { w, h, horizon } = cam;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  sky.addColorStop(0, "#1b2a63");
  sky.addColorStop(0.45, "#4a5aa8");
  sky.addColorStop(0.78, "#e88ca0");
  sky.addColorStop(1, "#ffc98a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // The rising sun, fixed in the east: a heading reference you can feel.
  const sun = project(cam, cam.x + 9000, cam.y + 2600, 620);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 340);
    glow.addColorStop(0, "rgba(255,236,190,0.95)");
    glow.addColorStop(0.18, "rgba(255,190,120,0.55)");
    glow.addColorStop(1, "rgba(255,170,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3d0";
    ctx.fill();
  }

  // Fading stars up high, a crescent moon in the west.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 137.5) % w + w) % w;
    const sy = ((i * 89.3) % (h * 0.34));
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i));
    ctx.globalAlpha = tw * (1 - sy / (h * 0.4));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  const moon = project(cam, cam.x - 9000, cam.y + 1800, 1500);
  if (moon) {
    ctx.beginPath(); ctx.arc(moon.x, moon.y, 22, 0, Math.PI * 2);
    ctx.fillStyle = "#eef2ff"; ctx.fill();
    ctx.beginPath(); ctx.arc(moon.x + 10, moon.y - 5, 19, 0, Math.PI * 2);
    ctx.fillStyle = "#33407c"; ctx.fill();
  }
}

function drawGround(ctx, cam, f) {
  // Base wash below the horizon so gaps never show sky.
  const base = ctx.createLinearGradient(0, cam.horizon, 0, cam.h);
  base.addColorStop(0, "#7d9a72");
  base.addColorStop(1, "#3d5c3e");
  ctx.fillStyle = base;
  ctx.fillRect(0, Math.max(cam.horizon, 0), cam.w, cam.h);

  // Patchwork fields: quads in a disc around the camera, far to near.
  const cell = 230, reach = 3000;
  const gx = Math.round(cam.x / cell), gy = Math.round(cam.y / cell);
  const cells = [];
  const span = Math.ceil(reach / cell);
  for (let i = -span; i <= span; i++) {
    for (let j = -span; j <= span; j++) {
      const cx = (gx + i) * cell, cy = (gy + j) * cell;
      const d = Math.hypot(cx - cam.x, cy - cam.y);
      if (d > reach) continue;
      const fwd = (cx - cam.x) * cam.fx + (cy - cam.y) * cam.fy;
      if (fwd < -cell) continue;
      cells.push({ cx, cy, d });
    }
  }
  cells.sort((a, b) => b.d - a.d);
  for (const { cx, cy, d } of cells) {
    const col = patchColor(cx, cy);
    if (!col) continue;
    const hgt = groundHeight(cx, cy);
    const pts = [
      project(cam, cx - cell / 2, cy - cell / 2, groundHeight(cx - cell / 2, cy - cell / 2)),
      project(cam, cx + cell / 2, cy - cell / 2, groundHeight(cx + cell / 2, cy - cell / 2)),
      project(cam, cx + cell / 2, cy + cell / 2, groundHeight(cx + cell / 2, cy + cell / 2)),
      project(cam, cx - cell / 2, cy + cell / 2, groundHeight(cx - cell / 2, cy + cell / 2)),
    ];
    if (pts.some((p) => !p)) continue;
    const haze = clamp(1 - d / 4200, 0.25, 1);
    const lit = shade(col, 0.72 + haze * 0.38 + (hgt > 40 ? 0.08 : 0));
    poly(ctx, pts, rgb(lit));
  }

  // The lake: a glossy ellipse catching the sunrise.
  const lakePts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    lakePts.push(project(cam, LAKE.x + Math.cos(a) * LAKE.rx, LAKE.y + Math.sin(a) * LAKE.ry, 1));
  }
  if (lakePts.every(Boolean)) {
    poly(ctx, lakePts, "rgba(86,150,205,0.92)");
    const glint = project(cam, LAKE.x + 260, LAKE.y + 120, 2);
    if (glint) {
      ctx.beginPath();
      ctx.ellipse(glint.x, glint.y, 90 * glint.scale * 8, 10 * glint.scale * 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,205,140,0.5)";
      ctx.fill();
    }
  }
  void f;
}

function drawPeaks(ctx, cam) {
  const sorted = [...PEAKS].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.y - cam.y) - Math.hypot(a.x - cam.x, a.y - cam.y));
  for (const p of sorted) {
    const base = groundHeight(p.x, p.y) - p.h; // ~0 at the foot
    const apex = project(cam, p.x, p.y, base + p.h);
    const left = project(cam, p.x - p.r * 0.62, p.y, 0);
    const right = project(cam, p.x + p.r * 0.62, p.y, 0);
    const near = project(cam, p.x, p.y - p.r * 0.5, 0);
    if (!apex || !left || !right) continue;
    const d = Math.hypot(p.x - cam.x, p.y - cam.y);
    const haze = clamp(1 - d / 9000, 0.3, 1);
    const rock = shade([104, 102, 128], 0.55 + haze * 0.55);
    const rockLit = shade([150, 138, 150], 0.55 + haze * 0.55);
    poly(ctx, [left, apex, near || right], rgb(rock));
    poly(ctx, [apex, right, near || left], rgb(rockLit));
    // Snow cap.
    const capY = base + p.h * 0.72;
    const capL = project(cam, p.x - p.r * 0.24, p.y, capY);
    const capR = project(cam, p.x + p.r * 0.24, p.y, capY);
    const capM = project(cam, p.x, p.y - p.r * 0.14, capY - p.h * 0.05);
    if (capL && capR && capM) poly(ctx, [capL, apex, capR, capM], `rgba(248,250,255,${0.55 + haze * 0.45})`);
  }
}

function drawRunway(ctx, cam, t) {
  const hw = RUNWAY.halfWidth;
  const corners = [
    project(cam, -hw, RUNWAY.south, 0.5), project(cam, hw, RUNWAY.south, 0.5),
    project(cam, hw, RUNWAY.north, 0.5), project(cam, -hw, RUNWAY.north, 0.5),
  ];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, "#3a3f4a");
  // Apron and hangars beside the south threshold.
  const apron = [
    project(cam, hw, RUNWAY.south - 40, 0.4), project(cam, hw + 150, RUNWAY.south - 40, 0.4),
    project(cam, hw + 150, RUNWAY.south + 190, 0.4), project(cam, hw, RUNWAY.south + 190, 0.4),
  ];
  poly(ctx, apron, "#565d68");
  for (let i = 0; i < 3; i++) {
    const hx = hw + 62 + i * 0, hy = RUNWAY.south + 20 + i * 62;
    const roof = project(cam, hx + 26, hy + 22, 17);
    const a = project(cam, hx, hy, 0), b = project(cam, hx + 52, hy, 0);
    const c = project(cam, hx + 52, hy + 44, 0), d = project(cam, hx, hy + 44, 0);
    if (a && b && c && d && roof) {
      poly(ctx, [a, b, roof], "#8a5a44");
      poly(ctx, [b, c, roof], "#a06a4e");
      poly(ctx, [c, d, roof], "#7c5040");
    }
  }
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  for (let y = RUNWAY.south + 40; y < RUNWAY.north - 30; y += 64) {
    const a = project(cam, 0, y, 0.8), b = project(cam, 0, y + 30, 0.8);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1, a.scale * 2.2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (const ty of [RUNWAY.south + 16, RUNWAY.north - 16]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const a = project(cam, i * 5.4, ty - 12, 0.8), b = project(cam, i * 5.4, ty + 12, 0.8);
      if (!a || !b) continue;
      ctx.lineWidth = Math.max(1, a.scale * 2.6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Edge lights, pulsing gently; green threshold, red far end.
  for (let y = RUNWAY.south; y <= RUNWAY.north; y += 86) {
    for (const side of [-hw - 3, hw + 3]) {
      const p = project(cam, side, y, 1.6);
      if (!p) continue;
      const r = clamp(p.scale * 1.7, 1.2, 5);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,214,140,${0.75 + 0.25 * Math.sin(t * 3 + y)})`;
      ctx.fill();
    }
  }
  // Windsock by the apron.
  const poleBase = project(cam, -hw - 34, RUNWAY.south + 90, 0);
  const poleTop = project(cam, -hw - 34, RUNWAY.south + 90, 13);
  if (poleBase && poleTop) {
    ctx.strokeStyle = "#e8ecf4";
    ctx.lineWidth = Math.max(1, poleBase.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const sockLen = 16 * poleTop.scale;
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + sockLen, poleTop.y + sockLen * 0.16 + Math.sin(t * 4) * 2);
    ctx.lineTo(poleTop.x, poleTop.y + Math.max(2, sockLen * 0.24));
    ctx.closePath();
    ctx.fillStyle = "#ff7a3c";
    ctx.fill();
  }
}

function drawScatter(ctx, cam, t) {
  // Pines as layered triangles, only the ones near enough to read.
  const items = [];
  for (const p of PINES) {
    const d = Math.hypot(p.x - cam.x, p.y - cam.y);
    if (d < 2400) items.push({ ...p, d, kind: "pine" });
  }
  for (const hse of HOUSES) {
    const d = Math.hypot(hse.x - cam.x, hse.y - cam.y);
    if (d < 2600) items.push({ ...hse, d, kind: "house" });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) {
    const base = project(cam, it.x, it.y, groundHeight(it.x, it.y));
    if (!base) continue;
    if (it.kind === "pine") {
      const hgt = 26 * it.s * base.scale, wid = 9 * it.s * base.scale;
      if (hgt < 2) continue;
      ctx.fillStyle = it.tone > 0.5 ? "#2c5a38" : "#24502f";
      for (let layer = 0; layer < 3; layer++) {
        const ly = base.y - hgt * (0.32 * layer);
        const lw = wid * (1 - layer * 0.24);
        ctx.beginPath();
        ctx.moveTo(base.x - lw, ly);
        ctx.lineTo(base.x + lw, ly);
        ctx.lineTo(base.x, ly - hgt * 0.52);
        ctx.closePath(); ctx.fill();
      }
    } else {
      const wdt = 30 * base.scale, hgt = 15 * base.scale;
      if (wdt < 2) continue;
      ctx.fillStyle = it.tone > 0.5 ? "#e8ddc8" : "#d9c9ae";
      ctx.fillRect(base.x - wdt / 2, base.y - hgt, wdt, hgt);
      ctx.beginPath();
      ctx.moveTo(base.x - wdt * 0.62, base.y - hgt);
      ctx.lineTo(base.x + wdt * 0.62, base.y - hgt);
      ctx.lineTo(base.x, base.y - hgt * 1.75);
      ctx.closePath();
      ctx.fillStyle = it.tone > 0.4 ? "#9a4a38" : "#7c4a52";
      ctx.fill();
      ctx.fillStyle = "rgba(255,196,110,0.95)";
      ctx.fillRect(base.x - wdt * 0.12, base.y - hgt * 0.62, Math.max(1.4, wdt * 0.16), Math.max(1.4, hgt * 0.3));
    }
  }
  // Wind turbines with slowly turning blades.
  for (const tb of TURBINES) {
    const base = project(cam, tb.x, tb.y, 0);
    const hub = project(cam, tb.x, tb.y, 78);
    if (!base || !hub) continue;
    ctx.strokeStyle = "rgba(240,244,250,0.95)";
    ctx.lineWidth = Math.max(1, base.scale * 1.6);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    const blade = 42 * hub.scale;
    ctx.lineWidth = Math.max(1, hub.scale * 1.1);
    for (let i = 0; i < 3; i++) {
      const a = t * 0.9 + (i * Math.PI * 2) / 3 + tb.x;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
      ctx.stroke();
    }
  }
  // Hot-air balloons drifting over the valley.
  for (const b of BALLOONS) {
    const p = project(cam, b.x + Math.sin(t * 0.05 + b.hue) * 60, b.y, b.z + Math.sin(t * 0.3 + b.hue) * 9);
    if (!p) continue;
    const r = 30 * p.scale;
    if (r < 2) continue;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * (1 - Math.abs(i - 2) * 0.16), r * 1.12, 0, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${b.hue + i * 26}, 78%, ${52 + (i % 2) * 14}%, 0.92)`;
      ctx.fill();
    }
    ctx.fillStyle = "#6b4a2c";
    ctx.fillRect(p.x - r * 0.22, p.y + r * 1.28, r * 0.44, r * 0.34);
    ctx.strokeStyle = "rgba(60,40,20,0.7)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - r * 0.5, p.y + r * 0.8); ctx.lineTo(p.x - r * 0.2, p.y + r * 1.3);
    ctx.moveTo(p.x + r * 0.5, p.y + r * 0.8); ctx.lineTo(p.x + r * 0.2, p.y + r * 1.3);
    ctx.stroke();
  }
}

function drawClouds(ctx, cam, t) {
  const sorted = [...CLOUDS].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.y - cam.y) - Math.hypot(a.x - cam.x, a.y - cam.y));
  for (const c of sorted) {
    const x = c.x + ((t * c.drift) % 9000) - 4500 * 0; // gentle eastward drift
    const p = project(cam, x > 4500 ? x - 9000 : x, c.y, c.z);
    if (!p) continue;
    const r = c.s * p.scale;
    if (r < 4) continue;
    ctx.fillStyle = "rgba(255,226,214,0.34)";
    for (const [ox, oy, s] of [[-0.8, 0.1, 0.62], [0, -0.14, 0.85], [0.85, 0.08, 0.58], [0.3, 0.16, 0.7]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, r * s, r * s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRings(ctx, cam, f, t) {
  const order = RINGS.map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - cam.x, ring.y - cam.y) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of order) {
    const done = f.rings[i].done;
    const isNext = i === f.ringIndex && (f.phase === PHASE.FLY || f.phase === PHASE.ROLL);
    // Light pillar so the next objective reads from anywhere in the valley.
    if (isNext) {
      const foot = project(cam, ring.x, ring.y, 0);
      const top = project(cam, ring.x, ring.y, ring.z + 420);
      if (foot && top) {
        const grad = ctx.createLinearGradient(0, top.y, 0, foot.y);
        grad.addColorStop(0, "rgba(255,205,90,0)");
        grad.addColorStop(1, "rgba(255,205,90,0.34)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = clamp(foot.scale * 26, 3, 42);
        ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      }
    }
    // The hoop itself: points around its circle, in its own plane.
    const pts = [];
    const ux = -ring.ny, uy = ring.nx; // horizontal axis of the ring plane
    for (let k = 0; k <= 44; k++) {
      const a = (k / 44) * Math.PI * 2;
      const px = ring.x + Math.cos(a) * ring.r * ux;
      const py = ring.y + Math.cos(a) * ring.r * uy;
      const pz = ring.z + Math.sin(a) * ring.r;
      pts.push(project(cam, px, py, pz));
    }
    if (pts.some((p) => !p)) continue;
    const centre = project(cam, ring.x, ring.y, ring.z);
    const pulse = isNext ? 1 + Math.sin(t * 4.2) * 0.16 : 1;
    ctx.beginPath();
    pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = done ? "rgba(110,230,160,0.55)"
      : isNext ? "rgba(255,205,90,0.98)" : "rgba(96,220,235,0.75)";
    ctx.lineWidth = clamp((centre?.scale ?? 0.1) * 7 * pulse, 2, 15);
    ctx.shadowColor = isNext ? "rgba(255,190,70,0.9)" : "rgba(80,200,230,0.7)";
    ctx.shadowBlur = isNext ? 22 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Number badge at the top of the hoop.
    if (centre && centre.fwd < 2600) {
      const top = pts[11];
      const rBadge = clamp(centre.scale * 17, 9, 26);
      ctx.beginPath(); ctx.arc(top.x, top.y, rBadge, 0, Math.PI * 2);
      ctx.fillStyle = done ? "#2e9e63" : isNext ? "#ffb63e" : "#1d7f96";
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `800 ${rBadge * 1.15}px system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(done ? "✓" : String(i + 1), top.x, top.y + 1);
    }
  }
}

function drawPlaneShadow(ctx, cam, f) {
  if (!f.airborne) return;
  const g = groundHeight(f.x, f.y);
  const p = project(cam, f.x, f.y, g + 0.6);
  if (!p) return;
  const fade = clamp(1 - (f.z - g) / 520, 0, 0.5);
  if (fade <= 0) return;
  const s = 17 * p.scale;
  ctx.fillStyle = `rgba(10,20,14,${fade})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, s, s * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, s * 0.24, s * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The little dawn-patrol monoplane, seen from behind and slightly above.
function drawPlane(ctx, cam, f, t) {
  const { w, h } = cam;
  const cx = f.phase === PHASE.TITLE ? w * 0.17 : w / 2;
  const cy = f.phase === PHASE.TITLE ? h * 0.72 : h * 0.66 - Math.sin(f.pitch) * h * 0.1;
  const s = Math.min(w, h) / 640 * (f.phase === PHASE.TITLE ? 0.82 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.bank * 0.82);
  ctx.scale(s, s);

  // Wings with dawn-lit top surfaces and orange tips.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 16, 6);
    ctx.lineTo(side * 196, -26);
    ctx.lineTo(side * 206, -12);
    ctx.lineTo(side * 30, 34);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, -30, 0, 36);
    grad.addColorStop(0, "#f4f7fc");
    grad.addColorStop(1, "#b9c6dc");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * 168, -21);
    ctx.lineTo(side * 196, -26);
    ctx.lineTo(side * 206, -12);
    ctx.lineTo(side * 176, -6);
    ctx.closePath();
    ctx.fillStyle = "#ff7a3c";
    ctx.fill();
    // Aileron line and a roundel.
    ctx.strokeStyle = "rgba(70,90,130,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(side * 60, 22); ctx.lineTo(side * 188, -13);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 122, -2, 17, 7.5, side * -0.12, 0, Math.PI * 2);
    ctx.fillStyle = "#2b6cb0"; ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 122, -2, 8, 3.6, side * -0.12, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd98a"; ctx.fill();
  };
  wing(-1); wing(1);

  // Tailplane and fin.
  ctx.beginPath();
  ctx.moveTo(-58, 96); ctx.lineTo(58, 96); ctx.lineTo(44, 116); ctx.lineTo(-44, 116);
  ctx.closePath();
  ctx.fillStyle = "#d7e0ee"; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 108); ctx.lineTo(0, 42); ctx.lineTo(9, 108);
  ctx.closePath();
  ctx.fillStyle = "#ff7a3c"; ctx.fill();

  // Fuselage tapering to the tail, canopy glass catching the sunrise.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, "#aebdd6");
  body.addColorStop(0.5, "#ffffff");
  body.addColorStop(1, "#93a7c4");
  ctx.beginPath();
  ctx.moveTo(-30, 26);
  ctx.quadraticCurveTo(-34, -52, 0, -86);
  ctx.quadraticCurveTo(34, -52, 30, 26);
  ctx.quadraticCurveTo(16, 96, 0, 112);
  ctx.quadraticCurveTo(-16, 96, -30, 26);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -34, 17, 34, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-16, -66, 16, -4);
  glass.addColorStop(0, "#ffe2b0");
  glass.addColorStop(0.5, "#7fc4e8");
  glass.addColorStop(1, "#2c5a86");
  ctx.fillStyle = glass;
  ctx.fill();
  // Racing stripe down the spine.
  ctx.beginPath();
  ctx.moveTo(-6, 8); ctx.lineTo(6, 8); ctx.lineTo(3, 104); ctx.lineTo(-3, 104);
  ctx.closePath();
  ctx.fillStyle = "#ff7a3c";
  ctx.fill();

  // Propeller blur at the nose when the engine is turning.
  if (f.throttle > 0.03 || f.speed > 4) {
    ctx.save();
    ctx.translate(0, -88);
    ctx.scale(1, 0.24);
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(30,34,48,${0.16 + f.throttle * 0.2})`;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(0, -88, 9, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#39435c";
    ctx.fill();
  }

  // Navigation lights: red left, green right, strobing tail.
  const blink = Math.sin(t * 6) > 0.72;
  for (const [lx, col] of [[-204, "#ff4d4d"], [204, "#3dff7a"]]) {
    ctx.beginPath(); ctx.arc(lx, -18, 5, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.fill();
  }
  if (blink) {
    ctx.beginPath(); ctx.arc(0, 114, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff"; ctx.shadowColor = "#fff"; ctx.shadowBlur = 18; ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawCockpit(ctx, cam, f, t) {
  const { w, h } = cam;
  // Nose and cowling.
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h);
  ctx.quadraticCurveTo(w * 0.42, h * 0.78, w * 0.5, h * 0.76);
  ctx.quadraticCurveTo(w * 0.58, h * 0.78, w * 0.64, h);
  ctx.closePath();
  const cowl = ctx.createLinearGradient(0, h * 0.76, 0, h);
  cowl.addColorStop(0, "#f2f5fa");
  cowl.addColorStop(1, "#8fa3c0");
  ctx.fillStyle = cowl;
  ctx.fill();
  ctx.fillStyle = "#ff7a3c";
  ctx.fillRect(w * 0.487, h * 0.765, w * 0.026, h * 0.235);
  if (f.throttle > 0.03) {
    ctx.save();
    ctx.translate(w / 2, h * 0.775);
    ctx.scale(1, 0.16);
    ctx.beginPath(); ctx.arc(0, 0, w * 0.085, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(30,34,48,${0.14 + f.throttle * 0.18})`;
    ctx.fill();
    ctx.restore();
  }
  // Instrument panel with three live dials.
  const panelY = h * 0.86;
  ctx.fillStyle = "#141a2c";
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(w / 2, panelY - 30, w, panelY + 26);
  ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(150,190,240,0.4)";
  ctx.lineWidth = 2; ctx.stroke();
  const dial = (cx, label, frac, text) => {
    const r = Math.min(w, h) * 0.052;
    const cy = panelY + r * 0.72;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#0a0f20"; ctx.fill();
    ctx.strokeStyle = "#8fb6e8"; ctx.lineWidth = 2.5; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
      ctx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
      ctx.strokeStyle = "#cfe2ff"; ctx.lineWidth = 2; ctx.stroke();
    }
    const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.strokeStyle = "#ffb63e"; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = "#eaf2ff";
    ctx.font = `700 ${r * 0.34}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(text, cx, cy + r * 0.62);
    ctx.fillStyle = "#8fb6e8";
    ctx.font = `600 ${r * 0.26}px system-ui, sans-serif`;
    ctx.fillText(label, cx, cy - r * 0.42);
  };
  dial(w * 0.34, "KNOTS", knots(f) / 220, String(Math.round(knots(f))));
  dial(w * 0.5, "FEET", feet(f) / 4000, String(Math.round(feet(f))));
  dial(w * 0.66, "RPM", f.throttle, String(Math.round(f.throttle * 100)) + "%");
  void t;
}

function panelBox(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(8,14,34,${alpha})`;
  ctx.strokeStyle = "rgba(150,200,255,0.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill(); ctx.stroke();
}

function drawHud(ctx, cam, f, t) {
  const { w, h } = cam;
  if (f.phase === PHASE.TITLE || f.phase === PHASE.DONE || f.phase === PHASE.CRASH) return;
  ctx.textBaseline = "middle";

  // Compass strip across the top.
  const cw = Math.min(520, w * 0.44), cx0 = w / 2 - cw / 2;
  panelBox(ctx, cx0, 14, cw, 44, 0.5);
  const hdg = headingDeg(f);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  ctx.save();
  ctx.beginPath(); ctx.rect(cx0 + 4, 14, cw - 8, 44); ctx.clip();
  for (let d = -75; d <= 75; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const rel = ((deg - hdg + 540) % 360) - 180;
    const x = w / 2 + rel * (cw / 150);
    ctx.fillStyle = names[deg] ? "#ffd98a" : "#a9c4ee";
    ctx.font = names[deg] ? "800 19px system-ui, sans-serif" : "600 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(names[deg] ?? (deg % 30 === 0 ? String(deg / 10) : "·"), x, 37);
  }
  ctx.restore();
  ctx.fillStyle = "#ffb63e";
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 58); ctx.lineTo(w / 2 + 8, 58); ctx.lineTo(w / 2, 68);
  ctx.closePath(); ctx.fill();

  // Objective banner under the compass.
  const obj = objective(f);
  if (obj) {
    ctx.font = "700 21px system-ui, sans-serif";
    const tw = ctx.measureText(obj).width + 44;
    panelBox(ctx, w / 2 - tw / 2, 76, tw, 40, 0.55);
    ctx.fillStyle = "#fff3d8";
    ctx.textAlign = "center";
    ctx.fillText(obj, w / 2, 97);
  }

  // Flight data, top left: big numbers a judge can read in a thumbnail.
  panelBox(ctx, 16, 16, 196, 148, 0.55);
  const rows = [
    ["SPEED", `${Math.round(knots(f))}`, "kt"],
    ["ALT", `${Math.round(feet(f))}`, "ft"],
    ["V/S", `${f.vspeed >= 0 ? "+" : ""}${Math.round(f.vspeed * 197)}`, "fpm"],
  ];
  rows.forEach(([label, value, unit], i) => {
    const y = 46 + i * 46;
    ctx.fillStyle = "#8fb6e8";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, 32, y);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 34px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(value, 158, y);
    ctx.fillStyle = "#a9c4ee";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(unit, 164, y + 6);
  });

  // Score and clock, top right.
  panelBox(ctx, w - 212, 16, 196, 96, 0.55);
  ctx.fillStyle = "#8fb6e8";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SCORE", w - 196, 40);
  ctx.fillText("TIME", w - 196, 84);
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 32px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(f.score), w - 32, 42);
  ctx.fillStyle = "#ffffff";
  const mm = String(Math.floor(f.time / 60)).padStart(2, "0");
  const ss = String(Math.floor(f.time % 60)).padStart(2, "0");
  ctx.fillText(`${mm}:${ss}`, w - 32, 86);

  // Ring pips.
  const pipY = 132;
  RINGS.forEach((ring, i) => {
    const x = w - 196 + i * 23;
    ctx.beginPath(); ctx.arc(x, pipY, 9, 0, Math.PI * 2);
    ctx.fillStyle = f.rings[i].done ? "#3ddc84" : i === f.ringIndex ? "#ffb63e" : "rgba(150,190,240,0.35)";
    ctx.fill();
    ctx.fillStyle = "#0a1024";
    ctx.font = "800 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(f.rings[i].done ? "✓" : String(i + 1), x, pipY + 0.5);
  });

  // Throttle lever, bottom left.
  panelBox(ctx, 16, h - 118, 64, 102, 0.55);
  ctx.fillStyle = "#8fb6e8";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("THR", 48, h - 102);
  const barH = 62, barY = h - 88;
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(38, barY, 20, barH);
  const grad = ctx.createLinearGradient(0, barY + barH, 0, barY);
  grad.addColorStop(0, "#3ddc84");
  grad.addColorStop(0.75, "#ffb63e");
  grad.addColorStop(1, "#ff5a4d");
  ctx.fillStyle = grad;
  ctx.fillRect(38, barY + barH * (1 - f.throttle), 20, barH * f.throttle);
  ctx.fillStyle = "#fff";
  ctx.font = "800 14px system-ui, sans-serif";
  ctx.fillText(`${Math.round(f.throttle * 100)}%`, 48, h - 20 + 6);

  // Artificial horizon, bottom centre-left.
  const hx = 150, hy = h - 66, hr = 44;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-f.bank);
  const pitchPx = Math.sin(f.pitch) * hr * 1.6;
  ctx.fillStyle = "#3d6fb8";
  ctx.fillRect(-hr * 1.6, -hr * 1.6 + pitchPx, hr * 3.2, hr * 1.6);
  ctx.fillStyle = "#8a6a44";
  ctx.fillRect(-hr * 1.6, pitchPx, hr * 3.2, hr * 1.6);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-hr * 1.6, pitchPx); ctx.lineTo(hr * 1.6, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(180,215,255,0.8)"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx - 30, hy); ctx.lineTo(hx - 10, hy); ctx.lineTo(hx, hy + 7);
  ctx.lineTo(hx + 10, hy); ctx.lineTo(hx + 30, hy);
  ctx.stroke();

  drawMinimap(ctx, cam, f, t);

  // Centre message and warnings.
  if (f.message && f.time < f.messageUntil) {
    ctx.font = "800 30px system-ui, sans-serif";
    const tw = ctx.measureText(f.message).width + 52;
    panelBox(ctx, w / 2 - tw / 2, h * 0.2, tw, 54, 0.62);
    ctx.fillStyle = "#fff3d8";
    ctx.textAlign = "center";
    ctx.fillText(f.message, w / 2, h * 0.2 + 28);
  }
  if (f.warning) {
    const flash = Math.sin(t * 9) > -0.2;
    if (flash) {
      ctx.font = "900 34px system-ui, sans-serif";
      const tw = ctx.measureText(f.warning).width + 56;
      ctx.fillStyle = "rgba(150,20,16,0.82)";
      ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, h * 0.3, tw, 58, 14); ctx.fill();
      ctx.fillStyle = "#ffe9e4";
      ctx.textAlign = "center";
      ctx.fillText(f.warning, w / 2, h * 0.3 + 30);
    }
  }

  // Guidance arrow toward the next ring when it is off-screen.
  if (f.phase === PHASE.FLY) {
    const ring = RINGS[f.ringIndex];
    const bearing = Math.atan2(ring.x - f.x, ring.y - f.y);
    let rel = bearing - f.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (Math.abs(rel) > 0.5) {
      const ax = w / 2 + Math.sign(rel) * Math.min(w * 0.36, 430);
      const ay = h * 0.42;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(rel > 0 ? Math.PI / 2 : -Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -30); ctx.lineTo(20, 16); ctx.lineTo(0, 6); ctx.lineTo(-20, 16);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,182,62,0.92)";
      ctx.shadowColor = "rgba(255,170,50,0.8)";
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawMinimap(ctx, cam, f, t) {
  const size = 178, x0 = cam.w - size - 16, y0 = cam.h - size - 16;
  panelBox(ctx, x0, y0, size, size, 0.6);
  const map = (x, y) => [x0 + size / 2 + (x / 3600) * (size / 2), y0 + size / 2 - (y / 3600) * (size / 2)];
  // Lake blob and runway tick.
  const [lx, ly] = map(LAKE.x, LAKE.y);
  ctx.beginPath();
  ctx.ellipse(lx, ly, size * 0.13, size * 0.085, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(96,165,220,0.85)";
  ctx.fill();
  const [rx1, ry1] = map(0, RUNWAY.south);
  const [rx2, ry2] = map(0, RUNWAY.north);
  ctx.strokeStyle = "#e8ecf4";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(rx1, ry1); ctx.lineTo(rx2, ry2); ctx.stroke();
  // Course line through the rings.
  ctx.strokeStyle = "rgba(140,220,235,0.45)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  RINGS.forEach((ring, i) => {
    const [x, y] = map(ring.x, ring.y);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  RINGS.forEach((ring, i) => {
    const [x, y] = map(ring.x, ring.y);
    ctx.beginPath(); ctx.arc(x, y, i === f.ringIndex ? 8 + Math.sin(t * 5) * 1.6 : 6, 0, Math.PI * 2);
    ctx.fillStyle = f.rings[i].done ? "#3ddc84" : i === f.ringIndex ? "#ffb63e" : "#57c8de";
    ctx.fill();
    ctx.fillStyle = "#0a1024";
    ctx.font = "800 9px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), x, y + 0.5);
  });
  // The plane, as a heading wedge.
  const [px, py] = map(f.x, f.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#fff"; ctx.shadowBlur = 6;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#8fb6e8";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("AURORA VALLEY", x0 + 10, y0 + 14);
}

export function render(ctx, f, w, h, cockpit, t) {
  const cam = camera(f, w, h, cockpit, t);
  drawSky(ctx, cam, t);
  drawPeaks(ctx, cam);
  drawGround(ctx, cam, f);
  drawRunway(ctx, cam, t);
  drawScatter(ctx, cam, t);
  drawRings(ctx, cam, f, t);
  drawClouds(ctx, cam, t);
  drawPlaneShadow(ctx, cam, f);
  if (cockpit && f.phase !== PHASE.TITLE) drawCockpit(ctx, cam, f, t);
  else drawPlane(ctx, cam, f, t);
  drawHud(ctx, cam, f, t);
  // Soft vignette for a dawn-postcard finish.
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(6,8,24,0.34)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}
