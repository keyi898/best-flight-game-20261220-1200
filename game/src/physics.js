// physics.js — a forgiving but honest bush-plane flight model.
// Speed is earned with throttle and altitude; slow flight stalls, steep
// banks bleed energy, and the ground judges every arrival.

import { terrainHeight, RUNWAY } from "./world.js";

export const STALL_SPEED = 26;      // m/s, below this the wing lets go
export const MAX_SPEED = 92;

export function freshAircraft() {
  return {
    x: 40, y: 215, z: 260,
    heading: 0.04,        // radians, 0 = north
    pitch: 0.02,          // radians, + = nose up
    roll: 0,              // radians, + = banked right
    speed: 57,            // m/s
    throttle: 0.72,       // 0..1
    fuel: 100,            // percent
    hull: 100,            // percent
    verticalSpeed: 0,
    stalled: false,
    onGround: false,
    crashed: false,
    landed: false,
    propAngle: 0,
  };
}

// Advance the aircraft one step. Returns events worth announcing.
export function stepFlight(plane, input, dt) {
  const events = [];
  if (plane.crashed) return events;
  const stick = input.stick();

  plane.throttle = clamp(plane.throttle + input.throttleDelta() * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - dt * (0.045 + plane.throttle * 0.16));

  // Controls bite harder with airflow, but never vanish entirely.
  const authority = 0.35 + Math.min(1, plane.speed / 55) * 0.85;
  const targetRoll = stick.roll * 1.05;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  plane.pitch = clamp(
    plane.pitch + stick.pitch * dt * 0.62 * authority,
    -0.62, 0.58,
  );
  if (stick.pitch === 0) plane.pitch += (0.01 - plane.pitch) * dt * 0.22;

  plane.stalled = plane.speed < STALL_SPEED && !plane.onGround;
  if (plane.stalled) {
    plane.pitch -= dt * 0.85;                 // nose drops on its own
    plane.roll += Math.sin(performance.now() * 0.011) * dt * 0.5;
  }

  // Turn rate comes from bank; energy trades between speed and height.
  const turnRate = Math.tan(clamp(plane.roll, -1.15, 1.15)) * 9.81 /
    Math.max(24, plane.speed);
  plane.heading = wrapAngle(plane.heading + turnRate * dt);

  const thrust = plane.throttle * 15.5;
  const drag = 0.0030 * plane.speed * plane.speed +
    Math.abs(plane.roll) * 2.4 + (plane.stalled ? 5.5 : 0);
  const gravityAlongPath = -Math.sin(plane.pitch) * 9.81;
  plane.speed = clamp(
    plane.speed + (thrust - drag + gravityAlongPath) * dt,
    0, MAX_SPEED,
  );

  const ground = terrainHeight(plane.x, plane.z);
  if (plane.onGround) {
    plane.y = ground + 3.2;
    plane.pitch += (0 - plane.pitch) * dt * 4;
    plane.roll += (0 - plane.roll) * dt * 4;
    plane.speed = Math.max(0, plane.speed -
      dt * (plane.throttle > 0.75 ? -6 : 7));
    if (plane.speed > 34 && stick.pitch > 0) {
      plane.onGround = false;
      plane.pitch = 0.16;
      events.push("liftoff");
    }
  } else {
    const climb = Math.sin(plane.pitch) * plane.speed -
      (plane.stalled ? 9 : 0) - Math.max(0, 30 - plane.speed) * 0.22;
    plane.verticalSpeed = climb;
    plane.y += climb * dt;
  }

  const horizontal = Math.cos(plane.pitch) * plane.speed;
  plane.x += Math.sin(plane.heading) * horizontal * dt;
  plane.z += Math.cos(plane.heading) * horizontal * dt;
  plane.propAngle += dt * (4 + plane.throttle * 46);

  // Ground contact: a gentle arrival on the strip is a landing, anything
  // steep, fast-sinking or into a mountainside is damage or a crash.
  const newGround = terrainHeight(plane.x, plane.z);
  if (!plane.onGround && plane.y <= newGround + 3.2) {
    const onStrip = Math.abs(plane.x - RUNWAY.x) < RUNWAY.width / 2 + 26 &&
      Math.abs(plane.z - RUNWAY.z) < RUNWAY.length / 2 + 40;
    const sink = -plane.verticalSpeed;
    const aligned = Math.abs(Math.sin(plane.heading)) < 0.34;
    if (sink < 4.2 && Math.abs(plane.roll) < 0.24 && plane.speed < 62) {
      plane.onGround = true;
      plane.y = newGround + 3.2;
      plane.landed = onStrip && aligned;
      events.push(plane.landed ? "landed-strip" : "landed-rough");
      if (!onStrip) damage(plane, 7, events);
    } else if (sink < 8.5 && plane.speed < 70) {
      plane.onGround = true;
      plane.y = newGround + 3.2;
      plane.landed = onStrip && aligned;
      damage(plane, 16 + sink * 2, events);
      events.push("hard-landing");
    } else {
      plane.crashed = true;
      plane.y = newGround + 2;
      plane.hull = Math.max(0, plane.hull - 65);
      events.push("crashed");
    }
  }
  if (plane.hull <= 0 && !plane.crashed) {
    plane.crashed = true;
    events.push("crashed");
  }
  return events;
}

function damage(plane, amount, events) {
  plane.hull = Math.max(0, plane.hull - amount);
  events.push("damage");
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDegrees(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}
