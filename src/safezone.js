import * as THREE from 'three';

/**
 * Shrinking Free Fire-style Safe Zone dome centered at the Battle Plaza.
 * Can be turned off anytime via config.safeZoneEnabled = false.
 */
export function createSafeZone(scene, config, world) {
  const center = world.plazaCenter || { x: 0, z: -8 };
  const maxRadius = config.islandRadius || 85;
  const minRadius = config.safeZoneMinRadius || 18;

  const group = new THREE.Group();
  group.position.set(center.x, 0, center.z);

  const wallMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 24, 48, 1, true),
    wallMat,
  );
  wall.position.y = 12;
  group.add(wall);

  const floorRingMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    side: THREE.DoubleSide,
  });
  const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.0, 64), floorRingMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.14;
  group.add(floorRing);

  scene.add(group);

  let currentRadius = maxRadius;
  let elapsed = 0;
  let damageAccumulator = 0;

  function applyScale() {
    group.visible = Boolean(config.safeZoneEnabled);
    group.scale.set(currentRadius, 1, currentRadius);
  }

  function reset() {
    currentRadius = maxRadius;
    elapsed = 0;
    damageAccumulator = 0;
    applyScale();
  }

  reset();

  function isInside(x, z) {
    if (!config.safeZoneEnabled) return true;
    return Math.hypot(x - center.x, z - center.z) <= currentRadius;
  }

  function update(dt, isActive, playerState, onZoneDamage) {
    const enabled = Boolean(config.safeZoneEnabled);
    group.visible = enabled;
    if (!enabled) return { inside: true, status: 'Free Roam' };

    if (isActive && !playerState.isParachuting) {
      elapsed += dt;
      const waitSec = config.safeZoneWaitSeconds ?? 10;
      const shrinkSec = config.safeZoneShrinkSeconds ?? 75;

      if (elapsed > waitSec) {
        const progress = Math.min(1, (elapsed - waitSec) / Math.max(1, shrinkSec));
        currentRadius = maxRadius - (maxRadius - minRadius) * progress;
      }
    }

    applyScale();

    const inside = isInside(playerState.x, playerState.z);
    wallMat.color.set(inside ? '#38bdf8' : '#ef4444');
    floorRingMat.color.set(inside ? '#38bdf8' : '#ef4444');

    if (isActive && !playerState.isParachuting && !inside && playerState.hp > 0) {
      damageAccumulator += (config.safeZoneDamagePerSec || 2) * dt;
      if (damageAccumulator >= 1) {
        const dmg = Math.floor(damageAccumulator);
        damageAccumulator -= dmg;
        onZoneDamage?.(dmg);
      }
    } else {
      damageAccumulator = 0;
    }

    return {
      inside,
      radius: currentRadius,
      shrinking: elapsed > (config.safeZoneWaitSeconds ?? 10) && currentRadius > minRadius + 0.5,
    };
  }

  return {
    reset,
    update,
    isInside,
    getCenter: () => center,
    getRadius: () => currentRadius,
    isEnabled: () => Boolean(config.safeZoneEnabled),
  };
}
