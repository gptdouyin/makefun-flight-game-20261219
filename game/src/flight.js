// Flight model and mission logic for Aurora Runway.
// A forgiving arcade model with real consequences: throttle, drag, lift,
// stall, ground effect on the strip, and a landing you have to earn.

import { RINGS, RUNWAY, groundHeight, onRunway } from "./world.js";

export const PHASE = {
  TITLE: "title",
  ROLL: "roll",        // on the runway, taking off
  FLY: "fly",          // airborne, rings remain
  LAND: "land",        // all rings done, come home
  DONE: "done",        // landed, settled
  CRASH: "crash",
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function newFlight() {
  return {
    phase: PHASE.TITLE,
    // position / attitude
    x: 0, y: RUNWAY.south + 60, z: 0,
    heading: 0,           // radians, 0 = north, clockwise
    pitch: 0,             // radians, positive = nose up
    bank: 0,              // radians, positive = right wing down
    speed: 0,             // m/s along the flight path
    vspeed: 0,            // m/s vertical, for the HUD and touchdown judge
    throttle: 0,
    airborne: false,
    stalled: false,
    // mission
    ringIndex: 0,
    rings: RINGS.map(() => ({ done: false, quality: 0 })),
    score: 0,
    time: 0,
    message: "",
    messageUntil: 0,
    warning: "",
    touchdown: null,
    best: Number(localStorage.getItem("aurora-runway-best") || 0),
    freeFlight: false,
  };
}

export function startRun(f) {
  const best = f.best;
  Object.assign(f, newFlight(), { best, phase: PHASE.ROLL });
  say(f, "Throttle up with SHIFT — rotate at 55 knots", 4.5);
}

function say(f, text, seconds = 3) {
  f.message = text;
  f.messageUntil = f.time + seconds;
}

export function knots(f) { return f.speed * 1.944; }
export function feet(f) { return f.z * 3.281; }
export function headingDeg(f) {
  return ((f.heading * 180 / Math.PI) % 360 + 360) % 360;
}

// One physics step. `input` carries -1..1 pitch/roll wishes plus throttle
// and brake flags; mouse steering is folded into the same wishes upstream.
export function step(f, input, dt) {
  if (f.phase === PHASE.TITLE || f.phase === PHASE.DONE || f.phase === PHASE.CRASH) return;
  f.time += dt;
  f.warning = "";

  // Throttle spools toward the lever; the lever itself moves with keys.
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);

  // Attitude: roll first, then the turn follows the bank like a real wing.
  const rollAuthority = f.airborne ? 1 : clamp(f.speed / 30, 0, 1);
  const targetBank = clamp(input.roll, -1, 1) * 1.05 * rollAuthority;
  f.bank += (targetBank - f.bank) * Math.min(1, dt * 3.2);
  if (f.airborne) {
    f.heading = wrapAngle(f.heading + Math.tan(f.bank) * 9.81 / Math.max(f.speed, 18) * dt);
  }

  const pitchAuthority = f.airborne ? 1 : clamp((f.speed - 20) / 14, 0, 1);
  const targetPitch = clamp(input.pitch, -1, 1) * 0.42 * pitchAuthority;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 2.6);

  // Speed: engine thrust against drag, gravity along the flight path,
  // and the airbrake. Climbing bleeds speed; diving buys it back.
  const thrust = f.throttle * 15.5;
  const drag = 0.0026 * f.speed * f.speed + (input.brake ? 5.5 : 0);
  const gravityAlongPath = f.airborne ? -Math.sin(f.pitch) * 9.81 * 0.82 : 0;
  f.speed = clamp(f.speed + (thrust - drag + gravityAlongPath) * dt, 0, 118);

  // Stall: below flying speed the nose drops and lift fades.
  const stallSpeed = 24 + Math.abs(f.bank) * 7;
  f.stalled = f.airborne && f.speed < stallSpeed;
  if (f.stalled) {
    f.pitch -= dt * 0.55;
    f.warning = "STALL — nose down, add power";
  }

  // Move.
  const prevX = f.x, prevY = f.y, prevZ = f.z;
  const ground = groundHeight(f.x, f.y);
  if (!f.airborne) {
    f.x += Math.sin(f.heading) * f.speed * dt;
    f.y += Math.cos(f.heading) * f.speed * dt;
    f.z = ground;
    f.vspeed = 0;
    // Nose-wheel steering while rolling, fading as the rudder takes over.
    f.heading = wrapAngle(f.heading + input.roll * dt * clamp(14 / Math.max(f.speed, 6), 0, 0.55));
    if (f.speed > 27 && f.pitch > 0.06) {
      f.airborne = true;
      f.z = ground + 1.5; // wheels leave the strip
      if (f.phase === PHASE.ROLL) f.phase = f.ringIndex >= RINGS.length ? PHASE.LAND : PHASE.FLY;
      say(f, `Airborne! First ring: ${RINGS[f.ringIndex]?.name ?? "home"}`, 3.5);
    } else if (!onRunway(f.x, f.y) && f.speed > 16 && ground > 2) {
      return crash(f, "You ran off the strip into the rough.");
    } else if (f.y > RUNWAY.north + 260 && f.speed > 20) {
      return crash(f, "Ran out of runway. Rotate earlier — 55 knots, gentle pull.");
    }
  } else {
    const climb = Math.sin(f.pitch) * f.speed * (f.stalled ? 0.35 : 1);
    f.vspeed = climb - (f.stalled ? 7.5 : 0);
    f.x += Math.sin(f.heading) * Math.cos(f.pitch) * f.speed * dt;
    f.y += Math.cos(f.heading) * Math.cos(f.pitch) * f.speed * dt;
    f.z += f.vspeed * dt;
    f.z = Math.min(f.z, 1600);

    if (f.z <= ground + 0.4 && f.vspeed < 1.5) {
      return touchDown(f, ground, prevX, prevY, prevZ);
    }
    if (f.z < ground + 0.4) f.z = ground + 0.4; // climbing away, still in ground effect
    if (f.z < ground + 55 && f.vspeed < -4) f.warning = "TERRAIN — pull up";
    if (Math.hypot(f.x, f.y) > 5200) f.warning = "Leaving the valley — turn back";
  }

  checkRing(f, prevX, prevY, prevZ);
}

