import * as THREE from 'three';
import { GAME_CONFIG } from './gameConfig.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createSoundSystem } from './sound.js';
import { createBlasterSystem } from './blaster.js';
import { createBotManager } from './bots.js';
import { createSafeZone } from './safezone.js';
import { createMinimap } from './minimap.js';
import { createProfileManager, SCORE_RULES } from './profile.js';
import { createGamepadController } from './gamepad.js';
import { findAutoAimTarget, moveOverlayFocus, normalizeRemoteAction } from './remote.js';

// Fill HUD labels from Advait's Control Panel
document.title = GAME_CONFIG.gameTitle;
document.getElementById('hud-title').textContent = GAME_CONFIG.gameTitle;
document.getElementById('overlay-title').textContent = GAME_CONFIG.gameTitle;
document.getElementById('hero-name-display').textContent = GAME_CONFIG.heroName;
document.getElementById('overlay-hero').textContent = GAME_CONFIG.heroName;

const container = document.getElementById('game-container');
const screenFlashEl = document.getElementById('screen-flash');
const rankBadgeEl = document.getElementById('rank-badge');
const gamepadBadgeEl = document.getElementById('gamepad-badge');
const levelDisplayEl = document.getElementById('level-display');
const xpTextEl = document.getElementById('xp-text');
const xpBarFillEl = document.getElementById('xp-bar-fill');
const pointsDisplayEl = document.getElementById('points-display');
const winsDisplayEl = document.getElementById('wins-display');

const statLabelEl = document.getElementById('stat-label');
const statusEl = document.getElementById('status-text');
const aliveCountEl = document.getElementById('alive-count');
const taggedCountEl = document.getElementById('tagged-count');
const splashCountEl = document.getElementById('splash-count');
const shieldBarFillEl = document.getElementById('shield-bar-fill');
const shieldValueEl = document.getElementById('shield-value');
const hpBarFillEl = document.getElementById('hp-bar-fill');
const hpValueEl = document.getElementById('hp-value');
const hudControlsEl = document.getElementById('hud-controls');

const zoneWarningEl = document.getElementById('zone-warning');
const comboCalloutEl = document.getElementById('combo-callout');
const hitMarkerEl = document.getElementById('hit-marker');
const crosshairEl = document.getElementById('crosshair');

const redeployButton = document.getElementById('redeploy-button');
const lockerButton = document.getElementById('locker-button');
const remoteButton = document.getElementById('remote-button');
const pauseButton = document.getElementById('pause-button');
const soundButton = document.getElementById('sound-button');

const startOverlay = document.getElementById('start-overlay');
const controllerStartStatusEl = document.getElementById('controller-start-status');
const playButton = document.getElementById('play-button');
const startArenaButton = document.getElementById('start-arena-button');
const startLockerButton = document.getElementById('start-locker-button');

const pauseOverlay = document.getElementById('pause-overlay');
const controllerPauseStatusEl = document.getElementById('controller-pause-status');
const resumeButton = document.getElementById('resume-button');
const pauseArenaButton = document.getElementById('pause-arena-button');
const pauseDropButton = document.getElementById('pause-drop-button');
const pauseLockerButton = document.getElementById('pause-locker-button');
const pauseRemoteButton = document.getElementById('pause-remote-button');
const pauseSoundButton = document.getElementById('pause-sound-button');

const resultOverlay = document.getElementById('result-overlay');
const resultBadgeEl = document.getElementById('result-badge');
const resultTitleEl = document.getElementById('result-title');
const resultSubtitleEl = document.getElementById('result-subtitle');
const resultStatsEl = document.getElementById('result-stats');
const arenaButton = document.getElementById('arena-button');
const retryButton = document.getElementById('retry-button');
const resultLockerButton = document.getElementById('result-locker-button');

const lockerOverlay = document.getElementById('locker-overlay');
const lockerSummaryEl = document.getElementById('locker-summary');
const themeListEl = document.getElementById('theme-list');
const closeLockerButton = document.getElementById('close-locker-button');

