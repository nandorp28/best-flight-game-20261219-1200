"use strict";
/* EMBERBASIN main loop: season state, sortie flow, objective judging,
   autopilot for demonstrations, and composing every frame. */

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const WIDTH = canvas.width, HEIGHT = canvas.height;
const urlParams = new URLSearchParams(window.location.search);

const game = {
  screen: "menu", selectedSortie: 0, sortie: SORTIES[0], objectiveIndex: 0,
  plane: newAircraftState(AIRFIELDS[0]), weather: WEATHER_PRESETS.dawn,
  credits: 120, refits: {}, feats: {}, completedSorties: SORTIES.map(() => false),
  buttons: [], mouse: { x: -99, y: -99 }, muted: false, paused: false,
  viewMode: "chase", timeSec: 0, timeLeftSec: 0, bannerText: "", bannerUntil: 0,
  cargoAboard: null, fallingCargo: [], ringStreak: 0, lastResult: null,
  autopilot: false, shotMode: null, awaitingTakeoff: false, sortieElapsedSec: 0,
  payHalved: false, stallHornAt: 0, thunderAt: 0, testMode: false,
};
window.__emberGame = game;

function showBanner(text, seconds) {
  game.bannerText = text;
  game.bannerUntil = game.timeSec + (seconds || 2.6);
}
function currentObjective() {
  return game.sortie.objectives[game.objectiveIndex] || null;
}
function awardFeat(featId, collected) {
  if (!game.feats[featId]) {
    game.feats[featId] = true;
    const feat = FEATS.find((f) => f.id === featId);
    if (feat && collected) collected.push(feat.name);
  }
}

function startSortie(index) {
  game.selectedSortie = index;
  game.sortie = SORTIES[index];
  game.weather = WEATHER_PRESETS[game.sortie.weather];
  game.objectiveIndex = 0;
  game.plane = newAircraftState(AIRFIELDS[0]);
  game.plane.fuelKg = game.sortie.fuelKg + (game.refits.tank ? 35 : 0);
  game.screen = "flying";
  game.paused = false;
  game.awaitingTakeoff = false;
  game.autopilotFinal = false;
  game.fallingCargo = [];
  game.ringStreak = 0;
  game.sortieElapsedSec = 0;
  game.payHalved = false;
  game.timeLeftSec = game.sortie.timeLimitSec || 0;
  refreshCargoAboard();
  showBanner(game.sortie.name.toUpperCase() + " — THROTTLE UP (W)", 3.4);
}
function refreshCargoAboard() {
  const objective = currentObjective();
  game.cargoAboard = objective && objective.type === "drop" ? objective.cargo : null;
}

function advanceObjective(collectedFeats) {
  const finishedIndex = game.objectiveIndex;
  game.objectiveIndex++;
  game.autopilotFinal = false;
  refreshCargoAboard();
  if (game.sortie.engineFailsAfterObjective !== undefined
      && finishedIndex === game.sortie.engineFailsAfterObjective
      && !game.plane.engineOut) {
    game.plane.engineOut = true;
    soundEngineQuit();
    showBanner("ENGINE QUIT — GLIDE FOR THE LIT STRIP", 4.2);
  }
  const next = currentObjective();
  if (next && next.type === "drop") showBanner("CARGO ABOARD — " + next.label.toUpperCase(), 3);
}

