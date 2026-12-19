"use strict";
/* Nine sorties over Emberbasin: ring runs, medicine and water drops, away
   landings, a timed gate run, a storm front and a dead-stick night glide.
   Objective counts in the title are counted from this table. */

const WEATHER_PRESETS = {
  dawn:  { label: "First light, calm", skyTop: "#3d6ea8", skyHorizon: "#f6c177", groundLight: 0.92, groundTint: [1.08, 0.94, 0.82], sunAzimuthDeg: 96, sunElevation: 0.16, windFromDeg: 320, windKt: 4, gustKt: 2, rain: 0, fog: 0.12, night: 0, cloudCover: 0.35, turbulence: 0.1 },
  morning:{ label: "Clear morning", skyTop: "#2f7fc4", skyHorizon: "#cfe8f2", groundLight: 1.05, groundTint: [1, 1, 1], sunAzimuthDeg: 118, sunElevation: 0.52, windFromDeg: 285, windKt: 7, gustKt: 3, rain: 0, fog: 0.05, night: 0, cloudCover: 0.3, turbulence: 0.15 },
  noon:  { label: "Hard noon glare", skyTop: "#2568b8", skyHorizon: "#e8f2e4", groundLight: 1.12, groundTint: [1.02, 1.02, 0.96], sunAzimuthDeg: 178, sunElevation: 0.92, windFromDeg: 240, windKt: 9, gustKt: 5, rain: 0, fog: 0.03, night: 0, cloudCover: 0.22, turbulence: 0.3 },
  dusk:  { label: "Dusk crosswind", skyTop: "#35406e", skyHorizon: "#f08a4b", groundLight: 0.78, groundTint: [1.1, 0.86, 0.74], sunAzimuthDeg: 262, sunElevation: 0.1, windFromDeg: 250, windKt: 16, gustKt: 9, rain: 0, fog: 0.16, night: 0.25, cloudCover: 0.45, turbulence: 0.45 },
  storm: { label: "Storm front, rain", skyTop: "#232c3d", skyHorizon: "#5d6b7a", groundLight: 0.55, groundTint: [0.86, 0.94, 1.05], sunAzimuthDeg: 210, sunElevation: 0.3, windFromDeg: 215, windKt: 24, gustKt: 16, rain: 1, fog: 0.42, night: 0.45, cloudCover: 0.95, turbulence: 1 },
  night: { label: "Moonlit night", skyTop: "#060b1e", skyHorizon: "#1c2b4a", groundLight: 0.34, groundTint: [0.72, 0.84, 1.12], sunAzimuthDeg: 140, sunElevation: 0.55, windFromDeg: 300, windKt: 6, gustKt: 3, rain: 0, fog: 0.1, night: 1, cloudCover: 0.25, turbulence: 0.12 },
};

function ringObjective(x, z, alt, label, extra) {
  return Object.assign({ type: "ring", x, z, alt, radius: 62, label }, extra || {});
}
function dropObjective(x, z, alt, label, cargo) {
  return { type: "drop", x, z, alt, radius: 150, label, cargo };
}
function landObjective(fieldId, label) {
  const field = AIRFIELDS.find((f) => f.id === fieldId);
  return { type: "land", x: field.x, z: field.z, alt: fieldElevation(field), radius: 0, label, fieldId };
}

