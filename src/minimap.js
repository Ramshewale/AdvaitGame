/**
 * Renders a crisp circular Free Fire-style radar minimap showing
 * the island, buildings, Safe Zone, Medkits, bots, and Advait's hero arrow.
 */
export function createMinimap(canvas, config, world) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const half = size / 2;
  const worldSpan = (config.islandRadius || 85) + 12;
  const scale = (half - 6) / worldSpan;

  function toMapX(wx) {
    return half + wx * scale;
  }

  function toMapY(wz) {
    return half + wz * scale;
  }

  function render(playerState, botsList, pickupsList, safeZone) {
    ctx.clearRect(0, 0, size, size);

    // Clip to circular radar shape
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Ocean background
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, size, size);

    // Sandy beach + grassy island
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(half, half, ((config.islandRadius || 85) + 6) * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(half, half, (config.islandRadius || 85) * scale, 0, Math.PI * 2);
    ctx.fill();

    // Central Battle Plaza
    const plaza = world.plazaCenter || { x: 0, z: -8 };
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(toMapX(plaza.x), toMapY(plaza.z), 12 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Colored buildings
    for (const b of world.buildings || []) {
      const bw = b.width * scale;
      const bd = b.depth * scale;
      ctx.fillStyle = b.wallColor;
      ctx.fillRect(toMapX(b.x) - bw / 2, toMapY(b.z) - bd / 2, bw, bd);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(toMapX(b.x) - bw / 2, toMapY(b.z) - bd / 2, bw, bd);
    }

    // Safe Zone ring
    if (safeZone?.isEnabled()) {
      const zCenter = safeZone.getCenter();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toMapX(zCenter.x), toMapY(zCenter.z), safeZone.getRadius() * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dropped Medkit + Shield pickups (green +)
    ctx.strokeStyle = '#dcfce7';
    ctx.lineWidth = 2;
    for (const p of pickupsList) {
      const px = toMapX(p.x);
      const py = toMapY(p.z);
      ctx.beginPath();
      ctx.moveTo(px - 3, py);
      ctx.lineTo(px + 3, py);
      ctx.moveTo(px, py - 3);
      ctx.lineTo(px, py + 3);
      ctx.stroke();
    }

    // Active bots
    for (const bot of botsList) {
      if (!bot.alive) continue;
      const bx = toMapX(bot.x);
      const by = toMapY(bot.z);
      ctx.fillStyle = bot.role === 'sniper' ? '#c084fc' : bot.role === 'scavenger' ? '#facc15' : '#ef4444';
      ctx.beginPath();
      ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Advait's directional hero arrow
    const hx = toMapX(playerState.x);
    const hy = toMapY(playerState.z);
    ctx.save();
    ctx.translate(hx, hy);
    // In world, yaw=0 looks toward -Z (up on minimap -> -Y on canvas)
    ctx.rotate(-playerState.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Outer glowing ring border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  return { render };
}
