/**
 * ADVAIT'S GAME CONTROL PANEL!
 * Try changing these numbers and colors, save the file,
 * and watch your 3D game change right away!
 */
export const GAME_CONFIG = {
  // 1. Your Game & Hero Name
  gameTitle: "Advait's Laser Island",
  heroName: 'Advait',

  // 2. Hero Colors (try '#ff3b7f' for pink-red or '#22c55e' for green!)
  heroSuitColor: '#00b4ff',
  heroAccentColor: '#ffbe0b',
  heroBackpackColor: '#fb5607',

  // 3. How Fast & High Your Hero Moves
  heroSpeed: 14, // Try 20 for super speed!
  jumpPower: 11.5, // Try 16 for mega jumps!
  gravity: 28,

  // 4. Camera Behind Your Hero
  cameraDistance: 7.5,
  cameraHeight: 3.4,
  mouseSensitivity: 0.0028,
  turnKeySpeed: 2.2,

  // 5. Island World Size
  islandRadius: 85,
  treeCount: 30,
  crateCount: 16,
  skyColor: '#7ad7ff',
  oceanColor: '#0284c7',
  grassColor: '#4ade80',
  sandColor: '#fde68a',

  // 6. Parachute Drop from the Sky!
  parachuteStartHeight: 58, // Try 85 to jump from super high!
  parachuteStartZ: 34,
  parachuteFallSpeed: 6.5, // Lower = slower floaty glide!
  parachuteDiveSpeed: 16, // Hold Space while gliding to dive fast!
  parachuteSteerSpeed: 22,
  parachuteColors: ['#ef4444', '#fde047', '#38bdf8', '#22c55e'],

  // 7. Laser & Paintball Blaster!
  blasterSpeed: 72, // How fast your laser bolts fly!
  blasterFireDelay: 0.16, // Smaller = super fast rapid fire!
  blasterColors: ['#ff2e93', '#00f5d4', '#ffbe0b', '#8338ec', '#3a86ff'],
  maxPaintSplats: 65, // How many paint splashes stay on the island
  soundEnabled: true,

  // 8. AI Paintball Bots, Health & Medkits!
  botCount: 7, // 2 Rushers, 3 Rooftop Snipers, 2 Scavengers!
  playerMaxHp: 100,
  playerMaxShield: 50,
  botMaxHp: 60, // About 3 hits to tag a bot!
  playerLaserDamage: 22,
  botLaserDamage: 8,
  botMoveSpeed: 7.5,
  botShootInterval: 1.6,
  medkitHealAmount: 35,
  shieldHealAmount: 25,

  // 9. Minimap & Shrinking Safe Zone!
  safeZoneEnabled: true, // Set to false anytime for free-roam without the zone!
  safeZoneWaitSeconds: 10,
  safeZoneShrinkSeconds: 75,
  safeZoneMinRadius: 18,
  safeZoneDamagePerSec: 2,

  // 10. Android TV & Gamepad Controller Settings!
  gamepadLookSpeed: 380, // Right-stick aiming speed
  gamepadDeadzone: 0.18,
  tvRemoteTurnSpeed: 2.1, // How fast Left/Right arrows turn on TV Remote
  tvRemoteAutoAimAngleDeg: 24, // Gentle auto-aim cone for TV Remote OK button
  tvRemoteAutoAimRange: 48,
  tvPerformanceMode: false, // Set true to force lighter shadows on Smart TVs
};
