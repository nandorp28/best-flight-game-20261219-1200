"use strict";
/* Menu, sortie briefing, refit shop, landing debrief and season end screens.
   Buttons register themselves for the mouse handler in input-controls.js. */

function drawButton(ctx, game, x, y, w, h, label, action, emphasised) {
  game.buttons.push({ x, y, w, h, action });
  const hovered = game.mouse.x >= x && game.mouse.x <= x + w && game.mouse.y >= y && game.mouse.y <= y + h;
  ctx.fillStyle = emphasised ? (hovered ? "#ffb03a" : "#e8862c") : (hovered ? "rgba(58,84,104,0.95)" : "rgba(24,38,50,0.92)");
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 11); ctx.fill();
  ctx.strokeStyle = emphasised ? "#ffe9a8" : "rgba(159,216,232,0.7)";
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 11); ctx.stroke();
  ctx.fillStyle = emphasised ? "#241604" : "#eaf6fb";
  let fontSize = h > 52 ? 24 : 19;
  ctx.font = `900 ${fontSize}px Trebuchet MS, sans-serif`;
  while (ctx.measureText(label).width > w - 26 && fontSize > 13) {
    fontSize -= 1;
    ctx.font = `900 ${fontSize}px Trebuchet MS, sans-serif`;
  }
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h / 2 + (h > 52 ? 9 : 7));
}

