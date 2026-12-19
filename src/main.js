import * as THREE from './lib/three.module.min.js';
import { ads } from './ads.js';
import { ARENA_HALF_X, ARENA_HALF_Z, TEAM_COLORS, createArena } from './arena.js';
import { sound } from './audio.js';
import { createStylizedCharacter, setCharacterScene } from './characters.js';
import { WEAPONS } from './weapons.js';

const canvas = document.getElementById('game-canvas');

// HUD & UI
const hudEl = document.getElementById('hud');
const hudHp = document.getElementById('hud-hp');
const hudInk = document.getElementById('hud-ink');
const hudBluePct = document.getElementById('hud-blue-pct');
const hudOrangePct = document.getElementById('hud-orange-pct');
const hudTimer = document.getElementById('hud-timer');
const hudDiff = document.getElementById('hud-diff');
const hudSplats = document.getElementById('hud-splats');
const turfFillBlue = document.getElementById('turf-fill-blue');
const turfFillOrange = document.getElementById('turf-fill-orange');
const waveBanner = document.getElementById('wave-banner');
const respawnBanner = document.getElementById('respawn-banner');
const respawnSecs = document.getElementById('respawn-secs');
const crosshairEl = document.getElementById('crosshair');
const hitmarkerEl = document.getElementById('hitmarker');
const crosshairInkFill = document.getElementById('crosshair-ink-fill');
const killFeedEl = document.getElementById('kill-feed');
const dmgPopupsEl = document.getElementById('dmg-popups');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const damageFlashEl = document.getElementById('damage-flash');
const lowHpSplatsEl = document.getElementById('low-hp-splats');
const touchUiEl = document.getElementById('touch-ui');

const overlayEl = document.getElementById('overlay');
const menuCard = document.getElementById('menu-card');
const pauseCard = document.getElementById('pause-card');
const settingsCard = document.getElementById('settings-card');
const endCard = document.getElementById('end-card');

const btnSwim = document.getElementById('btn-swim');
const btnJump = document.getElementById('btn-jump');
const btnBomb = document.getElementById('btn-bomb');
const btnSpecial = document.getElementById('btn-special');
const btnFire = document.getElementById('btn-fire');
const btnGyro = document.getElementById('btn-gyro');
const btnPause = document.getElementById('btn-pause');
const specPctEl = document.getElementById('spec-pct');

// Three.js Setup
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbae6fd);
scene.fog = new THREE.Fog(0xbae6fd, 115, 290);

const BASE_FOV = 40;
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 420);

// Global Bounce + Golden Sun + Cool Sky Rim Lighting (3-point outdoor setup!)
const ambientLight = new THREE.AmbientLight(0xffffff, 0.34);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 1.32);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
dirLight.position.set(42, 68, 32);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 165;
dirLight.shadow.camera.left = -64;
dirLight.shadow.camera.right = 64;
dirLight.shadow.camera.top = 64;
dirLight.shadow.camera.bottom = -64;
dirLight.shadow.bias = -0.0004;
dirLight.shadow.normalBias = 0.04;
scene.add(dirLight);

const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.88);
rimLight.position.set(-45, 32, -38);
scene.add(rimLight);

const arena = createArena(scene);
setCharacterScene(scene);
const obstacleMeshes = arena.obstacles.map((o) => o.mesh);

// Shared thick glossy 3D liquid paint materials (wet clearcoat sheen!)
const paintBlobMats = {
  1: new THREE.MeshPhysicalMaterial({
    color: TEAM_COLORS[1].hex,
    emissive: TEAM_COLORS[1].hex,
    emissiveIntensity: 0.22,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  }),
  2: new THREE.MeshPhysicalMaterial({
    color: TEAM_COLORS[2].hex,
    emissive: TEAM_COLORS[2].hex,
    emissiveIntensity: 0.22,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  }),
};
const paintBlobGeo = new THREE.SphereGeometry(1, 10, 10);

// 3D Aim Reticle & Guide Line (shows exact landing spot)
const aimReticle = new THREE.Mesh(
  new THREE.RingGeometry(0.55, 0.8, 24),
  new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
aimReticle.rotation.x = -Math.PI / 2;
aimReticle.position.y = 0.08;
aimReticle.visible = false;
scene.add(aimReticle);

const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(5, 0.1, 0),
]);
const aimLineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
aimLine.visible = false;
scene.add(aimLine);

const aimRaycaster = new THREE.Raycaster();
const aimGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aimTargetPt = new THREE.Vector3(0, 0, 0);
const crosshairNDC = new THREE.Vector2(0, 0.12); // Matches .crosshair top: 44%

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', onResize);
onResize();

// Game State & Persistent Settings
let selectedChar = 'duck';
let selectedWeapon = 'blaster';
let selectedDifficulty = 'medium';
let mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'ended'
let settingsReturnTarget = 'menu';

const settings = (() => {
  const defaults = { touchSens: 1.0, gyroSens: 1.0, graphics: 'high' };
  try {
    const saved = JSON.parse(localStorage.getItem('inkclash_settings') || 'null');
    return saved ? { ...defaults, ...saved } : defaults;
  } catch {
    return defaults;
  }
})();

function saveSettings() {
  try {
    localStorage.setItem('inkclash_settings', JSON.stringify(settings));
  } catch {}
}

function vibrate(pattern) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {}
}

let countdownTimer = 0;
let lastCountdownInt = 0;
let dmgDirTimer = 0;
let prevSpecialReady = false;
const countdownOverlayEl = document.getElementById('countdown-overlay');
const countdownNumEl = document.getElementById('countdown-num');
const hudCoreStatusEl = document.getElementById('hud-core-status');
const coreCompassEl = document.getElementById('core-compass');
const compassArrowEl = document.getElementById('compass-arrow');
const compassLabelEl = document.getElementById('compass-label');
const dmgDirWrapEl = document.getElementById('dmg-dir-wrap');
const dmgDirEls = {
  top: document.getElementById('dmg-top'),
  bottom: document.getElementById('dmg-bottom'),
  left: document.getElementById('dmg-left'),
  right: document.getElementById('dmg-right'),
};
const respawnKillerEl = document.getElementById('respawn-killer');

function applyGraphicsQuality() {
  const dpr = window.devicePixelRatio || 1;
  if (settings.graphics === 'low') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    dirLight.castShadow = false;
  } else if (settings.graphics === 'medium') {
    renderer.setPixelRatio(Math.min(dpr, 1.25));
    renderer.shadowMap.enabled = true;
    dirLight.castShadow = true;
  } else {
    renderer.setPixelRatio(Math.min(dpr, 1.75));
    renderer.shadowMap.enabled = true;
    dirLight.castShadow = true;
  }
  arena.setGraphicsQuality(settings.graphics);
  onResize();
}
applyGraphicsQuality();

let matchTimer = 240;
const MATCH_DURATION = 240;
let currentWave = 1;
let waveBannerTimer = 0;
let players = [];
let projectiles = [];
let bombs = [];
let splashParticles = [];
let humanPlayer = null;
let teamScore = { 1: 0, 2: 0 };
let teamCaptures = { 1: 0, 2: 0 };
const WIN_SCORE = 50;

// Ink Core 3D Mesh + Carrier Beacon + State Machine
const coreGroup = new THREE.Group();
const coreOrbMat = new THREE.MeshStandardMaterial({
  color: 0xe0f2fe,
  emissive: 0x38bdf8,
  emissiveIntensity: 0.95,
  roughness: 0.15,
  metalness: 0.1,
});
const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.66, 16, 16), coreOrbMat);
coreGroup.add(coreOrb);
const coreRingMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 24), coreRingMat);
coreRing.rotation.x = Math.PI / 2;
coreGroup.add(coreRing);
coreGroup.visible = false;
scene.add(coreGroup);

const carrierBeaconMat = new THREE.MeshStandardMaterial({
  color: 0xff2e93,
  emissive: 0xff2e93,
  emissiveIntensity: 0.9,
  roughness: 0.2,
});
const carrierBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), carrierBeaconMat);
carrierBeacon.visible = false;
scene.add(carrierBeacon);

const inkCore = {
  state: 'waiting', // 'waiting' | 'free' | 'carried' | 'dropped'
  x: 0,
  y: 1.0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  carrier: null,
  timer: 5.0,
  returnTimer: 10.0,
  pickupGrace: 0,
  isGolden: false,
};

function showCoreBanner(text, dur = 2.0) {
  waveBanner.textContent = text;
  waveBanner.classList.remove('hidden');
  waveBannerTimer = dur;
}
let hitmarkerTimer = 0;
let lockedEnemy = null;
let lastTime = 0;
let territorySyncTimer = 0;
let hurtSoundCooldown = 0;
let streakCount = 0;
let startWithSpecialBonus = false;
let envTime = 0;
let floatingPopups = [];

// Controls & 3rd-Person Camera Juice State
let camYaw = 0; // 0 = facing +X toward center
let camPitch = -0.14;
let camRecoilPitch = 0;
let camShake = 0;
let camKickBack = 0;
let camFovOffset = 0;
let swimCamBlend = 0;
let prevHumanSwim = false;
let gyroEnabled = true;

const input = {
  moveX: 0,
  moveZ: 0,
  firing: false,
  swimming: false,
  jumpPressed: false,
  bombPressed: false,
  specialPressed: false,
};

const keys = new Set();