// Detect Android TV / Smart TV browser for lighter shadows, overscan & TV Remote mode
const isAndroidNoTouch = /Android/i.test(navigator.userAgent) && (navigator.maxTouchPoints || 0) === 0;
const isTvMode =
  Boolean(GAME_CONFIG.tvPerformanceMode) ||
  isAndroidNoTouch ||
  /Android TV|GoogleTV|SMART-TV|SmartTV|Tizen|Web0S|AFT|BRAVIA|TV Bro|BrowseHere|MiTV|SHIELD/i.test(
    navigator.userAgent,
  );

// Set up Three.js Scene, Camera, and Renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 500);

const renderer = new THREE.WebGLRenderer({ antialias: !isTvMode });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(
  isTvMode ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2),
);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Build Profile, Sound, World, Safe Zone, Minimap, Hero, Blaster, Bots & Gamepad
const profileManager = createProfileManager();
const sound = createSoundSystem(GAME_CONFIG.soundEnabled);
const world = createWorld(scene, GAME_CONFIG, isTvMode);
const safeZone = createSafeZone(scene, GAME_CONFIG, world);
const minimap = createMinimap(document.getElementById('minimap-canvas'), GAME_CONFIG, world);
const player = createPlayer(scene, GAME_CONFIG, world, sound);
const blaster = createBlasterSystem(scene, GAME_CONFIG, sound);
const bots = createBotManager(scene, GAME_CONFIG, world, blaster, sound);
const gamepad = createGamepadController(GAME_CONFIG, {
  onConnect: () => {
    gamepadBadgeEl.classList.remove('hidden');
    showCallout('GAMEPAD READY!');
  },
  onDisconnect: () => {
    gamepadBadgeEl.classList.add('hidden');
  },
});

// Input & Juice Timers
const keys = new Set();
const remoteHeld = new Set();
let isRemoteMode = isTvMode;
let isDragging = false;
let isMouseFiring = false;
let lastMouseX = 0;
let lastMouseY = 0;
let fireCooldown = 0;
let crosshairFlashTimer = 0;
let hitMarkerTimer = 0;
let screenFlashTimer = 0;
let calloutTimer = 0;
let celebrateConfettiTimer = 0;
let lastTagTimestamp = -999;
let matchEnded = false;
let matchPointsEarned = 0;
let matchXpEarned = 0;
const muzzlePosVec = new THREE.Vector3();

function updateRemoteModeUi() {
  remoteButton.textContent = isRemoteMode ? 'Remote: ON' : 'Remote: OFF';
  remoteButton.classList.toggle('active', isRemoteMode);
  pauseRemoteButton.textContent = `TV REMOTE MODE: ${isRemoteMode ? 'ON' : 'OFF'}`;

  if (isRemoteMode) {
    hudControlsEl.innerHTML = `
      <span><b>Up / Down</b>: Run &amp; Glide</span>
      <span><b>Left / Right</b>: Turn Camera</span>
      <span><b>OK / Enter</b>: Blast &amp; Dive</span>
      <span><b>Back / P</b>: Menu</span>
    `;
  } else {
    hudControlsEl.innerHTML = `
      <span><b>WASD</b> / Stick: Move</span>
      <span><b>Space / A</b>: Dive &amp; Jump</span>
      <span><b>Click / F / RT</b>: Blast</span>
      <span><b>R / Start</b>: Drop</span>
      <span><b>T / Y</b>: Themes</span>
      <span><b>P</b>: Menu</span>
      <span><b>M</b>: Sound</span>
    `;
  }
}

function setRemoteMode(next) {
  isRemoteMode = Boolean(next);
  updateRemoteModeUi();
}
updateRemoteModeUi();

function getActiveOverlay() {
  if (!lockerOverlay.classList.contains('hidden')) return lockerOverlay;
  if (!pauseOverlay.classList.contains('hidden')) return pauseOverlay;
  if (!resultOverlay.classList.contains('hidden')) return resultOverlay;
  if (!startOverlay.classList.contains('hidden')) return startOverlay;
  return null;
}