function drawMenuAndBriefing(ctx, game, width, height) {
  const inventory = countSortieInventory();
  ctx.fillStyle = "rgba(8,12,20,0.42)";
  ctx.fillRect(0, 0, width, height);
  /* Title block. */
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffc53d";
  ctx.font = "900 76px Trebuchet MS, sans-serif";
  ctx.fillText("EMBERBASIN", 44, 92);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 24px Trebuchet MS, sans-serif";
  ctx.fillText(`Fly ${inventory.sorties} caldera sorties · thread ${inventory.rings} rings · make ${inventory.drops} drops`, 48, 130);
  ctx.fillStyle = "#ffd98a";
  ctx.font = "700 21px Trebuchet MS, sans-serif";
  ctx.fillText(`${inventory.airfields} airfields · ${inventory.refits} refits · ${inventory.feats} feats · storm front and dead-stick night`, 48, 160);

  /* Sortie list, left. */
  hudPanel(ctx, 44, 184, 470, 452, 0.86);
  ctx.fillStyle = "#ffc53d"; ctx.font = "900 20px Trebuchet MS, sans-serif";
  ctx.fillText("SEASON SORTIES", 66, 218);
  SORTIES.forEach((sortie, i) => {
    const y = 250 + i * 42;
    const selected = i === game.selectedSortie;
    const done = game.completedSorties[i];
    if (selected) {
      ctx.fillStyle = "rgba(255,197,61,0.2)";
      ctx.beginPath(); ctx.roundRect(58, y - 24, 442, 40, 9); ctx.fill();
      ctx.strokeStyle = "#ffc53d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(58, y - 24, 442, 40, 9); ctx.stroke();
    }
    game.buttons.push({ x: 58, y: y - 24, w: 442, h: 40, action: "select:" + i });
    ctx.fillStyle = done ? "#2eff7a" : "#ffffff";
    ctx.font = "800 19px Trebuchet MS, sans-serif"; ctx.textAlign = "left";
    ctx.fillText((done ? "✓ " : "· ") + sortie.name, 72, y + 4);
    ctx.fillStyle = "#ffd98a"; ctx.textAlign = "right";
    ctx.fillText(sortie.pay + " cr", 488, y + 4);
    ctx.textAlign = "left";
  });

  /* Briefing and refits, right. */
  ctx.textAlign = "left";
  const sortie = SORTIES[game.selectedSortie];
  const weather = WEATHER_PRESETS[sortie.weather];
  hudPanel(ctx, 540, 184, 696, 452, 0.86);
  ctx.fillStyle = "#ffc53d"; ctx.font = "900 27px Trebuchet MS, sans-serif";
  ctx.fillText(sortie.name, 568, 226);
  ctx.fillStyle = "#9fd8e8"; ctx.font = "800 19px Trebuchet MS, sans-serif";
  ctx.fillText(`Weather: ${weather.label} · wind ${weather.windFromDeg}°/${weather.windKt}kt · fuel ${sortie.fuelKg} kg · pay ${sortie.pay} cr`, 568, 256);
  ctx.fillStyle = "#ffffff"; ctx.font = "700 21px Trebuchet MS, sans-serif";
  wrapHudText(ctx, sortie.briefing, 568, 292, 640, 27, 3);
  ctx.fillStyle = "#ffd98a"; ctx.font = "800 18px Trebuchet MS, sans-serif";
  const objectiveSummary = sortie.objectives.map((objective) =>
    objective.type === "land" ? "land" : objective.type).join(" → ");
  ctx.fillText("Route: " + objectiveSummary, 568, 382);

  ctx.fillStyle = "#ffc53d"; ctx.font = "900 20px Trebuchet MS, sans-serif";
  ctx.fillText(`REFIT SHOP — banked ${game.credits} cr`, 568, 428);
  REFIT_SHOP.forEach((refit, i) => {
    const x = 568 + i * 228, y = 444;
    const owned = game.refits[refit.id];
    hudPanel(ctx, x, y, 214, 104, 0.7);
    ctx.fillStyle = owned ? "#2eff7a" : "#ffffff";
    ctx.font = "900 17px Trebuchet MS, sans-serif";
    ctx.fillText(refit.name, x + 14, y + 28);
    ctx.fillStyle = "#9fd8e8"; ctx.font = "700 14px Trebuchet MS, sans-serif";
    wrapHudText(ctx, refit.blurb, x + 14, y + 50, 188, 17, 2);
    if (!owned) {
      drawButton(ctx, game, x + 14, y + 76, 120, 24, `BUY ${refit.cost}`, "refit:" + refit.id, false);
    } else {
      ctx.fillStyle = "#2eff7a"; ctx.font = "900 16px Trebuchet MS, sans-serif";
      ctx.fillText("FITTED ✓", x + 14, y + 94);
    }
  });

  const featLine = FEATS.map((feat) => (game.feats[feat.id] ? "★ " : "☆ ") + feat.name).join("   ");
  ctx.fillStyle = "#d8f2fa"; ctx.font = "700 16px Trebuchet MS, sans-serif";
  wrapHudText(ctx, featLine, 568, 580, 640, 21, 2);

  drawButton(ctx, game, 540, 656, 420, 72, "▶  TAKE OFF — " + sortie.name.split("·")[1].trim().toUpperCase(), "start", true);
  drawButton(ctx, game, 984, 656, 252, 72, game.muted ? "SOUND: OFF (M)" : "SOUND: ON (M)", "mute", false);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "700 18px Trebuchet MS, sans-serif"; ctx.textAlign = "left";
  ctx.fillText("↑↓ pitch · ←→ bank · W/S throttle", 44, 676);
  ctx.fillText("F flaps · G gear · B drop · Space brake", 44, 704);
  ctx.fillText("Mouse steers · wheel throttle · C cockpit · P pause", 44, 732);
}