// Character & Weapon Selection
document.querySelectorAll('.char-card').forEach((card) => {
  card.addEventListener('click', () => {
    sound.unlock();
    document.querySelectorAll('.char-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedChar = card.dataset.char;
  });
});

document.querySelectorAll('.weapon-card').forEach((card) => {
  card.addEventListener('click', () => {
    sound.unlock();
    document.querySelectorAll('.weapon-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedWeapon = card.dataset.weapon;
  });
});

document.querySelectorAll('.diff-card').forEach((card) => {
  card.addEventListener('click', () => {
    sound.unlock();
    document.querySelectorAll('.diff-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedDifficulty = card.dataset.diff;
  });
});

const DIFFICULTY_PRESETS = {
  easy: { speedMult: 0.82, fireMultScale: 1.25, spreadAdd: 0.08, bombMult: 0.6, dodgeMult: 0.4, botHp: 65, bossHp: 95 },
  medium: { speedMult: 1.0, fireMultScale: 1.0, spreadAdd: 0.0, bombMult: 1.0, dodgeMult: 1.0, botHp: 75, bossHp: 115 },
  hard: { speedMult: 1.18, fireMultScale: 0.82, spreadAdd: -0.04, bombMult: 1.4, dodgeMult: 1.5, botHp: 90, bossHp: 140 },
};

const MAX_HP = 100;

function spawnCharacter(team, isHuman, weaponId, index, isBoss = false) {
  const spawnX = isHuman ? -43.5 : (team === 1 ? -44 : 44);
  const spawnZ = isHuman ? 0 : (index - 1.5) * 4.2;
  const spawnY = 0.85;
  const enemyChar = selectedChar === 'duck' ? 'croc' : 'duck';
  const species = team === 1 ? selectedChar : enemyChar;
  const meshes = createStylizedCharacter(species, team, isHuman, isBoss);
  if (isBoss) {
    meshes.group.scale.set(1.32, 1.32, 1.32);
  }
  const dp = DIFFICULTY_PRESETS[selectedDifficulty] || DIFFICULTY_PRESETS.medium;
  const maxHp = isHuman ? MAX_HP : (isBoss ? dp.bossHp : (team === 2 ? dp.botHp : 85));
  return {
    team,
    isHuman,
    isBoss,
    weapon: weaponId,
    x: spawnX,
    y: spawnY,
    vy: 0,
    z: spawnZ,
    spawnX,
    spawnZ,
    aimX: team === 1 ? 1 : -1,
    aimZ: 0,
    hp: maxHp,
    maxHp,
    ink: 100,
    special: 0,
    splats: 0,
    fireCooldown: 0,
    bombCooldown: 0,
    respawnTimer: 0,
    spawnShieldTimer: 1.6,
    pickupLockTimer: 0,
    hitFlashTimer: 0,
    botIndex: index,
    gunRecoil: 0,
    walkPhase: Math.random() * 6,
    swimming: false,
    grounded: true,
    botStateTimer: 0,
    botTargetX: 0,
    botTargetZ: 0,
    flankSign: (index % 2 === 0 ? 1 : -1),
    strafeDir: (index % 2 === 0 ? 1 : -1),
    strafeTimer: 0.8 + Math.random(),
    ...meshes,
  };
}

function clearMatchObjects() {
  for (const p of players) scene.remove(p.group);
  for (const pr of projectiles) scene.remove(pr.mesh);
  for (const bm of bombs) scene.remove(bm.mesh);
  for (const sp of splashParticles) scene.remove(sp.mesh);
  players = [];
  projectiles = [];
  bombs = [];
  splashParticles = [];
}

function startMatch() {
  clearMatchObjects();
  arena.resetSplat();

  // Paint initial spawn zones
  arena.splatInk(-43.5, 0, 7.5, 1);
  arena.splatInk(43.5, 0, 7.5, 2);

  const weaponList = ['blaster', 'spreader', 'jet'];

  // 4 Pink (Player + 3 Bots)
  humanPlayer = spawnCharacter(1, true, selectedWeapon, 0);
  if (startWithSpecialBonus) {
    humanPlayer.special = 100;
    startWithSpecialBonus = false;
  }
  players.push(humanPlayer);
  for (let i = 1; i < 4; i++) {
    players.push(spawnCharacter(1, false, weaponList[i % 3], i));
  }

  // 4 Orange Bots
  for (let i = 0; i < 4; i++) {
    players.push(spawnCharacter(2, false, weaponList[i % 3], i));
  }

  matchTimer = MATCH_DURATION;
  currentWave = 1;
  waveBannerTimer = 0;
  streakCount = 0;
  teamScore = { 1: 0, 2: 0 };
  teamCaptures = { 1: 0, 2: 0 };
  inkCore.state = 'waiting';
  inkCore.x = 0;
  inkCore.y = 1.0;
  inkCore.z = 0;
  inkCore.vx = 0;
  inkCore.vy = 0;
  inkCore.vz = 0;
  inkCore.carrier = null;
  inkCore.timer = 0.4;
  inkCore.returnTimer = 10.0;
  inkCore.pickupGrace = 0;
  inkCore.isGolden = false;
  coreGroup.visible = false;
  carrierBeacon.visible = false;
  hitmarkerTimer = 0;
  lockedEnemy = null;
  camYaw = 0;
  camPitch = -0.14;
  camRecoilPitch = 0;
  camShake = 0;
  camKickBack = 0;
  camFovOffset = 0;
  swimCamBlend = 0;
  prevHumanSwim = false;
  prevSpecialReady = false;
  dmgDirTimer = 0;
  dmgDirWrapEl.classList.add('hidden');
  countdownTimer = 5.0;
  lastCountdownInt = 0;
  countdownOverlayEl.classList.remove('hidden');
  countdownNumEl.textContent = '5';
  resetGyroFilter();
  sound.startMusic();
  camera.position.set(humanPlayer.x - 7.4, 4.4, humanPlayer.z + 1.05);
  camera.lookAt(humanPlayer.x + 10, 1.55, humanPlayer.z);
  mode = 'playing';
  overlayEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  touchUiEl.classList.remove('hidden');
  crosshairEl.classList.remove('hidden');
  coreCompassEl.classList.remove('hidden');
  minimapCanvas.classList.remove('hidden');
  killFeedEl.classList.remove('hidden');
  killFeedEl.innerHTML = '';
  dmgPopupsEl.classList.remove('hidden');
  dmgPopupsEl.innerHTML = '';
  floatingPopups = [];
  lowHpSplatsEl.classList.add('hidden');
  waveBanner.classList.add('hidden');
  respawnBanner.classList.add('hidden');
  ads.hideMenuBanner();
  updateHUD();
}

function getWaveConfig() {
  const dp = DIFFICULTY_PRESETS[selectedDifficulty] || DIFFICULTY_PRESETS.medium;
  const base = currentWave === 1
    ? { botSpeed: 5.4, fireMult: 2.35, spread: 0.25, bombProb: 0.06, dodgeChance: 0.08 }
    : currentWave === 2
      ? { botSpeed: 6.0, fireMult: 1.95, spread: 0.2, bombProb: 0.11, dodgeChance: 0.16 }
      : currentWave === 3
        ? { botSpeed: 6.6, fireMult: 1.65, spread: 0.16, bombProb: 0.16, dodgeChance: 0.25 }
        : { botSpeed: 7.2, fireMult: 1.4, spread: 0.13, bombProb: 0.22, dodgeChance: 0.35 };
  return {
    botSpeed: base.botSpeed * dp.speedMult,
    fireMult: base.fireMult * dp.fireMultScale,
    spread: Math.max(0.05, base.spread + dp.spreadAdd),
    bombProb: base.bombProb * dp.bombMult,
    dodgeChance: Math.min(0.6, base.dodgeChance * dp.dodgeMult),
  };
}

function triggerWaveEscalation(newWave) {
  currentWave = newWave;
  sound.wave();
  if (newWave === 2) {
    showCoreBanner('⚠️ MINUTE 2: OPPONENTS FASTER & SHARPER!', 2.5);
  } else if (newWave === 3) {
    showCoreBanner('🚨 MINUTE 3: EXTRA GREEN HUNTER & BRIGHTER CORE!', 2.5);
    players.push(spawnCharacter(2, false, 'spreader', 4));
  } else if (newWave === 4) {
    inkCore.isGolden = true;
    sound.coreGolden();
    showCoreBanner('🌟 WAVE 4: GOLDEN CORE (+15 PTS) & BOSS!', 3.0);
    players.push(spawnCharacter(2, false, 'jet', 5, true));
  }
  updateFastHUD();
}

function fireWeapon(actor) {
  const w = WEAPONS[actor.weapon];
  if (actor.ink < w.inkCost) return;
  actor.ink = Math.max(0, actor.ink - w.inkCost);
  const waveCfg = getWaveConfig();
  actor.fireCooldown = actor.isHuman ? w.fireRate : w.fireRate * waveCfg.fireMult;
  actor.gunRecoil = 0.24;

  if (actor.isHuman) {
    sound.shoot(w.id);
    // Clean tactile camera kickback & subtle harmonic pop (never jitters aiming!)
    camKickBack = Math.min(0.18, camKickBack + (w.id === 'jet' ? 0.12 : w.id === 'spreader' ? 0.09 : 0.055));
    camRecoilPitch = Math.min(0.018, camRecoilPitch + (w.id === 'jet' ? 0.012 : 0.005));
    camShake = Math.min(0.055, camShake + (w.id === 'jet' ? 0.045 : w.id === 'spreader' ? 0.032 : 0.018));
    camFovOffset = Math.min(2.4, camFovOffset + (w.id === 'blaster' ? 0.7 : 1.5));
  }

  const startX = actor.x + actor.aimX * 0.65;
  const startY = actor.y + 0.95;
  const startZ = actor.z + actor.aimZ * 0.65;

  if (actor.isHuman) {
    // Brief muzzle flash splash
    spawnSplash(startX, startY, startZ, 0xfef08a, 1);
  }

  let baseVx = actor.aimX * w.speed;
  let baseVy = 3.2;
  let baseVz = actor.aimZ * w.speed;

  if (actor.isHuman) {
    // Aim directly at locked enemy or 3D aimTargetPt with realistic liquid gravity compensation!
    const dx = aimTargetPt.x - startX;
    const dy = aimTargetPt.y - startY;
    const dz = aimTargetPt.z - startZ;
    const dist = Math.max(1.0, Math.hypot(dx, dz));
    const travelT = Math.min(w.rangeTime, dist / w.speed);
    baseVx = (dx / dist) * w.speed;
    baseVz = (dz / dist) * w.speed;
    // y(t) = y0 + vy*t - 0.5*26*t^2  =>  vy = (dy + 13*t^2)/t
    baseVy = (dy + 13 * travelT * travelT) / Math.max(0.06, travelT);
  }

  const baseAngle = Math.atan2(baseVz, baseVx);
  const horizSpeed = Math.hypot(baseVx, baseVz);
  const extraSpread = actor.isHuman ? 0 : waveCfg.spread * 0.55;
  for (let i = 0; i < w.pellets; i++) {
    const spread = w.spread + extraSpread;
    const offset = w.pellets === 1
      ? (Math.random() - 0.5) * spread
      : ((i / (w.pellets - 1)) - 0.5) * spread;
    const ang = baseAngle + offset;
    const vx = Math.cos(ang) * horizSpeed;
    const vz = Math.sin(ang) * horizSpeed;

    // Single accurate glossy liquid paint stream (no stray multi-direction bullets!)
    const mesh = new THREE.Mesh(paintBlobGeo, paintBlobMats[actor.team]);
    const r = w.projectileSize;
    mesh.scale.set(r * 0.95, r * 0.95, r * 2.8);
    mesh.position.set(startX, startY, startZ);
    mesh.lookAt(startX + vx, startY + baseVy, startZ + vz);
    scene.add(mesh);

    projectiles.push({
      mesh,
      owner: actor,
      team: actor.team,
      x: startX,
      y: startY,
      z: startZ,
      vx,
      vy: baseVy,
      vz,
      life: w.rangeTime,
      damage: w.damage,
      paintRadius: w.paintRadius,
    });
  }
}

function throwCore(actor) {
  if (inkCore.state !== 'carried' || inkCore.carrier !== actor) return;
  let tx = actor.aimX;
  let tz = actor.aimZ;

  // Smart pass-assist toward a teammate ahead within ~55 deg cone
  let bestTeammate = null;
  let bestDist = 26;
  for (const p of players) {
    if (p === actor || p.team !== actor.team || p.respawnTimer > 0) continue;
    const dx = p.x - actor.x;
    const dz = p.z - actor.z;
    const d = Math.hypot(dx, dz);
    if (d > 2 && d < bestDist) {
      const dot = (dx / d) * actor.aimX + (dz / d) * actor.aimZ;
      if (dot > 0.55) {
        bestDist = d;
        bestTeammate = p;
      }
    }
  }
  if (bestTeammate) {
    const dx = bestTeammate.x - actor.x;
    const dz = bestTeammate.z - actor.z;
    const d = Math.hypot(dx, dz) || 1;
    tx = dx / d;
    tz = dz / d;
  }

  inkCore.state = 'dropped';
  inkCore.carrier = null;
  inkCore.x = actor.x + tx * 0.9;
  inkCore.y = actor.y + 1.4;
  inkCore.z = actor.z + tz * 0.9;
  inkCore.vx = tx * 21;
  inkCore.vy = 8.2;
  inkCore.vz = tz * 21;
  inkCore.pickupGrace = 0.25;
  inkCore.returnTimer = 10.0;
  actor.pickupLockTimer = 0.65;
  sound.coreThrow();
  if (actor.isHuman) vibrate(22);
}

function throwBomb(actor) {
  if (inkCore.state === 'carried' && inkCore.carrier === actor) {
    throwCore(actor);
    return;
  }
  if (actor.bombCooldown > 0 || actor.ink < 25) return;
  actor.ink -= 25;
  actor.bombCooldown = 3.2;
  if (actor.isHuman) sound.bombThrow();

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    new THREE.MeshStandardMaterial({
      color: TEAM_COLORS[actor.team].hex,
      emissive: TEAM_COLORS[actor.team].hex,
      emissiveIntensity: 0.4,
    })
  );
  mesh.position.set(actor.x, actor.y + 1.2, actor.z);
  scene.add(mesh);

  const pitchAim = actor.isHuman ? Math.max(-0.5, Math.min(0.42, camPitch)) : 0.25;
  bombs.push({
    mesh,
    owner: actor,
    team: actor.team,
    x: actor.x,
    y: actor.y + 1.2,
    z: actor.z,
    vx: actor.aimX * 17,
    vy: 8.5 + Math.sin(pitchAim) * 9,
    vz: actor.aimZ * 17,
    fuse: 1.15,
  });
}

function triggerSpecial(actor) {
  if (actor.special < 100) return;
  actor.special = 0;
  actor.ink = 100;
  if (actor.isHuman) {
    sound.special();
    camShake = 0.4;
    camFovOffset = 5.5;
  }

  // 360-degree Ink Strike ring!
  const count = 18;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 8, 8),
      new THREE.MeshBasicMaterial({ color: TEAM_COLORS[actor.team].hex })
    );
    mesh.position.set(actor.x, actor.y + 1.0, actor.z);
    scene.add(mesh);
    projectiles.push({
      mesh,
      owner: actor,
      team: actor.team,
      x: actor.x,
      y: actor.y + 1.0,
      z: actor.z,
      vx: Math.cos(ang) * 26,
      vy: 3.5,
      vz: Math.sin(ang) * 26,
      life: 0.65,
      damage: 32,
      paintRadius: 2.3,
    });
  }
}

