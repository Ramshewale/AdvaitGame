import * as THREE from 'three';

/**
 * Finds the closest parameter t in [0, 1] along segment A->B to point P.
 */
function closestPointOnSegment(ax, ay, az, bx, by, bz, px, py, pz, out) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (lenSq > 0.000001) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }
  out.set(ax + abx * t, ay + aby * t, az + abz * t);
  return t;
}

/**
 * Manages glowing laser/paintball bolts (for player and bots),
 * 3D surface paint splats, and bouncy paint splash bursts.
 */
export function createBlasterSystem(scene, config, sound) {
  const bolts = [];
  const droplets = [];
  const splats = [];

  const aimRaycaster = new THREE.Raycaster();
  const hitRaycaster = new THREE.Raycaster();
  const centerNdc = new THREE.Vector2(0, 0);
  const cameraForward = new THREE.Vector3();
  const heroCheckPos = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const segPoint = new THREE.Vector3();

  // Shared geometries for fast 60 FPS performance
  const boltCoreGeo = new THREE.CylinderGeometry(0.1, 0.1, 1.35, 8);
  boltCoreGeo.rotateX(Math.PI / 2);
  const boltTipGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const dropletGeo = new THREE.SphereGeometry(0.14, 7, 6);
  const splatMainGeo = new THREE.CircleGeometry(0.65, 14);
  const splatBlobGeo = new THREE.CircleGeometry(0.24, 10);

  let colorIndex = 0;
  let totalSplashes = 0;
  let activePalette = config.blasterColors || ['#ff2e93', '#00f5d4', '#ffbe0b'];

  function setPalette(colors) {
    if (Array.isArray(colors) && colors.length > 0) {
      activePalette = colors;
      colorIndex = 0;
    }
  }

  function nextColor() {
    const color = activePalette[colorIndex % activePalette.length];
    colorIndex++;
    return color;
  }

  function addPaintSplat(point, normal, color, scale = 1) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const mainDisc = new THREE.Mesh(splatMainGeo, mat);
    mainDisc.scale.setScalar(scale * (0.85 + Math.random() * 0.45));
    group.add(mainDisc);

    // Add 3 little paint blobs around the main splat
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + Math.random() * 1.1;
      const dist = (0.45 + Math.random() * 0.35) * scale;
      const blob = new THREE.Mesh(splatBlobGeo, mat);
      blob.position.set(Math.cos(angle) * dist, Math.sin(angle) * dist, 0.004 * (i + 1));
      blob.scale.setScalar(scale * (0.7 + Math.random() * 0.6));
      group.add(blob);
    }

    group.position.copy(point).addScaledVector(normal, 0.035);
    group.lookAt(point.clone().add(normal));
    group.rotateZ(Math.random() * Math.PI * 2);

    scene.add(group);
    splats.push({ group, mat });

    const maxSplats = config.maxPaintSplats || 65;
    if (splats.length > maxSplats) {
      const oldest = splats.shift();
      scene.remove(oldest.group);
      oldest.mat.dispose();
    }
  }

  function addSplashBurst(point, normal, color, count = 11) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(dropletGeo, mat);
      mesh.position.copy(point).addScaledVector(normal, 0.12);

      const vel = new THREE.Vector3(
        normal.x * (3 + Math.random() * 5) + (Math.random() - 0.5) * 9,
        normal.y * (3 + Math.random() * 5) + Math.random() * 6 + 1.5,
        normal.z * (3 + Math.random() * 5) + (Math.random() - 0.5) * 9,
      );

      scene.add(mesh);
      droplets.push({
        mesh,
        mat,
        vel,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.22,
      });
    }
  }

  function spawnConfettiBurst(point, palette) {
    const colors = palette || config.blasterColors || ['#ff2e93', '#00f5d4', '#ffbe0b'];
    for (let i = 0; i < 18; i++) {
      const color = colors[i % colors.length];
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(dropletGeo, mat);
      mesh.position.copy(point).add(new THREE.Vector3(0, 1.1, 0));
      mesh.scale.setScalar(1.35);

      const angle = Math.random() * Math.PI * 2;
      const horizSpeed = 4 + Math.random() * 7;
      const vel = new THREE.Vector3(
        Math.cos(angle) * horizSpeed,
        5 + Math.random() * 7,
        Math.sin(angle) * horizSpeed,
      );

      scene.add(mesh);
      droplets.push({
        mesh,
        mat,
        vel,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.25,
      });
    }
  }

  function spawnBolt(muzzlePos, dir, color, owner, speed) {
    const boltGroup = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color });
    const tipMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    const core = new THREE.Mesh(boltCoreGeo, coreMat);
    const tip = new THREE.Mesh(boltTipGeo, tipMat);
    tip.position.z = 0.62;
    boltGroup.add(core);
    boltGroup.add(tip);

    boltGroup.position.copy(muzzlePos);
    boltGroup.lookAt(muzzlePos.clone().add(dir));
    scene.add(boltGroup);

    bolts.push({
      group: boltGroup,
      coreMat,
      tipMat,
      color,
      owner,
      vel: dir.clone().normalize().multiplyScalar(speed),
      life: 0,
    });
  }

  function removeBoltAt(index) {
    const bolt = bolts[index];
    scene.remove(bolt.group);
    bolt.coreMat.dispose();
    bolt.tipMat.dispose();
    bolts.splice(index, 1);
  }

  function computeAimPoint(camera, heroState, aimTargets) {
    camera.updateMatrixWorld();
    aimRaycaster.setFromCamera(centerNdc, camera);
    camera.getWorldDirection(cameraForward);
    heroCheckPos.set(heroState.x, heroState.y + 1.4, heroState.z);

    const hits = aimRaycaster.intersectObjects(aimTargets, true);
    for (const hit of hits) {
      if (hit.point.clone().sub(heroCheckPos).dot(cameraForward) > 0.6) {
        return hit.point;
      }
    }

    return aimRaycaster.ray.origin
      .clone()
      .addScaledVector(aimRaycaster.ray.direction, 150);
  }

  function fire(camera, heroState, muzzlePos, shootTargets, botHitboxes = [], overrideAimPoint = null) {
    const color = nextColor();
    const aimTargets = botHitboxes.length > 0 ? [...shootTargets, ...botHitboxes] : shootTargets;
    const aimPoint = overrideAimPoint
      ? overrideAimPoint.clone()
      : computeAimPoint(camera, heroState, aimTargets);
    const dir = aimPoint.sub(muzzlePos).normalize();

    spawnBolt(muzzlePos, dir, color, 'player', config.blasterSpeed || 72);
    sound?.playLaserShot();
    return color;
  }

  function fireBotBolt(muzzlePos, dir, color = '#ff595e') {
    spawnBolt(muzzlePos, dir, color, 'bot', (config.blasterSpeed || 72) * 0.68);
  }

  function checkPlayerHit(prevPos, nextPos, playerState) {
    if (!playerState || playerState.hp <= 0) return null;

    const t = closestPointOnSegment(
      prevPos.x,
      prevPos.y,
      prevPos.z,
      nextPos.x,
      nextPos.y,
      nextPos.z,
      playerState.x,
      playerState.y + 1.15,
      playerState.z,
      segPoint,
    );

    const dx = segPoint.x - playerState.x;
    const dz = segPoint.z - playerState.z;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist <= 0.72 && segPoint.y >= playerState.y - 0.1 && segPoint.y <= playerState.y + 2.25) {
      return {
        point: segPoint.clone(),
        dist: prevPos.distanceTo(segPoint),
        t,
      };
    }
    return null;
  }

  function update(dt, shootTargets, combatContext = {}) {
    const { botHitboxes = [], playerState = null, onHitBot = null, onHitPlayer = null } =
      combatContext;

    for (let i = bolts.length - 1; i >= 0; i--) {
      const bolt = bolts[i];
      bolt.life += dt;

      const prevPos = bolt.group.position.clone();
      const step = bolt.vel.clone().multiplyScalar(dt);
      const nextPos = prevPos.clone().add(step);
      const stepDist = step.length();

      const rayTargets =
        bolt.owner === 'player' && botHitboxes.length > 0
          ? [...shootTargets, ...botHitboxes]
          : shootTargets;

      let worldOrBotHit = null;
      if (stepDist > 0.0001) {
        const dir = step.clone().divideScalar(stepDist);
        hitRaycaster.set(prevPos, dir);
        hitRaycaster.far = stepDist + 0.2;
        const hits = hitRaycaster.intersectObjects(rayTargets, true);
        if (hits.length > 0) {
          worldOrBotHit = hits[0];
        }
      }

      // Check if an enemy bot bolt tagged Advait before hitting a wall
      if (bolt.owner === 'bot' && playerState) {
        const playerHit = checkPlayerHit(prevPos, nextPos, playerState);
        if (playerHit && (!worldOrBotHit || playerHit.dist <= worldOrBotHit.distance)) {
          addSplashBurst(playerHit.point, upVec, bolt.color, 9);
          onHitPlayer?.(config.botLaserDamage || 8, playerHit.point, bolt.color);
          removeBoltAt(i);
          continue;
        }
      }

      if (worldOrBotHit) {
        const hitObj = worldOrBotHit.object;
        if (bolt.owner === 'player' && hitObj.userData?.botId != null) {
          const normal = bolt.vel.clone().negate().normalize();
          addSplashBurst(worldOrBotHit.point, normal, bolt.color, 10);
          totalSplashes++;
          onHitBot?.(hitObj.userData.botId, worldOrBotHit.point, bolt.color);
          removeBoltAt(i);
          continue;
        }

        const targetType = hitObj.userData?.targetType || 'island';
        const normal = worldOrBotHit.face
          ? worldOrBotHit.face.normal.clone().transformDirection(hitObj.matrixWorld).normalize()
          : upVec.clone();

        const splashColor = targetType === 'ocean' ? '#7dd3fc' : bolt.color;
        addSplashBurst(worldOrBotHit.point, normal, splashColor);

        if (targetType === 'building' || targetType === 'crate' || targetType === 'island') {
          addPaintSplat(worldOrBotHit.point, normal, bolt.color, 1.0);
        } else if (targetType === 'tree') {
          addPaintSplat(worldOrBotHit.point, normal, bolt.color, 0.55);
        }

        if (bolt.owner === 'player') {
          totalSplashes++;
          sound?.playPaintSplat();
        }

        removeBoltAt(i);
        continue;
      }

      bolt.group.position.copy(nextPos);

      if (bolt.life > 2.2) {
        removeBoltAt(i);
      }
    }

    // Animate paint splash droplets
    for (let i = droplets.length - 1; i >= 0; i--) {
      const d = droplets[i];
      d.life += dt;
      d.vel.y -= 24 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);

      const t = d.life / d.maxLife;
      d.mesh.scale.setScalar(Math.max(0.05, 1 - t));

      if (d.life >= d.maxLife) {
        scene.remove(d.mesh);
        d.mat.dispose();
        droplets.splice(i, 1);
      }
    }
  }

  function resetMatchStats() {
    for (let i = bolts.length - 1; i >= 0; i--) {
      removeBoltAt(i);
    }
    for (const s of splats) {
      scene.remove(s.group);
      s.mat.dispose();
    }
    splats.length = 0;
    totalSplashes = 0;
  }

  function getSplashCount() {
    return totalSplashes;
  }

  return {
    fire,
    fireBotBolt,
    spawnConfettiBurst,
    update,
    resetMatchStats,
    getSplashCount,
    setPalette,
  };
}