function focusDefaultInVisibleOverlay() {
  const overlay = getActiveOverlay();
  if (!overlay) return;
  if (overlay === lockerOverlay) {
    const firstEnabled = overlay.querySelector('button:not(:disabled)');
    firstEnabled?.focus();
  } else if (overlay === pauseOverlay) {
    resumeButton.focus();
  } else if (overlay === resultOverlay) {
    arenaButton.focus();
  } else if (overlay === startOverlay) {
    playButton.focus();
  }
}

function applyActiveTheme() {
  const theme = profileManager.getActiveTheme();
  player.applyTheme(theme);
  blaster.setPalette(theme.blasterColors);
}

function updateProfileHud() {
  const st = profileManager.getState();
  rankBadgeEl.textContent = st.rankTitle;
  levelDisplayEl.textContent = String(st.level);
  xpTextEl.textContent = `${st.xp} / ${st.xpNeeded} XP`;
  xpBarFillEl.style.width = `${Math.min(100, (st.xp / st.xpNeeded) * 100)}%`;
  pointsDisplayEl.textContent = String(st.points);
  winsDisplayEl.textContent = String(st.wins);
}

function showCallout(text) {
  comboCalloutEl.textContent = text;
  comboCalloutEl.classList.remove('hidden');
  calloutTimer = 1.65;
}

function grantProgress(reward, customCallout = null) {
  matchPointsEarned += reward.points || 0;
  matchXpEarned += reward.xp || 0;
  const outcome = profileManager.awardReward(reward);
  updateProfileHud();

  if (outcome.newlyUnlocked.length > 0) {
    showCallout(`THEME UNLOCKED: ${outcome.newlyUnlocked[0].name}!`);
    sound.playLevelUp();
  } else if (outcome.leveledUp) {
    const newRank = profileManager.getState().rankTitle;
    showCallout(`LEVEL UP! Lv ${outcome.newLevel} — ${newRank}!`);
    sound.playLevelUp();
  } else if (customCallout) {
    showCallout(customCallout);
  }
}

function renderLocker() {
  const st = profileManager.getState();
  lockerSummaryEl.innerHTML = `
    Rank: <b>${st.rankTitle}</b> &nbsp;•&nbsp;
    Level: <b>${st.level}</b> (${st.xp}/${st.xpNeeded} XP) &nbsp;•&nbsp;
    Points: <b>${st.points}</b> &nbsp;•&nbsp;
    Wins: <b>${st.wins}</b>
  `;

  themeListEl.innerHTML = '';
  for (const theme of profileManager.themes) {
    const unlocked = st.unlockedThemes.includes(theme.id);
    const equipped = st.selectedTheme === theme.id;

    const card = document.createElement('div');
    card.className = `theme-item${equipped ? ' equipped' : ''}`;

    const swatch = document.createElement('div');
    swatch.className = 'theme-swatch';
    swatch.style.background = theme.previewGradient;

    const name = document.createElement('div');
    name.className = 'theme-name';
    name.textContent = theme.name;

    const req = document.createElement('div');
    req.className = 'theme-req';
    req.textContent = unlocked ? 'Unlocked!' : `Unlock: ${theme.requirementText}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-btn${equipped ? ' equipped-btn' : unlocked ? '' : ' locked-btn'}`;
    btn.textContent = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `LOCKED (${theme.requirementText})`;
    btn.disabled = !unlocked || equipped;

    btn.addEventListener('click', () => {
      if (profileManager.selectTheme(theme.id)) {
        applyActiveTheme();
        renderLocker();
        closeLockerButton.focus();
      }
    });

    card.append(swatch, name, req, btn);
    themeListEl.appendChild(card);
  }
}

function openLocker() {
  exitPointerSafely();
  isMouseFiring = false;
  keys.clear();
  remoteHeld.clear();
  renderLocker();
  lockerOverlay.classList.remove('hidden');
  focusDefaultInVisibleOverlay();
}

function closeLocker() {
  lockerOverlay.classList.add('hidden');
  focusDefaultInVisibleOverlay();
}

function openPauseMenu() {
  if (getActiveOverlay()) return;
  exitPointerSafely();
  isMouseFiring = false;
  keys.clear();
  remoteHeld.clear();
  pauseOverlay.classList.remove('hidden');
  resumeButton.focus();
}

