"use strict";
/* Chase-camera renderer: sky, sun and moon, cloud deck, the terraced ground
   grid, runways with lit edges, rings, villages, vents and weather. */

let CAMERA = null;
const scatterCache = new Map();

function makeChaseCamera(plane, width, height, viewMode) {
  const headingRad = plane.headingDeg * Math.PI / 180;
  const pitchRad = ((viewMode === "cockpit" ? plane.pitchDeg : plane.pitchDeg * 0.55) - 3.2) * Math.PI / 180;
  const back = viewMode === "cockpit" ? 2 : 30;
  const up = viewMode === "cockpit" ? 3.4 : 10.5;
  const camX = plane.x - Math.sin(headingRad) * back;
  const camZ = plane.z - Math.cos(headingRad) * back;
  const camY = plane.alt + up;
  const right = { x: Math.cos(headingRad), y: 0, z: -Math.sin(headingRad) };
  const forward = { x: Math.sin(headingRad) * Math.cos(pitchRad), y: Math.sin(pitchRad), z: Math.cos(headingRad) * Math.cos(pitchRad) };
  const upVec = { x: -Math.sin(headingRad) * Math.sin(pitchRad), y: Math.cos(pitchRad), z: -Math.cos(headingRad) * Math.sin(pitchRad) };
  const focal = height * 0.92;
  const rollRad = -plane.bankDeg * 0.32 * Math.PI / 180;
  const cosRoll = Math.cos(rollRad), sinRoll = Math.sin(rollRad);
  CAMERA = {
    x: camX, y: camY, z: camZ, headingRad, focal, width, height,
    project(x, y, z) {
      const dx = x - camX, dy = y - camY, dz = z - camZ;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * upVec.x + dy * upVec.y + dz * upVec.z;
      const cz = dx * forward.x + dy * forward.y + dz * forward.z;
      if (cz < 3) return null;
      let sx = width / 2 + (cx / cz) * focal;
      let sy = height * 0.47 - (cy / cz) * focal;
      const ox = sx - width / 2, oy = sy - height * 0.47;
      sx = width / 2 + ox * cosRoll - oy * sinRoll;
      sy = height * 0.47 + ox * sinRoll + oy * cosRoll;
      /* Clamp wild projections so foreground facets still rasterise. */
      sx = clampNumber(sx, -2600, width + 2600);
      sy = clampNumber(sy, -2600, height + 2600);
      return { sx, sy, cz, scale: focal / cz };
    },
  };
  return CAMERA;
}