const splashMatCache = new Map();
function getSplashMat(colorHex) {
  let mat = splashMatCache.get(colorHex);
  if (!mat) {
    mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.25,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    splashMatCache.set(colorHex, mat);
  }
  return mat;
}

function spawnSplash(x, y, z, colorHex, count = 6) {
  const maxParticles = settings.graphics === 'low' ? 24 : 48;
  if (splashParticles.length >= maxParticles) return;
  const n = Math.min(count, maxParticles - splashParticles.length);
  const mat = getSplashMat(colorHex);
  for (let i = 0; i < n; i++) {
    const mesh = new THREE.Mesh(paintBlobGeo, mat);
    const s = 0.14 + Math.random() * 0.12;
    mesh.scale.set(s, s * 1.15, s * 1.35);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    const a = Math.random() * Math.PI * 2;
    const sp = 2.2 + Math.random() * 5.2;
    splashParticles.push({
      mesh,
      vx: Math.cos(a) * sp,
      vy: 3.2 + Math.random() * 4.4,
      vz: Math.sin(a) * sp,
      life: 0.36,
    });
  }
}

function addKillToast(text, team, isPlayerEvent = false) {
  const div = document.createElement('div');
  div.className = 'kill-toast' + (isPlayerEvent ? '' : ' bot-fade');
  div.style.borderLeftColor = TEAM_COLORS[team].css;
  div.textContent = text;
  killFeedEl.prepend(div);
  while (killFeedEl.children.length > 3) {
    killFeedEl.lastElementChild.remove();
  }
  setTimeout(() => {
    if (div.parentNode) div.remove();
  }, isPlayerEvent ? 3200 : 1400);
}

function getRelativeDirection(fromX, fromZ, toX, toZ, yaw) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (Math.hypot(dx, dz) < 0.2) return { key: 'bottom', label: 'underfoot' };
  const fx = Math.cos(yaw);
  const fz = Math.sin(yaw);
  const rx = -Math.sin(yaw);
  const rz = Math.cos(yaw);
  const fwd = dx * fx + dz * fz;
  const right = dx * rx + dz * rz;
  if (Math.abs(fwd) >= Math.abs(right)) {
    return fwd >= 0 ? { key: 'top', label: 'from Front ⬆' } : { key: 'bottom', label: 'from Behind ⬇' };
  }
  return right >= 0 ? { key: 'right', label: 'from Right ➡' } : { key: 'left', label: 'from Left ⬅' };
}

function showDamageDirection(attacker) {
  if (!humanPlayer || !attacker || attacker.x === undefined) return;
  const dir = getRelativeDirection(humanPlayer.x, humanPlayer.z, attacker.x, attacker.z, camYaw);
  Object.values(dmgDirEls).forEach((el) => el.classList.add('hidden'));
  if (dmgDirEls[dir.key]) dmgDirEls[dir.key].classList.remove('hidden');
  dmgDirWrapEl.classList.remove('hidden');
  dmgDirTimer = 0.45;
}

function spawnDamagePopup(wx, wy, wz, text, isSplat = false) {
  if (floatingPopups.length > 18) return;
  const el = document.createElement('div');
  el.className = 'dmg-num' + (isSplat ? ' splat-pop' : '');
  el.textContent = text;
  dmgPopupsEl.appendChild(el);
  floatingPopups.push({
    el,
    x: wx + (Math.random() - 0.5) * 0.6,
    y: wy,
    z: wz + (Math.random() - 0.5) * 0.6,
    life: isSplat ? 0.95 : 0.6,
    maxLife: isSplat ? 0.95 : 0.6,
  });
}

function damageActor(victim, amount, attacker) {
  if (victim.respawnTimer > 0 || victim.spawnShieldTimer > 0) return;
  const scaledAmt = amount > 500 ? amount : amount * 0.62;
  victim.hp -= scaledAmt;
  victim.hitFlashTimer = 0.08;
  if (victim.isHuman) {
    camShake = Math.max(camShake, 0.16);
    vibrate(30);
    if (attacker && attacker.x !== undefined) showDamageDirection(attacker);
  }
  if (attacker && attacker.isHuman) {
    hitmarkerTimer = 0.18;
    hitmarkerEl.classList.remove('hidden');
    hitmarkerEl.style.animation = 'none';
    void hitmarkerEl.offsetWidth;
    hitmarkerEl.style.animation = '';
    sound.hit();
    vibrate(16);
    if (scaledAmt < 500) {
      spawnDamagePopup(victim.x, victim.y + 2.1, victim.z, `-${Math.round(scaledAmt)}`);
    }
  }
  if (victim.hp <= 0) {
    const wasCarrier = inkCore.state === 'carried' && inkCore.carrier === victim;
    victim.hp = 0;
    victim.respawnTimer = 3.0;
    victim.group.visible = false;
    if (wasCarrier) {
      inkCore.state = 'dropped';
      inkCore.carrier = null;
      inkCore.x = victim.x;
      inkCore.y = victim.y + 1.2;
      inkCore.z = victim.z;
      inkCore.vx = (Math.random() - 0.5) * 6.5;
      inkCore.vy = 7.5;
      inkCore.vz = (Math.random() - 0.5) * 6.5;
      inkCore.pickupGrace = 0.35;
      inkCore.returnTimer = 10.0;
      sound.coreDrop();
      showCoreBanner('💥 Core dropped!', 2.0);
    }
    if (attacker && attacker.isHuman) {
      spawnDamagePopup(victim.x, victim.y + 2.4, victim.z, wasCarrier ? 'CARRIER SPLAT! +3' : 'SPLAT!', true);
      vibrate([25, 20, 45]);
    }
    if (victim.isHuman) {
      streakCount = 0;
      sound.playerOut();
      vibrate([60, 30, 80]);
      const killerName = attacker && attacker.team
        ? (attacker.isBoss ? 'GREEN BOSS' : (attacker.x !== undefined ? `${TEAM_COLORS[attacker.team].name} Bot` : 'Enemy Ink'))
        : 'Enemy Ink';
      const dirInfo = attacker && attacker.x !== undefined
        ? getRelativeDirection(victim.x, victim.z, attacker.x, attacker.z, camYaw).label
        : 'underfoot';
      if (respawnKillerEl) respawnKillerEl.textContent = `Splatted by ${killerName} (${dirInfo})`;
    } else if (attacker && attacker.isHuman) {
      sound.splat();
    }
    arena.splatInk(victim.x, victim.z, 3.2, attacker.team);
    spawnSplash(victim.x, 1.0, victim.z, TEAM_COLORS[attacker.team].hex, 14);
    if (attacker && attacker.team) {
      const ptsNum = (victim.isBoss || wasCarrier) ? 3 : 1;
      teamScore[attacker.team] += ptsNum;
      if (attacker.splats !== undefined) attacker.splats += 1;
      if (attacker.special !== undefined) {
        const trailing = teamScore[attacker.team] < teamScore[attacker.team === 1 ? 2 : 1];
        const baseSp = currentWave >= 4 ? 45 : 25;
        attacker.special = Math.min(100, attacker.special + (trailing ? Math.round(baseSp * 1.45) : baseSp));
      }
      if (attacker.isHuman) {
        streakCount += 1;
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + 18);
      }
      const who = attacker.isHuman ? 'You' : `${TEAM_COLORS[attacker.team].name} Bot`;
      const whom = victim.isHuman ? 'You' : (victim.isBoss ? 'GREEN BOSS' : `${TEAM_COLORS[victim.team].name} Bot`);
      const wTag = attacker.weapon && WEAPONS[attacker.weapon] ? ` [${WEAPONS[attacker.weapon].name}]` : '';
      const pts = `+${ptsNum}`;
      const streakTag = attacker.isHuman && streakCount >= 2 ? ` 🔥${streakCount}x` : '';
      addKillToast(`💥 ${who}${wTag} ➔ ${whom} (${pts})${streakTag}`, attacker.team, Boolean(attacker.isHuman || victim.isHuman));
      updateHUD();
      if (teamScore[1] >= WIN_SCORE || teamScore[2] >= WIN_SCORE) {
        endMatch();
      }
    }
    if (victim.isHuman || (attacker && attacker.isHuman)) sound.splat();
  }
}

