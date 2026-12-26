/**
 * Reads both Standard (Xbox/PS) and Generic Android Bluetooth/USB gamepads
 * (XYBA, R1/R2, L1/L2, D-Pad/Axes/Hat, Start, Mode) via the Gamepad API.
 */
export function createGamepadController(config, { onConnect, onDisconnect } = {}) {
  const prevPressed = new Map();
  let prevStickDir = { up: false, down: false, left: false, right: false };
  let connectedName = null;
  let lastDebugInfo = '';

  function applyDeadzone(value, dz) {
    const abs = Math.abs(value || 0);
    if (abs <= dz) return 0;
    return ((abs - dz) / (1 - dz)) * Math.sign(value);
  }

  function isButtonDown(pad, index) {
    const btn = pad.buttons?.[index];
    if (!btn) return false;
    return Boolean(btn.pressed || btn.value > 0.35);
  }

  function anyButtonDown(pad, indices) {
    for (const idx of indices) {
      if (isButtonDown(pad, idx)) return true;
    }
    return false;
  }

  function getActivePad() {
    if (typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    if (!pads) return null;
    for (const pad of pads) {
      if (pad && pad.connected) return pad;
    }
    return null;
  }

  /**
   * Decodes D-Pad across buttons[12..15], axes[6..7], and axes[9] POV hat switch.
   */
  function readDpad(pad) {
    let up = isButtonDown(pad, 12);
    let down = isButtonDown(pad, 13);
    let left = isButtonDown(pad, 14);
    let right = isButtonDown(pad, 15);

    if (pad.axes && pad.axes.length >= 8) {
      if (pad.axes[6] < -0.5) left = true;
      if (pad.axes[6] > 0.5) right = true;
      if (pad.axes[7] < -0.5) up = true;
      if (pad.axes[7] > 0.5) down = true;
    }

    // Standard HID 8-way hat switch on axes[9] (-1 = N, -0.42 = E, +0.14 = S, +0.71 = W, >1.2 = neutral)
    if (pad.axes && pad.axes.length >= 10) {
      const hat = pad.axes[9];
      if (hat >= -1.05 && hat <= 1.05) {
        if (hat < -0.75 || hat > 0.85) up = true;
        if (hat > -0.65 && hat < -0.15) right = true;
        if (hat > -0.15 && hat < 0.45) down = true;
        if (hat > 0.45 && hat < 0.95) left = true;
      }
    }

    return { up, down, left, right };
  }

  window.addEventListener('gamepadconnected', (e) => {
    connectedName = e.gamepad?.id || 'Game Controller';
    onConnect?.(connectedName);
  });

  window.addEventListener('gamepaddisconnected', () => {
    const remaining = getActivePad();
    if (!remaining) {
      connectedName = null;
      prevPressed.clear();
      prevStickDir = { up: false, down: false, left: false, right: false };
      lastDebugInfo = '';
      onDisconnect?.();
    }
  });

  function poll(dt) {
    const pad = getActivePad();
    if (!pad) {
      return {
        connected: false,
        name: null,
        lastButtonText: '',
        moveForward: 0,
        moveRight: 0,
        lookDx: 0,
        lookDy: 0,
        jump: false,
        fire: false,
        justConfirm: false,
        justBack: false,
        justToggleLocker: false,
        justPauseOrStart: false,
        justToggleSound: false,
        justNavUp: false,
        justNavDown: false,
        justNavLeft: false,
        justNavRight: false,
      };
    }

    if (!connectedName) {
      connectedName = pad.id || 'Game Controller';
      onConnect?.(connectedName);
    }

    const isStandard = pad.mapping === 'standard';
    const dz = config.gamepadDeadzone ?? 0.18;
    const lookSpeed = config.gamepadLookSpeed ?? 380;

    // Detect any pressed button index for friendly live status display
    const activeBtns = [];
    if (pad.buttons) {
      for (let i = 0; i < pad.buttons.length; i++) {
        if (isButtonDown(pad, i)) activeBtns.push(i);
      }
    }
    if (activeBtns.length > 0) {
      lastDebugInfo = `Btn #${activeBtns.join(',')}`;
    }

    const dpad = readDpad(pad);
    const stickX = applyDeadzone(pad.axes?.[0], dz);
    const stickY = applyDeadzone(pad.axes?.[1], dz);

    const dpadRight = (dpad.right ? 1 : 0) - (dpad.left ? 1 : 0);
    const dpadForward = (dpad.up ? 1 : 0) - (dpad.down ? 1 : 0);

    const moveRight = Math.max(-1, Math.min(1, stickX + dpadRight));
    const moveForward = Math.max(-1, Math.min(1, -stickY + dpadForward));

    // Right stick look (standard axes[2,3]; some Android pads use axes[2,3] or [3,4])
    const rawLookX = pad.axes?.[2] ?? 0;
    const rawLookY = pad.axes?.[3] ?? 0;
    const lookX = applyDeadzone(rawLookX, dz);
    const lookY = applyDeadzone(rawLookY, dz);

    const wasKeyDown = (key, down) => {
      const prev = prevPressed.get(key) || false;
      prevPressed.set(key, down);
      return down && !prev;
    };

    // Map buttons safely across both Standard and Android HID XYBA/L1L2/R1R2 controllers
    const btnA = isButtonDown(pad, 0);
    const btnB = isButtonDown(pad, 1);
    const btnX = isStandard ? isButtonDown(pad, 2) : anyButtonDown(pad, [2, 3]);
    const btnY = isStandard ? isButtonDown(pad, 3) : isButtonDown(pad, 4);
    const btnL1L2 = isStandard ? anyButtonDown(pad, [4, 6]) : anyButtonDown(pad, [6, 8]);
    const btnR1R2 = isStandard ? anyButtonDown(pad, [5, 7]) : anyButtonDown(pad, [7, 9]);
    const btnSelect = isStandard ? isButtonDown(pad, 8) : isButtonDown(pad, 10);
    const btnStart = isStandard ? isButtonDown(pad, 9) : anyButtonDown(pad, [9, 11]);

    const stickUpNow = stickY < -0.55 || dpad.up;
    const stickDownNow = stickY > 0.55 || dpad.down;
    const stickLeftNow = stickX < -0.55 || dpad.left;
    const stickRightNow = stickX > 0.55 || dpad.right;

    const justNavUp = stickUpNow && !prevStickDir.up;
    const justNavDown = stickDownNow && !prevStickDir.down;
    const justNavLeft = stickLeftNow && !prevStickDir.left;
    const justNavRight = stickRightNow && !prevStickDir.right;
    prevStickDir = {
      up: stickUpNow,
      down: stickDownNow,
      left: stickLeftNow,
      right: stickRightNow,
    };

    return {
      connected: true,
      name: connectedName,
      lastButtonText: lastDebugInfo,
      isStandard,
      stickX,
      stickY,
      dpadForward,
      dpadRight,
      moveForward,
      moveRight,
      lookDx: lookX * lookSpeed * dt,
      lookDy: lookY * lookSpeed * 0.78 * dt,
      jump: btnA || btnL1L2,
      fire: btnR1R2 || btnX,
      justConfirm: wasKeyDown('confirm', btnA),
      justBack: wasKeyDown('back', btnB),
      justToggleLocker: wasKeyDown('locker', btnY),
      justPauseOrStart: wasKeyDown('start', btnStart),
      justToggleSound: wasKeyDown('sound', btnSelect),
      justNavUp,
      justNavDown,
      justNavLeft,
      justNavRight,
    };
  }

  return {
    poll,
    isConnected: () => Boolean(connectedName || getActivePad()),
  };
}
