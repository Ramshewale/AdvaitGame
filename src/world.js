import * as THREE from 'three';

/**
 * Deterministic pseudo-random generator so the island looks awesome
 * and predictable every time we load it.
 */
function createSeededRandom(seed = 777) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Builds a stylized 3D building with trim, roof, and optional jump crates beside it.
 */
function createBuilding(scene, boxColliders, shootTargets, opts) {
  const { x, z, width, height, depth, wallColor, roofColor, hasRoofSteps } = opts;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Main walls
  const wallGeo = new THREE.BoxGeometry(width, height, depth);
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.75,
  });
  const walls = new THREE.Mesh(wallGeo, wallMat);
  walls.position.y = height / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // Roof overhang
  const roofHeight = 0.7;
  const roofGeo = new THREE.BoxGeometry(width + 0.8, roofHeight, depth + 0.8);
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofColor,
    roughness: 0.6,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = height + roofHeight / 2;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Glowing decorative windows on front and back
  const winMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const winGeo = new THREE.BoxGeometry(1.4, 1.3, 0.2);
  for (const side of [-1, 1]) {
    for (const offset of [-width * 0.24, width * 0.24]) {
      const win = new THREE.Mesh(winGeo, winMat);
      win.position.set(offset, Math.min(height * 0.55, 3.2), side * (depth / 2 + 0.05));
      group.add(win);
    }
  }

  scene.add(group);
  group.traverse((obj) => {
    if (obj.isMesh) obj.userData.targetType = 'building';
  });
  shootTargets.push(group);

  const totalTopY = height + roofHeight;
  boxColliders.push({
    minX: x - (width + 0.6) / 2,
    maxX: x + (width + 0.6) / 2,
    minZ: z - (depth + 0.6) / 2,
    maxZ: z + (depth + 0.6) / 2,
    topY: totalTopY,
  });

  // Add climbable crates like stairs so Advait can jump onto roofs!
  if (hasRoofSteps) {
    const stepCount = Math.max(2, Math.ceil(totalTopY / 2.2));
    const stepHeight = totalTopY / stepCount;
    for (let i = 0; i < stepCount; i++) {
      const crateH = stepHeight * (i + 1);
      const crateSize = 2.4;
      const crateX = x + width / 2 + crateSize / 2 + 0.42;
      const crateZ = z - depth / 2 + crateSize / 2 + i * (crateSize + 0.2);
      addCrate(scene, boxColliders, shootTargets, crateX, crateZ, crateSize, crateH, crateSize, '#f59e0b');
    }
  }
}

/**
 * Adds a solid crate that players can hide behind or jump on top of.
 */
function addCrate(scene, boxColliders, shootTargets, x, z, width, height, depth, color) {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.7,
  });
  const crate = new THREE.Mesh(geo, mat);
  crate.position.set(x, height / 2, z);
  crate.castShadow = true;
  crate.receiveShadow = true;

  // Bright stripe around the crate for a fun paintball look
  const stripeGeo = new THREE.BoxGeometry(width + 0.06, Math.min(0.28, height * 0.22), depth + 0.06);
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.5 });
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  crate.add(stripe);

  scene.add(crate);
  crate.traverse((obj) => {
    if (obj.isMesh) obj.userData.targetType = 'crate';
  });
  shootTargets.push(crate);

  boxColliders.push({
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2,
    topY: height,
  });
}

/**
 * Builds a bright cartoon 3D tree with a solid trunk collider.
 */
function addTree(scene, circleColliders, shootTargets, x, z, scale = 1) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);

  const trunkH = 2.8 * scale;
  const trunkGeo = new THREE.CylinderGeometry(0.42 * scale, 0.58 * scale, trunkH, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#854d0e', roughness: 0.9 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const leafColors = ['#22c55e', '#16a34a', '#4ade80'];
  for (let i = 0; i < 3; i++) {
    const coneRadius = (2.3 - i * 0.45) * scale;
    const coneHeight = (2.4 - i * 0.2) * scale;
    const coneGeo = new THREE.ConeGeometry(coneRadius, coneHeight, 9);
    const coneMat = new THREE.MeshStandardMaterial({
      color: leafColors[i],
      roughness: 0.8,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = trunkH + i * 1.15 * scale + 0.6 * scale;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  }

  scene.add(tree);
  tree.traverse((obj) => {
    if (obj.isMesh) obj.userData.targetType = 'tree';
  });
  shootTargets.push(tree);

  circleColliders.push({
    x,
    z,
    radius: 0.65 * scale,
    topY: trunkH + 4 * scale,
  });
}

/**
 * Creates fluffy clouds up in the sky.
 */
function addClouds(scene, rand) {
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
  });

  for (let i = 0; i < 16; i++) {
    const group = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const size = 2.5 + rand() * 2.4;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), cloudMat);
      puff.position.set((p - puffs / 2) * 2.8, rand() * 1.2, (rand() - 0.5) * 2.2);
      puff.scale.y = 0.6;
      group.add(puff);
    }

    const angle = rand() * Math.PI * 2;
    const dist = 20 + rand() * 110;
    group.position.set(Math.cos(angle) * dist, 38 + rand() * 16, Math.sin(angle) * dist);
    group.userData = { speed: 0.7 + rand() * 0.9 };
    scene.add(group);
    clouds.push(group);
  }

  return clouds;
}

/**
 * Builds the entire 3D island, ocean, landmarks, trees, and crates.
 */