function updateBotAI(bot, dt) {
  bot.botStateTimer -= dt;
  bot.strafeTimer -= dt;
  if (bot.strafeTimer <= 0) {
    bot.strafeTimer = 1.0 + Math.random() * 1.3;
    bot.strafeDir = -bot.strafeDir;
  }
  const waveCfg = getWaveConfig();

  // 0. Core-driven AI Roles: Grabber, Escort, Hunter, Defender!
  const ownBaseX = bot.team === 1 ? -43.5 : 43.5;
  const isCarrier = inkCore.state === 'carried' && inkCore.carrier === bot;
  const teamCarries = inkCore.state === 'carried' && inkCore.carrier && inkCore.carrier.team === bot.team;
  const enemyCarries = inkCore.state === 'carried' && inkCore.carrier && inkCore.carrier.team !== bot.team;

  // Determine if this bot is nearest alive teammate to a free/dropped Core (Grabber)
  let isGrabber = false;
  if (inkCore.state === 'free' || inkCore.state === 'dropped') {
    let bestGrabDist = Infinity;
    let bestBot = null;
    for (const p of players) {
      if (p.team !== bot.team || p.isHuman || p.respawnTimer > 0 || p.pickupLockTimer > 0) continue;
      const d = Math.hypot(p.x - inkCore.x, p.z - inkCore.z);
      if (d < bestGrabDist) { bestGrabDist = d; bestBot = p; }
    }
    isGrabber = bestBot === bot;
  }

  // 1. Find best enemy (prioritize enemy Core carrier!)
  let targetEnemy = null;
  let bestDist = bot.team === 2 ? 36 : 28;
  if (enemyCarries && inkCore.carrier.respawnTimer <= 0 && bot.botIndex !== 0) {
    targetEnemy = inkCore.carrier;
    bestDist = Math.hypot(inkCore.carrier.x - bot.x, inkCore.carrier.z - bot.z);
  } else if (bot.team === 2 && humanPlayer && humanPlayer.respawnTimer <= 0) {
    const distToHuman = Math.hypot(humanPlayer.x - bot.x, humanPlayer.z - bot.z);
    if (distToHuman < 36) {
      targetEnemy = humanPlayer;
      bestDist = distToHuman;
    }
  }

  for (const other of players) {
    if (other.team !== bot.team && other.respawnTimer <= 0) {
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (bot.team === 2 && targetEnemy === humanPlayer) {
        if (!other.isHuman && d < 8 && d < bestDist * 0.5) {
          targetEnemy = other;
          bestDist = d;
        }
      } else if (d < bestDist) {
        bestDist = d;
        targetEnemy = other;
      }
    }
  }

  const standingInk = arena.getInkAt(bot.x, bot.z);
  const lowHp = bot.hp < bot.maxHp * 0.44;
  bot.swimming = !isCarrier && (lowHp || bot.ink < 22) && standingInk === bot.team;

  // 2. Role-based Navigation (Carrier -> Base, Grabber -> Core, Escort -> ahead of Carrier, Defender -> Base, Boss -> Center)
  if (isCarrier) {
    bot.botTargetX = ownBaseX;
    bot.botTargetZ = 0;
  } else if (isGrabber) {
    bot.botTargetX = inkCore.x;
    bot.botTargetZ = inkCore.z;
  } else if (teamCarries && inkCore.carrier && bot.botIndex % 2 === 1) {
    // Escort: stay close ahead of carrier and paint their path toward base
    const dirToBase = ownBaseX > inkCore.carrier.x ? 1 : -1;
    bot.botTargetX = inkCore.carrier.x + dirToBase * 4.5;
    bot.botTargetZ = inkCore.carrier.z + (bot.botIndex === 1 ? -2.2 : 2.2);
  } else if (enemyCarries && bot.botIndex === 0) {
    // Defender: guard own base pad against incoming enemy carrier
    bot.botTargetX = ownBaseX + (bot.team === 1 ? 6.5 : -6.5);
    bot.botTargetZ = 0;
  } else if (bot.isBoss && !enemyCarries) {
    // Wave 4 Boss guards the center around the Golden Core
    bot.botTargetX = (Math.random() - 0.5) * 8;
    bot.botTargetZ = (Math.random() - 0.5) * 8;
  } else if (lowHp && targetEnemy) {
    let bestCoverX = bot.spawnX;
    let bestCoverZ = bot.spawnZ;
    let bestCoverScore = Infinity;
    for (const ob of arena.obstacles) {
      const dToBot = Math.hypot(ob.x - bot.x, ob.z - bot.z);
      if (dToBot > 24) continue;
      // Spot on opposite side of obstacle away from attacker
      const awayX = ob.x - targetEnemy.x;
      const awayZ = ob.z - targetEnemy.z;
      const awayLen = Math.hypot(awayX, awayZ) || 1;
      const spotX = ob.x + (awayX / awayLen) * (Math.max(ob.w, ob.d) * 0.65 + 1.4);
      const spotZ = ob.z + (awayZ / awayLen) * (Math.max(ob.w, ob.d) * 0.65 + 1.4);
      if (dToBot < bestCoverScore) {
        bestCoverScore = dToBot;
        bestCoverX = spotX;
        bestCoverZ = spotZ;
      }
    }
    bot.botTargetX = bestCoverX;
    bot.botTargetZ = bestCoverZ;
  } else if (bot.botStateTimer <= 0) {
    bot.botStateTimer = 0.9 + Math.random() * 1.1;
    if (targetEnemy) {
      // Tactical Flanking Arc instead of running straight!
      const toBotX = bot.x - targetEnemy.x;
      const toBotZ = bot.z - targetEnemy.z;
      const baseAng = Math.atan2(toBotZ, toBotX);
      const flankAng = baseAng + bot.flankSign * (0.45 + Math.random() * 0.55);
      const idealDist = bot.weapon === 'jet' ? 16 : 10;
      bot.botTargetX = targetEnemy.x + Math.cos(flankAng) * idealDist;
      bot.botTargetZ = targetEnemy.z + Math.sin(flankAng) * idealDist;
    } else {
      bot.botTargetX = (Math.random() - 0.5) * 68 + (bot.team === 1 ? 6 : -6);
      bot.botTargetZ = (Math.random() - 0.5) * 46;
    }
  }

  let moveDx = bot.botTargetX - bot.x;
  let moveDz = bot.botTargetZ - bot.z;
  const moveLen = Math.hypot(moveDx, moveDz) || 1;
  moveDx /= moveLen;
  moveDz /= moveLen;

  // 3. Gentle circle-strafe in combat
  if (!lowHp && targetEnemy && bestDist < 18) {
    const ex = targetEnemy.x - bot.x;
    const ez = targetEnemy.z - bot.z;
    const el = Math.hypot(ex, ez) || 1;
    const strafeX = (-ez / el) * bot.strafeDir;
    const strafeZ = (ex / el) * bot.strafeDir;
    moveDx = moveDx * 0.6 + strafeX * 0.42;
    moveDz = moveDz * 0.6 + strafeZ * 0.42;
  }

  // 4. Fair bullet dodging (scaled by wave difficulty so player shots land reliably)
  let dodgeX = 0;
  let dodgeZ = 0;
  if (Math.random() < waveCfg.dodgeChance) {
    for (const pr of projectiles) {
      if (pr.team === bot.team) continue;
      const rx = bot.x - pr.x;
      const rz = bot.z - pr.z;
      const dist = Math.hypot(rx, rz);
      if (dist > 5.5) continue;
      const dot = rx * pr.vx + rz * pr.vz;
      if (dot > 0) {
        const vLen = Math.hypot(pr.vx, pr.vz) || 1;
        const perpX = -pr.vz / vLen;
        const perpZ = pr.vx / vLen;
        const side = (rx * perpX + rz * perpZ) >= 0 ? 1 : -1;
        dodgeX += perpX * side * 0.75;
        dodgeZ += perpZ * side * 0.75;
        break;
      }
    }
  }
  moveDx += dodgeX;
  moveDz += dodgeZ;
  const finalLen = Math.hypot(moveDx, moveDz) || 1;
  moveDx /= finalLen;
  moveDz /= finalLen;

  // 5. Shoot only when clear Line-of-Sight exists (never blindly into walls!)
  const hasLOS = targetEnemy && arena.hasLineOfSight(
    bot.x, bot.y + 1.0, bot.z,
    targetEnemy.x, targetEnemy.y + 1.0, targetEnemy.z
  );

  if (targetEnemy && hasLOS && !bot.swimming) {
    const ex = targetEnemy.x - bot.x;
    const ez = targetEnemy.z - bot.z;
    const el = Math.hypot(ex, ez) || 1;
    bot.aimX = ex / el;
    bot.aimZ = ez / el;
    if (bestDist < 26 && bot.fireCooldown <= 0) fireWeapon(bot);
    if (bestDist < 14 && bot.bombCooldown <= 0 && Math.random() < waveCfg.bombProb) throwBomb(bot);
  } else if (!bot.swimming) {
    bot.aimX = moveDx;
    bot.aimZ = moveDz;
    if (bot.fireCooldown <= 0 && Math.random() < 0.45) fireWeapon(bot);
  }

  if (bot.special >= 100 && targetEnemy && hasLOS) triggerSpecial(bot);

  return { mx: moveDx, mz: moveDz };
}

function updateInkCore(dt) {
  if (inkCore.pickupGrace > 0) inkCore.pickupGrace -= dt;

  if (inkCore.state === 'waiting') {
    inkCore.timer -= dt;
    coreGroup.visible = false;
    carrierBeacon.visible = false;
    if (inkCore.timer <= 0) {
      inkCore.state = 'free';
      inkCore.x = 0;
      inkCore.y = 1.05;
      inkCore.z = 0;
      inkCore.vx = 0;
      inkCore.vy = 0;
      inkCore.vz = 0;
      inkCore.returnTimer = 10.0;
      inkCore.isGolden = currentWave >= 4;
      coreOrbMat.color.setHex(inkCore.isGolden ? 0xfef08a : 0xe0f2fe);
      coreOrbMat.emissive.setHex(inkCore.isGolden ? 0xfacc15 : 0x38bdf8);
      coreRingMat.color.setHex(inkCore.isGolden ? 0xfacc15 : 0x38bdf8);
      coreGroup.visible = true;
      sound.corePickup();
      showCoreBanner(inkCore.isGolden ? '🌟 GOLDEN CORE SPAWNED! (+15 PTS)' : '🔮 INK CORE SPAWNED IN CENTER!', 2.0);
    }
    return;
  }

  if (inkCore.state === 'dropped') {
    const prevX = inkCore.x;
    const prevY = inkCore.y;
    const prevZ = inkCore.z;
    inkCore.vy -= 22 * dt;
    inkCore.x += inkCore.vx * dt;
    inkCore.y += inkCore.vy * dt;
    inkCore.z += inkCore.vz * dt;

    const obHit = arena.segmentHitsObstacle(prevX, prevY, prevZ, inkCore.x, inkCore.y, inkCore.z);
    if (obHit) {
      inkCore.x = prevX;
      inkCore.z = prevZ;
      inkCore.vx *= -0.5;
      inkCore.vz *= -0.5;
    }
    if (Math.abs(inkCore.x) >= ARENA_HALF_X - 0.6) {
      inkCore.x = Math.sign(inkCore.x) * (ARENA_HALF_X - 0.6);
      inkCore.vx *= -0.5;
    }
    if (Math.abs(inkCore.z) >= ARENA_HALF_Z - 0.6) {
      inkCore.z = Math.sign(inkCore.z) * (ARENA_HALF_Z - 0.6);
      inkCore.vz *= -0.5;
    }
    const floorC = arena.getFloorHeightAt(inkCore.x, inkCore.z) + 0.65;
    if (inkCore.y <= floorC) {
      inkCore.y = floorC;
      if (Math.abs(inkCore.vy) > 2.2) {
        inkCore.vy *= -0.45;
        inkCore.vx *= 0.65;
        inkCore.vz *= 0.65;
      } else {
        inkCore.vy = 0;
        inkCore.vx = 0;
        inkCore.vz = 0;
        inkCore.state = 'free';
      }
    }
  }

  if (inkCore.state === 'free' || inkCore.state === 'dropped') {
    carrierBeacon.visible = false;
    coreGroup.visible = true;
    coreGroup.position.set(inkCore.x, inkCore.y + Math.sin(envTime * 4) * 0.16, inkCore.z);
    coreGroup.rotation.y += dt * 2.4;
    coreRing.rotation.z += dt * 1.8;

    // 10s dropped/off-center timeout returns Core to center
    if (Math.hypot(inkCore.x, inkCore.z) > 1.5) {
      inkCore.returnTimer -= dt;
      if (inkCore.returnTimer <= 0) {
        inkCore.state = 'free';
        inkCore.x = 0;
        inkCore.y = 1.05;
        inkCore.z = 0;
        inkCore.vx = 0;
        inkCore.vy = 0;
        inkCore.vz = 0;
        inkCore.returnTimer = 10.0;
        showCoreBanner('🔄 Core returned to center!', 2.0);
      }
    }

    // Automatic pickup when any alive player touches it
    if (inkCore.pickupGrace <= 0) {
      for (const p of players) {
        if (p.respawnTimer > 0 || p.pickupLockTimer > 0) continue;
        if (Math.hypot(p.x - inkCore.x, p.z - inkCore.z) < 1.85 && Math.abs(p.y - inkCore.y) < 2.2) {
          inkCore.state = 'carried';
          inkCore.carrier = p;
          p.swimming = false;
          sound.corePickup();
          if (p.isHuman) vibrate(35);
          showCoreBanner(p.team === 1 ? '🩷 Pink took the Core!' : '💚 Green took the Core!', 2.0);
          break;
        }
      }
    }
  } else if (inkCore.state === 'carried' && inkCore.carrier) {
    const c = inkCore.carrier;
    if (c.respawnTimer > 0) {
      inkCore.state = 'dropped';
      inkCore.carrier = null;
      inkCore.returnTimer = 10.0;
      return;
    }
    inkCore.x = c.x;
    inkCore.y = c.y + 1.45;
    inkCore.z = c.z;
    coreGroup.visible = true;
    coreGroup.position.set(c.x - c.aimX * 0.45, c.y + 1.35, c.z - c.aimZ * 0.45);
    coreGroup.rotation.y += dt * 3.2;

    // Glowing overhead carrier marker visible to both teams
    const colHex = TEAM_COLORS[c.team].hex;
    carrierBeaconMat.color.setHex(colHex);
    carrierBeaconMat.emissive.setHex(colHex);
    carrierBeacon.visible = true;
    carrierBeacon.position.set(c.x, c.y + 3.15 + Math.sin(envTime * 5) * 0.18, c.z);
    carrierBeacon.rotation.y += dt * 3.0;

    // Check Capture at carrier's own Base Pad
    const baseX = c.team === 1 ? -43.5 : 43.5;
    if (Math.hypot(c.x - baseX, c.z) < 3.85) {
      const basePts = inkCore.isGolden ? 15 : 10;
      const pts = matchTimer <= 10 ? basePts * 2 : basePts;
      teamScore[c.team] += pts;
      teamCaptures[c.team] += 1;
      inkCore.state = 'waiting';
      inkCore.carrier = null;
      inkCore.timer = 5.0;
      coreGroup.visible = false;
      carrierBeacon.visible = false;
      sound.coreCapture();
      camShake = Math.max(camShake, 0.28);
      vibrate([45, 25, 80]);
      const dblTag = matchTimer <= 10 ? ' (2× LAST-SEC!)' : '';
      showCoreBanner(
        c.team === 1 ? `🏆 Pink captured the Core! (+${pts})${dblTag}` : `💚 Green captured the Core! (+${pts})${dblTag}`,
        2.4
      );
      addKillToast(`🔮 ${TEAM_COLORS[c.team].name} captured the Core! (+${pts})`, c.team, true);
      updateHUD();
      if (teamScore[1] >= WIN_SCORE || teamScore[2] >= WIN_SCORE) {
        endMatch();
      }
    }
  }
}

