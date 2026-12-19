"use strict";
/* Lit instruments: big ALT / SPD / HDG numerals, compass tape, attitude ball,
   fuel-throttle-damage bars, mission card, minimap and objective arrow. */

function hudPanel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(10,16,22,${alpha === undefined ? 0.78 : alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = "rgba(255,197,61,0.75)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
}
function hudLabel(ctx, text, x, y, colour) {
  ctx.fillStyle = colour || "#9fd8e8";
  ctx.font = "800 15px Trebuchet MS, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(text, x, y);
}

function drawBigFlightNumerals(ctx, plane, weather, width) {
  const boxes = [
    { label: "SPD · KT", value: String(Math.round(plane.speedKt)), unit: "",
      warn: plane.stallWarning ? "#ff5544" : plane.overspeedWarning ? "#ffb03a" : "#ffffff" },
    { label: "ALT · FT", value: Math.round(plane.alt * 3.281).toLocaleString("en-US"), unit: "", warn: "#ffffff" },
    { label: "HDG", value: String(Math.round(angleWrapDeg(plane.headingDeg)) % 360).padStart(3, "0") + "°", unit: "", warn: "#ffffff" },
  ];
  boxes.forEach((box, i) => {
    const x = width - 486 + i * 162, y = 16;
    hudPanel(ctx, x, y, 152, 92);
    hudLabel(ctx, box.label, x + 14, y + 26, "#ffc53d");
    ctx.fillStyle = box.warn;
    ctx.font = "900 43px Trebuchet MS, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(box.value, x + 12, y + 72);
    if (box.unit) {
      ctx.font = "800 16px Trebuchet MS, sans-serif";
      ctx.fillStyle = "#9fd8e8";
      ctx.fillText(box.unit, x + 112, y + 72);
    }
  });
  /* Vertical speed and wind, tucked under the numerals. */
  hudPanel(ctx, width - 486, 116, 476, 40, 0.66);
  ctx.font = "800 18px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#d8f2fa"; ctx.textAlign = "left";
  const vsi = Math.round(plane.verticalSpeedMs * 196.85);
  ctx.fillText(`VSI ${vsi >= 0 ? "+" : ""}${vsi} ft/min`, width - 468, 142);
  ctx.fillStyle = "#ffd98a";
  ctx.fillText(`WIND ${String(Math.round(weather.windFromDeg)).padStart(3, "0")}°/${weather.windKt}kt`, width - 252, 142);
}

function drawCompassTape(ctx, plane, width) {
  const cx = width / 2, y = 16, w = 288, h = 56;
  hudPanel(ctx, cx - w / 2, y, w, h, 0.72);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2 + 4, y + 4, w - 8, h - 8, 9); ctx.clip();
  ctx.textAlign = "center";
  for (let offset = -70; offset <= 70; offset += 5) {
    const heading = angleWrapDeg(Math.round((plane.headingDeg + offset) / 5) * 5);
    const x = cx + angleDiffDeg(heading, plane.headingDeg) * 2.05;
    if (x < cx - w / 2 + 8 || x > cx + w / 2 - 8) continue;
    const cardinal = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" }[heading];
    ctx.strokeStyle = cardinal ? "#ffc53d" : "rgba(216,242,250,0.75)";
    ctx.lineWidth = cardinal ? 3 : 1.6;
    ctx.beginPath(); ctx.moveTo(x, y + h - 8); ctx.lineTo(x, y + h - (cardinal ? 24 : 16)); ctx.stroke();
    if (cardinal || heading % 30 === 0) {
      ctx.fillStyle = cardinal ? "#ffc53d" : "#d8f2fa";
      ctx.font = cardinal ? "900 23px Trebuchet MS, sans-serif" : "800 16px Trebuchet MS, sans-serif";
      ctx.fillText(cardinal || String(heading / 10).padStart(2, "0"), x, y + 27);
    }
  }
  ctx.restore();
  ctx.fillStyle = "#ffcf4d";
  ctx.beginPath();
  ctx.moveTo(cx - 10, y + h + 2); ctx.lineTo(cx + 10, y + h + 2); ctx.lineTo(cx, y + h - 12);
  ctx.closePath(); ctx.fill();
}