function drawDebriefScreen(ctx, game, width, height) {
  const result = game.lastResult;
  ctx.fillStyle = "rgba(8,12,20,0.52)";
  ctx.fillRect(0, 0, width, height);
  const panelW = 760, panelX = width / 2 - panelW / 2, panelY = 128;
  hudPanel(ctx, panelX, panelY, panelW, 500, 0.94);
  ctx.textAlign = "center";
  ctx.fillStyle = result.verdict === "greased" ? "#2eff7a"
    : (result.verdict === "crash" || result.verdict === "ditched") ? "#ff6a55" : "#ffc53d";
  ctx.font = "900 52px Trebuchet MS, sans-serif";
  ctx.fillText(result.title, width / 2, panelY + 74);
  ctx.fillStyle = "#ffffff"; ctx.font = "700 21px Trebuchet MS, sans-serif";
  wrapCentredText(ctx, result.detail, width / 2, panelY + 116, 660, 27);
  ctx.font = "800 22px Trebuchet MS, sans-serif";
  const lines = [
    [`Sortie`, result.sortieName],
    [`Objectives`, `${result.objectivesDone}/${result.objectivesTotal}`],
    [`Touchdown sink`, `${result.sinkMs.toFixed(1)} m/s at ${Math.round(result.touchdownKt)} kt`],
    [`Airframe damage`, `${Math.round(result.damage)}%  (repair ${result.repairCost} cr)`],
    [`Fuel remaining`, `${Math.round(result.fuelKg)} kg`],
    [`Sortie pay`, `+${result.payEarned} cr`],
    [`Banked credits`, `${game.credits} cr`],
  ];
  lines.forEach(([label, value], i) => {
    const y = panelY + 196 + i * 36;
    ctx.fillStyle = "#9fd8e8"; ctx.textAlign = "left";
    ctx.fillText(label, panelX + 90, y);
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "right";
    ctx.fillText(value, panelX + panelW - 90, y);
  });
  ctx.textAlign = "center";
  if (result.newFeats.length) {
    ctx.fillStyle = "#ffd98a"; ctx.font = "900 21px Trebuchet MS, sans-serif";
    ctx.fillText("★ New feat: " + result.newFeats.join(", "), width / 2, panelY + 462);
  }
  const allDone = game.completedSorties.every(Boolean);
  drawButton(ctx, game, width / 2 - 330, panelY + 522, 310, 64,
    allDone ? "SEASON COMPLETE →" : "NEXT SORTIE →", "next", true);
  drawButton(ctx, game, width / 2 + 20, panelY + 522, 310, 64, "FLY IT AGAIN (R)", "retry", false);
}

function wrapCentredText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", row = 0;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, cx, y + row * lineHeight);
      row++; line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, cx, y + row * lineHeight);
}

function drawSeasonEndScreen(ctx, game, width, height) {
  ctx.fillStyle = "rgba(8,12,20,0.6)";
  ctx.fillRect(0, 0, width, height);
  hudPanel(ctx, width / 2 - 420, 150, 840, 470, 0.95);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffc53d"; ctx.font = "900 58px Trebuchet MS, sans-serif";
  ctx.fillText("SEASON COMPLETE", width / 2, 238);
  ctx.fillStyle = "#ffffff"; ctx.font = "700 24px Trebuchet MS, sans-serif";
  const doneCount = game.completedSorties.filter(Boolean).length;
  wrapCentredText(ctx,
    `You flew ${doneCount} of ${SORTIES.length} sorties over Emberbasin, banked ${game.credits} credits ` +
    `and earned ${Object.keys(game.feats).filter((id) => game.feats[id]).length} of ${FEATS.length} feats. ` +
    "The caldera keeps its weather; the Kite-9 keeps its dents.",
    width / 2, 292, 720, 32);
  ctx.fillStyle = "#ffd98a"; ctx.font = "800 21px Trebuchet MS, sans-serif";
  FEATS.forEach((feat, i) => {
    const x = width / 2 - 330 + (i % 2) * 360, y = 420 + Math.floor(i / 2) * 38;
    ctx.textAlign = "left";
    ctx.fillStyle = game.feats[feat.id] ? "#2eff7a" : "rgba(216,242,250,0.55)";
    ctx.fillText((game.feats[feat.id] ? "★ " : "☆ ") + feat.name, x, y);
  });
  ctx.textAlign = "center";
  drawButton(ctx, game, width / 2 - 210, 640, 420, 68, "FLY A NEW SEASON", "new-season", true);
}
