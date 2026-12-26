import * as THREE from 'three';

/**
 * Shortest angular interpolation between two Y angles in [-PI, PI].
 */
export function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Pushes a character (player or bot) cleanly out of walls, crates, and trees.
 */
export function resolveHorizontalCollisions(state, prevY, world, radius, maxIslandRadius) {
  for (const b of world.boxColliders) {
    if (prevY >= b.topY - 0.18) continue;

    const closestX = Math.max(b.minX, Math.min(state.x, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(state.z, b.maxZ));
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        state.x += (dx / dist) * push;
        state.z += (dz / dist) * push;
      } else {
        const leftPen = Math.abs(state.x - b.minX);
        const rightPen = Math.abs(b.maxX - state.x);
        const frontPen = Math.abs(state.z - b.minZ);
        const backPen = Math.abs(b.maxZ - state.z);
        const minPen = Math.min(leftPen, rightPen, frontPen, backPen);
        if (minPen === leftPen) state.x = b.minX - radius;
        else if (minPen === rightPen) state.x = b.maxX + radius;
        else if (minPen === frontPen) state.z = b.minZ - radius;
        else state.z = b.maxZ + radius;
      }
    }
  }

  for (const c of world.circleColliders) {
    if (prevY >= c.topY) continue;
    const dx = state.x - c.x;
    const dz = state.z - c.z;
    const minDist = radius + c.radius;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist && dist > 0.0001) {
      const push = minDist - dist;
      state.x += (dx / dist) * push;
      state.z += (dz / dist) * push;
    }
  }

  const distFromCenter = Math.hypot(state.x, state.z);
  if (distFromCenter > maxIslandRadius) {
    state.x = (state.x / distFromCenter) * maxIslandRadius;
    state.z = (state.z / distFromCenter) * maxIslandRadius;
  }
}

/**
 * Finds the highest walkable ground, beach, water, crate, or roof under (state.x, state.z).
 */
export function findSupportHeight(state, world, config, radius) {
  const distFromCenter = Math.hypot(state.x, state.z);
  let groundY = 0;
  if (distFromCenter > config.islandRadius + 5) {
    groundY = -0.35;
  } else if (distFromCenter > config.islandRadius) {
    groundY = -0.08;
  }

  let supportY = groundY;
  for (const b of world.boxColliders) {
    const margin = radius * 0.72;
    if (
      state.x >= b.minX - margin &&
      state.x <= b.maxX + margin &&
      state.z >= b.minZ - margin &&
      state.z <= b.maxZ + margin
    ) {
      if (b.topY > supportY && state.y >= b.topY - 0.35) {
        supportY = b.topY;
      }
    }
  }
  return supportY;
}

/**
 * Builds a colorful 4-panel 3D parachute with harness cords.
 */
export function createParachuteMesh(colors, scale = 1) {
  const parachute = new THREE.Group();
  const palette = colors || ['#ef4444', '#fde047', '#38bdf8', '#22c55e'];

  const canopyRadius = 2.8 * scale;
  const canopyScaleY = 0.65;
  const canopyCenterY = 3.25 * scale;
  const thetaLength = Math.PI * 0.38;
  const panelMats = [];

  for (let i = 0; i < 4; i++) {
    const panelGeo = new THREE.SphereGeometry(
      canopyRadius,
      14,
      8,
      i * (Math.PI / 2),
      Math.PI / 2,
      0,
      thetaLength,
    );
    const panelMat = new THREE.MeshStandardMaterial({
      color: palette[i % palette.length],
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    panelMats.push(panelMat);
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.scale.y = canopyScaleY;
    panel.position.y = canopyCenterY;
    panel.castShadow = true;
    parachute.add(panel);
  }
  parachute.userData.panelMats = panelMats;

  const crownGeo = new THREE.CylinderGeometry(0.42 * scale, 0.5 * scale, 0.14 * scale, 16);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const crown = new THREE.Mesh(crownGeo, crownMat);
  crown.position.y = canopyCenterY + canopyRadius * canopyScaleY - 0.03 * scale;
  parachute.add(crown);

  const rimRadius = canopyRadius * Math.sin(thetaLength);
  const rimY = canopyCenterY + canopyRadius * Math.cos(thetaLength) * canopyScaleY;
  const cordMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8 });
  const upVec = new THREE.Vector3(0, 1, 0);

  const cordAngles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  for (const angle of cordAngles) {
    const start = new THREE.Vector3(Math.cos(angle) * 0.28, 1.52, 0.18 + Math.sin(angle) * 0.14);
    const end = new THREE.Vector3(
      Math.cos(angle) * rimRadius * 0.96,
      rimY,
      Math.sin(angle) * rimRadius * 0.96,
    );
    const diff = end.clone().sub(start);
    const length = diff.length();

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, length, 6), cordMat);
    cord.position.copy(start).addScaledVector(diff, 0.5);
    cord.quaternion.setFromUnitVectors(upVec, diff.normalize());
    parachute.add(cord);
  }

  return parachute;
}

/**
 * Builds a stylized 3D battle character facing -Z with legs, backpack, visor, and blaster.
 */
export function createCharacterMesh(opts) {
  const { suitColor, accentColor, backpackColor, parachuteColors = null } = opts;
  const hero = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.75 });

  // Legs pivoted at hip
  const legGeo = new THREE.BoxGeometry(0.28, 0.76, 0.3);
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.2, 0.78, 0);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.y = -0.38;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  hero.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.2, 0.78, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.y = -0.38;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  hero.add(rightLegPivot);

  // Torso + Backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.82, 0.44), suitMat);
  torso.position.y = 1.2;
  torso.castShadow = true;
  hero.add(torso);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.6, 0.28), packMat);
  backpack.position.set(0, 1.24, 0.32);
  backpack.castShadow = true;
  hero.add(backpack);

  // Head + Helmet + Glowing Visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.54), skinMat);
  head.position.y = 1.92;
  head.castShadow = true;
  hero.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.6), suitMat);
  helmet.position.y = 2.12;
  helmet.castShadow = true;
  hero.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.1), accentMat);
  visor.position.set(0, 1.94, -0.26);
  hero.add(visor);

  // Left Arm
  const armGeo = new THREE.BoxGeometry(0.22, 0.68, 0.22);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.52, 1.52, 0);
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.y = -0.3;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);
  hero.add(leftArmPivot);

  // Right Arm + Blaster
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.52, 1.52, 0);
  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.y = -0.26;
  rightArm.rotation.x = Math.PI / 3;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  const blasterBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.64), darkMat);
  blasterBody.position.set(0, -0.32, -0.38);
  blasterBody.castShadow = true;
  rightArmPivot.add(blasterBody);

  const blasterTip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.18), accentMat);
  blasterTip.position.set(0, -0.3, -0.74);
  rightArmPivot.add(blasterTip);

  const muzzleMarker = new THREE.Object3D();
  muzzleMarker.position.set(0, -0.3, -0.88);
  rightArmPivot.add(muzzleMarker);

  hero.add(rightArmPivot);

  const parachute = parachuteColors ? createParachuteMesh(parachuteColors, 1) : null;
  if (parachute) {
    hero.add(parachute);
  }

  return {
    mesh: hero,
    parachute,
    muzzleMarker,
    blasterTipMat: accentMat,
    suitMat,
    parts: { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot },
  };
}