function closePauseMenu() {
  pauseOverlay.classList.add('hidden');
}

applyActiveTheme();
updateProfileHud();

player.setOnHeal(() => {
  triggerScreenFlash('heal');
  grantProgress(
    { points: SCORE_RULES.medkitPoints },
    `MEDKIT! +${SCORE_RULES.medkitPoints} pts`,
  );
});

function updateSoundButtonLabel() {
  const on = sound.isEnabled();
  soundButton.textContent = on ? 'Sound: ON (M)' : 'Sound: OFF (M)';
  soundButton.classList.toggle('muted', !on);
  pauseSoundButton.textContent = `SOUND: ${on ? 'ON (M)' : 'OFF (M)'}`;
}
updateSoundButtonLabel();

function toggleSound() {
  sound.setEnabled(!sound.isEnabled());
  updateSoundButtonLabel();
}

function lockPointerSafely() {
  if (isTvMode || isRemoteMode) return;
  try {
    const req = renderer.domElement.requestPointerLock?.();
    if (req && typeof req.catch === 'function') {
      req.catch(() => {});
    }
  } catch {
    // Fallback mouse drag & Q/E look still work
  }
}

function exitPointerSafely() {
  try {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  } catch {
    // Ignore
  }
}

function triggerScreenFlash(kind) {
  screenFlashEl.classList.remove('hit', 'heal');
  screenFlashEl.classList.add(kind);
  screenFlashTimer = 0.22;
}

function showMatchResult(won) {
  if (matchEnded) return;
  matchEnded = true;
  isMouseFiring = false;
  keys.clear();
  remoteHeld.clear();
  pauseOverlay.classList.add('hidden');
  exitPointerSafely();

  const tagged = bots.getTaggedCount();
  const splashes = blaster.getSplashCount();

  if (won) {
    sound.playVictory();
    player.startCelebration();
    celebrateConfettiTimer = 0.1;

    grantProgress({
      wins: SCORE_RULES.victoryWins,
      points: SCORE_RULES.victoryPoints,
      xp: SCORE_RULES.victoryXp,
    });

    resultOverlay.classList.add('podium-mode');
    resultBadgeEl.textContent = 'VICTORY #1';
    resultTitleEl.textContent = 'BOOYAH!';
    resultSubtitleEl.textContent = `Awesome job, ${GAME_CONFIG.heroName}! +${SCORE_RULES.victoryPoints} pts & +${SCORE_RULES.victoryXp} XP!`;
  } else {
    resultOverlay.classList.remove('podium-mode');
    resultBadgeEl.textContent = 'GREAT EFFORT!';
    resultTitleEl.textContent = `GOOD TRY, ${GAME_CONFIG.heroName.toUpperCase()}!`;
    resultSubtitleEl.textContent = `You tagged ${tagged} bot${tagged === 1 ? '' : 's'}! Ready for another round?`;
  }

  resultStatsEl.textContent = `Tagged: ${tagged}  •  Splashes: ${splashes}  •  Earned: +${matchPointsEarned} pts / +${matchXpEarned} XP`;
  resultOverlay.classList.remove('hidden');
  arenaButton.focus();
}

function startNewBattle({ arenaMode = false } = {}) {
  matchEnded = false;
  isMouseFiring = false;
  fireCooldown = 0;
  lastTagTimestamp = -999;
  matchPointsEarned = 0;
  matchXpEarned = 0;
  keys.clear();
  remoteHeld.clear();

  startOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  resultOverlay.classList.remove('podium-mode');
  lockerOverlay.classList.add('hidden');
  zoneWarningEl.classList.add('hidden');

  blaster.resetMatchStats();
  safeZone.reset();
  if (arenaMode) {
    player.startArenaMode();
    bots.spawnBots({ instantLand: true });
    showCallout('PLAY ARENA! GO!');
  } else {
    player.startParachuteDrop(true);
    bots.spawnBots({ instantLand: false });
  }
}