const SORTIES = [
  { name: "1 · First Light Rings", pay: 180, weather: "dawn", fuelKg: 92, timeLimitSec: 0,
    briefing: "Thread five dawn rings over the terraces, then grease it back onto the salt pan.",
    objectives: [
      ringObjective(0, 1500, 300, "Ring 1 over the approach fields"),
      ringObjective(-700, 2600, 360, "Ring 2 above Terrace Hamlet"),
      ringObjective(-1500, 3600, 430, "Ring 3 over Ember Village"),
      ringObjective(-400, 4700, 470, "Ring 4 on the lake shore"),
      ringObjective(700, 3800, 390, "Ring 5 turning for home"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "2 · Medicine for Ember Village", pay: 260, weather: "morning", fuelKg: 96, timeLimitSec: 0,
    briefing: "Carry the red crate north. Press B over the village drop zone, low and slow.",
    objectives: [
      ringObjective(-500, 1700, 330, "Ring over the terraces"),
      ringObjective(-1300, 2700, 400, "Ring above the pine bench"),
      dropObjective(-1750, 3350, 470, "Drop medicine on Ember Village", "medicine crate"),
      ringObjective(-600, 2400, 360, "Ring on the way home"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "3 · Vent Run, Against the Clock", pay: 340, weather: "morning", fuelKg: 88, timeLimitSec: 300,
    briefing: "Six gates through the steam vents in five minutes. Fast is fine; sloppy is not.",
    objectives: [
      ringObjective(900, 1200, 320, "Gate 1, salt pan edge", { type: "gate" }),
      ringObjective(1900, 1900, 380, "Gate 2, Vent Town", { type: "gate" }),
      ringObjective(2900, 3200, 440, "Gate 3, first vent field", { type: "gate" }),
      ringObjective(2400, 4300, 470, "Gate 4, lake east shore", { type: "gate" }),
      ringObjective(1200, 3600, 410, "Gate 5, over the water", { type: "gate" }),
      ringObjective(500, 2100, 340, "Gate 6, home straight", { type: "gate" }),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "4 · Lake Camp Rescue", pay: 420, weather: "noon", fuelKg: 110, timeLimitSec: 0,
    briefing: "Drop the raft, land at Lake Camp to embark the stranded crew, then fly them home.",
    objectives: [
      ringObjective(300, 2100, 380, "Ring over the caldera floor"),
      dropObjective(900, 5200, 260, "Drop the rescue raft by the boats", "rescue raft"),
      landObjective("lake", "Land at Lake Camp Strip"),
      ringObjective(-200, 3400, 420, "Ring with the crew aboard"),
      ringObjective(200, 1800, 340, "Ring on final descent"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "5 · Observatory Photo Survey", pay: 460, weather: "noon", fuelKg: 104, timeLimitSec: 0,
    briefing: "Four survey rings over the ridge observatory, each slower than 95 knots or the plates blur.",
    objectives: [
      ringObjective(-1100, 3000, 520, "Survey ring 1, slow", { maxSpeedKt: 95 }),
      ringObjective(-2100, 5200, 620, "Survey ring 2, slow", { maxSpeedKt: 95 }),
      ringObjective(-2650, 7150, 640, "Survey ring 3, observatory", { maxSpeedKt: 95 }),
      ringObjective(-1500, 5600, 560, "Survey ring 4, slow", { maxSpeedKt: 95 }),
      ringObjective(-500, 3000, 460, "Ring descending home"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "6 · Firebreak Water Drops", pay: 540, weather: "dusk", fuelKg: 118, timeLimitSec: 0,
    briefing: "Two water drops on the terrace fire. Skim the lake between drops to refill the tank.",
    objectives: [
      ringObjective(-800, 2200, 400, "Ring toward the smoke"),
      dropObjective(-1500, 3900, 430, "Water drop on the fire line", "water load"),
      ringObjective(600, 5000, 300, "Ring low over the lake to refill"),
      dropObjective(-1350, 4100, 440, "Second water drop on the fire", "water load"),
      ringObjective(-300, 2600, 380, "Ring home through dusk"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "7 · Vent Strip Crosswind", pay: 580, weather: "dusk", fuelKg: 100, timeLimitSec: 0,
    briefing: "Land across the wind at Vent Strip, collect the mail sacks, and bring them home before dark.",
    objectives: [
      ringObjective(1300, 1500, 360, "Ring over Vent Town"),
      landObjective("vent", "Land at Vent Strip"),
      ringObjective(1500, 3200, 430, "Ring climbing away"),
      ringObjective(600, 1900, 350, "Ring on the home leg"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "8 · Storm Front Sortie", pay: 760, weather: "storm", fuelKg: 126, timeLimitSec: 0,
    briefing: "The front is over the lake. Six lit rings, rain, gusts and lightning: throttle discipline or a bent airframe.",
    objectives: [
      ringObjective(0, 1600, 340, "Storm ring 1"),
      ringObjective(1100, 2600, 420, "Storm ring 2"),
      ringObjective(2100, 3900, 480, "Storm ring 3"),
      ringObjective(1500, 5400, 460, "Storm ring 4 over the lake"),
      ringObjective(300, 4200, 420, "Storm ring 5"),
      ringObjective(-200, 2400, 350, "Storm ring 6, home"),
      landObjective("saltpan", "Land at Saltpan Field"),
    ] },
  { name: "9 · Dead-Stick Night Glide", pay: 900, weather: "night", fuelKg: 70, timeLimitSec: 0, engineFailsAfterObjective: 1,
    briefing: "Night mail run. The engine will quit after the second ring: glide the lit runway home, no second chances.",
    objectives: [
      ringObjective(400, 1900, 520, "Night ring 1, climb high"),
      ringObjective(900, 3300, 640, "Night ring 2, engine quits here"),
      ringObjective(300, 2600, 470, "Glide ring 3, trade height for speed"),
      landObjective("saltpan", "Dead-stick landing at Saltpan Field"),
    ] },
];

const REFIT_SHOP = [
  { id: "tank", name: "Long-range tank", cost: 220, blurb: "+35 kg fuel every sortie" },
  { id: "gear", name: "Reinforced gear", cost: 260, blurb: "hard landings bend half as much" },
  { id: "lamps", name: "Storm lamps", cost: 180, blurb: "brighter rings and runway lights at night" },
];

const FEATS = [
  { id: "first-ring", name: "First Thread", blurb: "fly through any ring" },
  { id: "streak-5", name: "Five in a Row", blurb: "5 rings without a miss or a scrape" },
  { id: "greased", name: "Greased It", blurb: "a greased landing" },
  { id: "away", name: "Away Landing", blurb: "land at Vent or Lake Camp" },
  { id: "drop", name: "On the Mark", blurb: "a drop inside the inner zone" },
  { id: "storm", name: "Front Runner", blurb: "finish the storm sortie" },
  { id: "deadstick", name: "Silent Arrival", blurb: "land the dead-stick glide" },
  { id: "rich", name: "Caldera Rich", blurb: "bank 2,000 credits" },
];

function countSortieInventory() {
  let rings = 0, drops = 0, landings = 0;
  for (const sortie of SORTIES) for (const objective of sortie.objectives) {
    if (objective.type === "ring" || objective.type === "gate") rings++;
    else if (objective.type === "drop") drops++;
    else if (objective.type === "land") landings++;
  }
  return { sorties: SORTIES.length, rings, drops, landings, airfields: AIRFIELDS.length,
           refits: REFIT_SHOP.length, feats: FEATS.length };
}
