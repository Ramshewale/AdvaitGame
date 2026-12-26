import * as THREE from 'three';
import {
  createCharacterMesh,
  findSupportHeight,
  lerpAngle,
  resolveHorizontalCollisions,
} from './character.js';

/**
 * Creates the player controller with Parachute Drop, Arena spawn,
 * Free Fire camera, blaster pose, shield-break shake, and Victory Podium dance.
 */
export function createPlayer(scene, config, world, sound) {
  const { mesh, parachute, muzzleMarker, blasterTipMat, parts } = createCharacterMesh({
    suitColor: config.heroSuitColor,
    accentColor: config.heroAccentColor,
    backpackColor: config.heroBackpackColor,
    parachuteColors: config.parachuteColors,
  });
  scene.add(mesh);

  const state = {
    x: 0,
    y: config.parachuteStartHeight,
    z: config.parachuteStartZ,
    velY: 0,
    yaw: 0,
    pitch: 0.42,
    facingYaw: 0,
    onGround: false,
    isParachuting: true,
    isCelebrating: false,
    celebrateTime: 0,
    celebrateBaseY: 0,
    landLockTimer: 0,
    landingNoticeTimer: 0,
    landingMessage: 'Landed Safely!',
    aimHoldTimer: 0,
    recoilTimer: 0,
    shakeTimer: 0,
    walkCycle: 0,
    airTime: 0,
    cameraDistCurrent: config.cameraDistance + 3,
    radius: 0.55,
    hp: config.playerMaxHp || 100,
    maxHp: config.playerMaxHp || 100,
    shield: config.playerMaxShield || 50,
    maxShield: config.playerMaxShield || 50,
    statusLabel: 'Ready to Drop!',
    hudCategory: 'SKY DROP',
  };

  let onHealCallback = null;

  function applyTheme(theme) {
    if (!theme) return;
    const panelMats = parachute?.userData?.panelMats;
    if (Array.isArray(panelMats) && Array.isArray(theme.parachuteColors)) {
      panelMats.forEach((mat, idx) => {
        mat.color.set(theme.parachuteColors[idx % theme.parachuteColors.length]);
      });
    }
    if (theme.accentColor) {
      blasterTipMat.color.set(theme.accentColor);
      blasterTipMat.emissive.set(theme.accentColor);
    }
  }

  function resetVitals() {
    state.maxHp = config.playerMaxHp || 100;
    state.maxShield = config.playerMaxShield || 50;
    state.hp = state.maxHp;
    state.shield = state.maxShield;
  }

  function startParachuteDrop(shouldResetVitals = false) {
    state.x = 0;
    state.y = config.parachuteStartHeight;
    state.z = config.parachuteStartZ;
    state.velY = 0;
    state.yaw = 0;
    state.facingYaw = 0;
    state.pitch = 0.42;
    state.onGround = false;
    state.isParachuting = true;
    state.isCelebrating = false;
    state.celebrateTime = 0;
    state.landLockTimer = 0;
    state.landingNoticeTimer = 0;
    state.aimHoldTimer = 0;
    state.recoilTimer = 0;
    state.shakeTimer = 0;
    state.cameraDistCurrent = config.cameraDistance + 3;
    state.hudCategory = 'SKY DROP';
    state.statusLabel = `Parachuting! ${Math.round(state.y)}m`;

    if (shouldResetVitals) resetVitals();

    parachute.visible = true;
    parachute.rotation.set(0, 0, 0);
    parts.leftArmPivot.rotation.x = -2.25;
    parts.rightArmPivot.rotation.x = -2.25;
    mesh.position.set(state.x, state.y, state.z);
    mesh.rotation.y = state.facingYaw;
  }

  function startArenaMode() {
    resetVitals();
    state.x = 0;
    state.y = 0;
    state.z = 8;
    state.velY = 0;
    state.yaw = 0;
    state.facingYaw = 0;
    state.pitch = 0.2;
    state.onGround = true;
    state.isParachuting = false;
    state.isCelebrating = false;
    state.celebrateTime = 0;
    state.landLockTimer = 0;
    state.landingNoticeTimer = 1.4;
    state.landingMessage = 'Arena Mode! Go!';
    state.aimHoldTimer = 0;
    state.recoilTimer = 0;
    state.shakeTimer = 0;
    state.cameraDistCurrent = config.cameraDistance;
    state.hudCategory = 'ARENA BATTLE';
    state.statusLabel = 'Arena Mode! Go!';

    parachute.visible = false;
    parts.leftArmPivot.rotation.x = 0;
    parts.rightArmPivot.rotation.x = 0;
    mesh.position.set(state.x, state.y, state.z);
    mesh.rotation.y = state.facingYaw;
  }

  function startCelebration() {
    state.isCelebrating = true;
    state.celebrateTime = 0;
    state.celebrateBaseY = findSupportHeight(state, world, config, state.radius);
    state.isParachuting = false;
    parachute.visible = false;
    state.hudCategory = 'CHAMPION';
    state.statusLabel = 'BOOYAH! Victory!';
  }

  startParachuteDrop(true);

  function takeDamage(amount, { bypassShield = false } = {}) {
    if (state.hp <= 0) return { defeated: true, shieldBroken: false };

    let remaining = amount;
    let shieldBroken = false;

    if (!bypassShield && state.shield > 0) {
      const absorbed = Math.min(state.shield, remaining);
      state.shield -= absorbed;
      remaining -= absorbed;
      if (state.shield <= 0) {
        shieldBroken = true;
        state.shakeTimer = 0.3;
        sound?.playShieldBreak();
      }
    }

    if (remaining > 0) {
      state.hp = Math.max(0, state.hp - remaining);
    }

    if (!shieldBroken) {
      sound?.playPlayerHit();
    }

    return { defeated: state.hp <= 0, shieldBroken };
  }

  function heal(hpAmount, shieldAmount) {
    state.hp = Math.min(state.maxHp, state.hp + hpAmount);
    state.shield = Math.min(state.maxShield, state.shield + shieldAmount);
    state.landingNoticeTimer = 1.5;
    state.landingMessage = 'Medkit! +HP & Shield';
    onHealCallback?.();
  }

  function setOnHeal(cb) {
    onHealCallback = cb;
  }

  function syncCamera(camera, dt) {
    const forwardX = -Math.sin(state.yaw);
    const forwardZ = -Math.cos(state.yaw);
    const rightX = Math.cos(state.yaw);
    const rightZ = -Math.sin(state.yaw);

    const targetCamDist = state.isParachuting
      ? config.cameraDistance + 3.0
      : config.cameraDistance;
    state.cameraDistCurrent += (targetCamDist - state.cameraDistCurrent) * Math.min(1, dt * 6);

    const horizDist = state.cameraDistCurrent * Math.cos(state.pitch);
    const camOffsetX = Math.sin(state.yaw) * horizDist + rightX * 0.65;
    const camOffsetZ = Math.cos(state.yaw) * horizDist + rightZ * 0.65;
    const camY = Math.max(
      0.85,
      state.y + config.cameraHeight + Math.sin(state.pitch) * state.cameraDistCurrent,
    );

    let shakeX = 0;
    let shakeY = 0;
    if (state.shakeTimer > 0) {
      const intensity = (state.shakeTimer / 0.3) * 0.42;
      shakeX = (Math.random() - 0.5) * intensity;
      shakeY = (Math.random() - 0.5) * intensity;
    }

    camera.position.set(state.x + camOffsetX + shakeX, camY + shakeY, state.z + camOffsetZ);
    camera.lookAt(
      state.x + rightX * 0.55 + forwardX * 4.5,
      state.y + 1.85 - Math.sin(state.pitch) * 1.4,
      state.z + rightZ * 0.55 + forwardZ * 4.5,
    );
  }

  function update(dt, input, camera, isActive = true) {
    state.airTime += dt;
    if (state.landLockTimer > 0) state.landLockTimer = Math.max(0, state.landLockTimer - dt);
    if (state.landingNoticeTimer > 0) state.landingNoticeTimer = Math.max(0, state.landingNoticeTimer - dt);
    if (state.aimHoldTimer > 0) state.aimHoldTimer = Math.max(0, state.aimHoldTimer - dt);
    if (state.recoilTimer > 0) state.recoilTimer = Math.max(0, state.recoilTimer - dt);
    if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);

    // Victory Podium Emote Celebration!
    if (state.isCelebrating) {
      state.celebrateTime += dt;
      const bounce = Math.abs(Math.sin(state.celebrateTime * 4.2)) * 1.35;
      state.y = state.celebrateBaseY + bounce;
      state.facingYaw += dt * 4.2;

      parts.leftArmPivot.rotation.x = -2.45 + Math.sin(state.celebrateTime * 9) * 0.3;
      parts.rightArmPivot.rotation.x = -2.45 - Math.sin(state.celebrateTime * 9) * 0.3;
      parts.leftLegPivot.rotation.x = Math.sin(state.celebrateTime * 8) * 0.35;
      parts.rightLegPivot.rotation.x = -Math.sin(state.celebrateTime * 8) * 0.35;

      mesh.position.set(state.x, state.y, state.z);
      mesh.rotation.y = state.facingYaw;

      const orbitAngle = state.yaw + Math.sin(state.celebrateTime * 0.7) * 0.4;
      const camX = state.x + Math.sin(orbitAngle) * 5.2;
      const camZ = state.z + Math.cos(orbitAngle) * 5.2;
      camera.position.set(camX, state.celebrateBaseY + 2.5, camZ);
      camera.lookAt(state.x, state.celebrateBaseY + 1.45, state.z);
      return;
    }

    if (!isActive) {
      mesh.position.set(state.x, state.y + Math.sin(state.airTime * 2) * 0.35, state.z);
      if (state.isParachuting) {
        parts.leftArmPivot.rotation.x = -2.25;
        parts.rightArmPivot.rotation.x = -2.25;
        parts.leftLegPivot.rotation.x = 0.25 + Math.sin(state.airTime * 3) * 0.08;
        parts.rightLegPivot.rotation.x = -0.15 - Math.sin(state.airTime * 3) * 0.08;
      }
      if (state.hp > 0) {
        state.hudCategory = 'SKY DROP';
        state.statusLabel = 'Ready to Drop!';
      }
      syncCamera(camera, dt);
      return;
    }

    const turnRate = input.turnRate || config.turnKeySpeed;
    if (input.turnLeft) state.yaw += turnRate * dt;
    if (input.turnRight) state.yaw -= turnRate * dt;

    const forwardX = -Math.sin(state.yaw);
    const forwardZ = -Math.cos(state.yaw);
    const rightX = Math.cos(state.yaw);
    const rightZ = -Math.sin(state.yaw);

    let moveX = 0;
    let moveZ = 0;
    let steerForward = 0;
    let steerRight = 0;

    if (input.moveForward !== undefined || input.moveRight !== undefined) {
      steerForward = Math.max(-1, Math.min(1, input.moveForward || 0));
      steerRight = Math.max(-1, Math.min(1, input.moveRight || 0));
      moveX = forwardX * steerForward + rightX * steerRight;
      moveZ = forwardZ * steerForward + rightZ * steerRight;
    } else {
      if (input.forward) {
        moveX += forwardX;
        moveZ += forwardZ;
        steerForward += 1;
      }
      if (input.backward) {
        moveX -= forwardX;
        moveZ -= forwardZ;
        steerForward -= 1;
      }
      if (input.right) {
        moveX += rightX;
        moveZ += rightZ;
        steerRight += 1;
      }
      if (input.left) {
        moveX -= rightX;
        moveZ -= rightZ;
        steerRight -= 1;
      }
    }

    const moveLen = Math.hypot(moveX, moveZ);
    const isMoving = moveLen > 0.05;
    const speed = state.isParachuting ? config.parachuteSteerSpeed : config.heroSpeed;

    if (isMoving) {
      if (moveLen > 1) {
        moveX /= moveLen;
        moveZ /= moveLen;
      }
      state.x += moveX * speed * dt;
      state.z += moveZ * speed * dt;

      if (state.isParachuting || state.aimHoldTimer > 0) {
        state.facingYaw = lerpAngle(state.facingYaw, state.yaw, Math.min(1, dt * 16));
      } else {
        const desiredYaw = Math.atan2(-moveX, -moveZ);
        state.facingYaw = lerpAngle(state.facingYaw, desiredYaw, Math.min(1, dt * 12));
      }
    } else {
      state.facingYaw = lerpAngle(state.facingYaw, state.yaw, Math.min(1, dt * 8));
    }

    const prevY = state.y;
    const intendedX = state.x;
    const intendedZ = state.z;
    resolveHorizontalCollisions(state, prevY, world, state.radius, config.islandRadius + 14);

    // Auto-hop onto climbable crates/stairs when using TV Remote Mode
    let shouldAutoHop = false;
    if (
      input.autoHop &&
      !state.isParachuting &&
      state.onGround &&
      state.landLockTimer <= 0 &&
      isMoving &&
      Math.hypot(state.x - intendedX, state.z - intendedZ) > 0.015
    ) {
      for (const b of world.boxColliders) {
        if (b.topY <= state.y + 0.15 || b.topY - state.y > 2.35) continue;
        const margin = state.radius + 0.35;
        if (
          state.x >= b.minX - margin &&
          state.x <= b.maxX + margin &&
          state.z >= b.minZ - margin &&
          state.z <= b.maxZ + margin
        ) {
          shouldAutoHop = true;
          break;
        }
      }
    }

    if (state.isParachuting) {
      const isDiving = input.jump;
      const fallSpeed = isDiving ? config.parachuteDiveSpeed : config.parachuteFallSpeed;
      state.velY = -fallSpeed;
      state.y += state.velY * dt;

      const targetTiltZ = -steerRight * 0.22;
      const targetTiltX = -steerForward * 0.16;
      parachute.rotation.z += (targetTiltZ - parachute.rotation.z) * Math.min(1, dt * 7);
      parachute.rotation.x += (targetTiltX - parachute.rotation.x) * Math.min(1, dt * 7);

      const dangle = Math.sin(state.airTime * 4) * 0.1;
      parts.leftArmPivot.rotation.x = -2.25;
      parts.rightArmPivot.rotation.x = -2.25;
      parts.leftLegPivot.rotation.x = 0.26 + dangle;
      parts.rightLegPivot.rotation.x = -0.16 - dangle;

      const supportY = findSupportHeight(state, world, config, state.radius);
      if (state.y <= supportY) {
        state.y = supportY;
        state.velY = 0;
        state.onGround = true;
        state.isParachuting = false;
        state.landLockTimer = 0.28;
        state.landingNoticeTimer = 1.4;
        state.landingMessage = supportY > 4.5 ? 'Landed on Rooftop!' : 'Landed Safely!';
        parachute.visible = false;
        parts.leftArmPivot.rotation.x = 0;
        parts.rightArmPivot.rotation.x = 0;
        state.hudCategory = 'ISLAND BATTLE';
        state.statusLabel = state.landingMessage;
        sound?.playLand();
      } else {
        const alt = Math.max(1, Math.round(state.y));
        state.hudCategory = 'SKY DROP';
        state.statusLabel = isDiving ? `Diving Fast! ${alt}m` : `Parachuting! ${alt}m`;
      }
    } else {
      if ((input.jump || shouldAutoHop) && state.onGround && state.landLockTimer <= 0) {
        state.velY = config.jumpPower;
        state.onGround = false;
        sound?.playJump();
      }

      state.velY -= config.gravity * dt;
      state.y += state.velY * dt;

      const supportY = findSupportHeight(state, world, config, state.radius);
      if (state.y <= supportY && state.velY <= 0) {
        state.y = supportY;
        state.velY = 0;
        state.onGround = true;
      } else if (state.y > supportY + 0.05) {
        state.onGround = false;
      }

      if (!state.onGround) {
        parts.leftLegPivot.rotation.x = 0.45;
        parts.rightLegPivot.rotation.x = -0.35;
        parts.leftArmPivot.rotation.x = -0.5;
      } else if (isMoving) {
        state.walkCycle += dt * 13;
        const swing = Math.sin(state.walkCycle) * 0.65;
        parts.leftLegPivot.rotation.x = swing;
        parts.rightLegPivot.rotation.x = -swing;
        parts.leftArmPivot.rotation.x = -swing * 0.7;
      } else {
        parts.leftLegPivot.rotation.x *= 0.8;
        parts.rightLegPivot.rotation.x *= 0.8;
        parts.leftArmPivot.rotation.x *= 0.8;
      }

      const recoilKick = state.recoilTimer > 0 ? (state.recoilTimer / 0.14) * 0.28 : 0;
      const aimPitchOffset = state.aimHoldTimer > 0 ? -state.pitch * 0.45 : 0;
      parts.rightArmPivot.rotation.x = aimPitchOffset + recoilKick;

      state.hudCategory = 'ISLAND BATTLE';
      const distFromCenter = Math.hypot(state.x, state.z);
      if (state.landingNoticeTimer > 0) {
        state.statusLabel = state.landingMessage;
      } else if (!state.onGround) {
        state.statusLabel = 'Airborne Jump!';
      } else if (state.y > 4.5) {
        state.statusLabel = 'On the Rooftop!';
      } else if (state.y > 0.5) {
        state.statusLabel = 'Standing on a Crate!';
      } else if (distFromCenter > config.islandRadius + 5) {
        state.statusLabel = 'Splashing in Water!';
      } else if (distFromCenter > config.islandRadius) {
        state.statusLabel = 'On the Sandy Beach!';
      } else if (isMoving) {
        state.statusLabel = 'Running!';
      } else {
        state.statusLabel = 'Battle Ready!';
      }
    }

    mesh.position.set(state.x, state.y, state.z);
    mesh.rotation.y = state.facingYaw;
    syncCamera(camera, dt);
  }

  function addLookDelta(dx, dy) {
    const maxPitch = state.isParachuting ? 1.15 : 0.85;
    state.yaw -= dx * config.mouseSensitivity;
    state.pitch = Math.max(-0.25, Math.min(maxPitch, state.pitch + dy * config.mouseSensitivity));
  }

  function triggerShootPose(shotColor) {
    state.aimHoldTimer = 0.45;
    state.recoilTimer = 0.14;
    state.facingYaw = state.yaw;
    if (shotColor) {
      blasterTipMat.color.set(shotColor);
      blasterTipMat.emissive.set(shotColor);
    }
  }

  function getMuzzleWorldPosition(targetVec) {
    if (state.isParachuting) {
      const rightX = Math.cos(state.yaw);
      const rightZ = -Math.sin(state.yaw);
      const forwardX = -Math.sin(state.yaw);
      const forwardZ = -Math.cos(state.yaw);
      return targetVec.set(
        state.x + rightX * 0.55 + forwardX * 0.65,
        state.y + 1.25,
        state.z + rightZ * 0.55 + forwardZ * 0.65,
      );
    }

    mesh.updateMatrixWorld(true);
    return muzzleMarker.getWorldPosition(targetVec);
  }

  function nudgeAimTowardPoint(point, alpha) {
    if (!point) return;
    const dx = point.x - state.x;
    const dz = point.z - state.z;
    if (Math.hypot(dx, dz) < 0.5) return;
    const targetYaw = Math.atan2(-dx, -dz);
    state.yaw = lerpAngle(state.yaw, targetYaw, alpha);
  }

  return {
    state,
    update,
    addLookDelta,
    nudgeAimTowardPoint,
    startParachuteDrop,
    startArenaMode,
    startCelebration,
    triggerShootPose,
    getMuzzleWorldPosition,
    applyTheme,
    takeDamage,
    heal,
    setOnHeal,
  };
}