function drawMissionCard(ctx, game) {
  const sortie = game.sortie, objective = sortie.objectives[game.objectiveIndex];
  hudPanel(ctx, 16, 16, 356, 128);
  ctx.fillStyle = "#ffc53d";
  ctx.font = "900 19px Trebuchet MS, sans-serif"; ctx.textAlign = "left";
  ctx.fillText(sortie.name.toUpperCase(), 32, 46);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 18px Trebuchet MS, sans-serif";
  wrapHudText(ctx, objective ? objective.label : "Sortie complete", 32, 74, 326, 21, 2);
  ctx.fillStyle = "#9fd8e8";
  ctx.font = "800 16px Trebuchet MS, sans-serif";
  const done = game.objectiveIndex, total = sortie.objectives.length;
  let line = `OBJECTIVE ${Math.min(done + 1, total)}/${total}   PAY ${sortie.pay} cr`;
  if (game.timeLeftSec > 0) line += `   TIME ${Math.ceil(game.timeLeftSec)}s`;
  ctx.fillText(line, 32, 126);
  /* Objective pips. */
  sortie.objectives.forEach((obj, i) => {
    ctx.fillStyle = i < done ? "#2eff7a" : i === done ? "#ffc53d" : "rgba(200,220,235,0.4)";
    ctx.beginPath(); ctx.arc(356 - (total - 1 - i) * 17, 122, 6, 0, Math.PI * 2); ctx.fill();
  });
}

function wrapHudText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawAttitudeAndBars(ctx, plane, height) {
  const cx = 92, cy = height - 108, radius = 66;
  hudPanel(ctx, 14, height - 196, 322, 182, 0.72);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bankDeg * Math.PI / 180);
  const pitchPx = plane.pitchDeg * 2.6;
  ctx.fillStyle = "#3d7ea8"; ctx.fillRect(-radius, -radius + pitchPx, radius * 2, radius);
  ctx.fillStyle = "#8a6238"; ctx.fillRect(-radius, pitchPx, radius * 2, radius);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-radius, pitchPx); ctx.lineTo(radius, pitchPx); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.6;
  for (const rung of [-20, -10, 10, 20]) {
    const ry = pitchPx - rung * 2.6;
    ctx.beginPath(); ctx.moveTo(-24, ry); ctx.lineTo(24, ry); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "#ffc53d"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  /* Fixed aircraft symbol. */
  ctx.strokeStyle = "#ffcf4d"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy); ctx.lineTo(cx - 14, cy); ctx.lineTo(cx, cy + 9); ctx.lineTo(cx + 14, cy); ctx.lineTo(cx + 42, cy);
  ctx.stroke();
  ctx.fillStyle = "#ffcf4d";
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  hudLabel(ctx, "ATTITUDE", cx - 34, cy + radius + 22, "#9fd8e8");

  const bars = [
    { label: "FUEL", fraction: plane.fuelKg / 140, text: `${Math.round(plane.fuelKg)} kg`, colour: plane.fuelKg < 18 ? "#ff5544" : "#2eff7a" },
    { label: "THR", fraction: plane.throttle, text: `${Math.round(plane.throttle * 100)}%`, colour: "#ffc53d" },
    { label: "DMG", fraction: plane.damage / 100, text: `${Math.round(plane.damage)}%`, colour: plane.damage > 55 ? "#ff5544" : "#ff9a3d" },
  ];
  bars.forEach((bar, i) => {
    const x = 178, y = height - 172 + i * 44;
    hudLabel(ctx, bar.label, x, y + 5);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath(); ctx.roundRect(x + 52, y - 9, 96, 15, 5); ctx.fill();
    ctx.fillStyle = bar.colour;
    ctx.beginPath(); ctx.roundRect(x + 52, y - 9, Math.max(4, 96 * clampNumber(bar.fraction, 0, 1)), 15, 5); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.font = "800 15px Trebuchet MS, sans-serif";
    ctx.fillText(bar.text, x + 52, y + 22);
  });
  /* Flap and gear lamps. */
  const lamps = [
    { label: "FLAP", on: plane.flapsDown }, { label: "GEAR", on: plane.gearDown },
    { label: plane.engineOut ? "ENG OUT" : "ENG", on: !plane.engineOut },
  ];
  lamps.forEach((lamp, i) => {
    const x = 172 + i * 52, y = height - 34;
    ctx.fillStyle = lamp.on ? "#2eff7a" : "#ff5544";
    ctx.beginPath(); ctx.arc(x + 8, y - 5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d8f2fa"; ctx.font = "800 11px Trebuchet MS, sans-serif";
    ctx.fillText(lamp.label, x + 18, y);
  });
}