function update(dt) {
  envTime += dt;
  arena.updateEnvironment(envTime, dt);
  if (mode !== 'playing') return;

  if (countdownTimer > 0) {
    countdownTimer -= dt;
    const step = countdownTimer > 0.55 ? Math.ceil(countdownTimer - 0.55) : 0;
    if (step !== lastCountdownInt) {
      lastCountdownInt = step;
      if (step >= 1) {
        countdownNumEl.textContent = `${step}`;
        sound.countdown(false);
      } else {
        countdownNumEl.textContent = 'SPLASH!';
        sound.countdown(true);
        vibrate(40);
      }
    }
    if (countdownTimer <= 0) {
      countdownOverlayEl.classList.add('hidden');
    }
    arena.setCameraPos(camera.position.x, camera.position.y, camera.position.z);
    updateFastHUD();
    return;
  }

  if (dmgDirTimer > 0) {
    dmgDirTimer -= dt;
    if (dmgDirTimer <= 0) dmgDirWrapEl.classList.add('hidden');
  }
  if (hitmarkerTimer > 0) {
    hitmarkerTimer -= dt;
    if (hitmarkerTimer <= 0) hitmarkerEl.classList.add('hidden');
  }
  if (waveBannerTimer > 0) {
    waveBannerTimer -= dt;
    if (waveBannerTimer <= 0) waveBanner.classList.add('hidden');
  }

  matchTimer = Math.max(0, matchTimer - dt);
  if (matchTimer <= 0) {
    endMatch();
    return;
  }

  // Per-minute difficulty escalation (4 min -> 4 escalating waves!)
  const elapsed = MATCH_DURATION - matchTimer;
  const targetWave = Math.min(4, Math.floor(elapsed / 60) + 1);
  if (targetWave > currentWave) {
    triggerWaveEscalation(targetWave);
  }

  // Update all players & bots
  for (const p of players) {
    if (p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      if (p.isHuman) {
        respawnBanner.classList.remove('hidden');
        respawnSecs.textContent = Math.ceil(Math.max(0, p.respawnTimer));
      }
      if (p.respawnTimer <= 0) {
        p.x = p.spawnX;
        p.z = p.spawnZ;
        p.y = 0.85;
        p.vy = 0;
        p.hp = p.maxHp;
        p.ink = 100;
        p.spawnShieldTimer = 1.6;
        p.group.visible = true;
        if (p.isHuman) {
          respawnBanner.classList.add('hidden');
          sound.respawn();
        }
      }
      continue;
    }

    if (p.hitFlashTimer > 0) {
      p.hitFlashTimer -= dt;
      for (const m of p.flashMats) {
        m.emissive.setHex(p.hitFlashTimer > 0 ? 0xffffff : 0x000000);
        m.emissiveIntensity = p.hitFlashTimer > 0 ? 0.65 : 0;
      }
    }

    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (p.bombCooldown > 0) p.bombCooldown -= dt;
    if (p.spawnShieldTimer > 0) p.spawnShieldTimer -= dt;
    if (p.pickupLockTimer > 0) p.pickupLockTimer -= dt;

    let mx = 0;
    let mz = 0;

    if (p.isHuman) {
      // Camera-relative movement (Left Stick / WASD)
      const kx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      const kz = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
      const strafe = Math.abs(input.moveX) > 0.05 ? input.moveX : kx;
      const forwardIn = -(Math.abs(input.moveZ) > 0.05 ? input.moveZ : kz);

      // Arrow Left/Right can also turn camera on desktop
      if (keys.has('ArrowLeft')) camYaw -= 2.2 * dt;
      if (keys.has('ArrowRight')) camYaw += 2.2 * dt;
      if (keys.has('ArrowUp')) camPitch = Math.min(0.42, camPitch + 1.4 * dt);
      if (keys.has('ArrowDown')) camPitch = Math.max(-0.68, camPitch - 1.4 * dt);

      const fx = Math.cos(camYaw);
      const fz = Math.sin(camYaw);
      const rx = -Math.sin(camYaw);
      const rz = Math.cos(camYaw);

      mx = fx * forwardIn + rx * strafe;
      mz = fz * forwardIn + rz * strafe;
      const len = Math.hypot(mx, mz);
      if (len > 1) { mx /= len; mz /= len; }

      p.aimX = fx;
      p.aimZ = fz;
      p.swimming = input.swimming || keys.has('ShiftLeft') || keys.has('ShiftRight');

      if ((input.jumpPressed || keys.has('Space')) && p.grounded) {
        p.vy = 9.5;
        p.grounded = false;
        sound.jump();
      }
      input.jumpPressed = false;

      if (input.bombPressed) {
        throwBomb(p);
        input.bombPressed = false;
      }
      if (input.specialPressed) {
        triggerSpecial(p);
        input.specialPressed = false;
      }
      if (input.firing && !p.swimming && p.fireCooldown <= 0) {
        fireWeapon(p);
      }
    } else {
      const botMove = updateBotAI(p, dt);
      mx = botMove.mx;
      mz = botMove.mz;
    }

    // Ink surface effects & Carrier Speed Rules (80% neutral, 100% own ink, 40% enemy ink; Swim disabled!)
    const inkUnder = arena.getInkAt(p.x, p.z);
    const waveCfg = getWaveConfig();
    const isCarryingCore = inkCore.state === 'carried' && inkCore.carrier === p;
    if (isCarryingCore) p.swimming = false;

    let speed = p.isHuman ? 9.2 : (p.team === 2 ? waveCfg.botSpeed : 7.4);
    let takingInkDamage = false;
    if (isCarryingCore) {
      if (inkUnder === p.team) speed *= 1.0;
      else if (inkUnder === 0) speed *= 0.8;
      else {
        speed *= 0.4;
        takingInkDamage = true;
        p.hp -= 10 * dt;
      }
      p.ink = Math.min(100, p.ink + 8 * dt);
    } else if (p.swimming && inkUnder === p.team) {
      speed = p.isHuman ? 15.5 : 11.2;
      p.ink = Math.min(100, p.ink + 48 * dt);
      p.hp = Math.min(p.maxHp, p.hp + 18 * dt);
      if (Math.hypot(mx, mz) > 0.2 && Math.random() < 0.35) {
        spawnSplash(p.x, 0.22, p.z, TEAM_COLORS[p.team].hex, 1);
        if (p.isHuman && Math.random() < 0.25) sound.swim();
      }
    } else {
      p.ink = Math.min(100, p.ink + 10 * dt);
      if (inkUnder !== 0 && inkUnder !== p.team) {
        speed = 5.0;
        takingInkDamage = true;
        p.hp -= 10 * dt;
      }
    }
    if (takingInkDamage) {
      if (p.isHuman) {
        hurtSoundCooldown -= dt;
        if (hurtSoundCooldown <= 0) {
          hurtSoundCooldown = 0.4;
          sound.hurt();
        }
        if (Math.random() < 0.35) {
          spawnSplash(p.x, 0.25, p.z, TEAM_COLORS[inkUnder].hex, 1);
        }
      }
      if (p.hp <= 0) damageActor(p, 999, { team: inkUnder, splats: 0, special: 0, isHuman: false });
    }
    if (p.isHuman) {
      damageFlashEl.classList.toggle('hidden', !takingInkDamage);
      lowHpSplatsEl.classList.toggle('hidden', p.hp >= p.maxHp * 0.42);
    }

    const prevBotX = p.x;
    const prevBotZ = p.z;
    p.x += mx * speed * dt;
    p.z += mz * speed * dt;

    // Gravity, Ramps, Elevated Decks & Jump Pads!
    p.vy -= 26 * dt;
    p.y += p.vy * dt;
    const floorH = arena.getFloorHeightAt(p.x, p.z);
    if (p.y <= floorH) {
      p.y = floorH;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    const padPower = arena.checkJumpPad(p.x, p.z, p.y);
    if (padPower > 0 && p.vy <= 2) {
      p.vy = padPower;
      p.grounded = false;
      if (p.isHuman) sound.jumpPad();
      spawnSplash(p.x, p.y + 0.4, p.z, 0x38bdf8, 8);
    }

    arena.resolveEntityCollision(p, 0.75);

    // If a bot is blocked by a container/wall, steer around it and hop
    if (!p.isHuman && Math.hypot(mx, mz) > 0.2) {
      const moved = Math.hypot(p.x - prevBotX, p.z - prevBotZ);
      if (moved < speed * dt * 0.28) {
        p.flankSign = -p.flankSign;
        p.strafeDir = -p.strafeDir;
        p.botStateTimer = 0;
        if (p.grounded && Math.random() < 0.35) {
          p.vy = 9.0;
          p.grounded = false;
        }
      }
    }

    // Paint subtle trail ONLY on neutral ink
    if (inkUnder === 0 && Math.hypot(mx, mz) > 0.2 && p.grounded && Math.random() < 0.14) {
      arena.splatInk(p.x, p.z, 0.75, p.team);
    }

    // Update 3D Mesh, Run Cycle Animation, Gun Recoil & Live Ink Tank
    p.group.position.set(p.x, p.y, p.z);
    p.group.rotation.y = Math.atan2(p.aimX, p.aimZ);
    const isSwimVis = p.swimming && inkUnder === p.team;
    if (p.isHuman && isSwimVis !== prevHumanSwim) {
      prevHumanSwim = isSwimVis;
      sound.transform(isSwimVis);
    }
    p.standing.visible = !isSwimVis;
    p.swimBlob.visible = isSwimVis;

    const moveMag = Math.hypot(mx, mz);
    if (moveMag > 0.1 && p.grounded) {
      p.walkPhase += dt * (speed * 1.45);
      const swing = Math.sin(p.walkPhase);
      p.leftFoot.position.z = 0.04 + swing * 0.24;
      p.rightFoot.position.z = 0.04 - swing * 0.24;
      p.bodyPivot.position.y = Math.abs(Math.cos(p.walkPhase)) * 0.09;
      p.bodyPivot.rotation.x = 0.1;
    } else {
      p.leftFoot.position.z *= 0.85;
      p.rightFoot.position.z *= 0.85;
      p.bodyPivot.position.y *= 0.85;
      p.bodyPivot.rotation.x *= 0.85;
    }

    if (p.gunRecoil > 0) p.gunRecoil = Math.max(0, p.gunRecoil - dt * 1.6);
    p.gunPivot.position.z = 0.2 - p.gunRecoil;
    p.inkLiquid.scale.y = Math.max(0.02, p.ink / 100);

    if (!p.isHuman && p.hpGroup) {
      const hpRatio = Math.max(0.01, p.hp / p.maxHp);
      p.hpFill.scale.x = hpRatio;
      p.hpFill.position.x = -(1 - hpRatio) * 0.51;
      p.hpGroup.lookAt(camera.position);
    }
  }

  // Update Ink Core State Machine & Carrier Marker
  updateInkCore(dt);

  // Update Liquid Paint Projectiles with Swept Wall/Obstacle Blocking FIRST!
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    const prevX = pr.x;
    const prevY = pr.y;
    const prevZ = pr.z;
    pr.life -= dt;
    pr.vy -= 26 * dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.z += pr.vz * dt;
    pr.mesh.position.set(pr.x, pr.y, pr.z);
    pr.mesh.lookAt(pr.x + pr.vx, pr.y + pr.vy, pr.z + pr.vz);

    let hit = false;
    // 1. Check swept collision against walls/shipping containers/decks FIRST
    const wallHit = arena.segmentHitsObstacle(prevX, prevY, prevZ, pr.x, pr.y, pr.z);

    // 2. Check enemy hit ONLY if not blocked by a wall closer than the enemy!
    for (const p of players) {
      if (p.team !== pr.team && p.respawnTimer <= 0) {
        if (Math.hypot(p.x - pr.x, p.z - pr.z) < 1.1 && pr.y >= p.y - 0.1 && pr.y <= p.y + 2.2) {
          // Verify enemy isn't behind the wall hit
          const distToEnemy = Math.hypot(p.x - prevX, p.z - prevZ);
          const distToWall = wallHit ? Math.hypot(wallHit.x - prevX, wallHit.z - prevZ) : Infinity;
          if (distToEnemy <= distToWall + 0.15 && arena.hasLineOfSight(prevX, prevY, prevZ, p.x, p.y + 1.0, p.z)) {
            damageActor(p, pr.damage, pr.owner);
            pr.owner.special = Math.min(100, pr.owner.special + 10);
            arena.splatInk(p.x, p.z, pr.paintRadius * 0.9, pr.team);
            spawnSplash(pr.x, pr.y, pr.z, TEAM_COLORS[pr.team].hex, 7);
            hit = true;
            break;
          }
        }
      }
    }

    // 3. Apply wall/container hit if projectile struck an obstacle
    if (!hit && wallHit) {
      arena.splatInk(wallHit.x, wallHit.z, pr.paintRadius * 0.9, pr.team);
      if (wallHit.ob) {
        arena.splatObstacleAt(wallHit.ob, wallHit.x, wallHit.y, wallHit.z, pr.team);
      }
      spawnSplash(wallHit.x, wallHit.y, wallHit.z, TEAM_COLORS[pr.team].hex, 5);
      hit = true;
    }

    // 4. Hit floor, arena boundary wall, or expire
    const floorAtPr = arena.getFloorHeightAt(pr.x, pr.z);
    if (
      !hit &&
      (pr.y <= floorAtPr + 0.1 || pr.life <= 0 || Math.abs(pr.x) >= ARENA_HALF_X || Math.abs(pr.z) >= ARENA_HALF_Z)
    ) {
      const clampX = Math.max(-ARENA_HALF_X + 0.4, Math.min(ARENA_HALF_X - 0.4, pr.x));
      const clampZ = Math.max(-ARENA_HALF_Z + 0.4, Math.min(ARENA_HALF_Z - 0.4, pr.z));
      arena.splatInk(clampX, clampZ, pr.paintRadius, pr.team);
      pr.owner.special = Math.min(100, pr.owner.special + 2.5);
      if (pr.owner.isHuman) sound.splash();
      hit = true;
    }

    if (hit) {
      scene.remove(pr.mesh);
      projectiles.splice(i, 1);
    }
  }

  // Update Ink Bombs (with swept obstacle & arena boundary bounce)
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i];
    const prevBx = b.x;
    const prevBy = b.y;
    const prevBz = b.z;
    b.fuse -= dt;
    b.vy -= 22 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;

    const bombWall = arena.segmentHitsObstacle(prevBx, prevBy, prevBz, b.x, b.y, b.z);
    if (bombWall) {
      b.x = prevBx;
      b.z = prevBz;
      b.vx *= -0.45;
      b.vz *= -0.45;
    }
    if (Math.abs(b.x) >= ARENA_HALF_X - 0.5) {
      b.x = Math.sign(b.x) * (ARENA_HALF_X - 0.5);
      b.vx *= -0.5;
    }
    if (Math.abs(b.z) >= ARENA_HALF_Z - 0.5) {
      b.z = Math.sign(b.z) * (ARENA_HALF_Z - 0.5);
      b.vz *= -0.5;
    }

    const floorB = arena.getFloorHeightAt(b.x, b.z) + 0.35;
    if (b.y < floorB) {
      b.y = floorB;
      b.vy *= -0.4;
      b.vx *= 0.6;
      b.vz *= 0.6;
    }
    b.mesh.position.set(b.x, b.y, b.z);

    if (b.fuse <= 0) {
      arena.splatInk(b.x, b.z, 4.4, b.team);
      spawnSplash(b.x, 0.6, b.z, TEAM_COLORS[b.team].hex, 16);
      sound.bomb();
      for (const p of players) {
        if (p.team !== b.team && p.respawnTimer <= 0) {
          const d = Math.hypot(p.x - b.x, p.z - b.z);
          if (d < 4.6) damageActor(p, (b.owner && b.owner.isHuman ? 48 : 34) * (1 - d / 5.0), b.owner);
        }
      }
      scene.remove(b.mesh);
      bombs.splice(i, 1);
    }
  }

  // Update Splash Particles
  for (let i = splashParticles.length - 1; i >= 0; i--) {
    const sp = splashParticles[i];
    sp.life -= dt;
    sp.vy -= 18 * dt;
    sp.mesh.position.x += sp.vx * dt;
    sp.mesh.position.y += sp.vy * dt;
    sp.mesh.position.z += sp.vz * dt;
    if (sp.life <= 0) {
      scene.remove(sp.mesh);
      splashParticles.splice(i, 1);
    }
  }

  // 3rd-Person Over-the-Shoulder Camera with Swim-Form Zoom-Out, Smooth Kickback & Zero-Jitter Aim
  const isHumanSwimming = humanPlayer.swimming && arena.getInkAt(humanPlayer.x, humanPlayer.z) === humanPlayer.team;
  swimCamBlend += ((isHumanSwimming ? 1 : 0) - swimCamBlend) * Math.min(1, dt * 6.5);

  camRecoilPitch = Math.max(0, camRecoilPitch - dt * 0.12);
  camKickBack = Math.max(0, camKickBack - dt * 1.45);
  camShake = Math.max(0, camShake - dt * 1.9);
  camFovOffset = Math.max(0, camFovOffset - dt * 18);

  const effectiveFov = BASE_FOV + swimCamBlend * 11 + camFovOffset;
  if (Math.abs(camera.fov - effectiveFov) > 0.05) {
    camera.fov = effectiveFov;
    camera.updateProjectionMatrix();
  }

  const effPitch = Math.max(-0.68, Math.min(0.42, camPitch));
  const fx = Math.cos(camYaw);
  const fz = Math.sin(camYaw);
  const rx = -Math.sin(camYaw);
  const rz = Math.cos(camYaw);

  const camDist = 7.4 + swimCamBlend * 2.6;
  const shoulderOffset = 1.05 * (1 - swimCamBlend * 0.4);
  const camHeight = 3.55 + swimCamBlend * 1.0 - Math.sin(effPitch) * 2.4;

  let targetCamX = Math.max(-ARENA_HALF_X - 3.5, Math.min(ARENA_HALF_X + 3.5, humanPlayer.x - fx * camDist + rx * shoulderOffset));
  let targetCamZ = Math.max(-ARENA_HALF_Z - 3.5, Math.min(ARENA_HALF_Z + 3.5, humanPlayer.z - fz * camDist + rz * shoulderOffset));
  let targetCamY = Math.max(1.2, humanPlayer.y + camHeight);

  // Spring-arm camera collision: pull camera in front of containers/walls so it never clips inside objects!
  const camOriginY = humanPlayer.y + 1.5;
  const camWallHit = arena.segmentHitsObstacle(humanPlayer.x, camOriginY, humanPlayer.z, targetCamX, targetCamY, targetCamZ);
  if (camWallHit && camWallHit.t < 0.98) {
    const safeT = Math.max(0.28, camWallHit.t * 0.86);
    targetCamX = humanPlayer.x + (targetCamX - humanPlayer.x) * safeT;
    targetCamY = camOriginY + (targetCamY - camOriginY) * safeT;
    targetCamZ = humanPlayer.z + (targetCamZ - humanPlayer.z) * safeT;
  }

  // Move camera cleanly FIRST (without recoil/kick/shake) so raycast aiming never jitters or drifts!
  camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 24);
  camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 24);
  camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 24);
  arena.setCameraPos(camera.position.x, camera.position.y, camera.position.z);

  const lookX = humanPlayer.x + fx * 12 + rx * 0.4;
  const lookY = humanPlayer.y + 1.55 + Math.sin(effPitch) * 11.0;
  const lookZ = humanPlayer.z + fz * 12 + rz * 0.4;
  camera.lookAt(lookX, lookY, lookZ);
  camera.updateMatrixWorld();

  // Update 3D Aim Reticle & Target Lock from center crosshair (synced 1:1 with camera!)
  lockedEnemy = null;
  if (humanPlayer.respawnTimer <= 0 && !humanPlayer.swimming) {
    aimRaycaster.setFromCamera(crosshairNDC, camera);
    const w = WEAPONS[humanPlayer.weapon];
    const maxRange = w.speed * w.rangeTime;

    // 1. Check if crosshair ray passes near an alive enemy WITH clear Line-of-Sight
    let bestT = maxRange;
    const ray = aimRaycaster.ray;
    for (const p of players) {
      if (p.team === humanPlayer.team || p.respawnTimer > 0) continue;
      const center = new THREE.Vector3(p.x, p.y + 1.0, p.z);
      const distToCam = center.distanceTo(camera.position);
      const distToPlayer = Math.hypot(p.x - humanPlayer.x, p.z - humanPlayer.z);
      if (distToPlayer > maxRange + 2) continue;
      const rayDist = ray.distanceToPoint(center);
      if (
        rayDist < 1.35 &&
        distToCam < bestT + 8 &&
        arena.hasLineOfSight(humanPlayer.x, humanPlayer.y + 1.0, humanPlayer.z, p.x, p.y + 1.0, p.z)
      ) {
        bestT = distToCam;
        lockedEnemy = p;
      }
    }

    if (lockedEnemy) {
      aimTargetPt.set(lockedEnemy.x, lockedEnemy.y + 1.0, lockedEnemy.z);
      crosshairEl.classList.add('locked');
      aimReticle.material.color.setHex(0xef4444);
      aimReticle.position.set(lockedEnemy.x, lockedEnemy.y + 0.1, lockedEnemy.z);
      aimReticle.visible = true;
    } else {
      crosshairEl.classList.remove('locked');
      aimReticle.material.color.setHex(0xfef08a);
      const obHits = aimRaycaster.intersectObjects(obstacleMeshes, false);
      const hasObHit = obHits.length > 0 && obHits[0].distance <= maxRange + 8;
      if (hasObHit) {
        aimTargetPt.copy(obHits[0].point);
      } else {
        const hitGround = aimRaycaster.ray.intersectPlane(aimGroundPlane, aimTargetPt);
        const groundDist = hitGround ? Math.hypot(aimTargetPt.x - humanPlayer.x, aimTargetPt.z - humanPlayer.z) : Infinity;
        if (!hitGround || groundDist > maxRange) {
          // Aiming above horizon or past maxRange -> project forward along crosshair ray!
          const origin = new THREE.Vector3(humanPlayer.x, humanPlayer.y + 1.0, humanPlayer.z);
          aimTargetPt.copy(ray.origin).addScaledVector(ray.direction, maxRange + 6);
          const dx = aimTargetPt.x - origin.x;
          const dy = aimTargetPt.y - origin.y;
          const dz = aimTargetPt.z - origin.z;
          const dLen = Math.hypot(dx, dy, dz) || 1;
          aimTargetPt.set(
            origin.x + (dx / dLen) * maxRange,
            Math.max(0.15, origin.y + (dy / dLen) * maxRange),
            origin.z + (dz / dLen) * maxRange
          );
        }
      }
      aimTargetPt.x = Math.max(-ARENA_HALF_X + 0.5, Math.min(ARENA_HALF_X - 0.5, aimTargetPt.x));
      aimTargetPt.z = Math.max(-ARENA_HALF_Z + 0.5, Math.min(ARENA_HALF_Z - 0.5, aimTargetPt.z));
      aimReticle.position.set(aimTargetPt.x, Math.max(0.08, aimTargetPt.y), aimTargetPt.z);
      aimReticle.visible = true;
    }

    const posAttr = aimLine.geometry.attributes.position;
    posAttr.setXYZ(0, humanPlayer.x + humanPlayer.aimX * 0.65, humanPlayer.y + 0.95, humanPlayer.z + humanPlayer.aimZ * 0.65);
    posAttr.setXYZ(1, aimTargetPt.x, lockedEnemy ? lockedEnemy.y + 1.0 : Math.max(0.12, aimTargetPt.y), aimTargetPt.z);
    posAttr.needsUpdate = true;
    aimLine.visible = true;
  } else {
    crosshairEl.classList.remove('locked');
    aimReticle.visible = false;
    aimLine.visible = false;
  }

  // Apply smooth damped harmonic firing kickback/shake AFTER aim raycast (never erratic jitter!)
  if (camKickBack > 0.002 || camRecoilPitch > 0.001 || camShake > 0.002) {
    const swayH = Math.sin(envTime * 48) * camShake * 0.45;
    const swayV = Math.cos(envTime * 64) * camShake * 0.35;
    camera.position.x += rx * swayH - fx * camKickBack;
    camera.position.y += swayV + camKickBack * 0.16;
    camera.position.z += rz * swayH - fz * camKickBack;
    camera.lookAt(lookX + rx * swayH * 0.25, lookY + swayV * 0.25 + camRecoilPitch * 8.0, lookZ + rz * swayH * 0.25);
  }

  territorySyncTimer += dt;
  if (territorySyncTimer >= 0.2) {
    territorySyncTimer = 0;
    updateHUD();
  } else {
    updateFastHUD();
  }

  // Update 3D->2D Floating Damage Popups
  const projVec = new THREE.Vector3();
  const wView = window.innerWidth;
  const hView = window.innerHeight;
  for (let i = floatingPopups.length - 1; i >= 0; i--) {
    const fp = floatingPopups[i];
    fp.life -= dt;
    fp.y += dt * 1.6;
    if (fp.life <= 0) {
      fp.el.remove();
      floatingPopups.splice(i, 1);
      continue;
    }
    projVec.set(fp.x, fp.y, fp.z).project(camera);
    if (projVec.z > 1) {
      fp.el.style.display = 'none';
    } else {
      fp.el.style.display = 'block';
      fp.el.style.left = `${(projVec.x * 0.5 + 0.5) * wView}px`;
      fp.el.style.top = `${(-projVec.y * 0.5 + 0.5) * hView}px`;
      fp.el.style.opacity = `${Math.min(1, (fp.life / fp.maxLife) * 1.4)}`;
    }
  }
}

