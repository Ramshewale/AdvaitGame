import * as THREE from 'three';
import {
  createCharacterMesh,
  findSupportHeight,
  lerpAngle,
  resolveHorizontalCollisions,
} from './character.js';

// 7 bots: 2 Rushers, 3 Rooftop Snipers, 2 Scavengers
const BOT_ROLES = [
  { role: 'rusher', label: 'Rusher', suit: '#ef4444', accent: '#fde047', pack: '#7f1d1d' },
  { role: 'rusher', label: 'Rusher', suit: '#fb7185', accent: '#fef08a', pack: '#881337' },
  { role: 'sniper', label: 'Rooftop Sniper', suit: '#8b5cf6', accent: '#38bdf8', pack: '#4c1d95' },
  { role: 'sniper', label: 'Rooftop Sniper', suit: '#a855f7', accent: '#00f5d4', pack: '#581c87' },
  { role: 'sniper', label: 'Rooftop Sniper', suit: '#6366f1', accent: '#fde047', pack: '#312e81' },
  { role: 'scavenger', label: 'Scavenger', suit: '#eab308', accent: '#4ade80', pack: '#713f12' },
  { role: 'scavenger', label: 'Scavenger', suit: '#84cc16', accent: '#facc15', pack: '#365314' },
];

/**
 * Creates a spinning glowing Medkit + Shield pickup dropped by tagged bots.
 */
function createPickupMesh(x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y + 0.7, z);

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.65, 0.65),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }),
  );
  box.castShadow = true;
  group.add(box);

  const crossMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.7), crossMat);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.7), crossMat);
  group.add(crossV, crossH);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.07, 8, 20),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}

/**
 * Builds and controls AI Paintball Bots with distinct personalities:
 * 2 Rushers, 3 Rooftop Snipers, and 2 Medkit-hunting Scavengers.
 */