export function createWorld(scene, config, isTvMode = false) {
  const rand = createSeededRandom(2026);
  const boxColliders = [];
  const circleColliders = [];
  const shootTargets = [];

  // Sky & atmospheric horizon blend
  scene.background = new THREE.Color(config.skyColor);
  scene.fog = new THREE.Fog(config.skyColor, 110, 260);

  // Sunny lighting
  const hemiLight = new THREE.HemisphereLight('#f0f9ff', '#3f6212', 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fffbeb', 1.35);
  sunLight.position.set(55, 85, 45);
  sunLight.castShadow = true;
  const shadowSize = isTvMode ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 230;
  const d = 100;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Ocean surrounding the island
  const oceanGeo = new THREE.CircleGeometry(420, 64);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: config.oceanColor,
    roughness: 0.25,
    metalness: 0.1,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.55;
  ocean.receiveShadow = true;
  ocean.userData.targetType = 'ocean';
  scene.add(ocean);
  shootTargets.push(ocean);

  // Sandy beach ring around the grass
  const sandGeo = new THREE.CylinderGeometry(config.islandRadius + 7, config.islandRadius + 10, 0.8, 48);
  const sandMat = new THREE.MeshStandardMaterial({ color: config.sandColor, roughness: 0.92 });
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.position.y = -0.45;
  sand.receiveShadow = true;
  sand.userData.targetType = 'island';
  scene.add(sand);
  shootTargets.push(sand);

  // Main grassy island top (y = 0)
  const grassGeo = new THREE.CylinderGeometry(config.islandRadius, config.islandRadius + 1.5, 0.8, 48);
  const grassMat = new THREE.MeshStandardMaterial({ color: config.grassColor, roughness: 0.88 });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.position.y = -0.4;
  grass.receiveShadow = true;
  grass.userData.targetType = 'island';
  scene.add(grass);
  shootTargets.push(grass);

  // Center Battle Plaza pad so moving always feels clear and grounded
  const plazaGeo = new THREE.CylinderGeometry(12, 12.5, 0.14, 24);
  const plazaMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.8 });
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.set(0, 0.03, -8);
  plaza.receiveShadow = true;
  plaza.userData.targetType = 'island';
  scene.add(plaza);
  shootTargets.push(plaza);

  const ringGeo = new THREE.RingGeometry(6.5, 8.2, 32);
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.11, -8);
  scene.add(ring);

  // Colorful landmark buildings around the island
  const buildings = [
    { x: -22, z: -24, width: 10, height: 6.2, depth: 9, wallColor: '#ef4444', roofColor: '#991b1b', hasRoofSteps: true },
    { x: 24, z: -22, width: 11, height: 5.5, depth: 10, wallColor: '#3b82f6', roofColor: '#1d4ed8', hasRoofSteps: true },
    { x: -34, z: 18, width: 9, height: 7.4, depth: 9, wallColor: '#a855f7', roofColor: '#6b21a8', hasRoofSteps: true },
    { x: 32, z: 22, width: 10, height: 5.0, depth: 8, wallColor: '#f97316', roofColor: '#c2410c', hasRoofSteps: true },
    { x: 0, z: -48, width: 14, height: 8.0, depth: 10, wallColor: '#eab308', roofColor: '#a16207', hasRoofSteps: true },
    { x: -6, z: 38, width: 11, height: 5.8, depth: 9, wallColor: '#14b8a6', roofColor: '#0f766e', hasRoofSteps: true },
  ];

  for (const b of buildings) {
    createBuilding(scene, boxColliders, shootTargets, b);
  }

  // Paintball cover crates (kept away from player spawn at (0, 12))
  const crateColors = ['#f43f5e', '#38bdf8', '#a855f7', '#fb923c', '#facc15'];
  for (let i = 0; i < config.crateCount; i++) {
    const angle = (i / config.crateCount) * Math.PI * 2 + rand() * 0.4;
    const dist = 16 + rand() * (config.islandRadius - 28);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (Math.hypot(x, z - 12) < 7) continue;

    const overlapsBuilding = boxColliders.some(
      (b) => x > b.minX - 4 && x < b.maxX + 4 && z > b.minZ - 4 && z < b.maxZ + 4,
    );
    if (overlapsBuilding) continue;

    const size = 2.0 + rand() * 1.4;
    const height = 1.8 + rand() * 1.6;
    addCrate(scene, boxColliders, shootTargets, x, z, size, height, size, crateColors[i % crateColors.length]);
  }

  // Trees scattered around the island
  let placedTrees = 0;
  let tries = 0;
  while (placedTrees < config.treeCount && tries < 200) {
    tries++;
    const angle = rand() * Math.PI * 2;
    const dist = 18 + rand() * (config.islandRadius - 24);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Keep player spawn and center plaza clear
    if (Math.hypot(x, z - 12) < 7 || Math.hypot(x, z + 8) < 15) continue;

    const overlapsBox = boxColliders.some(
      (b) => x > b.minX - 3.5 && x < b.maxX + 3.5 && z > b.minZ - 3.5 && z < b.maxZ + 3.5,
    );
    const overlapsTree = circleColliders.some((c) => Math.hypot(x - c.x, z - c.z) < 5);
    if (overlapsBox || overlapsTree) continue;

    addTree(scene, circleColliders, shootTargets, x, z, 0.85 + rand() * 0.55);
    placedTrees++;
  }

  const clouds = addClouds(scene, rand);

  const buildingsWithRoofs = buildings.map((b) => ({
    ...b,
    roofY: b.height + 0.7,
  }));

  return {
    boxColliders,
    circleColliders,
    shootTargets,
    buildings: buildingsWithRoofs,
    plazaCenter: { x: 0, z: -8 },
    clouds,
    ocean,
  };
}