function finishSortie(grade, field, sinkMs) {
  const total = game.sortie.objectives.length;
  const done = Math.min(game.objectiveIndex, total);
  const newFeats = [];
  const repairCost = Math.round(game.plane.damage * 2.2);
  let payEarned = Math.round(game.sortie.pay * done / total);
  if (game.payHalved) payEarned = Math.round(payEarned / 2);
  if (grade.verdict === "greased") { payEarned += 40; awardFeat("greased", newFeats); }
  if (field && field.id !== "saltpan") awardFeat("away", newFeats);
  if (game.sortie.weather === "storm" && done >= total - 1) awardFeat("storm", newFeats);
  if (game.sortie.engineFailsAfterObjective !== undefined && grade.verdict !== "crash") awardFeat("deadstick", newFeats);
  const completed = done >= total && grade.verdict !== "crash" && grade.verdict !== "ditched";
  if (completed) game.completedSorties[game.selectedSortie] = true;
  game.credits = Math.max(0, game.credits + payEarned - repairCost);
  if (game.credits >= 2000) awardFeat("rich", newFeats);
  game.lastResult = {
    title: grade.title, detail: grade.detail, verdict: grade.verdict,
    sortieName: game.sortie.name, objectivesDone: done, objectivesTotal: total,
    sinkMs, touchdownKt: game.plane.speedKt, damage: game.plane.damage,
    fuelKg: game.plane.fuelKg, payEarned, repairCost, newFeats, completed,
  };
  game.screen = "debrief";
  updateEngineAndWindSound(game.plane, false);
  if (game.testMode) reportTestResult();
}

function handleTouchdown(contact) {
  const objective = currentObjective();
  soundTouchdownThud(contact.sinkMs, contact.grade.verdict);
  game.ringStreak = 0;
  const isFinalObjective = game.objectiveIndex >= game.sortie.objectives.length - 1;
  if (objective && objective.type === "land" && contact.field && contact.field.id === objective.fieldId
      && contact.grade.verdict !== "crash") {
    if (isFinalObjective) {
      game.objectiveIndex++;
      finishSortie(contact.grade, contact.field, contact.sinkMs);
    } else {
      showBanner(contact.grade.title + " AT " + contact.field.name.toUpperCase() + " — STOP, THEN ENTER TO DEPART", 5);
      game.awaitingTakeoff = true;
      game.pendingDepartureField = contact.field;
      advanceObjective([]);
    }
    return;
  }
  finishSortie(contact.grade, contact.field, contact.sinkMs);
}

function departFromAwayField() {
  const field = game.pendingDepartureField || AIRFIELDS[0];
  const fuelKept = game.plane.fuelKg, damageKept = game.plane.damage;
  game.plane = newAircraftState(field);
  game.plane.fuelKg = Math.min(140, fuelKept + 26);
  game.plane.damage = damageKept;
  game.awaitingTakeoff = false;
  showBanner("DEPARTING " + field.name.toUpperCase() + " — THROTTLE UP (W)", 3.2);
}

function releaseCargo() {
  if (game.screen !== "flying" || !game.cargoAboard || game.plane.onGround) return;
  const objective = currentObjective();
  game.fallingCargo.push({
    x: game.plane.x, z: game.plane.z, alt: game.plane.alt - 4,
    vx: Math.sin(game.plane.headingDeg * Math.PI / 180) * game.plane.speedKt * KNOTS_TO_METRES * 0.55,
    vz: Math.cos(game.plane.headingDeg * Math.PI / 180) * game.plane.speedKt * KNOTS_TO_METRES * 0.55,
    kind: game.cargoAboard, objective,
  });
  game.cargoAboard = null;
  soundDropRelease();
  showBanner("CARGO AWAY — WATCH THE CHUTE", 2.2);
}

function updateFallingCargo(dt) {
  for (const cargo of game.fallingCargo) {
    cargo.alt -= dt * 13;
    cargo.x += cargo.vx * dt; cargo.z += cargo.vz * dt;
    cargo.vx *= (1 - dt * 0.55); cargo.vz *= (1 - dt * 0.55);
    const ground = terrainHeightAt(cargo.x, cargo.z);
    if (cargo.alt <= ground + 2 && !cargo.landed) {
      cargo.landed = true;
      cargo.alt = ground + 2;
      const objective = cargo.objective;
      const missDistance = distance2d(cargo.x, cargo.z, objective.x, objective.z);
      if (currentObjective() === objective && missDistance <= objective.radius) {
        const inner = missDistance <= objective.radius * 0.45;
        showBanner(inner ? "DROP ON THE MARK ★" : "DROP DELIVERED", 3);
        if (inner) awardFeat("drop", []);
        soundRingChime(4);
        advanceObjective([]);
      } else {
        showBanner(`DROP MISSED BY ${Math.round(missDistance)} m — RELOADING`, 3.2);
        game.cargoReloadAt = game.timeSec + 4;
      }
    }
  }
  game.fallingCargo = game.fallingCargo.filter((cargo) => !cargo.landed || game.timeSec < game.bannerUntil);
  const objective = currentObjective();
  if (objective && objective.type === "drop" && !game.cargoAboard
      && game.cargoReloadAt && game.timeSec >= game.cargoReloadAt) {
    game.cargoAboard = objective.cargo;
    game.cargoReloadAt = 0;
    showBanner("FRESH CARGO ABOARD", 2);
  }
}