function fireBlaster(overrideAimPoint = null) {
  const muzzlePos = player.getMuzzleWorldPosition(muzzlePosVec);
  const shotColor = blaster.fire(
    camera,
    player.state,
    muzzlePos,
    world.shootTargets,
    bots.getActiveHitboxes(),
    overrideAimPoint,
  );
  player.triggerShootPose(shotColor);
  fireCooldown = GAME_CONFIG.blasterFireDelay || 0.16;
  crosshairFlashTimer = 0.09;
  crosshairEl.classList.add('firing');
  crosshairEl.style.borderColor = shotColor;
}

function handleOverlayActions({
  justConfirm = false,
  justBack = false,
  justNavUp = false,
  justNavDown = false,
  justNavLeft = false,
  justNavRight = false,
} = {}) {
  const overlay = getActiveOverlay();
  if (!overlay) return false;

  if (justBack) {
    if (overlay === lockerOverlay) {
      closeLocker();
      return true;
    }
    if (overlay === pauseOverlay) {
      closePauseMenu();
      return true;
    }
    return false;
  }

  const navDir = justNavUp
    ? 'up'
    : justNavDown
      ? 'down'
      : justNavLeft
        ? 'left'
        : justNavRight
          ? 'right'
          : null;

  if (navDir) {
    moveOverlayFocus(overlay, navDir);
    return true;
  }

  if (justConfirm) {
    const active = document.activeElement;
    if (active && overlay.contains(active) && active.tagName === 'BUTTON' && !active.disabled) {
      active.click();
    } else if (overlay === lockerOverlay) {
      closeLocker();
    } else if (overlay === pauseOverlay) {
      resumeButton.click();
    } else if (overlay === resultOverlay) {
      arenaButton.click();
    } else if (overlay === startOverlay) {
      playButton.click();
    }
    return true;
  }

  return false;
}

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  const action = normalizeRemoteAction(e);
  if (e.keyCode === 23 && !isRemoteMode) {
    setRemoteMode(true);
  }

  const activeOverlay = getActiveOverlay();
  if (activeOverlay) {
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      e.preventDefault();
      if (!e.repeat) {
        moveOverlayFocus(activeOverlay, action);
      }
      return;
    }
    if (action === 'confirm' || e.code === 'Space' || e.keyCode === 32) {
      e.preventDefault();
      if (!e.repeat) {
        handleOverlayActions({ justConfirm: true });
      }
      return;
    }
    if (action === 'back') {
      e.preventDefault();
      if (!e.repeat) {
        handleOverlayActions({ justBack: true });
      }
      return;
    }
  } else {
    if (action) {
      remoteHeld.add(action);
      if (['up', 'down', 'left', 'right', 'confirm', 'back'].includes(action)) {
        e.preventDefault();
      }
    }
    if (!e.repeat && (action === 'back' || action === 'playpause' || e.code === 'KeyP')) {
      e.preventDefault();
      openPauseMenu();
      return;
    }
  }

  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'KeyR' && !e.repeat && startOverlay.classList.contains('hidden')) {
    startNewBattle({ arenaMode: false });
  }
  if (e.code === 'KeyT' && !e.repeat) {
    if (lockerOverlay.classList.contains('hidden')) openLocker();
    else closeLocker();
  }
  if (e.code === 'KeyV' && !e.repeat) {
    setRemoteMode(!isRemoteMode);
    showCallout(isRemoteMode ? 'TV REMOTE MODE: ON' : 'TV REMOTE MODE: OFF');
  }
  if (e.code === 'KeyM' && !e.repeat) {
    toggleSound();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  const action = normalizeRemoteAction(e);
  if (action) {
    remoteHeld.delete(action);
  }
});

window.addEventListener('blur', () => {
  keys.clear();
  remoteHeld.clear();
  isDragging = false;
  isMouseFiring = false;
});

playButton.focus();

playButton.addEventListener('click', () => {
  startOverlay.classList.add('hidden');
  lockPointerSafely();
});

startArenaButton.addEventListener('click', () => {
  startNewBattle({ arenaMode: true });
  lockPointerSafely();
});