export function createBotManager(scene, config, world, blaster, sound) {
  const bots = [];
  const pickups = [];
  const losRaycaster = new THREE.Raycaster();
  const muzzleTmp = new THREE.Vector3();
  const playerChestTmp = new THREE.Vector3();
  const botChestTmp = new THREE.Vector3();

  let taggedCount = 0;

  const groundAngles = [0.35, 1.85, 3.3, 4.9];

  function createFloatingHpBar() {
    const barGroup = new THREE.Group();
    barGroup.position.set(0, 2.75, 0);

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.18),
      new THREE.MeshBasicMaterial({ color: '#0f172a', side: THREE.DoubleSide }),
    );
    barGroup.add(bg);

    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 0.11),
      new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide }),
    );
    fill.position.z = 0.01;
    barGroup.add(fill);

    return { barGroup, fill, fillMat: fill.material };
  }

  function pickWanderTarget(bot, safeZone) {
    if (bot.role === 'sniper' && bot.roof) {
      const marginX = Math.max(0.8, bot.roof.width * 0.34);
      const marginZ = Math.max(0.8, bot.roof.depth * 0.34);
      bot.targetX = bot.roof.x + (Math.random() * 2 - 1) * marginX;
      bot.targetZ = bot.roof.z + (Math.random() * 2 - 1) * marginZ;
      bot.wanderTimer = 2.0 + Math.random() * 2.0;
      return;
    }

    const center = safeZone?.getCenter() || { x: 0, z: -8 };
    const maxR = Math.max(8, (safeZone?.getRadius() || config.islandRadius) - 8);
    const angle = Math.random() * Math.PI * 2;
    const dist = 4 + Math.random() * maxR;
    bot.targetX = center.x + Math.cos(angle) * dist;
    bot.targetZ = center.z + Math.sin(angle) * dist;
    bot.wanderTimer = 2.2 + Math.random() * 2.2;
  }

  function spawnBots({ instantLand = false } = {}) {
    for (const bot of bots) {
      scene.remove(bot.mesh);
    }
    bots.length = 0;
    for (const p of pickups) {
      scene.remove(p.mesh);
    }
    pickups.length = 0;
    taggedCount = 0;

    const buildings = world.buildings || [];
    const sniperRoofs = [buildings[0], buildings[1], buildings[4]].filter(Boolean);
    let sniperIdx = 0;
    let groundIdx = 0;

    const count = config.botCount || 7;
    for (let i = 0; i < count; i++) {
      const spec = BOT_ROLES[i % BOT_ROLES.length];
      const { mesh, parachute, muzzleMarker, suitMat, parts } = createCharacterMesh({
        suitColor: spec.suit,
        accentColor: spec.accent,
        backpackColor: spec.pack,
        parachuteColors: [spec.suit, '#fde047', spec.accent, '#ffffff'],
      });

      const hitbox = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 2.35, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      );
      hitbox.position.y = 1.18;
      mesh.add(hitbox);

      mesh.traverse((obj) => {
        if (obj.isMesh) {
          obj.userData.botId = i;
        }
      });

      const hpBar = createFloatingHpBar();
      mesh.add(hpBar.barGroup);

      let startX;
      let startZ;
      let roof = null;

      if (spec.role === 'sniper' && sniperRoofs.length > 0) {
        roof = sniperRoofs[sniperIdx % sniperRoofs.length];
        sniperIdx++;
        startX = roof.x + (Math.random() - 0.5) * 2.2;
        startZ = roof.z + (Math.random() - 0.5) * 2.2;
      } else {
        const angle = groundAngles[groundIdx % groundAngles.length] + Math.floor(groundIdx / 4) * 0.5;
        groundIdx++;
        const dist = 20 + (groundIdx % 3) * 9;
        startX = Math.sin(angle) * dist;
        startZ = -Math.cos(angle) * dist - 6;
      }

      const startY = instantLand
        ? roof
          ? roof.roofY
          : 0
        : 34 + (i % 3) * 7;

      if (instantLand) {
        parachute.visible = false;
      }

      mesh.position.set(startX, startY, startZ);
      scene.add(mesh);

      const bot = {
        id: i,
        role: spec.role,
        roleLabel: spec.label,
        roof,
        mesh,
        hitbox,
        parachute,
        muzzleMarker,
        suitMat,
        baseSuitColor: spec.suit,
        accentColor: spec.accent,
        parts,
        hpBar,
        x: startX,
        y: startY,
        z: startZ,
        velY: 0,
        facingYaw: Math.random() * Math.PI * 2,
        onGround: instantLand,
        isParachuting: !instantLand,
        alive: true,
        hp: config.botMaxHp || 60,
        maxHp: config.botMaxHp || 60,
        hitFlashTimer: 0,
        shootCooldown: 0.9 + Math.random() * 1.2,
        walkCycle: Math.random() * 6,
        targetX: startX,
        targetZ: startZ,
        wanderTimer: 1.5,
      };

      pickWanderTarget(bot, null);
      bots.push(bot);
    }
  }

  spawnBots({ instantLand: false });

  function getActiveHitboxes() {
    const list = [];
    for (const bot of bots) {
      if (bot.alive) list.push(bot.hitbox);
    }
    return list;
  }

  function getAliveBotCount() {
    let alive = 0;
    for (const bot of bots) {
      if (bot.alive) alive++;
    }
    return alive;
  }

  function getTaggedCount() {
    return taggedCount;
  }

  function updateHpBarVisual(bot) {
    const ratio = Math.max(0.01, bot.hp / bot.maxHp);
    bot.hpBar.fill.scale.x = ratio;
    bot.hpBar.fill.position.x = -0.525 * (1 - ratio);
    bot.hpBar.fillMat.color.set(ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#facc15' : '#ef4444');
  }

  function hitBot(botId, hitPoint, hitColor, playerState = null) {
    const bot = bots[botId];
    if (!bot || !bot.alive) return { eliminated: false };

    bot.hp = Math.max(0, bot.hp - (config.playerLaserDamage || 22));
    bot.hitFlashTimer = 0.14;
    bot.suitMat.color.set('#ffffff');
    updateHpBarVisual(bot);

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.mesh.visible = false;
      taggedCount++;

      const wasRooftopTag = bot.y > 4.0 || (playerState && playerState.y > 4.0);

      blaster.spawnConfettiBurst(bot.mesh.position.clone(), [
        bot.baseSuitColor,
        bot.accentColor,
        hitColor,
        '#fde047',
      ]);

      const pickupMesh = createPickupMesh(bot.x, bot.y, bot.z);
      scene.add(pickupMesh);
      pickups.push({
        mesh: pickupMesh,
        x: bot.x,
        baseY: bot.y + 0.7,
        z: bot.z,
        age: 0,
      });

      return {
        eliminated: true,
        remainingBots: getAliveBotCount(),
        wasRooftopTag,
        roleLabel: bot.roleLabel,
      };
    }

    sound?.playPaintSplat();
    return { eliminated: false, remainingBots: getAliveBotCount(), wasRooftopTag: false };
  }

  function hasLineOfSight(bot, playerState) {
    botChestTmp.set(bot.x, bot.y + 1.4, bot.z);
    playerChestTmp.set(playerState.x, playerState.y + 1.35, playerState.z);
    const diff = playerChestTmp.clone().sub(botChestTmp);
    const dist = diff.length();
    if (dist < 1) return true;

    losRaycaster.set(botChestTmp, diff.divideScalar(dist));
    losRaycaster.far = dist - 0.5;
    const hits = losRaycaster.intersectObjects(world.shootTargets, true);
    return hits.length === 0;
  }

  function findNearestPickup(x, z) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = { index: i, pickup: p, dist: d };
      }
    }
    return best;
  }

  function update(dt, player, camera, isActive, safeZone = null) {
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.age += dt;
      p.mesh.rotation.y += dt * 2.2;
      p.mesh.position.y = p.baseY + Math.sin(p.age * 3.5) * 0.16;

      if (isActive && !player.state.isParachuting && player.state.hp > 0) {
        const dist = Math.hypot(player.state.x - p.x, player.state.z - p.z);
        const dy = Math.abs(player.state.y - (p.baseY - 0.7));
        if (dist <= 2.2 && dy <= 2.2) {
          player.heal(config.medkitHealAmount || 35, config.shieldHealAmount || 25);
          sound?.playPickup();
          scene.remove(p.mesh);
          pickups.splice(i, 1);
        }
      }
    }

    if (!isActive) {
      for (const bot of bots) {
        if (!bot.alive) continue;
        bot.mesh.updateMatrixWorld();
        bot.hpBar.barGroup.lookAt(camera.position);
      }
      return;
    }

    const baseSpeed = config.botMoveSpeed || 7.5;

    for (const bot of bots) {
      if (!bot.alive) continue;

      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer -= dt;
        if (bot.hitFlashTimer <= 0) {
          bot.suitMat.color.set(bot.baseSuitColor);
        }
      }

      const prevY = bot.y;

      if (bot.isParachuting) {
        bot.y -= (config.parachuteFallSpeed || 6.5) * 1.15 * dt;
        bot.parts.leftArmPivot.rotation.x = -2.25;
        bot.parts.rightArmPivot.rotation.x = -2.25;
        bot.parts.leftLegPivot.rotation.x = 0.2;
        bot.parts.rightLegPivot.rotation.x = -0.15;

        const supportY = findSupportHeight(bot, world, config, 0.55);
        if (bot.y <= supportY) {
          bot.y = supportY;
          bot.onGround = true;
          bot.isParachuting = false;
          bot.parachute.visible = false;
          bot.parts.leftArmPivot.rotation.x = 0;
          bot.parts.rightArmPivot.rotation.x = 0;
        }
      } else {
        const distToPlayer = Math.hypot(player.state.x - bot.x, player.state.z - bot.z);
        const engageRange = bot.role === 'sniper' ? 54 : bot.role === 'rusher' ? 46 : 32;
        const canEngage =
          !player.state.isParachuting && player.state.hp > 0 && distToPlayer < engageRange;

        let moveX = 0;
        let moveZ = 0;
        let botSpeed = baseSpeed;

        // Safe Zone check: if outside zone, pull bot back inside toward Battle Plaza!
        const outsideZone = safeZone && !safeZone.isInside(bot.x, bot.z);
        if (outsideZone) {
          bot.roof = null; // Leave rooftop if zone shrunk past it!
          const zc = safeZone.getCenter();
          const dx = zc.x - bot.x;
          const dz = zc.z - bot.z;
          const d = Math.max(0.01, Math.hypot(dx, dz));
          moveX = dx / d;
          moveZ = dz / d;
          bot.facingYaw = lerpAngle(bot.facingYaw, Math.atan2(-moveX, -moveZ), Math.min(1, dt * 8));
        } else if (bot.role === 'scavenger' && pickups.length > 0) {
          // Scavengers hunt dropped Medkits!
          const nearest = findNearestPickup(bot.x, bot.z);
          if (nearest) {
            const p = nearest.pickup;
            const d = Math.max(0.01, nearest.dist);
            moveX = (p.x - bot.x) / d;
            moveZ = (p.z - bot.z) / d;
            botSpeed = baseSpeed * 1.12;
            bot.facingYaw = lerpAngle(bot.facingYaw, Math.atan2(-moveX, -moveZ), Math.min(1, dt * 8));

            const dy = Math.abs(bot.y - (p.baseY - 0.7));
            if (nearest.dist <= 2.0 && dy <= 2.2) {
              bot.hp = Math.min(bot.maxHp, bot.hp + 25);
              updateHpBarVisual(bot);
              blaster.spawnConfettiBurst(p.mesh.position.clone(), ['#22c55e', '#38bdf8', '#ffffff']);
              scene.remove(p.mesh);
              pickups.splice(nearest.index, 1);
            }
          }
        } else if (canEngage) {
          const toPlayerX = (player.state.x - bot.x) / Math.max(0.01, distToPlayer);
          const toPlayerZ = (player.state.z - bot.z) / Math.max(0.01, distToPlayer);
          const desiredYaw = Math.atan2(-toPlayerX, -toPlayerZ);
          bot.facingYaw = lerpAngle(bot.facingYaw, desiredYaw, Math.min(1, dt * 8));

          if (bot.role === 'rusher') {
            // Rushers charge straight in!
            botSpeed = baseSpeed * 1.15;
            if (distToPlayer > 6.5) {
              moveX = toPlayerX;
              moveZ = toPlayerZ;
            } else {
              moveX = -toPlayerZ;
              moveZ = toPlayerX;
            }
          } else if (bot.role === 'sniper' && bot.roof && bot.y > 4.0) {
            // Rooftop Snipers pace gently on their roof ledge while sniping!
            botSpeed = baseSpeed * 0.55;
            bot.wanderTimer -= dt;
            const dx = bot.targetX - bot.x;
            const dz = bot.targetZ - bot.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.0 || bot.wanderTimer <= 0) {
              pickWanderTarget(bot, safeZone);
            } else {
              moveX = dx / d;
              moveZ = dz / d;
            }
          } else {
            if (distToPlayer > 16) {
              moveX = toPlayerX;
              moveZ = toPlayerZ;
            } else if (distToPlayer < 9) {
              moveX = -toPlayerX;
              moveZ = -toPlayerZ;
            } else {
              const strafeDir = bot.id % 2 === 0 ? 1 : -1;
              moveX = -toPlayerZ * strafeDir;
              moveZ = toPlayerX * strafeDir;
            }
          }

          bot.shootCooldown -= dt;
          if (bot.shootCooldown <= 0 && hasLineOfSight(bot, player.state)) {
            const baseInterval =
              bot.role === 'sniper'
                ? (config.botShootInterval || 1.6) * 1.1
                : bot.role === 'rusher'
                  ? (config.botShootInterval || 1.6) * 0.85
                  : config.botShootInterval || 1.6;
            bot.shootCooldown = baseInterval + Math.random() * 0.65;

            bot.mesh.updateMatrixWorld(true);
            bot.muzzleMarker.getWorldPosition(muzzleTmp);

            const spread = bot.role === 'sniper' ? 0.9 : 1.5;
            const aimTarget = new THREE.Vector3(
              player.state.x + (Math.random() - 0.5) * spread,
              player.state.y + 1.2 + (Math.random() - 0.5) * 0.55,
              player.state.z + (Math.random() - 0.5) * spread,
            );
            const shotDir = aimTarget.sub(muzzleTmp).normalize();
            blaster.fireBotBolt(muzzleTmp, shotDir, bot.baseSuitColor);
          }
        } else {
          // Patrol roof or island
          bot.wanderTimer -= dt;
          const dx = bot.targetX - bot.x;
          const dz = bot.targetZ - bot.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 2.0 || bot.wanderTimer <= 0) {
            pickWanderTarget(bot, safeZone);
          } else {
            moveX = dx / dist;
            moveZ = dz / dist;
            bot.facingYaw = lerpAngle(bot.facingYaw, Math.atan2(-moveX, -moveZ), Math.min(1, dt * 6));
          }
        }

        const beforeX = bot.x;
        const beforeZ = bot.z;
        let nextX = bot.x + moveX * botSpeed * dt;
        let nextZ = bot.z + moveZ * botSpeed * dt;

        // Keep Rooftop Snipers safely perched on their roof!
        if (bot.role === 'sniper' && bot.roof && bot.y >= bot.roof.roofY - 0.4) {
          const pad = 0.65;
          nextX = Math.max(
            bot.roof.x - bot.roof.width / 2 + pad,
            Math.min(bot.roof.x + bot.roof.width / 2 - pad, nextX),
          );
          nextZ = Math.max(
            bot.roof.z - bot.roof.depth / 2 + pad,
            Math.min(bot.roof.z + bot.roof.depth / 2 - pad, nextZ),
          );
        }

        bot.x = nextX;
        bot.z = nextZ;
        resolveHorizontalCollisions(bot, prevY, world, 0.55, config.islandRadius - 2);

        if (!canEngage && Math.hypot(bot.x - beforeX, bot.z - beforeZ) < botSpeed * dt * 0.2) {
          pickWanderTarget(bot, safeZone);
        }

        bot.velY -= (config.gravity || 28) * dt;
        bot.y += bot.velY * dt;
        const supportY = findSupportHeight(bot, world, config, 0.55);
        if (bot.y <= supportY && bot.velY <= 0) {
          bot.y = supportY;
          bot.velY = 0;
          bot.onGround = true;
        }

        if (Math.hypot(moveX, moveZ) > 0.1) {
          bot.walkCycle += dt * 11;
          const swing = Math.sin(bot.walkCycle) * 0.55;
          bot.parts.leftLegPivot.rotation.x = swing;
          bot.parts.rightLegPivot.rotation.x = -swing;
          bot.parts.leftArmPivot.rotation.x = -swing * 0.6;
        } else {
          bot.parts.leftLegPivot.rotation.x *= 0.8;
          bot.parts.rightLegPivot.rotation.x *= 0.8;
          bot.parts.leftArmPivot.rotation.x *= 0.8;
        }
      }

      bot.mesh.position.set(bot.x, bot.y, bot.z);
      bot.mesh.rotation.y = bot.facingYaw;
      bot.mesh.updateMatrixWorld();
      bot.hpBar.barGroup.lookAt(camera.position);
    }
  }

  return {
    spawnBots,
    update,
    hitBot,
    getActiveHitboxes,
    getAliveBotCount,
    getTaggedCount,
    getPickups: () => pickups,
    getBots: () => bots,
  };
}
