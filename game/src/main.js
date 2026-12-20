// main.js — FROSTLINE game loop and state machine.
// States: start screen (scene live behind it), flying, paused, sortie over.
// A ?scene=cover|cockpit|landing|start query poses the aircraft for the
// maker's screenshots; it renders through exactly the same code path.

import { buildScenery } from "./world.js";
import { freshAircraft, stepFlight } from "./physics.js";
import { createMissionState, updateMissions } from "./missions.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { renderScene } from "./render3d.js";
import { drawHud, drawStartScreen, drawPauseScreen, drawEndScreen } from "./hud.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

const scenery = buildScenery();
const input = createInput(canvas);
const audio = createAudio();

let plane = freshAircraft();
let mission = createMissionState();
let mode = "start";            // start | flying | paused | over
let view = "chase";            // chase | cockpit
let clock = 0;
let endTimer = 0;
let demoScene = null;

function resetSortie() {
  plane = freshAircraft();
  mission = createMissionState();
  view = "chase";
  endTimer = 0;
}

// Pose the aircraft for a screenshot scene: same renderer, same HUD, a
// representative moment of a real sortie, clock held still.
function poseDemoScene(name) {
  demoScene = name;
  resetSortie();
  clock = 14.25;
  if (name === "cover") {
    Object.assign(plane, {
      x: -52, y: 196, z: 735, heading: 0.14, pitch: 0.035,
      roll: -0.20, speed: 58, throttle: 0.78, fuel: 91, hull: 100,
      verticalSpeed: 2.1,
    });
    mission.score = 0;
    mission.elapsed = 18;
    mode = "flying";
  } else if (name === "cockpit") {
    Object.assign(plane, {
      x: 120, y: 296, z: 2920, heading: -0.42, pitch: 0.05,
      roll: 0.20, speed: 61, throttle: 0.84, fuel: 76, hull: 93,
      verticalSpeed: 3.4,
    });
    mission.index = 2;
    mission.score = 500;
    mission.elapsed = 96;
    view = "cockpit";
    mode = "flying";
  } else if (name === "landing") {
    Object.assign(plane, {
      x: -512, y: 128, z: 660, heading: -0.17, pitch: -0.045,
      roll: -0.07, speed: 43, throttle: 0.34, fuel: 38, hull: 88,
      verticalSpeed: -2.2,
    });
    mission.index = 7;
    mission.score = 1750;
    mission.elapsed = 312;
    mode = "flying";
  } else if (name === "start") {
    Object.assign(plane, {
      x: 150, y: 238, z: 430, heading: 0.10, pitch: 0.03,
      roll: 0.12, speed: 56, throttle: 0.74, fuel: 100, hull: 100,
      verticalSpeed: 1.6,
    });
    mode = "start";
  }
}

const sceneParam = new URLSearchParams(window.location.search).get("scene");
if (sceneParam) poseDemoScene(sceneParam);

function announce(text, seconds = 3.4) {
  mission.message = text;
  mission.messageUntil = clock + seconds;
}

function handleEvents(events) {
  for (const event of events) {
    if (event === "objective-complete") audio.chime("complete");
    else if (event === "cargo-missed") audio.chime("crash");
    else if (event === "landed-strip") {
      announce("Touchdown on the ice strip — roll to a stop");
      audio.chime("complete");
    } else if (event === "landed-rough") {
      announce("Rough snow landing — hull damaged, throttle up to take off again");
      audio.chime("crash");
    } else if (event === "hard-landing") {
      announce("Hard landing! The skis took the worst of it");
      audio.chime("crash");
    } else if (event === "liftoff") {
      announce("Airborne again");
    } else if (event === "crashed") {
      audio.chime("crash");
      endTimer = 1.7;
    } else if (event === "sortie-complete") {
      audio.chime("complete");
      endTimer = 1.4;
    }
  }
}

function handlePresses(presses) {
  for (const key of presses) {
    audio.start();
    if (key === "m") {
      announce(audio.toggleMute() ? "Sound muted" : "Sound on", 1.6);
    } else if (key === "c" && mode === "flying") {
      view = view === "chase" ? "cockpit" : "chase";
      announce(view === "cockpit" ? "Cockpit view" : "Chase view", 1.4);
    } else if (key === "p") {
      if (mode === "flying") mode = "paused";
      else if (mode === "paused") mode = "flying";
    } else if (key === "r" && mode !== "start") {
      resetSortie();
      mode = "flying";
      announce("New mail run — ring 1 over the river");
    } else if ((key === "enter" || key === "click")) {
      if (mode === "start") {
        mode = "flying";
        announce("Ring 1 ahead — W/S throttle, arrows steer", 4);
      } else if (mode === "over") {
        resetSortie();
        mode = "flying";
      }
    }
  }
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  const presses = input.drainPressed();
  if (!demoScene) {
    clock += dt;
    handlePresses(presses);
  }

  if (!demoScene && mode === "flying") {
    mission.elapsed += dt;
    mission.ringFlash = Math.max(0, mission.ringFlash - dt * 1.6);
    handleEvents(stepFlight(plane, input, dt));
    handleEvents(updateMissions(mission, plane, presses, clock));
    if (endTimer > 0) {
      endTimer -= dt;
      if (endTimer <= 0) mode = "over";
    }
  }
  audio.update(plane, mode === "flying" && !demoScene);

  const state = { plane, scenery, mission, time: clock, view };
  renderScene(ctx, W, H, state);
  if (mode !== "start") drawHud(ctx, W, H, state);
  if (mode === "start") {
    drawStartScreen(ctx, W, H, clock);
  } else if (mode === "paused") {
    drawPauseScreen(ctx, W, H);
  } else if (mode === "over") {
    drawEndScreen(ctx, W, H, state);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