arenaButton.addEventListener('click', () => {
  startNewBattle({ arenaMode: true });
  lockPointerSafely();
});

retryButton.addEventListener('click', () => {
  startNewBattle({ arenaMode: false });
  lockPointerSafely();
});

redeployButton.addEventListener('click', (e) => {
  e.stopPropagation();
  redeployButton.blur();
  startNewBattle({ arenaMode: false });
});

lockerButton.addEventListener('click', (e) => {
  e.stopPropagation();
  lockerButton.blur();
  openLocker();
});

remoteButton.addEventListener('click', (e) => {
  e.stopPropagation();
  remoteButton.blur();
  setRemoteMode(!isRemoteMode);
  showCallout(isRemoteMode ? 'TV REMOTE MODE: ON' : 'TV REMOTE MODE: OFF');
});

pauseButton.addEventListener('click', (e) => {
  e.stopPropagation();
  pauseButton.blur();
  openPauseMenu();
});

resumeButton.addEventListener('click', closePauseMenu);
pauseArenaButton.addEventListener('click', () => startNewBattle({ arenaMode: true }));
pauseDropButton.addEventListener('click', () => startNewBattle({ arenaMode: false }));
pauseLockerButton.addEventListener('click', openLocker);
pauseRemoteButton.addEventListener('click', () => setRemoteMode(!isRemoteMode));
pauseSoundButton.addEventListener('click', toggleSound);

startLockerButton.addEventListener('click', openLocker);
resultLockerButton.addEventListener('click', openLocker);
closeLockerButton.addEventListener('click', closeLocker);

soundButton.addEventListener('click', (e) => {
  e.stopPropagation();
  soundButton.blur();
  toggleSound();
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (getActiveOverlay() || matchEnded) return;
  isDragging = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;

  if (e.button === 0) {
    isMouseFiring = true;
    if (fireCooldown <= 0) {
      fireBlaster();
    }
    if (document.pointerLockElement !== renderer.domElement) {
      lockPointerSafely();
    }
  }
});

window.addEventListener('mouseup', (e) => {
  isDragging = false;
  if (e.button === 0) {
    isMouseFiring = false;
  }
});

