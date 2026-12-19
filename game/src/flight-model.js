"use strict";
/* The Kite-9 survey plane: throttle, bank, pitch, flaps, gear, stall, fuel,
   wind and damage. Speeds are knots on the dial, metres in the world. */

const KNOTS_TO_METRES = 0.5144;
const PLANE_LIMITS = {
  stallKt: 52, stallFlapsKt: 44, maxKt: 168, rotateKt: 62,
  maxBankDeg: 58, maxPitchDeg: 24, ceilingM: 2100,
};

function newAircraftState(field) {
  const frame = runwayFrame(field);
  return {
    x: field.x - frame.fx * (field.length / 2 - 90),
    z: field.z - frame.fz * (field.length / 2 - 90),
    alt: fieldElevation(field) + 2.2,
    headingDeg: field.headingDeg, pitchDeg: 0, bankDeg: 0,
    speedKt: 0, throttle: 0, verticalSpeedMs: 0,
    flapsDown: false, gearDown: true, onGround: true,
    fuelKg: 92, damage: 0, engineOut: false, propAngle: 0,
    stallWarning: false, overspeedWarning: false, smokeTrail: 0,
  };
}

function placeAircraftInFlight(plane, x, z, alt, headingDeg, speedKt, throttle) {
  plane.x = x; plane.z = z; plane.alt = alt;
  plane.headingDeg = headingDeg; plane.speedKt = speedKt;
  plane.throttle = throttle; plane.onGround = false;
  plane.pitchDeg = 2; plane.bankDeg = 0; plane.gearDown = false;
  plane.verticalSpeedMs = 0;
  return plane;
}

function stallSpeedKt(plane) {
  const base = plane.flapsDown ? PLANE_LIMITS.stallFlapsKt : PLANE_LIMITS.stallKt;
  return base + Math.abs(plane.bankDeg) * 0.16; /* turning raises the stall */
}

function stepFlightModel(plane, controls, weather, dt, timeSec) {
  const events = [];
  if (plane.engineOut) plane.throttle = Math.max(0, plane.throttle - dt * 0.8);
  else plane.throttle = clampNumber(plane.throttle + controls.throttleDelta * dt, 0, 1);

  const authority = clampNumber(plane.speedKt / 95, 0.12, 1.15);
  const targetBank = controls.bankInput * PLANE_LIMITS.maxBankDeg;
  plane.bankDeg += (targetBank - plane.bankDeg) * Math.min(1, dt * 3.4 * authority + dt * 0.6);
  const targetPitch = controls.pitchInput * PLANE_LIMITS.maxPitchDeg;
  plane.pitchDeg += (targetPitch - plane.pitchDeg) * Math.min(1, dt * 2.6 * authority + dt * 0.4);
  if (plane.onGround && plane.speedKt < PLANE_LIMITS.rotateKt) plane.pitchDeg = Math.min(plane.pitchDeg, 1);

  /* Turbulence and gusts shove the airframe; the pilot answers. */
  const turb = weather.turbulence;
  if (!plane.onGround && turb > 0) {
    plane.bankDeg += Math.sin(timeSec * 2.7 + plane.x * 0.001) * turb * dt * 13;
    plane.pitchDeg += Math.sin(timeSec * 3.9 + plane.z * 0.0013) * turb * dt * 7;
  }

  const dragKt = (plane.flapsDown ? 13 : 0) + (plane.gearDown ? 7 : 0)
    + Math.abs(plane.bankDeg) * 0.12 + Math.max(0, plane.pitchDeg) * 0.55;
  const thrustKt = plane.engineOut || plane.fuelKg <= 0 ? 0 : plane.throttle * 128;
  const gravityKt = -Math.sin(plane.pitchDeg * Math.PI / 180) * 46;
  let accelKt = thrustKt + gravityKt - dragKt - (plane.speedKt - 58) * 0.34;
  if (plane.onGround) accelKt -= controls.braking ? 26 : 3.2;
  plane.speedKt = clampNumber(plane.speedKt + accelKt * dt, 0, PLANE_LIMITS.maxKt + 26);

  plane.stallWarning = !plane.onGround && plane.speedKt < stallSpeedKt(plane) + 7;
  plane.overspeedWarning = plane.speedKt > PLANE_LIMITS.maxKt;
  if (plane.overspeedWarning) plane.damage = Math.min(100, plane.damage + dt * 2.2);

  const stalled = !plane.onGround && plane.speedKt < stallSpeedKt(plane);
  const liftFactor = stalled ? 0.25 : clampNumber(plane.speedKt / 82, 0.35, 1.25);
  let vertical = Math.sin(plane.pitchDeg * Math.PI / 180) * plane.speedKt * KNOTS_TO_METRES * liftFactor;
  if (stalled) vertical -= (stallSpeedKt(plane) - plane.speedKt) * 0.55;
  if (!plane.onGround && plane.flapsDown) vertical += 0.55;
  plane.verticalSpeedMs = plane.onGround ? 0 : vertical;

  /* Coordinated turn: bank is what turns the nose, rudder only trims. */
  if (!plane.onGround) {
    const turnRate = Math.tan(plane.bankDeg * Math.PI / 180) * 9.81
      / Math.max(18, plane.speedKt * KNOTS_TO_METRES) * 180 / Math.PI;
    plane.headingDeg = angleWrapDeg(plane.headingDeg + turnRate * dt + controls.rudderInput * dt * 4);
  } else if (plane.speedKt > 4) {
    plane.headingDeg = angleWrapDeg(plane.headingDeg + controls.rudderInput * dt * 9
      + controls.bankInput * dt * 5);
  }

  const headingRad = plane.headingDeg * Math.PI / 180;
  const groundSpeedMs = plane.speedKt * KNOTS_TO_METRES;
  let vx = Math.sin(headingRad) * groundSpeedMs;
  let vz = Math.cos(headingRad) * groundSpeedMs;
  if (!plane.onGround) {
    const windRad = (weather.windFromDeg + 180) * Math.PI / 180;
    const gust = weather.gustKt * Math.max(0, Math.sin(timeSec * 0.9 + plane.x * 0.0006));
    const windMs = (weather.windKt + gust) * KNOTS_TO_METRES;
    vx += Math.sin(windRad) * windMs;
    vz += Math.cos(windRad) * windMs;
  }
  plane.x += vx * dt;
  plane.z += vz * dt;
  plane.alt += plane.verticalSpeedMs * dt;
  plane.alt = Math.min(plane.alt, PLANE_LIMITS.ceilingM);
  plane.propAngle += dt * (4 + plane.throttle * 46) * (plane.engineOut ? 0.12 : 1);

  if (!plane.engineOut && plane.fuelKg > 0) {
    plane.fuelKg = Math.max(0, plane.fuelKg - dt * (0.028 + plane.throttle * plane.throttle * 0.34));
    if (plane.fuelKg <= 0) events.push("fuel-empty");
  }
  plane.smokeTrail = plane.damage > 45 ? clampNumber((plane.damage - 45) / 55, 0, 1) : 0;
  return events;
}

