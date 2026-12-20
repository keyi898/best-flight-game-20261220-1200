// missions.js — one night's mail run, told as a chain of different jobs:
// thread the aurora rings, drop medicine, photograph the beacon, land home.

import { RUNWAY, BEACON, CARGO_ZONE } from "./world.js";

export function buildSortie() {
  return [
    { kind: "ring", x: 60, y: 205, z: 1250, radius: 58,
      title: "RING 1 · RIVER GATE", hint: "Thread the amber ring over the frozen river" },
    { kind: "ring", x: 330, y: 255, z: 2400, radius: 54,
      title: "RING 2 · VILLAGE TURN", hint: "Bank right past Talvik's lit windows" },
    { kind: "ring", x: -270, y: 310, z: 3550, radius: 52,
      title: "RING 3 · WEST WALL", hint: "Climb toward the west wall — watch your speed" },
    { kind: "ring", x: 210, y: 360, z: 4750, radius: 50,
      title: "RING 4 · HIGH PASS", hint: "Thin air up here: throttle discipline pays" },
    { kind: "ring", x: -90, y: 285, z: 5950, radius: 52,
      title: "RING 5 · LAST LIGHT", hint: "Descend through the final ring" },
    { kind: "cargo", x: CARGO_ZONE.x, y: 120, z: CARGO_ZONE.z, radius: CARGO_ZONE.radius,
      title: "MEDICINE DROP", hint: "Slow below 180 km/h over the clearing, press SPACE" },
    { kind: "photo", x: BEACON.x, y: 430, z: BEACON.z, radius: 420,
      title: "AURORA PHOTOGRAPH", hint: "Fly within range of the beacon, press F" },
    { kind: "land", x: RUNWAY.x, y: 40, z: RUNWAY.z, radius: 420,
      title: "LAND ON THE ICE", hint: "Turn for home and land gently on the lit strip" },
  ];
}

export function createMissionState() {
  return {
    objectives: buildSortie(),
    index: 0,
    score: 0,
    elapsed: 0,
    cargoDropped: false,
    photoTaken: false,
    finished: false,
    message: "",
    messageUntil: 0,
    ringFlash: 0,
  };
}

export function currentObjective(state) {
  return state.objectives[state.index] || null;
}

export function distanceTo(plane, objective) {
  return Math.hypot(plane.x - objective.x, plane.y - objective.y,
    plane.z - objective.z);
}

// Check the active objective each frame. `actions` carries one-shot presses.
export function updateMissions(state, plane, actions, now) {
  const objective = currentObjective(state);
  if (!objective || state.finished) return [];
  const events = [];
  const dist = distanceTo(plane, objective);

  if (objective.kind === "ring") {
    // Crossing the ring plane near its centre counts; so does a close pass
    // through the hoop volume, which reads better at speed.
    const throughHoop = dist < objective.radius * 0.92;
    if (throughHoop) complete(state, objective, 250, now, events, "Ring threaded");
  } else if (objective.kind === "cargo") {
    if (actions.includes(" ") && !state.cargoDropped) {
      const overZone = Math.hypot(plane.x - objective.x, plane.z - objective.z) <
        objective.radius && plane.y < 320;
      state.cargoDropped = true;
      if (overZone && plane.speed < 52) {
        complete(state, objective, 400, now, events, "Medicine delivered");
      } else {
        state.message = overZone
          ? "Too fast — the crate burst on the ice. Circle and retry is impossible: press R"
          : "The crate fell wide of the clearing";
        state.messageUntil = now + 4;
        events.push("cargo-missed");
        state.index += 1; // the run goes on; the points do not
      }
    }
  } else if (objective.kind === "photo") {
    if (actions.includes("f")) {
      if (dist < objective.radius) {
        state.photoTaken = true;
        complete(state, objective, 350, now, events, "Aurora photograph captured");
      } else {
        state.message = "Too far from the beacon for a photograph";
        state.messageUntil = now + 3;
      }
    }
  } else if (objective.kind === "land") {
    if (plane.landed && plane.onGround && plane.speed < 9) {
      const fuelBonus = Math.round(plane.fuel * 3);
      const hullBonus = Math.round(plane.hull * 4);
      state.score += 500 + fuelBonus + hullBonus;
      state.finished = true;
      state.message = "Mail run complete";
      events.push("sortie-complete");
    }
  }
  return events;
}

function complete(state, objective, points, now, events, label) {
  state.score += points;
  state.index += 1;
  state.ringFlash = 1;
  state.message = label + "  +" + points;
  state.messageUntil = now + 3.2;
  events.push("objective-complete");
}

export function gradeSortie(state, plane) {
  if (plane.crashed) return "The mail did not get through tonight.";
  if (state.score >= 2600) return "Legend of the Frostline — every job done, aircraft intact.";
  if (state.score >= 2000) return "A fine night's flying. Talvik sends its thanks.";
  if (state.score >= 1200) return "The run is done, though the ice remembers your landing.";
  return "Home, at least. The aurora will wait for another night.";
}