function updateFastHUD() {
  if (!humanPlayer) return;
  const hpPct = Math.max(0, Math.min(100, Math.round(humanPlayer.hp)));
  const hpEl = document.getElementById('hud-hp');
  const hpFillEl = document.getElementById('hud-hp-fill');
  if (hpEl) hpEl.textContent = `${hpPct}`;
  if (hpFillEl) {
    hpFillEl.style.width = `${hpPct}%`;
    hpFillEl.style.background = hpPct > 50
      ? 'linear-gradient(90deg, #22c55e, #4ade80)'
      : hpPct > 25
        ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
        : 'linear-gradient(90deg, #dc2626, #f87171)';
  }
  const inkPct = Math.round(humanPlayer.ink);
  hudInk.textContent = `💧 ${inkPct}%`;
  crosshairInkFill.style.height = `${inkPct}%`;
  hudSplats.textContent = `💥 ${humanPlayer.splats}`;
  const sp = Math.round(humanPlayer.special);
  const isReady = sp >= 100;
  if (isReady && !prevSpecialReady && mode === 'playing') {
    sound.specialReady();
    vibrate([30, 20, 50]);
    waveBanner.textContent = '⚡ SPECIAL READY! TAP ⚡ TO UNLEASH!';
    waveBanner.classList.remove('hidden');
    waveBannerTimer = 2.0;
  }
  prevSpecialReady = isReady;
  specPctEl.textContent = isReady ? 'READY' : `${sp}%`;
  btnSpecial.disabled = !isReady;

  const mins = Math.floor(matchTimer / 60);
  const secs = Math.floor(matchTimer % 60).toString().padStart(2, '0');
  hudTimer.textContent = `${mins}:${secs}`;
  if (hudDiff) hudDiff.textContent = currentWave === 4 ? 'BOSS' : `W${currentWave}`;

  // Core status icon & Compass arrow (points to Core, or to Pink Base when carrying!)
  if (hudCoreStatusEl) {
    if (inkCore.state === 'waiting') hudCoreStatusEl.textContent = `⏳${Math.ceil(Math.max(0, inkCore.timer))}`;
    else if (inkCore.state === 'carried' && inkCore.carrier) hudCoreStatusEl.textContent = inkCore.carrier.team === 1 ? '🩷' : '💚';
    else hudCoreStatusEl.textContent = inkCore.isGolden ? '🟡' : '⚪';
  }
  const humanCarrying = inkCore.state === 'carried' && inkCore.carrier === humanPlayer;
  btnSwim.disabled = humanCarrying;
  btnSwim.style.opacity = humanCarrying ? '0.4' : '1';
  if (compassArrowEl && compassLabelEl) {
    const targetX = humanCarrying ? -43.5 : inkCore.x;
    const targetZ = humanCarrying ? 0 : inkCore.z;
    const worldAng = Math.atan2(targetZ - humanPlayer.z, targetX - humanPlayer.x);
    const relDeg = ((worldAng - camYaw) * 180) / Math.PI - 90;
    compassArrowEl.style.transform = `rotate(${relDeg.toFixed(1)}deg)`;
    compassLabelEl.textContent = humanCarrying ? 'BASE!' : (inkCore.state === 'waiting' ? 'WAIT' : 'CORE');
  }
}