function updateObjectives(dt) {
  const objective = currentObjective();
  if (!objective || game.plane.onGround) return;
  if (objective.type === "ring" || objective.type === "gate") {
    const dx = game.plane.x - objective.x, dz = game.plane.z - objective.z;
    const dy = game.plane.alt - objective.alt;
    const distance3d = Math.sqrt(dx * dx + dz * dz + dy * dy);
    if (distance3d < objective.radius) {
      if (objective.maxSpeedKt && game.plane.speedKt > objective.maxSpeedKt) {
        if (game.timeSec > (game.tooFastWarnedAt || 0)) {
          showBanner(`TOO FAST FOR THE PLATES — SLOW BELOW ${objective.maxSpeedKt} KT`, 2.4);
          game.tooFastWarnedAt = game.timeSec + 3;
        }
        return;
      }
      game.ringStreak++;
      awardFeat("first-ring", []);
      if (game.ringStreak >= 5) awardFeat("streak-5", []);
      soundRingChime(game.ringStreak);
      showBanner(objective.type === "gate" ? `GATE CLEAN ×${game.ringStreak}` : `RING THREADED ×${game.ringStreak}`, 2.2);
      advanceObjective([]);
    }
  }
  if (game.timeLeftSec > 0) {
    game.timeLeftSec -= dt;
    if (game.timeLeftSec <= 0 && !game.payHalved) {
      game.payHalved = true;
      showBanner("OUT OF TIME — PAY HALVED, FINISH THE ROUTE", 3.4);
    }
  }
}

