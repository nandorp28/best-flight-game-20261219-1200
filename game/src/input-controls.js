"use strict";
/* Keyboard and mouse: arrows pitch and bank, W/S throttle, F flaps, G gear,
   B drop, Space brake, C camera, P pause, R restart, M mute. The mouse
   steers when it moves and the wheel works the throttle. */

const CONTROLS = {
  bankInput: 0, pitchInput: 0, rudderInput: 0, throttleDelta: 0, braking: false,
  keysDown: new Set(), mouseSteerUntil: 0, mouseBank: 0, mousePitch: 0,
};

function installInputHandlers(canvas, game, onAction) {
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    ensureAudioStarted();
    if (!event.repeat) {
      if (key === "f") onAction("flaps");
      else if (key === "g") onAction("gear");
      else if (key === "b") onAction("drop");
      else if (key === "c") onAction("camera");
      else if (key === "p" || key === "escape") onAction("pause");
      else if (key === "r") onAction("restart");
      else if (key === "m") onAction("mute");
      else if (key === "enter") onAction("confirm");
      else if (key >= "1" && key <= "9") onAction("select:" + (Number(key) - 1));
    }
    CONTROLS.keysDown.add(key);
  });
  window.addEventListener("keyup", (event) => CONTROLS.keysDown.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => CONTROLS.keysDown.clear());

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    game.mouse.x = (event.clientX - rect.left) / rect.width * canvas.width;
    game.mouse.y = (event.clientY - rect.top) / rect.height * canvas.height;
    const centredX = (game.mouse.x / canvas.width - 0.5) * 2;
    const centredY = (game.mouse.y / canvas.height - 0.46) * 2;
    CONTROLS.mouseBank = clampNumber(centredX * 1.5, -1, 1);
    CONTROLS.mousePitch = clampNumber(-centredY * 1.25, -1, 1);
    if (Math.abs(centredX) > 0.14 || Math.abs(centredY) > 0.14) {
      CONTROLS.mouseSteerUntil = performance.now() / 1000 + 2.6;
    }
  });
  canvas.addEventListener("mousedown", () => {
    ensureAudioStarted();
    for (const button of game.buttons) {
      if (game.mouse.x >= button.x && game.mouse.x <= button.x + button.w
          && game.mouse.y >= button.y && game.mouse.y <= button.y + button.h) {
        onAction(button.action);
        return;
      }
    }
    onAction("canvas-click");
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    ensureAudioStarted();
    onAction(event.deltaY < 0 ? "throttle-up" : "throttle-down");
  }, { passive: false });
}

/* Fold held keys and mouse steering into one set of control inputs. */
function readPilotControls(game) {
  const keys = CONTROLS.keysDown;
  let bank = 0, pitch = 0;
  if (keys.has("arrowleft") || keys.has("a")) bank -= 1;
  if (keys.has("arrowright") || keys.has("d")) bank += 1;
  if (keys.has("arrowup")) pitch -= 1;       /* push: nose down */
  if (keys.has("arrowdown")) pitch += 1;     /* pull: nose up */
  if (bank === 0 && pitch === 0 && performance.now() / 1000 < CONTROLS.mouseSteerUntil
      && game.screen === "flying") {
    bank = CONTROLS.mouseBank;
    pitch = CONTROLS.mousePitch;
  }
  CONTROLS.bankInput += (bank - CONTROLS.bankInput) * 0.32;
  CONTROLS.pitchInput += (pitch - CONTROLS.pitchInput) * 0.3;
  CONTROLS.rudderInput = (keys.has("q") ? -1 : 0) + (keys.has("e") ? 1 : 0);
  CONTROLS.throttleDelta = (keys.has("w") || keys.has("shift") ? 0.55 : 0)
    + (keys.has("s") || keys.has("control") ? -0.65 : 0);
  CONTROLS.braking = keys.has(" ");
  return CONTROLS;
}