window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === renderer.domElement) {
    player.addLookDelta(e.movementX, e.movementY);
  } else if (isDragging && !getActiveOverlay() && !matchEnded) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    player.addLookDelta(dx * 1.4, dy * 1.4);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main 60 FPS Game Loop
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  for (const cloud of world.clouds) {
    cloud.position.x += cloud.userData.speed * dt;
    if (cloud.position.x > 130) cloud.position.x = -130;
  }

  const pad = gamepad.poll(dt);
  let overlayHandled = false;

  if (pad.connected) {
    const shortName = (pad.name || 'Controller').slice(0, 28);
    const debugSuffix = pad.lastButtonText ? ` • ${pad.lastButtonText}` : '';
    const statusMsg = `Controller Ready: ${shortName}${debugSuffix}`;
    controllerStartStatusEl.textContent = statusMsg;
    controllerStartStatusEl.classList.add('ready');
    controllerPauseStatusEl.textContent = statusMsg;
    controllerPauseStatusEl.classList.add('ready');

    if (pad.justToggleSound) toggleSound();
    if (pad.justToggleLocker && !getActiveOverlay()) {
      openLocker();
    } else if (pad.justToggleLocker && !lockerOverlay.classList.contains('hidden')) {
      closeLocker();
    }

    const activeOnPoll = getActiveOverlay();
    if (activeOnPoll) {
      overlayHandled = handleOverlayActions({
        justConfirm: pad.justConfirm || (pad.justPauseOrStart && activeOnPoll !== lockerOverlay),
        justBack: pad.justBack || (pad.justPauseOrStart && activeOnPoll === pauseOverlay),
        justNavUp: pad.justNavUp,
        justNavDown: pad.justNavDown,
        justNavLeft: pad.justNavLeft,
        justNavRight: pad.justNavRight,
      });
    } else if (pad.justPauseOrStart && !matchEnded) {
      openPauseMenu();
      overlayHandled = true;
    }
  } else {
    controllerStartStatusEl.classList.remove('ready');
    controllerPauseStatusEl.classList.remove('ready');
  }

  const wasdForward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const wasdRight = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

  const remoteForward = (remoteHeld.has('up') ? 1 : 0) - (remoteHeld.has('down') ? 1 : 0);
  const padDpadForward = pad.connected ? pad.dpadForward || 0 : 0;
  const padStickForward = pad.connected ? -(pad.stickY || 0) : 0;
  const padStickRight = pad.connected ? pad.stickX || 0 : 0;

  const remoteTurnLeft = isRemoteMode && (remoteHeld.has('left') || (pad.connected && pad.dpadRight < -0.5));
  const remoteTurnRight = isRemoteMode && (remoteHeld.has('right') || (pad.connected && pad.dpadRight > 0.5));
  const arrowStrafeRight = isRemoteMode
    ? 0
    : ((remoteHeld.has('right') ? 1 : 0) - (remoteHeld.has('left') ? 1 : 0)) + (pad.connected ? pad.dpadRight || 0 : 0);

  const isOverlayPaused = !lockerOverlay.classList.contains('hidden') || !pauseOverlay.classList.contains('hidden');
  const isPlaying = !getActiveOverlay() && !matchEnded;

  const remoteDive = isRemoteMode && player.state.isParachuting && (remoteHeld.has('confirm') || (!overlayHandled && pad.jump));

  const input = {
    moveForward: Math.max(-1, Math.min(1, wasdForward + remoteForward + padDpadForward + padStickForward)),
    moveRight: Math.max(-1, Math.min(1, wasdRight + arrowStrafeRight + padStickRight)),
    jump: keys.has('Space') || remoteDive || (!overlayHandled && pad.jump),
    turnLeft: keys.has('KeyQ') || remoteTurnLeft,
    turnRight: keys.has('KeyE') || remoteTurnRight,
    turnRate: isRemoteMode ? GAME_CONFIG.tvRemoteTurnSpeed : GAME_CONFIG.turnKeySpeed,
    autoHop: isRemoteMode,
  };

  if (isPlaying && (pad.lookDx !== 0 || pad.lookDy !== 0)) {
    player.addLookDelta(pad.lookDx, pad.lookDy);
  }

  player.update(dt, input, camera, isPlaying);

  // TV Remote Auto-Aim assist
  const autoAim =
    isPlaying && isRemoteMode
      ? findAutoAimTarget(camera, player.state, bots.getBots(), world.shootTargets, GAME_CONFIG)
      : null;
  crosshairEl.classList.toggle('locked', Boolean(autoAim));

  // Victory confetti celebration loop!
  if (player.state.isCelebrating) {
    celebrateConfettiTimer -= dt;
    if (celebrateConfettiTimer <= 0) {
      celebrateConfettiTimer = 0.75;
      const pPos = new THREE.Vector3(
        player.state.x + (Math.random() - 0.5) * 2.4,
        player.state.y + 0.5,
        player.state.z + (Math.random() - 0.5) * 2.4,
      );
      blaster.spawnConfettiBurst(pPos, profileManager.getActiveTheme().blasterColors);
    }
  }

  if (fireCooldown > 0) fireCooldown = Math.max(0, fireCooldown - dt);
  if (crosshairFlashTimer > 0) {
    crosshairFlashTimer -= dt;
    if (crosshairFlashTimer <= 0) {
      crosshairEl.classList.remove('firing');
      crosshairEl.style.borderColor = '';
    }
  }
  if (hitMarkerTimer > 0) {
    hitMarkerTimer -= dt;
    if (hitMarkerTimer <= 0) {
      hitMarkerEl.classList.remove('active');
    }
  }
  if (screenFlashTimer > 0) {
    screenFlashTimer -= dt;
    if (screenFlashTimer <= 0) {
      screenFlashEl.classList.remove('hit', 'heal');
    }
  }
  if (calloutTimer > 0) {
    calloutTimer -= dt;
    if (calloutTimer <= 0) {
      comboCalloutEl.classList.add('hidden');
    }
  }

  const remoteShoot = isRemoteMode && !player.state.isParachuting && (remoteHeld.has('confirm') || (!overlayHandled && pad.fire));
  if (isPlaying && (isMouseFiring || keys.has('KeyF') || remoteShoot || (!overlayHandled && pad.fire)) && fireCooldown <= 0) {
    if (remoteShoot && autoAim?.point) {
      player.nudgeAimTowardPoint(autoAim.point, 0.35);
    }
    fireBlaster(remoteShoot && autoAim?.point ? autoAim.point : null);
  }

  const zoneState = safeZone.update(dt, isPlaying, player.state, (dmg) => {
    const res = player.takeDamage(dmg, { bypassShield: true });
    triggerScreenFlash('hit');
    if (res.defeated) showMatchResult(false);
  });
  zoneWarningEl.classList.toggle('hidden', !isPlaying || player.state.isParachuting || zoneState.inside);

  bots.update(dt, player, camera, isPlaying, safeZone);

  if (!isOverlayPaused) {
    blaster.update(dt, world.shootTargets, {
      botHitboxes: bots.getActiveHitboxes(),
      playerState: player.state,
      onHitBot: (botId, hitPoint, color) => {
        hitMarkerEl.classList.add('active');
        hitMarkerTimer = 0.14;

        const res = bots.hitBot(botId, hitPoint, color, player.state);
        if (res.eliminated) {
          const nowSec = now / 1000;
          const isDoubleSplat = nowSec - lastTagTimestamp <= 4.5;
          lastTagTimestamp = nowSec;

          const pts =
            SCORE_RULES.botSplatPoints +
            (res.wasRooftopTag ? SCORE_RULES.rooftopBonusPoints : 0);

          let callout = `+${pts} pts • +${SCORE_RULES.botSplatXp} XP`;
          if (isDoubleSplat && res.wasRooftopTag) {
            callout = `DOUBLE SPLAT + ROOFTOP TAG! +${pts} pts!`;
            sound.playDoubleSplat();
          } else if (isDoubleSplat) {
            callout = `DOUBLE SPLAT! +${pts} pts!`;
            sound.playDoubleSplat();
          } else if (res.wasRooftopTag) {
            callout = `ROOFTOP TAG! +${pts} pts!`;
            sound.playRooftopTag();
          } else {
            sound.playBotTag();
          }

          grantProgress(
            { points: pts, xp: SCORE_RULES.botSplatXp },
            callout,
          );

          if (res.remainingBots === 0) {
            showMatchResult(true);
          }
        }
      },
      onHitPlayer: (damage) => {
        if (!isPlaying) return;
        const res = player.takeDamage(damage);
        triggerScreenFlash('hit');
        if (res.shieldBroken) {
          showCallout('SHIELD BROKEN!');
        }
        if (res.defeated) {
          showMatchResult(false);
        }
      },
    });
  }

  // Update Battle HUD & Circular Radar Minimap
  const aliveTotal = (player.state.hp > 0 ? 1 : 0) + bots.getAliveBotCount();
  aliveCountEl.textContent = String(aliveTotal);
  taggedCountEl.textContent = String(bots.getTaggedCount());
  splashCountEl.textContent = String(blaster.getSplashCount());

  const hpPct = Math.max(0, Math.min(100, (player.state.hp / player.state.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (player.state.shield / player.state.maxShield) * 100));
  hpBarFillEl.style.width = `${hpPct}%`;
  hpBarFillEl.classList.toggle('low', hpPct <= 30);
  hpValueEl.textContent = String(Math.ceil(player.state.hp));

  shieldBarFillEl.style.width = `${shieldPct}%`;
  shieldValueEl.textContent = String(Math.ceil(player.state.shield));

  if (statLabelEl.textContent !== player.state.hudCategory) {
    statLabelEl.textContent = player.state.hudCategory;
  }
  if (statusEl.textContent !== player.state.statusLabel) {
    statusEl.textContent = player.state.statusLabel;
  }

  minimap.render(player.state, bots.getBots(), bots.getPickups(), safeZone);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