function getCombinedTeamScores() {
  const { pinkPct, greenPct } = arena.getTerritoryStats();
  return {
    p1Splats: teamScore[1],
    p2Splats: teamScore[2],
    pinkPct,
    greenPct,
    p1Total: teamScore[1],
    p2Total: teamScore[2],
  };
}

function updateHUD() {
  updateFastHUD();
  const sc = getCombinedTeamScores();
  hudBluePct.textContent = `🩷 ${sc.p1Total} · ${sc.pinkPct}%`;
  hudOrangePct.textContent = `${sc.greenPct}% · ${sc.p2Total} 💚`;
  const sum = sc.p1Total + sc.p2Total;
  const pinkShare = sum > 0 ? (sc.p1Total / sum) * 100 : 50;
  turfFillBlue.style.width = `${pinkShare}%`;
  turfFillOrange.style.width = `${100 - pinkShare}%`;
  arena.renderMinimap(minimapCtx, players, inkCore);
}

function endMatch() {
  mode = 'ended';
  sound.stopMusic();
  const sc = getCombinedTeamScores();
  const pinkWon = sc.p1Total !== sc.p2Total ? sc.p1Total > sc.p2Total : sc.pinkPct >= sc.greenPct;
  sound.win(pinkWon);

  document.getElementById('end-badge').textContent = pinkWon ? '🏆 VICTORY!' : '💥 DEFEAT';
  document.getElementById('end-title').textContent = pinkWon ? 'Pink Team Wins!' : 'Green Team Wins!';
  document.getElementById('end-blue-total').textContent = `${sc.p1Total} pts`;
  document.getElementById('end-orange-total').textContent = `${sc.p2Total} pts`;
  document.getElementById('end-blue').textContent = `${teamCaptures[1]} cap`;
  document.getElementById('end-orange').textContent = `${teamCaptures[2]} cap`;
  document.getElementById('end-blue-paint').textContent = `${sc.pinkPct}%`;
  document.getElementById('end-orange-paint').textContent = `${sc.greenPct}%`;
  const rewardCoins = (humanPlayer ? humanPlayer.splats * 4 : 0) + Math.round(sc.pinkPct * 0.8) + (pinkWon ? 35 : 10);
  try {
    const prevCoins = parseInt(localStorage.getItem('inkclash_coins') || '0', 10) || 0;
    localStorage.setItem('inkclash_coins', String(prevCoins + rewardCoins));
  } catch {}

  document.getElementById('end-splats').textContent = `${humanPlayer ? humanPlayer.splats : 0}`;
  const rewardEl = document.getElementById('end-reward');
  if (rewardEl) rewardEl.textContent = `+${rewardCoins} 🪙`;

  countdownOverlayEl.classList.add('hidden');
  dmgDirWrapEl.classList.add('hidden');

  hudEl.classList.add('hidden');
  touchUiEl.classList.add('hidden');
  crosshairEl.classList.add('hidden');
  coreCompassEl.classList.add('hidden');
  killFeedEl.classList.add('hidden');
  dmgPopupsEl.classList.add('hidden');
  waveBanner.classList.add('hidden');
  minimapCanvas.classList.add('hidden');
  damageFlashEl.classList.add('hidden');
  lowHpSplatsEl.classList.add('hidden');
  aimReticle.visible = false;
  aimLine.visible = false;
  respawnBanner.classList.add('hidden');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  overlayEl.classList.remove('hidden');
  menuCard.classList.add('hidden');
  pauseCard.classList.add('hidden');
  settingsCard.classList.add('hidden');
  endCard.classList.remove('hidden');
  ads.showInterstitialAfterMatch();
}

// Twin-Stick Touch Binding
function bindJoystick(zoneEl, knobEl, onMove, onRelease) {
  let activeId = null;
  const maxDist = 36;

  zoneEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sound.unlock();
    activeId = e.pointerId;
    try { zoneEl.setPointerCapture(e.pointerId); } catch {}
    handleMove(e);
  });

  function handleMove(e) {
    const rect = zoneEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    onMove(dx / maxDist, dy / maxDist, dist);
  }

  zoneEl.addEventListener('pointermove', (e) => {
    if (e.pointerId === activeId) handleMove(e);
  });

  const end = (e) => {
    if (e.pointerId !== activeId) return;
    activeId = null;
    knobEl.style.transform = 'translate(0px, 0px)';
    onRelease();
  };
  zoneEl.addEventListener('pointerup', end);
  zoneEl.addEventListener('pointercancel', end);
}

bindJoystick(
  document.getElementById('move-stick-zone'),
  document.getElementById('move-stick-knob'),
  (nx, nz) => {
    input.moveX = nx;
    input.moveZ = nz;
  },
  () => {
    input.moveX = 0;
    input.moveZ = 0;
  }
);

// Fire + Drag-to-Aim Button (Mobile)
let firePointerId = null;
let fireLastX = 0;
let fireLastY = 0;

btnFire.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  firePointerId = e.pointerId;
  fireLastX = e.clientX;
  fireLastY = e.clientY;
  try { btnFire.setPointerCapture(e.pointerId); } catch {}
  btnFire.classList.add('active');
  input.firing = true;
});

btnFire.addEventListener('pointermove', (e) => {
  if (e.pointerId !== firePointerId) return;
  const dx = e.clientX - fireLastX;
  const dy = e.clientY - fireLastY;
  fireLastX = e.clientX;
  fireLastY = e.clientY;
  camYaw += dx * 0.007 * settings.touchSens;
  camPitch = Math.max(-0.68, Math.min(0.42, camPitch - dy * 0.005 * settings.touchSens));
});

const endFire = (e) => {
  if (e.pointerId !== firePointerId) return;
  firePointerId = null;
  btnFire.classList.remove('active');
  input.firing = false;
};
btnFire.addEventListener('pointerup', endFire);
btnFire.addEventListener('pointercancel', endFire);

// Touch-drag anywhere on canvas (right side) to look around
let lookPointerId = null;
let lookLastX = 0;
let lookLastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing') return;
  sound.unlock();
  if (e.pointerType === 'mouse') {
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch {}
    }
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    if (e.button === 0) input.firing = true;
    if (e.button === 2) input.bombPressed = true;
  } else {
    // Only allow camera swipe on the right (fire button) side! Ignore left movement-side touches.
    if (e.clientX < window.innerWidth * 0.45) return;
    lookPointerId = e.pointerId;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'playing') return;
  if (e.pointerType === 'mouse') {
    if (document.pointerLockElement === canvas) {
      camYaw += e.movementX * 0.0045 * settings.touchSens;
      camPitch = Math.max(-0.68, Math.min(0.42, camPitch - e.movementY * 0.0035 * settings.touchSens));
    } else if (e.buttons === 1) {
      const dx = e.clientX - lookLastX;
      const dy = e.clientY - lookLastY;
      lookLastX = e.clientX;
      lookLastY = e.clientY;
      camYaw += dx * 0.0055 * settings.touchSens;
      camPitch = Math.max(-0.68, Math.min(0.42, camPitch - dy * 0.004 * settings.touchSens));
    }
  } else if (e.pointerId === lookPointerId) {
    const dx = e.clientX - lookLastX;
    const dy = e.clientY - lookLastY;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    camYaw += dx * 0.0065 * settings.touchSens;
    camPitch = Math.max(-0.68, Math.min(0.42, camPitch - dy * 0.0045 * settings.touchSens));
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' && e.button === 0) input.firing = false;
  if (e.pointerId === lookPointerId) lookPointerId = null;
});
canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Ability Touch Buttons
btnSwim.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  input.swimming = true;
  btnSwim.classList.add('active');
});
const endSwim = () => {
  input.swimming = false;
  btnSwim.classList.remove('active');
};
btnSwim.addEventListener('pointerup', endSwim);
btnSwim.addEventListener('pointercancel', endSwim);
btnSwim.addEventListener('pointerleave', endSwim);