/* What the ground does to the aeroplane: runway, field, water or hillside. */
function checkGroundContact(plane, refits) {
  const ground = terrainHeightAt(plane.x, plane.z);
  const gearHeight = 2.2;
  if (plane.onGround && plane.speedKt >= PLANE_LIMITS.rotateKt && plane.pitchDeg > 3) {
    plane.onGround = false;
    plane.verticalSpeedMs = 2.4;
    return { kind: "liftoff" };
  }
  if (plane.alt > ground + gearHeight) return null;
  if (plane.onGround) {
    plane.alt = Math.max(plane.alt, ground + gearHeight);
    return null;
  }
  let nearestField = null, nearestInfo = null;
  for (const field of AIRFIELDS) {
    const info = distanceToRunwayCentreline(field, plane.x, plane.z);
    if (Math.abs(info.along) <= field.length / 2 && Math.abs(info.across) <= field.width / 2 + 7) {
      nearestField = field; nearestInfo = info; break;
    }
  }
  const sinkMs = -plane.verticalSpeedMs;
  const headingError = nearestField
    ? Math.min(Math.abs(angleDiffDeg(plane.headingDeg, nearestField.headingDeg)),
               Math.abs(angleDiffDeg(plane.headingDeg, nearestField.headingDeg + 180))) : 90;
  const grade = gradeTouchdown(plane, nearestField, sinkMs, headingError, refits);
  plane.alt = ground + gearHeight;
  plane.onGround = true;
  plane.pitchDeg = Math.min(plane.pitchDeg, 2);
  plane.bankDeg *= 0.3;
  plane.damage = Math.min(100, plane.damage + grade.damage);
  return { kind: "touchdown", field: nearestField, info: nearestInfo, grade, sinkMs, headingError };
}

function gradeTouchdown(plane, field, sinkMs, headingErrorDeg, refits) {
  const gearFactor = refits && refits.gear ? 0.5 : 1;
  if (isOverLakeWater(plane.x, plane.z) && !field) {
    return { verdict: "ditched", title: "DITCHED IN THE LAKE", damage: 55 * gearFactor,
             detail: "The Kite-9 bellied onto the crater lake and slewed to a stop among the boats." };
  }
  if (!field) {
    const gentle = sinkMs < 2.2 && plane.gearDown && plane.speedKt < 78;
    return gentle
      ? { verdict: "field", title: "ROUGH FIELD LANDING", damage: 14 * gearFactor,
          detail: "You put her down in a terrace field. Bent, breathless, but whole." }
      : { verdict: "crash", title: "CRASHED INTO THE TERRAIN", damage: 100,
          detail: "The hillside arrived faster than the flare. The airframe is a write-off." };
  }
  if (!plane.gearDown) {
    return { verdict: "belly", title: "GEAR-UP BELLY LANDING", damage: 38 * gearFactor,
             detail: "Sparks, a torn belly pan, and a very quiet walk back to the hangar." };
  }
  if (sinkMs > 5.2 || Math.abs(plane.bankDeg) > 16 || plane.speedKt > 128) {
    return { verdict: "crash", title: "CRASHED ON THE RUNWAY", damage: 100,
             detail: "Too fast, too steep or too banked: the gear folded and the nose dug in." };
  }
  if (sinkMs > 3.1 || headingErrorDeg > 14) {
    return { verdict: "hard", title: "HARD LANDING", damage: 16 * gearFactor,
             detail: "A thump that rattled every rivet. The gear legs will need straightening." };
  }
  if (sinkMs < 1.15 && headingErrorDeg < 6 && plane.speedKt < 92) {
    return { verdict: "greased", title: "GREASED IT", damage: 0,
             detail: "The wheels kissed the strip and rolled out straight. The tower applauded." };
  }
  return { verdict: "firm", title: "FIRM ARRIVAL", damage: 4 * gearFactor,
           detail: "Down, rolling, and pointed the right way. A working pilot's landing." };
}

function crosswindComponentKt(weather, field) {
  const diff = (weather.windFromDeg - field.headingDeg) * Math.PI / 180;
  return Math.abs(Math.sin(diff)) * weather.windKt;
}