function drawMinimapAndNavArrow(ctx, game, width, height) {
  const size = 216, x0 = width - size - 16, y0 = height - size - 16;
  hudPanel(ctx, x0, y0, size, size + 0, 0.8);
  const worldToMap = (wx, wz) => [
    x0 + size / 2 + (wx - game.plane.x) * 0.016,
    y0 + size / 2 - (wz - game.plane.z) * 0.016,
  ];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0 + 4, y0 + 4, size - 8, size - 8, 10); ctx.clip();
  ctx.fillStyle = "#20301f"; ctx.fillRect(x0, y0, size, size);
  const [lakeX, lakeY] = worldToMap(WORLD.lakeCentre.x, WORLD.lakeCentre.z);
  ctx.fillStyle = "#1d6e82";
  ctx.beginPath(); ctx.ellipse(lakeX, lakeY, 1900 * 0.016, 1350 * 0.016, 0, 0, Math.PI * 2); ctx.fill();
  const [calX, calY] = worldToMap(WORLD.calderaCentre.x, WORLD.calderaCentre.z);
  ctx.strokeStyle = "rgba(230,200,150,0.8)"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(calX, calY, WORLD.calderaRadius * 0.016, 0, Math.PI * 2); ctx.stroke();
  for (const village of VILLAGES) {
    const [vx, vy] = worldToMap(village.x, village.z);
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath(); ctx.arc(vx, vy, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const field of AIRFIELDS) {
    const frame = runwayFrame(field);
    const [ax, ay] = worldToMap(field.x - frame.fx * field.length / 2, field.z - frame.fz * field.length / 2);
    const [bx, by] = worldToMap(field.x + frame.fx * field.length / 2, field.z + frame.fz * field.length / 2);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  const objective = game.sortie.objectives[game.objectiveIndex];
  if (objective) {
    const [ox, oy] = worldToMap(objective.x, objective.z);
    const pulse = 7 + Math.sin(game.timeSec * 5) * 2;
    ctx.strokeStyle = "#ffc53d"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ox, oy, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ffc53d";
    ctx.beginPath(); ctx.arc(ox, oy, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  /* Own ship arrow, rotated to heading, north up. */
  ctx.save();
  ctx.translate(x0 + size / 2, y0 + size / 2);
  ctx.rotate(game.plane.headingDeg * Math.PI / 180);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#c23a24"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(10, 11); ctx.lineTo(0, 5); ctx.lineTo(-10, 11);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  hudLabel(ctx, "N", x0 + size / 2 - 5, y0 + 20, "#ffc53d");
  if (objective) {
    const bearing = angleWrapDeg(Math.atan2(objective.x - game.plane.x, objective.z - game.plane.z) * 180 / Math.PI);
    const distance = Math.round(distance2d(objective.x, objective.z, game.plane.x, game.plane.z));
    hudPanel(ctx, x0, y0 - 44, size, 36, 0.72);
    ctx.fillStyle = "#ffd98a"; ctx.font = "900 18px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(`➤ ${String(Math.round(bearing)).padStart(3, "0")}° · ${distance} m`, x0 + size / 2, y0 - 20);
  }
}

function drawObjectiveEdgeArrow(ctx, game, width, height) {
  const objective = game.sortie.objectives[game.objectiveIndex];
  if (!objective || objective.type === "land") return;
  const point = CAMERA.project(objective.x, objective.alt, objective.z);
  const onScreen = point && point.sx > 70 && point.sx < width - 70 && point.sy > 130 && point.sy < height - 190;
  if (onScreen) return;
  const bearing = Math.atan2(objective.x - game.plane.x, objective.z - game.plane.z) * 180 / Math.PI;
  const relative = angleDiffDeg(bearing, game.plane.headingDeg) * Math.PI / 180;
  const cx = width / 2, cy = height * 0.44;
  const ax = cx + Math.sin(relative) * width * 0.4;
  const ay = cy - Math.cos(relative) * height * 0.3;
  ctx.save();
  ctx.translate(clampNumber(ax, 54, width - 54), clampNumber(ay, 150, height - 210));
  ctx.rotate(relative);
  ctx.fillStyle = "#ffc53d";
  ctx.strokeStyle = "rgba(20,14,4,0.85)"; ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -26); ctx.lineTo(17, 14); ctx.lineTo(0, 5); ctx.lineTo(-17, 14);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawWarningsAndBanner(ctx, game, width, height) {
  const plane = game.plane;
  const warnings = [];
  if (plane.stallWarning) warnings.push("STALL — NOSE DOWN, POWER UP");
  if (plane.overspeedWarning) warnings.push("OVERSPEED — THROTTLE BACK");
  if (plane.fuelKg < 16 && !plane.engineOut) warnings.push("LOW FUEL");
  if (plane.engineOut) warnings.push("ENGINE OUT — GLIDE FOR THE STRIP");
  if (plane.damage > 62) warnings.push("AIRFRAME CRITICAL");
  const groundGap = plane.alt - terrainHeightAt(plane.x, plane.z);
  if (!plane.onGround && groundGap < 55 && plane.verticalSpeedMs < -4) warnings.push("PULL UP — TERRAIN");
  warnings.slice(0, 2).forEach((warning, i) => {
    if (Math.sin(game.timeSec * 7) < -0.55 && i === 0) return;
    const w = 430, x = width / 2 - w / 2, y = 128 + i * 46;
    ctx.fillStyle = "rgba(146,24,16,0.92)";
    ctx.beginPath(); ctx.roundRect(x, y, w, 40, 9); ctx.fill();
    ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.roundRect(x, y, w, 40, 9); ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.font = "900 20px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("⚠ " + warning, width / 2, y + 28);
  });
  if (game.bannerText && game.timeSec < game.bannerUntil) {
    const alpha = clampNumber((game.bannerUntil - game.timeSec) / 0.5, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.font = "900 34px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
    const w = ctx.measureText(game.bannerText).width + 56;
    hudPanel(ctx, width / 2 - w / 2, 182, w, 56, 0.82);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(game.bannerText, width / 2, 220);
    ctx.globalAlpha = 1;
  }
  if (game.paused) {
    ctx.fillStyle = "rgba(6,10,16,0.55)"; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff"; ctx.font = "900 54px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("PAUSED", width / 2, height * 0.44);
    ctx.font = "700 22px Trebuchet MS, sans-serif"; ctx.fillStyle = "#ffd98a";
    ctx.fillText("P resume · R restart sortie · M mute · C camera", width / 2, height * 0.44 + 44);
  }
}

function drawFlightHud(ctx, game, width, height) {
  drawMissionCard(ctx, game);
  drawCompassTape(ctx, game.plane, width);
  drawBigFlightNumerals(ctx, game.plane, game.weather, width);
  drawAttitudeAndBars(ctx, game.plane, height);
  drawMinimapAndNavArrow(ctx, game, width, height);
  drawObjectiveEdgeArrow(ctx, game, width, height);
  drawWarningsAndBanner(ctx, game, width, height);
  /* Centre reticle: where the nose is pointing. */
  ctx.strokeStyle = "rgba(255,233,168,0.9)"; ctx.lineWidth = 2.6;
  const cx = width / 2, cy = height * 0.44;
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 12, cy);
  ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 22); ctx.lineTo(cx, cy - 10);
  ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
}
