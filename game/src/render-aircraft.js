"use strict";
/* The Kite-9 herself: a high-wing survey plane seen from the chase camera,
   plus the lit cockpit you get when you press C. */

function drawChaseAircraft(ctx, plane, controls, weather, timeSec, width, height, cargoAboard) {
  const cx = width / 2 + controls.bankInput * -14;
  const cy = height * 0.66 + plane.pitchDeg * 2.1;
  const bankRad = plane.bankDeg * Math.PI / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bankRad * 0.88);
  const nightDim = 1 - weather.night * 0.38;
  const cream = `rgba(244,232,210,${nightDim})`;
  const orange = `rgba(224,96,44,${nightDim})`;
  const teal = `rgba(28,110,118,${nightDim})`;
  const darkMetal = `rgba(46,54,62,${nightDim})`;

  /* Soft shadow of the airframe on the ground far below is drawn by the HUD
     layer; here the exhaust and damage smoke stream past the camera. */
  if (plane.smokeTrail > 0.03 || plane.throttle > 0.75) {
    for (let puff = 0; puff < 7; puff++) {
      const t = ((timeSec * 2.6 + puff / 7) % 1);
      const px = 26 + t * 60 + Math.sin(timeSec * 9 + puff * 3) * 8;
      const py = 118 + t * 150;
      const r = 7 + t * 30;
      ctx.fillStyle = plane.smokeTrail > 0.03
        ? `rgba(40,38,40,${0.4 * plane.smokeTrail * (1 - t)})`
        : `rgba(230,230,228,${0.16 * (1 - t)})`;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* Main wing: long, tapered, teal top with orange tips and panel lines. */
  const wingSpan = 300, wingY = -34;
  for (const side of [-1, 1]) {
    const tipX = side * wingSpan, tipY = wingY + 34;
    ctx.fillStyle = teal;
    ctx.beginPath();
    ctx.moveTo(side * 34, wingY - 30);
    ctx.lineTo(tipX, tipY - 17);
    ctx.lineTo(tipX, tipY + 15);
    ctx.lineTo(side * 34, wingY + 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = orange;
    ctx.beginPath();
    ctx.moveTo(side * (wingSpan - 52), tipY - 13);
    ctx.lineTo(tipX, tipY - 17); ctx.lineTo(tipX, tipY + 15);
    ctx.lineTo(side * (wingSpan - 52), tipY + 18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(16,44,50,0.55)"; ctx.lineWidth = 1.6;
    for (let rib = 1; rib <= 5; rib++) {
      const rx = side * (60 + rib * 42);
      ctx.beginPath();
      ctx.moveTo(rx, wingY - 26 + rib * 6);
      ctx.lineTo(rx, wingY + 32 + rib * 3);
      ctx.stroke();
    }
    /* Aileron deflects against the bank input; flap droops when selected. */
    const aileronDrop = controls.bankInput * side * -13;
    ctx.fillStyle = `rgba(20,84,92,${nightDim})`;
    ctx.beginPath();
    ctx.moveTo(side * 196, wingY + 30);
    ctx.lineTo(side * 288, tipY + 15 + aileronDrop);
    ctx.lineTo(side * 288, tipY + 30 + aileronDrop);
    ctx.lineTo(side * 196, wingY + 46);
    ctx.closePath(); ctx.fill();
    if (plane.flapsDown) {
      ctx.fillStyle = `rgba(224,96,44,${nightDim})`;
      ctx.beginPath();
      ctx.moveTo(side * 44, wingY + 34);
      ctx.lineTo(side * 188, wingY + 30);
      ctx.lineTo(side * 188, wingY + 58);
      ctx.lineTo(side * 44, wingY + 62);
      ctx.closePath(); ctx.fill();
    }
    /* Wing strut down to the fuselage. */
    ctx.strokeStyle = darkMetal; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(side * 150, wingY + 26); ctx.lineTo(side * 30, 66); ctx.stroke();
    /* Navigation light: red port, green starboard, white strobe. */
    ctx.fillStyle = side < 0 ? "#ff4038" : "#2eff7a";
    ctx.beginPath(); ctx.arc(tipX, tipY, 6.5, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(timeSec * 7) > 0.82) {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath(); ctx.arc(tipX, tipY, 11, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* Fuselage from tail (near camera) to nose (far), cream with cheatline. */
  const fuselage = ctx.createLinearGradient(-46, 0, 46, 0);
  fuselage.addColorStop(0, `rgba(196,178,148,${nightDim})`);
  fuselage.addColorStop(0.5, cream);
  fuselage.addColorStop(1, `rgba(178,158,128,${nightDim})`);
  ctx.fillStyle = fuselage;
  ctx.beginPath();
  ctx.moveTo(-17, 168);
  ctx.quadraticCurveTo(-47, 60, -44, -58);
  ctx.quadraticCurveTo(-40, -138, -16, -168);
  ctx.lineTo(16, -168);
  ctx.quadraticCurveTo(40, -138, 44, -58);
  ctx.quadraticCurveTo(47, 60, 17, 168);
  ctx.quadraticCurveTo(0, 182, -17, 168);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = orange;
  ctx.beginPath();
  ctx.moveTo(-45, 6); ctx.quadraticCurveTo(0, -16, 45, 6);
  ctx.lineTo(43, 34); ctx.quadraticCurveTo(0, 14, -43, 34);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = teal;
  ctx.beginPath();
  ctx.moveTo(-43, 40); ctx.quadraticCurveTo(0, 20, 43, 40);
  ctx.lineTo(42, 52); ctx.quadraticCurveTo(0, 34, -42, 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(40,48,56,0.9)";
  ctx.font = "900 21px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("EB-9", 0, 96);

  /* Canopy with the pilot's helmet and a sun glint. */
  const canopy = ctx.createLinearGradient(-30, -128, 30, -52);
  canopy.addColorStop(0, "#7fc4de");
  canopy.addColorStop(0.55, "#274b63");
  canopy.addColorStop(1, "#16283a");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(-31, -44);
  ctx.quadraticCurveTo(-34, -116, 0, -134);
  ctx.quadraticCurveTo(34, -116, 31, -44);
  ctx.quadraticCurveTo(0, -30, -31, -44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#e8b23a";
  ctx.beginPath(); ctx.arc(0, -88, 13.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a5a1e";
  ctx.beginPath(); ctx.arc(0, -82, 13.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath(); ctx.ellipse(-13, -108, 7, 20, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(20,28,36,0.8)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -134); ctx.lineTo(0, -38); ctx.stroke();

  /* Engine cowl and the blurred propeller disc ahead of the nose. */
  ctx.fillStyle = orange;
  ctx.beginPath(); ctx.ellipse(0, -162, 27, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = darkMetal;
  ctx.beginPath(); ctx.ellipse(0, -176, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  const propRadius = 92;
  ctx.save();
  ctx.translate(0, -178);
  ctx.fillStyle = `rgba(30,34,40,${0.10 + plane.throttle * 0.13})`;
  ctx.beginPath(); ctx.ellipse(0, 0, propRadius, propRadius * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(30,34,40,${0.35 + plane.throttle * 0.3})`;
  ctx.lineWidth = 5;
  for (let blade = 0; blade < 3; blade++) {
    const a = plane.propAngle + blade * Math.PI * 2 / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * propRadius, Math.sin(a) * propRadius * 0.3);
    ctx.stroke();
  }
  ctx.restore();

  /* Tailplane and fin, close to camera, with the rudder kicked over. */
  for (const side of [-1, 1]) {
    ctx.fillStyle = teal;
    ctx.beginPath();
    ctx.moveTo(side * 12, 132);
    ctx.lineTo(side * 128, 152);
    ctx.lineTo(side * 128, 176);
    ctx.lineTo(side * 12, 168);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = orange;
    ctx.fillRect(side > 0 ? 104 : -128, 148, 24, 28);
  }
  ctx.fillStyle = orange;
  ctx.beginPath();
  ctx.moveTo(-7, 176);
  ctx.quadraticCurveTo(-10, 84, 0, 62);
  ctx.quadraticCurveTo(12, 88, 10 + controls.rudderInput * 12, 176);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff6e0";
  ctx.beginPath(); ctx.arc(1, 108, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c23a24";
  ctx.font = "900 17px Trebuchet MS, sans-serif";
  ctx.fillText("E", 1, 114);
  if (Math.sin(timeSec * 3.2) > 0.2) {
    ctx.fillStyle = "#ff4038";
    ctx.beginPath(); ctx.arc(0, 58, 5.5, 0, Math.PI * 2); ctx.fill();
  }

  /* Fixed gear with spats, or tucked away; cargo slung under the belly. */
  if (plane.gearDown) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = darkMetal; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(side * 30, 52); ctx.lineTo(side * 64, 118); ctx.stroke();
      ctx.fillStyle = orange;
      ctx.beginPath(); ctx.ellipse(side * 66, 128, 17, 27, side * 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1c2026";
      ctx.beginPath(); ctx.ellipse(side * 66, 146, 14, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#cfd6dc";
      ctx.beginPath(); ctx.arc(side * 66, 146, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = darkMetal; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 150); ctx.lineTo(0, 184); ctx.stroke();
    ctx.fillStyle = "#1c2026";
    ctx.beginPath(); ctx.ellipse(0, 190, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (cargoAboard) {
    ctx.strokeStyle = "rgba(40,34,28,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-24, 62); ctx.lineTo(-20, 104); ctx.moveTo(24, 62); ctx.lineTo(20, 104); ctx.stroke();
    ctx.fillStyle = cargoAboard === "water load" ? "#2e7fb8" : "#c23a24";
    ctx.fillRect(-27, 104, 54, 40);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    if (cargoAboard === "medicine crate") {
      ctx.fillRect(-5, 110, 10, 28); ctx.fillRect(-14, 119, 28, 10);
    } else {
      ctx.font = "900 15px Trebuchet MS, sans-serif";
      ctx.fillText(cargoAboard === "water load" ? "H2O" : "RAFT", 0, 130);
    }
  }
  ctx.restore();
}

function drawFallingCargo(ctx, cargo, timeSec) {
  const point = CAMERA.project(cargo.x, cargo.alt, cargo.z);
  if (!point) return;
  const size = clampNumber(7 * point.scale, 3, 44);
  ctx.save();
  ctx.translate(point.sx, point.sy);
  ctx.rotate(Math.sin(timeSec * 2.4) * 0.24);
  /* Parachute canopy above the crate. */
  ctx.fillStyle = "#f2e7ce";
  ctx.beginPath(); ctx.arc(0, -size * 1.15, size * 1.25, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#e64533";
  ctx.beginPath(); ctx.arc(0, -size * 1.15, size * 0.62, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "rgba(40,36,30,0.85)"; ctx.lineWidth = 1.6;
  for (const side of [-1, -0.4, 0.4, 1]) {
    ctx.beginPath(); ctx.moveTo(side * size * 1.2, -size * 1.15); ctx.lineTo(0, -size * 0.2); ctx.stroke();
  }
  ctx.fillStyle = cargo.kind === "water load" ? "#2e7fb8" : "#c23a24";
  ctx.fillRect(-size * 0.62, -size * 0.2, size * 1.24, size * 0.95);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-size * 0.14, -size * 0.05, size * 0.28, size * 0.66);
  ctx.fillRect(-size * 0.42, size * 0.14, size * 0.84, size * 0.28);
  ctx.restore();
}

/* Cockpit: glareshield, six lit gauges, yoke and the cowl ahead. */
function drawCockpitInterior(ctx, plane, controls, weather, timeSec, width, height) {
  const nightGlow = clampNumber(weather.night + weather.rain * 0.5, 0, 1);
  /* Nose cowl and propeller arc. */
  ctx.fillStyle = "#c65a2e";
  ctx.beginPath();
  ctx.moveTo(width * 0.36, height * 0.78);
  ctx.quadraticCurveTo(width * 0.5, height * 0.6, width * 0.64, height * 0.78);
  ctx.lineTo(width * 0.64, height * 0.86); ctx.lineTo(width * 0.36, height * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.translate(width / 2, height * 0.7);
  ctx.fillStyle = `rgba(26,30,36,${0.1 + plane.throttle * 0.12})`;
  ctx.beginPath(); ctx.ellipse(0, 0, width * 0.125, height * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(26,30,36,0.5)"; ctx.lineWidth = 7;
  for (let blade = 0; blade < 3; blade++) {
    const a = plane.propAngle + blade * Math.PI * 2 / 3;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * width * 0.125, Math.sin(a) * height * 0.1); ctx.stroke();
  }
  ctx.restore();
  /* Windshield posts. */
  ctx.strokeStyle = "#22282f"; ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height); ctx.lineTo(width * 0.2, height * 0.3);
  ctx.moveTo(width * 0.94, height); ctx.lineTo(width * 0.8, height * 0.3);
  ctx.moveTo(width * 0.2, height * 0.3); ctx.quadraticCurveTo(width * 0.5, height * 0.2, width * 0.8, height * 0.3);
  ctx.stroke();
  /* Panel. */
  const panelY = height * 0.79;
  const panelGradient = ctx.createLinearGradient(0, panelY, 0, height);
  panelGradient.addColorStop(0, "#2c343c");
  panelGradient.addColorStop(1, "#141a20");
  ctx.fillStyle = panelGradient;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26);
  ctx.lineTo(width, height);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,190,110,0.5)"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26);
  ctx.stroke();
  const gauges = [
    { label: "KT", value: plane.speedKt / 180 }, { label: "ALT", value: (plane.alt * 3.281 % 1000) / 1000 },
    { label: "RPM", value: plane.throttle }, { label: "FUEL", value: plane.fuelKg / 130 },
    { label: "VSI", value: 0.5 + plane.verticalSpeedMs / 24 }, { label: "OIL", value: 1 - plane.damage / 130 },
  ];
  gauges.forEach((gauge, i) => {
    const gx = width * 0.545 + (i - 2.5) * 108, gy = panelY + 74;
    ctx.beginPath(); ctx.arc(gx, gy, 47, 0, Math.PI * 2);
    ctx.fillStyle = nightGlow > 0.25 ? "#2a2118" : "#10151a"; ctx.fill();
    ctx.strokeStyle = nightGlow > 0.25 ? "#ffb85e" : "#8a949e"; ctx.lineWidth = 3.4; ctx.stroke();
    for (let tick = 0; tick <= 8; tick++) {
      const a = Math.PI * 0.75 + tick / 8 * Math.PI * 1.5;
      ctx.strokeStyle = nightGlow > 0.25 ? "#ffd98a" : "#d8e2ea"; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * 37, gy + Math.sin(a) * 37);
      ctx.lineTo(gx + Math.cos(a) * 43, gy + Math.sin(a) * 43);
      ctx.stroke();
    }
    const needle = Math.PI * 0.75 + clampNumber(gauge.value, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = "#ffcf4d"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(needle) * 35, gy + Math.sin(needle) * 35); ctx.stroke();
    ctx.fillStyle = nightGlow > 0.25 ? "#ffd98a" : "#d8e2ea";
    ctx.font = "800 15px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(gauge.label, gx, gy + 30);
  });
  /* Yoke that moves with the controls. */
  ctx.save();
  ctx.translate(width / 2, height * 0.97);
  ctx.rotate(controls.bankInput * 0.55);
  ctx.strokeStyle = "#10151a"; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, -52); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-88, -66); ctx.quadraticCurveTo(0, -34, 88, -66); ctx.stroke();
  ctx.fillStyle = "#e0602c";
  ctx.beginPath(); ctx.arc(0, -50, 17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  /* Throttle quadrant. */
  ctx.fillStyle = "#10151a";
  ctx.fillRect(width * 0.705, panelY + 40, 128, 92);
  ctx.strokeStyle = "#8a949e"; ctx.lineWidth = 2; ctx.strokeRect(width * 0.705, panelY + 40, 128, 92);
  ctx.fillStyle = "#ffd98a"; ctx.font = "800 14px Trebuchet MS, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("THROTTLE", width * 0.705 + 64, panelY + 62);
  ctx.strokeStyle = "#3a444e"; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(width * 0.705 + 24, panelY + 112); ctx.lineTo(width * 0.705 + 104, panelY + 112); ctx.stroke();
  ctx.fillStyle = "#e64533";
  ctx.beginPath(); ctx.arc(width * 0.705 + 24 + plane.throttle * 80, panelY + 112, 13, 0, Math.PI * 2); ctx.fill();
}