/* Autopilot: flies the same controls a pilot would, for demos and testing. */
function autopilotControls() {
  const plane = game.plane, objective = currentObjective();
  const controls = { bankInput: 0, pitchInput: 0, rudderInput: 0, throttleDelta: 0, braking: false };
  if (!objective) { controls.braking = plane.onGround; return controls; }
  let targetX = objective.x, targetZ = objective.z, targetAlt = objective.alt;
  let targetSpeed = objective.maxSpeedKt ? objective.maxSpeedKt - 9 : 108;
  if (objective.type === "drop") { targetSpeed = 86; targetAlt = objective.alt + 46; }
  if (objective.type === "land") {
    const field = AIRFIELDS.find((f) => f.id === objective.fieldId);
    const frame = runwayFrame(field);
    const info = distanceToRunwayCentreline(field, plane.x, plane.z);
    const approachDist = 2100;
    const approachPointDist = distance2d(plane.x, plane.z,
      field.x - frame.fx * approachDist, field.z - frame.fz * approachDist);
    if (approachPointDist < 560
        && Math.abs(angleDiffDeg(plane.headingDeg, field.headingDeg)) < 42) game.autopilotFinal = true;
    if (game.autopilotFinal && info.along > field.length / 2 + 260) game.autopilotFinal = false;
    const aligned = game.autopilotFinal === true;
    const distToThreshold = Math.max(0, -(info.along + field.length / 2));
    if (!aligned) {
      targetX = field.x - frame.fx * approachDist;
      targetZ = field.z - frame.fz * approachDist;
      targetAlt = fieldElevation(field) + 125;
      targetSpeed = 96;
    } else {
      /* Aim through the far end so cross-track error converges early. */
      targetX = field.x + frame.fx * 220 - frame.rx * info.across * 1.25;
      targetZ = field.z + frame.fz * 220 - frame.rz * info.across * 1.25;
      /* A 4.3-degree glidepath all the way to the threshold. */
      targetAlt = fieldElevation(field) + 3 + distToThreshold * 0.075;
      if (Math.abs(info.across) > 180) {
        targetAlt = Math.max(targetAlt, fieldElevation(field) + 165, terrainHeightAt(plane.x, plane.z) + 95);
      }
      targetSpeed = 76;
      plane.gearDown = true;
      plane.flapsDown = true;
    }
  }
  if (plane.onGround) {
    controls.throttleDelta = plane.throttle < 1 ? 1 : 0;
    if (plane.speedKt > 66) controls.pitchInput = 0.55;
    if (game.awaitingTakeoff && plane.speedKt < 3) departFromAwayField();
    return controls;
  }
  if (plane.alt > terrainHeightAt(plane.x, plane.z) + 90 && objective.type !== "land") plane.gearDown = false;
  if (!(objective.type === "land" && game.autopilotFinal)) {
    targetAlt = Math.max(targetAlt, terrainHeightAt(plane.x, plane.z) + 150, terrainHeightAt(targetX, targetZ) + 130);
  }
  const desiredHeading = Math.atan2(targetX - plane.x, targetZ - plane.z) * 180 / Math.PI;
  const headingError = angleDiffDeg(desiredHeading, plane.headingDeg);
  const bankLimit = objective.type === "land" ? (game.autopilotFinal ? 0.34 : 0.55) : 0.92;
  controls.bankInput = clampNumber(headingError / 26, -bankLimit, bankLimit);
  const altError = targetAlt - plane.alt;
  let desiredPitch = clampNumber(altError / 38, -10, 11);
  if (objective.type === "land" && game.autopilotFinal) {
    desiredPitch -= 6.6;
    const field = AIRFIELDS.find((f) => f.id === objective.fieldId);
    if (plane.alt < fieldElevation(field) + 9) desiredPitch = Math.max(desiredPitch, -2.4);
  }
  if (plane.speedKt < stallSpeedKt(plane) + 9) desiredPitch = Math.min(desiredPitch, -3);
  controls.pitchInput = clampNumber(desiredPitch / PLANE_LIMITS.maxPitchDeg, -1, 1);
  if (objective.type === "drop" && !game.cargoAboard && game.fallingCargo.length === 0) {
    /* handled by the drop trigger below */
  }
  if (objective.type === "drop" && game.cargoAboard) {
    const dist = distance2d(plane.x, plane.z, objective.x, objective.z);
    if (dist < 190) releaseCargo();
  }
  const speedError = targetSpeed - plane.speedKt;
  controls.throttleDelta = clampNumber(speedError / 22, -1, 1) * 0.8;
  if (plane.engineOut) controls.throttleDelta = -1;
  return controls;
}

function updateFlying(dt) {
  game.sortieElapsedSec += dt;
  const controls = game.autopilot ? autopilotControls() : readPilotControls(game);
  game.lastControls = controls;
  const wasOnGround = game.plane.onGround;
  const events = stepFlightModel(game.plane, controls, game.weather, dt, game.timeSec);
  if (events.includes("fuel-empty") && !game.plane.engineOut) {
    game.plane.engineOut = true;
    soundEngineQuit();
    showBanner("FUEL EXHAUSTED — ENGINE OUT", 3.6);
  }
  const contact = checkGroundContact(game.plane, game.refits);
  if (contact && contact.kind === "liftoff") {
    showBanner("AIRBORNE — GEAR UP (G), CLIMB TO THE RING", 2.6);
    soundRingChime(1);
  } else if (contact && contact.kind === "touchdown" && !wasOnGround) {
    handleTouchdown(contact);
  }
  if (game.screen !== "flying") return;
  updateObjectives(dt);
  updateFallingCargo(dt);
  if (game.plane.damage >= 100 && game.screen === "flying") {
    finishSortie({ verdict: "crash", title: "AIRFRAME GAVE UP",
      detail: "Damage reached the point where the Kite-9 simply stopped being an aeroplane." },
      null, Math.abs(game.plane.verticalSpeedMs));
    return;
  }
  if (game.plane.stallWarning && game.timeSec > game.stallHornAt) {
    soundStallHorn();
    game.stallHornAt = game.timeSec + 0.85;
  }
  if (game.weather.rain > 0 && game.timeSec > game.thunderAt) {
    if (hash2(Math.floor(game.timeSec), 99) > 0.8) soundThunder();
    game.thunderAt = game.timeSec + 1.4;
  }
  const rangeFromHome = distance2d(game.plane.x, game.plane.z, 0, 0);
  if (rangeFromHome > 9800) showBanner("EDGE OF THE CHART — TURN BACK TO EMBERBASIN", 1.6);
  updateEngineAndWindSound(game.plane, true);
}