function checkRing(f, prevX, prevY, prevZ) {
  if (!f.airborne || f.ringIndex >= RINGS.length) return;
  const ring = RINGS[f.ringIndex];
  // Signed distance to the ring plane, before and after this step.
  const before = (prevX - ring.x) * ring.nx + (prevY - ring.y) * ring.ny;
  const after = (f.x - ring.x) * ring.nx + (f.y - ring.y) * ring.ny;
  const crossed = (before <= 0 && after > 0) || (before >= 0 && after < 0);
  const near = Math.hypot(f.x - ring.x, f.y - ring.y, f.z - ring.z) < ring.r * 0.9;
  if (!crossed && !near) return;

  // Where the flight path pierced the plane, measured from the centre.
  const t = crossed ? before / (before - after || 1) : 1;
  const px = prevX + (f.x - prevX) * t, py = prevY + (f.y - prevY) * t;
  const pz = prevZ + (f.z - prevZ) * t;
  const offCentre = Math.hypot(px - ring.x, py - ring.y, pz - ring.z);
  if (offCentre > ring.r) return; // flew past the hoop, not through it

  const quality = clamp(1 - offCentre / ring.r, 0, 1);
  f.rings[f.ringIndex] = { done: true, quality };
  const points = Math.round(400 + quality * 600);
  f.score += points;
  f.ringIndex += 1;
  if (f.ringIndex >= RINGS.length) {
    f.phase = PHASE.LAND;
    say(f, "All eight rings! Bring her home — land on the strip", 5);
  } else {
    const label = quality > 0.8 ? "Dead centre!" : quality > 0.45 ? "Clean through" : "Clipped the edge";
    say(f, `${label} +${points} · Next: ${RINGS[f.ringIndex].name}`, 3.2);
  }
}

function touchDown(f, ground, prevX, prevY) {
  const sink = -f.vspeed;
  const onStrip = onRunway(f.x, f.y);
  const aligned = Math.abs(Math.sin(f.heading)) < 0.35; // roughly north or south
  f.touchdown = { sink, speed: f.speed, onStrip, aligned };

  if (!onStrip && ground > 12) return crash(f, "You flew into the hillside.");
  if (sink > 9) return crash(f, `Hard arrival — ${sink.toFixed(0)} m/s sink. Flare before touchdown.`);
  if (f.speed > 58) return crash(f, "Too fast to land. Throttle back, brake with SPACE.");
  if (Math.abs(f.bank) > 0.5) return crash(f, "A wingtip caught the ground.");

  if (onStrip && aligned && f.phase === PHASE.LAND) {
    // A proper homecoming: score the landing like a judge would.
    const smoothness = clamp(1 - sink / 7, 0, 1);
    const centreline = clamp(1 - Math.abs(f.x) / RUNWAY.halfWidth, 0, 1);
    const landingPoints = Math.round(600 + smoothness * 700 + centreline * 400);
    const timeBonus = Math.max(0, Math.round(2400 - f.time * 6));
    f.score += landingPoints + timeBonus;
    f.touchdown.points = landingPoints;
    f.touchdown.timeBonus = timeBonus;
    f.phase = PHASE.DONE;
    f.z = 0; f.speed = 0; f.throttle = 0; f.airborne = false;
    if (f.score > f.best) {
      f.best = f.score;
      localStorage.setItem("aurora-runway-best", String(f.best));
    }
    return;
  }

  if (onStrip && f.phase !== PHASE.LAND) {
    // Touch-and-go before the rings are done: roll on and lift off again.
    f.airborne = false;
    f.z = 0;
    say(f, "Touch-and-go! Rings still waiting out there", 3.5);
    return;
  }

  // A field landing away from the strip ends the patrol, gently.
  if (sink <= 5 && f.speed <= 44) {
    f.phase = PHASE.DONE;
    f.z = ground; f.speed = 0; f.throttle = 0; f.airborne = false;
    f.touchdown.field = true;
    return;
  }
  return crash(f, "Rough ground, rough ending. The strip is the place to land.");
}

function crash(f, reason) {
  f.phase = PHASE.CRASH;
  f.crashReason = reason;
  f.speed = 0;
  f.throttle = 0;
}

export function objective(f) {
  if (f.phase === PHASE.ROLL) return "Take off north, climb to the first ring";
  if (f.phase === PHASE.FLY) {
    const ring = RINGS[f.ringIndex];
    const dist = Math.round(Math.hypot(f.x - ring.x, f.y - ring.y));
    return `Ring ${f.ringIndex + 1}/8 · ${ring.name} · ${dist} m`;
  }
  if (f.phase === PHASE.LAND) {
    const dist = Math.round(Math.hypot(f.x, f.y));
    return `Land on the strip · ${dist} m to the field`;
  }
  return "";
}

export function grade(f) {
  if (f.touchdown?.field) return "Field landing";
  if (f.score >= 9500) return "S — Dawn ace";
  if (f.score >= 8200) return "A — Valley regular";
  if (f.score >= 6800) return "B — Steady hand";
  if (f.score >= 5200) return "C — Home safe";
  return "D — Any landing you walk away from";
}
