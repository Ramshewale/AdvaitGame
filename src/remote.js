import * as THREE from 'three';

/**
 * Normalizes keyboard + Android TV / Smart TV remote events across
 * browser implementations (code, key, and legacy keyCode).
 */
export function normalizeRemoteAction(e) {
  const code = e.code || '';
  const key = e.key || '';
  const kc = e.keyCode || e.which || 0;

  if (code === 'ArrowUp' || key === 'ArrowUp' || key === 'Up' || kc === 38) return 'up';
  if (code === 'ArrowDown' || key === 'ArrowDown' || key === 'Down' || kc === 40) return 'down';
  if (code === 'ArrowLeft' || key === 'ArrowLeft' || key === 'Left' || kc === 37) return 'left';
  if (code === 'ArrowRight' || key === 'ArrowRight' || key === 'Right' || kc === 39) return 'right';

  if (
    code === 'Enter' ||
    code === 'NumpadEnter' ||
    code === 'Select' ||
    key === 'Enter' ||
    key === 'Select' ||
    key === 'Accept' ||
    key === 'DPadCenter' ||
    kc === 13 ||
    kc === 23 ||
    kc === 96 ||
    kc === 108
  ) {
    return 'confirm';
  }

  if (
    code === 'Escape' ||
    code === 'Backspace' ||
    code === 'GoBack' ||
    key === 'Escape' ||
    key === 'Backspace' ||
    key === 'GoBack' ||
    key === 'BrowserBack' ||
    kc === 27 ||
    kc === 8 ||
    kc === 4 ||
    kc === 97 ||
    kc === 461 ||
    kc === 10009
  ) {
    return 'back';
  }

  if (
    code === 'MediaPlayPause' ||
    key === 'MediaPlayPause' ||
    kc === 179 ||
    kc === 415
  ) {
    return 'playpause';
  }

  return null;
}

/**
 * Moves focus smoothly between enabled buttons inside an overlay using
 * 2D screen geometry so TV remote D-pad arrows always reach every option.
 */
export function moveOverlayFocus(overlayEl, dir) {
  const buttons = Array.from(overlayEl.querySelectorAll('button:not(:disabled)'));
  if (buttons.length === 0) return null;

  const active = document.activeElement;
  if (!active || !overlayEl.contains(active) || active.disabled) {
    buttons[0].focus();
    return buttons[0];
  }

  if (buttons.length === 1) {
    buttons[0].focus();
    return buttons[0];
  }

  const currRect = active.getBoundingClientRect();
  const cx = currRect.left + currRect.width / 2;
  const cy = currRect.top + currRect.height / 2;

  let bestBtn = null;
  let bestScore = Infinity;

  for (const btn of buttons) {
    if (btn === active) continue;
    const r = btn.getBoundingClientRect();
    const bx = r.left + r.width / 2;
    const by = r.top + r.height / 2;
    const dx = bx - cx;
    const dy = by - cy;

    let primary = 0;
    let secondary = 0;
    if (dir === 'up') {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx) * 1.6;
    } else if (dir === 'down') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx) * 1.6;
    } else if (dir === 'left') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy) * 2.2;
    } else if (dir === 'right') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy) * 2.2;
    }

    const score = primary + secondary;
    if (score < bestScore) {
      bestScore = score;
      bestBtn = btn;
    }
  }

  // Fallback linear step if no button strictly in that half-plane
  if (!bestBtn) {
    const idx = buttons.indexOf(active);
    if (dir === 'down' || dir === 'right') {
      bestBtn = buttons[(idx + 1) % buttons.length];
    } else {
      bestBtn = buttons[(idx - 1 + buttons.length) % buttons.length];
    }
  }

  bestBtn?.focus();
  return bestBtn;
}

const losRay = new THREE.Raycaster();
const camForwardTmp = new THREE.Vector3();
const fromTmp = new THREE.Vector3();
const toTmp = new THREE.Vector3();

/**
 * Finds the nearest visible bot inside a friendly forward cone for TV Remote aiming.
 */
export function findAutoAimTarget(camera, playerState, botsList, shootTargets, config) {
  if (!playerState || playerState.isParachuting || !botsList?.length) return null;

  camera.updateMatrixWorld();
  camera.getWorldDirection(camForwardTmp);

  const maxRange = config.tvRemoteAutoAimRange ?? 48;
  const maxAngleRad = ((config.tvRemoteAutoAimAngleDeg ?? 24) * Math.PI) / 180;
  const minDot = Math.cos(maxAngleRad);

  fromTmp.set(playerState.x, playerState.y + 1.45, playerState.z);

  let bestBot = null;
  let bestScore = Infinity;

  for (const bot of botsList) {
    if (!bot.alive) continue;
    toTmp.set(bot.x, bot.y + 1.25, bot.z);

    const toBotFromCam = toTmp.clone().sub(camera.position);
    const camDist = toBotFromCam.length();
    if (camDist < 1 || camDist > maxRange + 10) continue;

    const dot = toBotFromCam.divideScalar(camDist).dot(camForwardTmp);
    if (dot < minDot) continue;

    const dirFromPlayer = toTmp.clone().sub(fromTmp);
    const playerDist = dirFromPlayer.length();
    if (playerDist > maxRange) continue;

    // Confirm no wall/crate blocks line of sight
    losRay.set(fromTmp, dirFromPlayer.divideScalar(Math.max(0.01, playerDist)));
    losRay.far = Math.max(0.1, playerDist - 0.6);
    const blockers = losRay.intersectObjects(shootTargets, true);
    if (blockers.length > 0) continue;

    const anglePenalty = (1 - dot) * 40;
    const score = playerDist + anglePenalty;
    if (score < bestScore) {
      bestScore = score;
      bestBot = {
        bot,
        point: toTmp.clone(),
        dist: playerDist,
      };
    }
  }

  return bestBot;
}