function drawGroundShadow(ctx2) {
  const plane = game.plane;
  const groundY = terrainHeightAt(plane.x, plane.z);
  const point = CAMERA.project(plane.x, groundY + 1, plane.z);
  if (!point) return;
  const heightAbove = clampNumber(plane.alt - groundY, 0, 900);
  const radius = clampNumber(17 * point.scale, 4, 90);
  ctx2.fillStyle = `rgba(20,24,20,${clampNumber(0.42 - heightAbove / 2600, 0.05, 0.42)})`;
  ctx2.beginPath();
  ctx2.ellipse(point.sx, point.sy, radius * 1.7, radius * 0.42, 0, 0, Math.PI * 2);
  ctx2.fill();
}

function renderScene() {
  const plane = game.plane;
  makeChaseCamera(plane, WIDTH, HEIGHT, game.screen === "flying" ? game.viewMode : "chase");
  drawSkySunAndStars(ctx, plane, game.weather, game.timeSec, WIDTH, HEIGHT);
  drawCloudDeck(ctx, plane, game.weather, game.timeSec);
  drawTerracedGround(ctx, plane, game.weather);
  for (const field of AIRFIELDS) drawRunwayWithLights(ctx, field, game.weather, game.timeSec, game.refits);
  const objective = currentObjective();
  if (game.screen === "flying" && objective && objective.type === "drop") {
    drawDropZoneAndFire(ctx, objective, game.weather, game.timeSec);
  }
  drawScatterObjects(ctx, plane, game.weather, game.timeSec);
  drawBirdFlockAndTraffic(ctx, plane, game.weather, game.timeSec);
  drawGroundShadow(ctx);
  if (game.screen === "flying") {
    game.sortie.objectives.forEach((obj, i) => {
      if (i < game.objectiveIndex) return;
      if (obj.type === "ring" || obj.type === "gate") {
        drawObjectiveRing(ctx, obj, i === game.objectiveIndex, game.weather, game.timeSec, game.refits);
      }
    });
    for (const cargo of game.fallingCargo) drawFallingCargo(ctx, cargo, game.timeSec);
  }
  drawRainAndLightning(ctx, game.weather, game.timeSec, WIDTH, HEIGHT);
  const controls = game.lastControls || CONTROLS;
  if (game.screen === "flying" && game.viewMode === "cockpit") {
    drawCockpitInterior(ctx, plane, controls, game.weather, game.timeSec, WIDTH, HEIGHT);
  } else if (game.screen !== "menu") {
    drawChaseAircraft(ctx, plane, controls, game.weather, game.timeSec, WIDTH, HEIGHT, game.cargoAboard);
  }
}

function renderFrame() {
  game.buttons = [];
  renderScene();
  if (game.screen === "flying") drawFlightHud(ctx, game, WIDTH, HEIGHT);
  else if (game.screen === "menu") drawMenuAndBriefing(ctx, game, WIDTH, HEIGHT);
  else if (game.screen === "debrief") {
    drawFlightHud(ctx, game, WIDTH, HEIGHT);
    drawDebriefScreen(ctx, game, WIDTH, HEIGHT);
  } else if (game.screen === "season") drawSeasonEndScreen(ctx, game, WIDTH, HEIGHT);
}