function fogBlendColour(rgb, distanceM, weather) {
  const fogAmount = clampNumber(1 - Math.exp(-distanceM / (5200 - weather.fog * 3400)), 0, 0.92);
  const fogRgb = hexToRgb(weather.skyHorizon);
  return [lerpNumber(rgb[0], fogRgb[0], fogAmount) | 0,
          lerpNumber(rgb[1], fogRgb[1], fogAmount) | 0,
          lerpNumber(rgb[2], fogRgb[2], fogAmount) | 0];
}
function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function rgbCss(rgb, alpha) {
  return alpha === undefined ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

function drawSkySunAndStars(ctx, plane, weather, timeSec, width, height) {
  const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  gradient.addColorStop(0, weather.skyTop);
  gradient.addColorStop(1, weather.skyHorizon);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  if (weather.night > 0.3) {
    ctx.fillStyle = `rgba(255,255,240,${0.85 * weather.night})`;
    for (let i = 0; i < 150; i++) {
      const sx = hash2(i, 77) * width, sy = hash2(i, 131) * height * 0.5;
      const twinkle = 0.6 + 0.4 * Math.sin(timeSec * 2 + i);
      ctx.globalAlpha = twinkle * weather.night;
      ctx.fillRect(sx, sy, hash2(i, 7) > 0.9 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  /* Sun or moon placed by azimuth relative to the nose. */
  const relAzimuth = angleDiffDeg(weather.sunAzimuthDeg, plane.headingDeg) * Math.PI / 180;
  if (Math.abs(relAzimuth) < 1.25) {
    const sx = width / 2 + Math.tan(relAzimuth) * CAMERA.focal;
    const sy = height * 0.47 - Math.tan(weather.sunElevation - plane.pitchDeg * 0.55 * Math.PI / 180) * CAMERA.focal * 0.62;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, weather.night > 0.6 ? 90 : 230);
    glow.addColorStop(0, weather.night > 0.6 ? "rgba(220,232,255,0.9)" : "rgba(255,214,140,0.95)");
    glow.addColorStop(0.25, weather.night > 0.6 ? "rgba(160,190,255,0.28)" : "rgba(255,170,90,0.4)");
    glow.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 240, sy - 240, 480, 480);
    ctx.beginPath();
    ctx.arc(sx, sy, weather.night > 0.6 ? 26 : 34, 0, Math.PI * 2);
    ctx.fillStyle = weather.night > 0.6 ? "#e8efff" : "#fff3cf";
    ctx.fill();
    if (weather.night > 0.6) {
      ctx.beginPath(); ctx.arc(sx + 11, sy - 6, 21, 0, Math.PI * 2);
      ctx.fillStyle = weather.skyTop; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
    }
  }
}

function drawCloudDeck(ctx, plane, weather, timeSec) {
  const cell = 850, range = 4;
  const baseX = Math.floor(plane.x / cell), baseZ = Math.floor(plane.z / cell);
  const puffs = [];
  for (let ix = baseX - range; ix <= baseX + range; ix++) {
    for (let iz = baseZ - range; iz <= baseZ + range; iz++) {
      const roll = hash2(ix * 3 + 19, iz * 3 + 23);
      if (roll > weather.cloudCover + 0.25) continue;
      const drift = (timeSec * (3 + weather.windKt * 0.35)) % cell;
      const x = ix * cell + hash2(ix, iz) * 520 + drift * 0.4;
      const z = iz * cell + hash2(iz, ix + 9) * 520;
      const y = 720 + hash2(ix + 4, iz + 4) * 340;
      const point = CAMERA.project(x, y, z);
      if (point && point.cz > 500) puffs.push({ point, roll, seed: hash2(ix * 9, iz * 9) });
    }
  }
  puffs.sort((a, b) => b.point.cz - a.point.cz);
  for (const puff of puffs) {
    const w = clampNumber(340 * puff.point.scale, 30, 460);
    const dark = weather.rain > 0 ? 0.42 : 1 - weather.night * 0.72;
    const shade = Math.round((weather.rain > 0 ? 96 : 246) * dark);
    ctx.fillStyle = `rgba(${shade},${shade + (weather.rain ? 6 : 2)},${shade + (weather.rain ? 14 : 8)},${0.5 + weather.cloudCover * 0.4})`;
    for (let lobe = 0; lobe < 6; lobe++) {
      const lx = puff.point.sx + (hash2(lobe, puff.seed * 100 | 0) - 0.5) * w * 1.25;
      const ly = puff.point.sy + (hash2(lobe + 30, puff.seed * 100 | 0) - 0.5) * w * 0.24;
      const lr = w * (0.22 + hash2(lobe + 60, puff.seed * 100 | 0) * 0.2);
      ctx.beginPath(); ctx.ellipse(lx, ly, lr, lr * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(120,110,118,${0.16 * dark})`;
    ctx.beginPath(); ctx.ellipse(puff.point.sx, puff.point.sy + w * 0.13, w * 0.46, w * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/* The ground itself: a camera-centred grid of coloured facets. */
function drawTerracedGround(ctx, plane, weather) {
  const rows = [], rowCount = 38, colCount = 37;
  const fwdX = Math.sin(CAMERA.headingRad), fwdZ = Math.cos(CAMERA.headingRad);
  const rightX = Math.cos(CAMERA.headingRad), rightZ = -Math.sin(CAMERA.headingRad);
  for (let row = 0; row < rowCount; row++) {
    const dist = 24 * Math.pow(1.195, row);
    const spacing = dist * 0.145 + 7;
    const line = [];
    for (let col = 0; col < colCount; col++) {
      const lateral = (col - (colCount - 1) / 2) * spacing;
      const x = CAMERA.x + fwdX * dist + rightX * lateral;
      const z = CAMERA.z + fwdZ * dist + rightZ * lateral;
      const h = terrainHeightAt(x, z);
      line.push({ x, z, h, dist, point: CAMERA.project(x, h, z) });
    }
    rows.push(line);
  }
  for (let row = rowCount - 2; row >= 0; row--) {
    for (let col = 0; col < colCount - 1; col++) {
      const a = rows[row][col], b = rows[row][col + 1], c = rows[row + 1][col + 1], d = rows[row + 1][col];
      if (!a.point || !b.point || !c.point || !d.point) continue;
      const midH = (a.h + b.h + c.h + d.h) / 4;
      const slope = Math.abs(c.h - a.h) / Math.max(12, c.dist - a.dist)
                  + Math.abs(b.h - a.h) / Math.max(12, (b.dist * 0.145));
      const midX = (a.x + c.x) / 2, midZ = (a.z + c.z) / 2;
      const colour = fogBlendColour(terrainColourAt(midX, midZ, midH, slope, weather), a.dist, weather);
      ctx.fillStyle = rgbCss(colour);
      ctx.beginPath();
      ctx.moveTo(a.point.sx, a.point.sy); ctx.lineTo(b.point.sx, b.point.sy);
      ctx.lineTo(c.point.sx, c.point.sy); ctx.lineTo(d.point.sx, d.point.sy);
      ctx.closePath(); ctx.fill();
      if (row < 9 && slope > 0.16) { /* terrace riser shadow line */
        ctx.strokeStyle = "rgba(60,40,24,0.35)"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(a.point.sx, a.point.sy); ctx.lineTo(b.point.sx, b.point.sy); ctx.stroke();
      }
    }
  }
  /* Irrigation circles and the approach road on the salt pan. */
  drawGroundRoadsAndFields(ctx, weather);
}

function drawGroundRoadsAndFields(ctx, weather) {
  ctx.lineCap = "round";
  const roadPoints = [[90, -2400], [70, -1200], [95, -420], [150, 300], [420, 1100], [900, 1900], [1750, 2250], [2250, 2350]];
  ctx.strokeStyle = `rgba(92,72,52,${0.85 - weather.night * 0.4})`;
  for (let i = 0; i < roadPoints.length - 1; i++) {
    const a = roadPoints[i], b = roadPoints[i + 1];
    const pa = CAMERA.project(a[0], terrainHeightAt(a[0], a[1]) + 1, a[1]);
    const pb = CAMERA.project(b[0], terrainHeightAt(b[0], b[1]) + 1, b[1]);
    if (!pa || !pb) continue;
    ctx.lineWidth = clampNumber(11 * pa.scale, 1, 15);
    ctx.beginPath(); ctx.moveTo(pa.sx, pa.sy); ctx.lineTo(pb.sx, pb.sy); ctx.stroke();
  }
  for (const circle of [[-950, -1500, 260], [1050, -1750, 300], [-1450, -350, 220], [1250, 250, 240]]) {
    const centre = CAMERA.project(circle[0], terrainHeightAt(circle[0], circle[1]) + 1, circle[1]);
    if (!centre || centre.cz > 4200) continue;
    ctx.fillStyle = `rgba(84,150,78,${0.2 - weather.night * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(centre.sx, centre.sy, circle[2] * centre.scale, circle[2] * centre.scale * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(70,130,70,${0.65 - weather.night * 0.45})`;
    ctx.lineWidth = clampNumber(9 * centre.scale, 1, 8);
    ctx.beginPath();
    ctx.ellipse(centre.sx, centre.sy, circle[2] * centre.scale, circle[2] * centre.scale * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRunwayWithLights(ctx, field, weather, timeSec, refits) {
  const frame = runwayFrame(field), elev = fieldElevation(field);
  const halfL = field.length / 2, halfW = field.width / 2;
  const corner = (along, across) => CAMERA.project(
    field.x + frame.fx * along + frame.rx * across, elev + 0.6,
    field.z + frame.fz * along + frame.rz * across);
  const corners = [corner(-halfL, -halfW), corner(-halfL, halfW), corner(halfL, halfW), corner(halfL, -halfW)];
  if (corners.some((p) => !p)) {
    /* Still draw the edge lights when part of the strip is behind us. */
  } else {
    const surface = field.surface === "salt" ? [196, 188, 168] : field.surface === "grass" ? [96, 140, 74] : [128, 112, 96];
    ctx.fillStyle = rgbCss(fogBlendColour(surface, corners[0].cz, weather));
    ctx.beginPath();
    corners.forEach((p, i) => i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,252,240,0.9)"; ctx.lineWidth = 2; ctx.stroke();
    /* Threshold piano keys and centreline dashes. */
    ctx.fillStyle = "rgba(255,252,240,0.95)";
    for (const endSign of [-1, 1]) {
      for (let bar = -2; bar <= 2; bar++) {
        const a = corner(endSign * (halfL - 26), bar * halfW * 0.34);
        const b = corner(endSign * (halfL - 78), bar * halfW * 0.34);
        if (a && b) {
          ctx.lineWidth = clampNumber(4.4 * a.scale, 1, 9); ctx.strokeStyle = "rgba(255,252,240,0.95)";
          ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
        }
      }
    }
    for (let dash = -halfL + 110; dash < halfL - 90; dash += 92) {
      const a = corner(dash, 0), b = corner(dash + 46, 0);
      if (a && b) {
        ctx.lineWidth = clampNumber(2.6 * a.scale, 1, 6); ctx.strokeStyle = "rgba(255,240,190,0.95)";
        ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
      }
    }
    const numberPoint = corner(-halfL + 150, 0);
    if (numberPoint && numberPoint.cz < 2600) {
      ctx.fillStyle = "rgba(255,252,240,0.95)";
      ctx.font = `900 ${clampNumber(30 * numberPoint.scale, 8, 54)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(field.headingDeg === 90 ? "09" : "36", numberPoint.sx, numberPoint.sy);
    }
  }
  /* Edge lights: amber jewels that take over at dusk and night. */
  const lampBoost = (refits && refits.lamps) ? 1.7 : 1;
  const litAmount = clampNumber(0.35 + weather.night + weather.rain * 0.4, 0, 1.4) * lampBoost;
  for (let along = -halfL; along <= halfL; along += 82) {
    for (const side of [-1, 1]) {
      const p = corner(along, side * (halfW + 5));
      if (!p || p.cz > 5200) continue;
      const radius = clampNumber(1.15 * p.scale, 1.1, 5.5);
      if (litAmount > 0.55) {
        const glow = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, radius * 5);
        glow.addColorStop(0, `rgba(255,196,92,${0.55 * litAmount})`);
        glow.addColorStop(1, "rgba(255,196,92,0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.sx, p.sy, radius * 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath(); ctx.arc(p.sx, p.sy, radius, 0, Math.PI * 2); ctx.fill();
    }
  }
  /* PAPI glidepath lights beside the near threshold. */
  const papiBase = corner(-halfL + 120, -(halfW + 26));
  if (papiBase && papiBase.cz < 3200) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < 2 ? "#ffffff" : "#ff4444";
      ctx.beginPath();
      ctx.arc(papiBase.sx + i * clampNumber(7 * papiBase.scale, 3, 16), papiBase.sy, clampNumber(1.6 * papiBase.scale, 1.6, 6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawObjectiveRing(ctx, objective, isNext, weather, timeSec, refits) {
  const point = CAMERA.project(objective.x, objective.alt, objective.z);
  if (!point) return;
  const radiusPx = clampNumber(objective.radius * point.scale, isNext ? 15 : 8, 330);
  const pulse = isNext ? 1 + Math.sin(timeSec * 4.2) * 0.045 : 1;
  const lampBoost = (refits && refits.lamps) ? 1.5 : 1;
  ctx.save();
  ctx.translate(point.sx, point.sy);
  if (isNext) {
    const glow = ctx.createRadialGradient(0, 0, radiusPx * 0.7, 0, 0, radiusPx * 1.45);
    glow.addColorStop(0, `rgba(255,196,64,${0.34 * lampBoost})`);
    glow.addColorStop(1, "rgba(255,196,64,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, radiusPx * 1.45, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = clampNumber(radiusPx * 0.085, 3, 17);
  ctx.strokeStyle = isNext ? "#ffc53d" : "rgba(94,220,205,0.75)";
  ctx.beginPath(); ctx.arc(0, 0, radiusPx * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = clampNumber(radiusPx * 0.03, 1.5, 6);
  ctx.strokeStyle = isNext ? "#fff2c4" : "rgba(220,255,250,0.8)";
  ctx.beginPath(); ctx.arc(0, 0, radiusPx * pulse * 0.93, 0, Math.PI * 2); ctx.stroke();
  /* Rim lamps and pennant flags make the ring read when shrunk. */
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + timeSec * (isNext ? 0.7 : 0.2);
    const lx = Math.cos(a) * radiusPx * pulse, ly = Math.sin(a) * radiusPx * pulse;
    ctx.fillStyle = i % 2 ? "#ffdf8a" : "#ff8a3d";
    ctx.beginPath(); ctx.arc(lx, ly, clampNumber(radiusPx * 0.045, 2, 8), 0, Math.PI * 2); ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#e64533";
    ctx.beginPath();
    ctx.moveTo(side * radiusPx * pulse, -radiusPx * 0.12);
    ctx.lineTo(side * radiusPx * 1.34, -radiusPx * 0.02 + Math.sin(timeSec * 6 + side) * 3);
    ctx.lineTo(side * radiusPx * pulse, radiusPx * 0.1);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (isNext && point.cz > 240) {
    ctx.font = "800 17px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(20,16,8,0.72)";
    const label = `${Math.round(point.cz)} m`;
    ctx.fillRect(point.sx - 42, point.sy - radiusPx - 34, 84, 24);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(label, point.sx, point.sy - radiusPx - 17);
  }
}

function drawDropZoneAndFire(ctx, objective, weather, timeSec) {
  const groundY = terrainHeightAt(objective.x, objective.z);
  const centre = CAMERA.project(objective.x, groundY + 2, objective.z);
  if (!centre) return;
  const radiusPx = clampNumber(objective.radius * centre.scale, 12, 420);
  ctx.save();
  ctx.translate(centre.sx, centre.sy);
  ctx.strokeStyle = "#ffcf4d"; ctx.lineWidth = clampNumber(radiusPx * 0.05, 2.5, 10);
  ctx.setLineDash([16, 11]); ctx.lineDashOffset = -timeSec * 40;
  ctx.beginPath(); ctx.ellipse(0, 0, radiusPx, radiusPx * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(255,120,70,0.9)";
  ctx.beginPath(); ctx.ellipse(0, 0, radiusPx * 0.45, radiusPx * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  if (objective.cargo === "water load") {
    /* Terrace fire: flame tongues and a leaning smoke column. */
    for (let i = 0; i < 26; i++) {
      const fx = objective.x + (hash2(i, 41) - 0.5) * 260;
      const fz = objective.z + (hash2(i, 43) - 0.5) * 160;
      const fy = terrainHeightAt(fx, fz);
      const p = CAMERA.project(fx, fy + 8 + Math.sin(timeSec * 7 + i * 2) * 5, fz);
      if (!p) continue;
      const flameH = clampNumber(30 * p.scale, 3, 64);
      ctx.fillStyle = i % 3 ? "rgba(255,116,32,0.92)" : "rgba(255,196,64,0.95)";
      ctx.beginPath();
      ctx.moveTo(p.sx - flameH * 0.3, p.sy);
      ctx.lineTo(p.sx, p.sy - flameH);
      ctx.lineTo(p.sx + flameH * 0.3, p.sy);
      ctx.closePath(); ctx.fill();
    }
    for (let puff = 0; puff < 9; puff++) {
      const rise = ((timeSec * 26 + puff * 47) % 420);
      const p = CAMERA.project(objective.x + rise * 0.42, groundY + 30 + rise, objective.z - rise * 0.12);
      if (!p) continue;
      const r = clampNumber((26 + rise * 0.16) * p.scale, 4, 90);
      ctx.fillStyle = `rgba(52,48,50,${0.42 - rise / 1400})`;
      ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  /* Beacon column of light so the zone reads from altitude. */
  const top = CAMERA.project(objective.x, groundY + 260, objective.z);
  if (top) {
    ctx.strokeStyle = "rgba(255,207,77,0.4)";
    ctx.lineWidth = clampNumber(7 * centre.scale, 2, 16);
    ctx.beginPath(); ctx.moveTo(centre.sx, centre.sy); ctx.lineTo(top.sx, top.sy); ctx.stroke();
  }
}

/* Villages, pines, vents, turbines and landmarks as shaded billboards. */
function collectVisibleScatter(plane) {
  const cell = 110, range = 23;
  const baseX = Math.floor(plane.x / cell), baseZ = Math.floor(plane.z / cell);
  const visible = [];
  for (let ix = baseX - range; ix <= baseX + range; ix++) {
    for (let iz = baseZ - range; iz <= baseZ + range; iz++) {
      const key = ix + ":" + iz;
      let object = scatterCache.get(key);
      if (object === undefined) {
        object = scatterObjectInCell(ix, iz);
        if (scatterCache.size > 9000) scatterCache.clear();
        scatterCache.set(key, object);
      }
      if (object) visible.push(object);
    }
  }
  for (const mark of FIXED_LANDMARKS) visible.push(mark);
  const projected = [];
  for (const object of visible) {
    const point = CAMERA.project(object.x, object.y, object.z);
    if (point && point.cz > 58 && point.cz < 3600 && point.sx > -260 && point.sx < CAMERA.width + 260) {
      projected.push({ object, point });
    }
  }
  projected.sort((a, b) => b.point.cz - a.point.cz);
  return projected;
}

function drawScatterObjects(ctx, plane, weather, timeSec) {
  const items = collectVisibleScatter(plane);
  for (const { object, point } of items) {
    const s = point.scale, hPx = object.size * s;
    if (hPx < 2.2 && object.kind === "pine") continue;
    const nightDim = 1 - weather.night * 0.55;
    ctx.save();
    ctx.translate(point.sx, point.sy);
    if (object.kind === "pine") {
      ctx.fillStyle = `rgba(74,50,32,${nightDim})`;
      ctx.fillRect(-hPx * 0.035, -hPx * 0.22, hPx * 0.07, hPx * 0.22);
      const greens = ["#24513a", "#2d6244", "#38744e"];
      for (let tier = 0; tier < 3; tier++) {
        const tierW = hPx * (0.62 - tier * 0.16), tierY = -hPx * (0.18 + tier * 0.27);
        ctx.fillStyle = greens[tier];
        ctx.globalAlpha = nightDim;
        ctx.beginPath();
        ctx.moveTo(-tierW / 2, tierY); ctx.lineTo(0, tierY - hPx * 0.42); ctx.lineTo(tierW / 2, tierY);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (object.kind === "house" || object.kind === "barn") {
      const w = hPx * 1.5, wallH = hPx * 0.62;
      const walls = object.kind === "barn" ? "#9c4a34" : ["#e8dcc4", "#dcc7a4", "#cfe0da", "#e6c9b8"][(object.seed * 40 | 0) % 4];
      ctx.globalAlpha = nightDim;
      ctx.fillStyle = walls; ctx.fillRect(-w / 2, -wallH, w, wallH);
      ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(w * 0.18, -wallH, w * 0.32, wallH);
      ctx.fillStyle = object.kind === "barn" ? "#6e3426" : ["#a84a32", "#7a4a3a", "#54606e"][(object.seed * 31 | 0) % 3];
      ctx.beginPath();
      ctx.moveTo(-w * 0.58, -wallH); ctx.lineTo(0, -wallH - hPx * 0.52); ctx.lineTo(w * 0.58, -wallH);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      /* Lit windows: the village is awake, especially at night. */
      ctx.fillStyle = weather.night > 0.3 ? "#ffd98a" : "rgba(60,80,100,0.85)";
      const winW = Math.max(1.6, w * 0.13), winH = Math.max(1.6, wallH * 0.3);
      ctx.fillRect(-w * 0.34, -wallH * 0.72, winW, winH);
      ctx.fillRect(w * 0.12, -wallH * 0.72, winW, winH);
      if (weather.night > 0.3) {
        ctx.fillStyle = "rgba(255,205,110,0.25)";
        ctx.beginPath(); ctx.arc(0, -wallH * 0.55, w * 0.55, 0, Math.PI * 2); ctx.fill();
      }
    } else if (object.kind === "vent") {
      ctx.fillStyle = "rgba(226,222,210,0.9)";
      ctx.beginPath(); ctx.ellipse(0, 0, hPx * 0.5, hPx * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      for (let puff = 0; puff < 5; puff++) {
        const rise = ((timeSec * 18 + puff * 31 + object.seed * 90) % 150);
        const px = rise * 0.34 * s, py = -rise * s;
        const r = clampNumber((13 + rise * 0.2) * s, 2, 64);
        ctx.fillStyle = `rgba(245,248,250,${0.34 - rise / 560})`;
        ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.66, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (object.kind === "turbine") {
      ctx.strokeStyle = `rgba(232,236,240,${nightDim})`;
      ctx.lineWidth = clampNumber(2.4 * s, 1, 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hPx); ctx.stroke();
      ctx.save(); ctx.translate(0, -hPx); ctx.rotate(timeSec * 1.7 + object.seed * 9);
      ctx.lineWidth = clampNumber(1.8 * s, 1, 5);
      for (let blade = 0; blade < 3; blade++) {
        ctx.rotate(Math.PI * 2 / 3);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hPx * 0.42); ctx.stroke();
      }
      ctx.restore();
      if (Math.sin(timeSec * 2.4 + object.seed * 20) > 0.4) {
        ctx.fillStyle = "#ff5544";
        ctx.beginPath(); ctx.arc(0, -hPx, clampNumber(1.7 * s, 1.4, 5), 0, Math.PI * 2); ctx.fill();
      }
    } else if (object.kind === "tower") {
      ctx.strokeStyle = `rgba(70,66,72,${nightDim})`;
      ctx.lineWidth = clampNumber(1.7 * s, 1, 4.5);
      ctx.beginPath();
      ctx.moveTo(-hPx * 0.2, 0); ctx.lineTo(0, -hPx); ctx.lineTo(hPx * 0.2, 0);
      ctx.moveTo(-hPx * 0.14, -hPx * 0.38); ctx.lineTo(hPx * 0.14, -hPx * 0.38);
      ctx.moveTo(-hPx * 0.08, -hPx * 0.7); ctx.lineTo(hPx * 0.08, -hPx * 0.7);
      ctx.stroke();
      ctx.fillStyle = "#e8e2d4"; ctx.globalAlpha = nightDim;
      ctx.fillRect(-hPx * 0.17, -hPx * 1.06, hPx * 0.34, hPx * 0.16);
      ctx.globalAlpha = 1;
      if (Math.sin(timeSec * 3 + object.seed * 30) > 0) {
        ctx.fillStyle = "#ff4438";
        ctx.beginPath(); ctx.arc(0, -hPx * 1.14, clampNumber(1.8 * s, 1.5, 5.5), 0, Math.PI * 2); ctx.fill();
      }
    } else if (object.kind === "hangar") {
      const w = hPx * 2.1, wallH = hPx * 0.78;
      ctx.globalAlpha = nightDim;
      ctx.fillStyle = "#8a94a0"; ctx.fillRect(-w / 2, -wallH, w, wallH);
      ctx.fillStyle = "#5d6874";
      ctx.beginPath(); ctx.ellipse(0, -wallH, w / 2, hPx * 0.42, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#39424c"; ctx.fillRect(-w * 0.34, -wallH * 0.92, w * 0.68, wallH * 0.92);
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1.4;
      for (let rib = -3; rib <= 3; rib++) {
        ctx.beginPath(); ctx.moveTo(rib * w * 0.11, -wallH * 0.92); ctx.lineTo(rib * w * 0.11, 0); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (object.kind === "boat") {
      ctx.globalAlpha = nightDim;
      ctx.fillStyle = "#e8e2d2";
      ctx.beginPath();
      ctx.moveTo(-hPx, -hPx * 0.16); ctx.lineTo(hPx, -hPx * 0.16); ctx.lineTo(hPx * 0.62, hPx * 0.12); ctx.lineTo(-hPx * 0.62, hPx * 0.12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#c8542e"; ctx.fillRect(-hPx * 0.1, -hPx * 0.62, hPx * 0.2, hPx * 0.48);
      ctx.strokeStyle = "#f4f6f8"; ctx.lineWidth = clampNumber(1.6 * s, 1, 4);
      ctx.beginPath(); ctx.moveTo(0, -hPx * 0.16); ctx.lineTo(0, -hPx * 1.5); ctx.stroke();
      ctx.fillStyle = "rgba(250,250,246,0.95)";
      ctx.beginPath(); ctx.moveTo(0, -hPx * 1.5); ctx.lineTo(hPx * 0.72, -hPx * 0.2); ctx.lineTo(0, -hPx * 0.2); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (object.kind === "windsock") {
      ctx.strokeStyle = "#e8e8e8"; ctx.lineWidth = clampNumber(1.6 * s, 1, 4);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -hPx); ctx.stroke();
      const flap = Math.sin(timeSec * 5) * hPx * 0.08;
      ctx.fillStyle = "#ff7a2e";
      ctx.beginPath();
      ctx.moveTo(0, -hPx); ctx.lineTo(hPx * 1.5, -hPx * 0.86 + flap); ctx.lineTo(0, -hPx * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(hPx * 0.5, -hPx * 0.95 + flap * 0.4); ctx.lineTo(hPx * 0.85, -hPx * 0.9 + flap * 0.6); ctx.lineTo(hPx * 0.5, -hPx * 0.8);
      ctx.closePath(); ctx.fill();
    } else if (object.kind === "parked") {
      ctx.globalAlpha = nightDim;
      ctx.fillStyle = "#d8542e";
      ctx.beginPath(); ctx.ellipse(0, -hPx * 0.34, hPx * 1.15, hPx * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#2e6ea8";
      ctx.beginPath(); ctx.ellipse(0, -hPx * 0.4, hPx * 1.5, hPx * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#22303c";
      ctx.beginPath(); ctx.ellipse(hPx * 0.28, -hPx * 0.5, hPx * 0.34, hPx * 0.17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (object.kind === "observatory" || object.kind === "lighthouse") {
      const w = hPx * (object.kind === "lighthouse" ? 0.52 : 1.25);
      ctx.globalAlpha = nightDim;
      if (object.kind === "lighthouse") {
        for (let band = 0; band < 4; band++) {
          ctx.fillStyle = band % 2 ? "#e64533" : "#f2ede0";
          ctx.fillRect(-w / 2 + band * 1.2, -hPx * (band + 1) / 4, w - band * 2.4, hPx / 4);
        }
      } else {
        ctx.fillStyle = "#ddd6c4"; ctx.fillRect(-w / 2, -hPx * 0.62, w, hPx * 0.62);
        ctx.fillStyle = "#eef2f4";
        ctx.beginPath(); ctx.arc(0, -hPx * 0.62, w * 0.34, Math.PI, 0); ctx.fill();
        ctx.fillStyle = "#39424c"; ctx.fillRect(-w * 0.05, -hPx * 1.02, w * 0.1, hPx * 0.3);
      }
      ctx.globalAlpha = 1;
      const beamOn = weather.night > 0.25 || weather.rain > 0;
      if (beamOn && object.kind === "lighthouse") {
        const sweep = Math.sin(timeSec * 0.8 + object.seed * 8) * 0.7;
        const gradient = ctx.createLinearGradient(0, -hPx, Math.cos(sweep) * hPx * 7, -hPx + Math.sin(sweep) * hPx * 2);
        gradient.addColorStop(0, "rgba(255,240,180,0.5)");
        gradient.addColorStop(1, "rgba(255,240,180,0)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(0, -hPx);
        ctx.lineTo(Math.cos(sweep) * hPx * 7, -hPx - hPx * 0.55 + Math.sin(sweep) * hPx * 2);
        ctx.lineTo(Math.cos(sweep) * hPx * 7, -hPx + hPx * 0.55 + Math.sin(sweep) * hPx * 2);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(0, -hPx * (object.kind === "lighthouse" ? 1.02 : 0.8), clampNumber(2 * s, 1.6, 6), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBirdFlockAndTraffic(ctx, plane, weather, timeSec) {
  /* A kettle of swifts over the lake shore, and the mail plane on its circuit. */
  const flockX = -600 + Math.sin(timeSec * 0.07) * 700;
  const flockZ = 4300 + Math.cos(timeSec * 0.05) * 500;
  ctx.strokeStyle = weather.night > 0.5 ? "rgba(180,200,230,0.7)" : "rgba(34,42,52,0.85)";
  ctx.lineWidth = 2;
  for (let bird = 0; bird < 17; bird++) {
    const bx = flockX + (hash2(bird, 3) - 0.5) * 420 + Math.sin(timeSec * 0.6 + bird) * 26;
    const bz = flockZ + (hash2(bird, 5) - 0.5) * 420;
    const by = 430 + hash2(bird, 7) * 130 + Math.sin(timeSec * 1.8 + bird * 2.1) * 9;
    const p = CAMERA.project(bx, by, bz);
    if (!p || p.cz > 3800) continue;
    const wing = clampNumber(7 * p.scale, 2.5, 15);
    const flapY = Math.sin(timeSec * 9 + bird * 1.7) * wing * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.sx - wing, p.sy + flapY);
    ctx.quadraticCurveTo(p.sx, p.sy - wing * 0.3, p.sx + wing, p.sy + flapY);
    ctx.stroke();
  }
  const circuitAngle = timeSec * 0.045;
  const trafficX = WORLD.lakeCentre.x + Math.cos(circuitAngle) * 1250;
  const trafficZ = WORLD.lakeCentre.z + Math.sin(circuitAngle) * 900;
  const traffic = CAMERA.project(trafficX, 520, trafficZ);
  if (traffic && traffic.cz < 5200) {
    const w = clampNumber(21 * traffic.scale, 4, 54);
    ctx.save();
    ctx.translate(traffic.sx, traffic.sy);
    ctx.rotate(-0.22);
    ctx.fillStyle = weather.night > 0.5 ? "#9fb6d8" : "#f0e8da";
    ctx.beginPath(); ctx.ellipse(0, 0, w, w * 0.17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2e6ea8";
    ctx.beginPath(); ctx.ellipse(-w * 0.08, w * 0.05, w * 0.42, w * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#e64533";
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w * 1.18, -w * 0.34); ctx.lineTo(-w * 0.82, 0); ctx.closePath(); ctx.fill();
    if (Math.sin(timeSec * 6) > 0.55) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(0, 0, Math.max(2, w * 0.1), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawRainAndLightning(ctx, weather, timeSec, width, height) {
  if (weather.rain > 0) {
    ctx.strokeStyle = "rgba(190,215,240,0.5)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let drop = 0; drop < 210; drop++) {
      const speed = 900 + hash2(drop, 9) * 500;
      const x = (hash2(drop, 11) * (width + 240) + timeSec * 260) % (width + 240) - 120;
      const y = (hash2(drop, 13) * height + timeSec * speed) % (height + 60) - 30;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 26);
    }
    ctx.stroke();
    const bucket = Math.floor(timeSec * 0.45);
    if (hash2(bucket, 99) > 0.86 && (timeSec * 0.45) % 1 < 0.09) {
      ctx.fillStyle = "rgba(220,232,255,0.34)";
      ctx.fillRect(0, 0, width, height);
      const boltX = hash2(bucket, 55) * width * 0.8 + width * 0.1;
      ctx.strokeStyle = "rgba(255,255,240,0.95)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      let bx = boltX, by = 0;
      ctx.moveTo(bx, by);
      for (let seg = 0; seg < 7; seg++) {
        bx += (hash2(bucket * 10 + seg, 3) - 0.5) * 90;
        by += height * 0.075;
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
  }
}