btnJump.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  input.jumpPressed = true;
});
btnBomb.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  input.bombPressed = true;
});
btnSpecial.addEventListener('click', () => {
  sound.unlock();
  input.specialPressed = true;
});

// Desktop Keyboard
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && (mode === 'playing' || mode === 'paused')) {
    if (mode === 'playing') pauseGame();
    else if (settingsCard.classList.contains('hidden')) resumeGame();
    return;
  }
  if (mode !== 'playing') return;
  if (e.code === 'KeyE') input.bombPressed = true;
  if (e.code === 'KeyQ') input.specialPressed = true;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// Menu & Match Buttons
const btnRewardAd = document.getElementById('btn-reward-ad');
ads.init().then(() => {
  if (ads.isNative()) {
    btnRewardAd.classList.remove('hidden');
    ads.showMenuBanner();
  }
});

btnRewardAd.addEventListener('click', async () => {
  sound.unlock();
  const rewarded = await ads.showRewardedAd();
  if (rewarded) {
    startWithSpecialBonus = true;
    btnRewardAd.textContent = '✅ 100% Special Ready Next Match!';
    btnRewardAd.disabled = true;
  }
});

// 3D Quaternion Gyroscope Aiming with Hysteresis Deadband (zero shake when phone is stationary!)
let gyroListenerBound = false;
let smoothPhoneYaw = null;
let smoothPhonePitch = null;
let anchorPhoneYaw = null;
let anchorPhonePitch = null;
const gyroZee = new THREE.Vector3(0, 0, 1);
const gyroEuler = new THREE.Euler();
const gyroQ0 = new THREE.Quaternion();
const gyroQ1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X
const gyroQuat = new THREE.Quaternion();
const gyroDir = new THREE.Vector3();

function resetGyroFilter() {
  smoothPhoneYaw = null;
  smoothPhonePitch = null;
  anchorPhoneYaw = null;
  anchorPhonePitch = null;
}

btnGyro.classList.toggle('active', gyroEnabled);

async function initGyroSensors() {
  if (gyroListenerBound) return;
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res !== 'granted') return;
    }
  } catch {}

  gyroListenerBound = true;

  const handleOrientation = (e) => {
    if (!gyroEnabled || mode !== 'playing' || e.alpha === null || e.beta === null || e.gamma === null) {
      resetGyroFilter();
      return;
    }

    const degToRad = Math.PI / 180;
    const alpha = e.alpha * degToRad;
    const beta = e.beta * degToRad;
    const gamma = e.gamma * degToRad;
    const rawScreenAngle = (window.screen && window.screen.orientation && window.screen.orientation.angle !== undefined)
      ? window.screen.orientation.angle
      : (window.orientation !== undefined ? window.orientation : 90);
    const screenAngle = rawScreenAngle * degToRad;

    // Three.js DeviceOrientationControls exact quaternion math (gimbal-lock free!)
    gyroEuler.set(beta, alpha, -gamma, 'YXZ');
    gyroQuat.setFromEuler(gyroEuler);
    gyroQuat.multiply(gyroQ1);
    gyroQuat.multiply(gyroQ0.setFromAxisAngle(gyroZee, -screenAngle));

    gyroDir.set(0, 0, -1).applyQuaternion(gyroQuat);
    const rawYaw = Math.atan2(gyroDir.x, -gyroDir.z);
    const rawPitch = Math.asin(Math.max(-0.98, Math.min(0.98, gyroDir.y)));

    if (smoothPhoneYaw === null) {
      smoothPhoneYaw = rawYaw;
      smoothPhonePitch = rawPitch;
      anchorPhoneYaw = rawYaw;
      anchorPhonePitch = rawPitch;
      return;
    }

    let stepYaw = rawYaw - smoothPhoneYaw;
    if (stepYaw > Math.PI) stepYaw -= Math.PI * 2;
    if (stepYaw < -Math.PI) stepYaw += Math.PI * 2;
    let stepPitch = rawPitch - smoothPhonePitch;

    // Clamp extreme single-frame spikes without dropping tracking
    if (Math.abs(stepYaw) > 1.2 || Math.abs(stepPitch) > 1.2) {
      resetGyroFilter();
      return;
    }

    // Responsive low-pass filter
    const filterAlpha = 0.65;
    smoothPhoneYaw += stepYaw * filterAlpha;
    if (smoothPhoneYaw > Math.PI) smoothPhoneYaw -= Math.PI * 2;
    if (smoothPhoneYaw < -Math.PI) smoothPhoneYaw += Math.PI * 2;
    smoothPhonePitch += stepPitch * filterAlpha;

    let diffYaw = smoothPhoneYaw - anchorPhoneYaw;
    if (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
    if (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
    const diffPitch = smoothPhonePitch - anchorPhonePitch;

    // Light deadband (~0.125 deg) stops table jitter while keeping tilting snappy!
    const STILL_DEADBAND = 0.0022;
    const yawSens = 1.15 * settings.gyroSens;
    const pitchSens = 1.3 * settings.gyroSens;

    if (Math.abs(diffYaw) > STILL_DEADBAND) {
      const moveYaw = diffYaw - Math.sign(diffYaw) * STILL_DEADBAND;
      camYaw += moveYaw * yawSens;
      anchorPhoneYaw += moveYaw;
      if (anchorPhoneYaw > Math.PI) anchorPhoneYaw -= Math.PI * 2;
      if (anchorPhoneYaw < -Math.PI) anchorPhoneYaw += Math.PI * 2;
    }
    if (Math.abs(diffPitch) > STILL_DEADBAND) {
      const movePitch = diffPitch - Math.sign(diffPitch) * STILL_DEADBAND;
      camPitch = Math.max(-0.68, Math.min(0.42, camPitch + movePitch * pitchSens));
      anchorPhonePitch += movePitch;
    }
  };

  let gotRelativeOrientation = false;
  window.addEventListener('deviceorientation', (e) => {
    if (e.alpha !== null && e.beta !== null && e.gamma !== null) {
      gotRelativeOrientation = true;
      handleOrientation(e);
    }
  });
  window.addEventListener('deviceorientationabsolute', (e) => {
    if (!gotRelativeOrientation) handleOrientation(e);
  });
}

function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  sound.pauseMusic();
  input.firing = false;
  input.swimming = false;
  input.moveX = 0;
  input.moveZ = 0;
  lookPointerId = null;
  firePointerId = null;
  resetGyroFilter();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  overlayEl.classList.remove('hidden');
  menuCard.classList.add('hidden');
  endCard.classList.add('hidden');
  settingsCard.classList.add('hidden');
  pauseCard.classList.remove('hidden');
}

function resumeGame() {
  if (mode !== 'paused') return;
  pauseCard.classList.add('hidden');
  settingsCard.classList.add('hidden');
  overlayEl.classList.add('hidden');
  resetGyroFilter();
  lastTime = 0;
  mode = 'playing';
  sound.resumeMusic();
}

function returnToMenu() {
  mode = 'menu';
  sound.stopMusic();
  hudEl.classList.add('hidden');
  touchUiEl.classList.add('hidden');
  crosshairEl.classList.add('hidden');
  coreCompassEl.classList.add('hidden');
  killFeedEl.classList.add('hidden');
  dmgPopupsEl.classList.add('hidden');
  waveBanner.classList.add('hidden');
  minimapCanvas.classList.add('hidden');
  damageFlashEl.classList.add('hidden');
  lowHpSplatsEl.classList.add('hidden');
  respawnBanner.classList.add('hidden');
  countdownOverlayEl.classList.add('hidden');
  dmgDirWrapEl.classList.add('hidden');
  aimReticle.visible = false;
  aimLine.visible = false;
  overlayEl.classList.remove('hidden');
  pauseCard.classList.add('hidden');
  settingsCard.classList.add('hidden');
  endCard.classList.add('hidden');
  menuCard.classList.remove('hidden');
  ads.showMenuBanner();
}

// Settings UI Wiring
const optTouchSens = document.getElementById('opt-touch-sens');
const optGyroSens = document.getElementById('opt-gyro-sens');
const valTouchSens = document.getElementById('val-touch-sens');
const valGyroSens = document.getElementById('val-gyro-sens');
const valGfx = document.getElementById('val-gfx');

function syncSettingsUI() {
  optTouchSens.value = settings.touchSens;
  optGyroSens.value = settings.gyroSens;
  valTouchSens.textContent = `${settings.touchSens.toFixed(1)}x`;
  valGyroSens.textContent = `${settings.gyroSens.toFixed(1)}x`;
  valGfx.textContent = settings.graphics[0].toUpperCase() + settings.graphics.slice(1);
  document.querySelectorAll('.gfx-card').forEach((c) => {
    c.classList.toggle('selected', c.dataset.gfx === settings.graphics);
  });
}
syncSettingsUI();

optTouchSens.addEventListener('input', () => {
  settings.touchSens = parseFloat(optTouchSens.value);
  valTouchSens.textContent = `${settings.touchSens.toFixed(1)}x`;
  saveSettings();
});
optGyroSens.addEventListener('input', () => {
  settings.gyroSens = parseFloat(optGyroSens.value);
  valGyroSens.textContent = `${settings.gyroSens.toFixed(1)}x`;
  saveSettings();
});
document.querySelectorAll('.gfx-card').forEach((card) => {
  card.addEventListener('click', () => {
    sound.unlock();
    settings.graphics = card.dataset.gfx;
    syncSettingsUI();
    applyGraphicsQuality();
    saveSettings();
  });
});

function openSettings(from) {
  settingsReturnTarget = from;
  menuCard.classList.add('hidden');
  pauseCard.classList.add('hidden');
  endCard.classList.add('hidden');
  settingsCard.classList.remove('hidden');
}

document.getElementById('btn-open-settings').addEventListener('click', () => openSettings('menu'));
document.getElementById('btn-pause-settings').addEventListener('click', () => openSettings('pause'));
document.getElementById('btn-close-settings').addEventListener('click', () => {
  settingsCard.classList.add('hidden');
  if (settingsReturnTarget === 'pause') pauseCard.classList.remove('hidden');
  else menuCard.classList.remove('hidden');
});

btnPause.addEventListener('click', () => {
  sound.unlock();
  pauseGame();
});
document.getElementById('btn-resume').addEventListener('click', () => {
  sound.unlock();
  resumeGame();
});
document.getElementById('btn-restart').addEventListener('click', () => {
  sound.unlock();
  pauseCard.classList.add('hidden');
  startMatch();
});
document.getElementById('btn-pause-menu').addEventListener('click', () => {
  sound.unlock();
  returnToMenu();
});

btnGyro.addEventListener('click', async () => {
  sound.unlock();
  gyroEnabled = !gyroEnabled;
  btnGyro.classList.toggle('active', gyroEnabled);
  resetGyroFilter();
  if (gyroEnabled) await initGyroSensors();
});

document.getElementById('btn-play').addEventListener('click', async () => {
  sound.unlock();
  if (gyroEnabled) await initGyroSensors();
  startMatch();
});
document.getElementById('btn-rematch').addEventListener('click', () => {
  sound.unlock();
  startMatch();
});
document.getElementById('btn-to-menu').addEventListener('click', () => {
  returnToMenu();
});
document.getElementById('btn-sound').addEventListener('click', (e) => {
  const on = sound.toggle();
  e.currentTarget.textContent = on ? '🔊' : '🔇';
});

// Main Loop
function animate(ts) {
  if (!lastTime) lastTime = ts;
  const dt = Math.min(0.05, (ts - lastTime) / 1000);
  lastTime = ts;

  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