function handleAction(action) {
  soundClick();
  if (action.startsWith("select:")) {
    const index = Number(action.split(":")[1]);
    if (game.screen === "menu" && SORTIES[index]) {
      game.selectedSortie = index;
      game.sortie = SORTIES[index];
      game.weather = WEATHER_PRESETS[game.sortie.weather];
    }
    return;
  }
  if (action.startsWith("refit:")) {
    const refit = REFIT_SHOP.find((r) => r.id === action.split(":")[1]);
    if (refit && !game.refits[refit.id] && game.credits >= refit.cost) {
      game.credits -= refit.cost;
      game.refits[refit.id] = true;
      showBanner(refit.name.toUpperCase() + " FITTED", 2.4);
    }
    return;
  }
  switch (action) {
    case "start": startSortie(game.selectedSortie); break;
    case "confirm":
      if (game.screen === "menu") startSortie(game.selectedSortie);
      else if (game.awaitingTakeoff && game.plane.speedKt < 6) departFromAwayField();
      else if (game.screen === "debrief") handleAction("next");
      break;
    case "next": {
      const nextIndex = game.completedSorties.findIndex((done) => !done);
      if (nextIndex === -1) game.screen = "season";
      else { game.screen = "menu"; game.selectedSortie = nextIndex; game.sortie = SORTIES[nextIndex]; game.weather = WEATHER_PRESETS[game.sortie.weather]; resetMenuPlane(); }
      break;
    }
    case "retry": case "restart":
      if (game.screen === "flying" || game.screen === "debrief") startSortie(game.selectedSortie);
      break;
    case "new-season":
      game.completedSorties = SORTIES.map(() => false);
      game.credits = 120; game.refits = {}; game.feats = {};
      game.screen = "menu"; game.selectedSortie = 0; game.sortie = SORTIES[0];
      game.weather = WEATHER_PRESETS.dawn;
      resetMenuPlane();
      break;
    case "flaps":
      if (game.screen === "flying") { game.plane.flapsDown = !game.plane.flapsDown; showBanner(game.plane.flapsDown ? "FLAPS DOWN" : "FLAPS UP", 1.4); }
      break;
    case "gear":
      if (game.screen === "flying" && !game.plane.onGround) { game.plane.gearDown = !game.plane.gearDown; showBanner(game.plane.gearDown ? "GEAR DOWN — THREE GREENS" : "GEAR UP", 1.4); }
      break;
    case "drop": releaseCargo(); break;
    case "camera":
      game.viewMode = game.viewMode === "chase" ? "cockpit" : "chase";
      showBanner(game.viewMode === "cockpit" ? "COCKPIT VIEW" : "CHASE VIEW", 1.4);
      break;
    case "pause":
      if (game.screen === "flying") game.paused = !game.paused;
      break;
    case "mute":
      game.muted = !game.muted;
      setAudioMuted(game.muted);
      break;
    case "throttle-up": game.plane.throttle = clampNumber(game.plane.throttle + 0.09, 0, 1); break;
    case "throttle-down": game.plane.throttle = clampNumber(game.plane.throttle - 0.09, 0, 1); break;
    case "canvas-click": break;
  }
}

function resetMenuPlane() {
  game.plane = newAircraftState(AIRFIELDS[0]);
  game.plane.headingDeg = 18;
  game.cargoAboard = null;
  game.fallingCargo = [];
}

/* Deterministic staging for screenshots: real game state, frozen clock. */
function stageScreenshotScene(name) {
  game.shotMode = name;
  game.timeSec = 37.5;
  const place = (sortieIndex, objectiveIndex, x, z, alt, heading, speed, throttle, extras) => {
    startSortie(sortieIndex);
    game.objectiveIndex = objectiveIndex;
    refreshCargoAboard();
    placeAircraftInFlight(game.plane, x, z, alt, heading, speed, throttle);
    Object.assign(game.plane, extras || {});
    game.plane.fuelKg = 84;
    game.plane.damage = name === "storm" ? 18 : 4;
  };
  if (name === "cover") {
    place(3, 4, 700, 2500, 315, 205, 118, 0.74, { bankDeg: -9, pitchDeg: -2 });
    showBanner("THREAD THE RING — RUNWAY AHEAD", 99);
  } else if (name === "storm") {
    place(7, 3, 1080, 4780, 432, 32, 112, 0.82, { bankDeg: 13, pitchDeg: 3 });
    showBanner("STORM FRONT — GUSTS TO 40 KT", 99);
  } else if (name === "approach") {
    place(6, 1, 1620, 2505, 188, 91, 79, 0.34, { bankDeg: 4, pitchDeg: -3, gearDown: true, flapsDown: true });
    game.viewMode = "cockpit";
    showBanner("FINAL — GEAR DOWN, FLAPS DOWN, CROSSWIND", 99);
  } else if (name === "drop") {
    place(1, 2, -2050, 2580, 478, 14, 92, 0.58, { bankDeg: -6, pitchDeg: 1 });
    showBanner("MEDICINE ABOARD — PRESS B OVER THE ZONE", 99);
  } else if (name === "night") {
    place(8, 3, 120, 1250, 330, 178, 84, 0, { bankDeg: 3, pitchDeg: -4, gearDown: true, flapsDown: true, engineOut: true });
    showBanner("DEAD-STICK — GLIDE FOR THE LIT STRIP", 99);
  } else if (name === "menu") {
    game.screen = "menu";
    resetMenuPlane();
  }
  game.bannerUntil = game.timeSec + 99;
}

function reportTestResult() {
  const result = game.lastResult || {};
  const text = `TEST ${result.completed ? "COMPLETED" : "ENDED"} sortie=${result.sortieName} objectives=${result.objectivesDone}/${result.objectivesTotal} verdict=${result.verdict} damage=${Math.round(result.damage || 0)} fuel=${Math.round(result.fuelKg || 0)} alt=${Math.round(game.plane.alt)} speed=${Math.round(game.plane.speedKt)} nan=${Number.isNaN(game.plane.x + game.plane.z + game.plane.alt)}`;
  document.getElementById("test-result").textContent = text;
  document.title = text;
}

let lastTimestamp = performance.now();
function mainLoop(timestamp) {
  const rawDt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!game.shotMode && !game.paused) {
    const timeScale = game.testMode ? 6 : 1;
    const steps = game.testMode ? 12 : 2;
    for (let step = 0; step < steps; step++) {
      const dt = rawDt * timeScale / steps;
      game.timeSec += dt;
      if (game.screen === "flying") updateFlying(dt);
      else if (game.screen === "menu") {
        game.plane.headingDeg = 18 + Math.sin(game.timeSec * 0.11) * 24;
        game.plane.propAngle += dt * 2.2;
      }
      if (game.testMode && game.sortieElapsedSec > 900 && game.screen === "flying") {
        finishSortie({ verdict: "timeout", title: "TEST TIMEOUT", detail: "Autopilot did not finish." }, null, 0);
      }
    }
  }
  if (game.testMode && game.screen === "flying") {
    const objective = currentObjective();
    document.getElementById("test-result").textContent =
      `FLYING t=${Math.round(game.sortieElapsedSec)} obj=${game.objectiveIndex} ${objective ? objective.type : "none"} ` +
      `x=${Math.round(game.plane.x)} z=${Math.round(game.plane.z)} alt=${Math.round(game.plane.alt)} ` +
      `spd=${Math.round(game.plane.speedKt)} hdg=${Math.round(game.plane.headingDeg)} ground=${game.plane.onGround} dmg=${Math.round(game.plane.damage)}`;
  }
  renderFrame();
  requestAnimationFrame(mainLoop);
}

installInputHandlers(canvas, game, handleAction);
resetMenuPlane();
if (urlParams.has("shot")) stageScreenshotScene(urlParams.get("shot"));
if (urlParams.has("autopilot")) game.autopilot = true;
if (urlParams.has("test")) {
  game.testMode = true;
  game.autopilot = true;
  startSortie(Number(urlParams.get("test")) || 0);
}
renderFrame();
requestAnimationFrame(mainLoop);
