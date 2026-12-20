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
const teleportFlashEl = document.getElementById('teleport-flash');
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

// Three.js Setup (highp precision + crisp shadows + unified mobile/desktop quality)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', precision: 'highp' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbae6fd);
scene.fog = new THREE.Fog(0xbae6fd, 115, 290);

const BASE_FOV = 35;
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 420);

// Global Bounce + Golden Sun + Cool Sky Rim Lighting (3-point outdoor setup!)
const ambientLight = new THREE.AmbientLight(0xffffff, 0.36);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 1.3);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.3);
dirLight.position.set(42, 68, 32);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 165;
dirLight.shadow.camera.left = -58;
dirLight.shadow.camera.right = 58;
dirLight.shadow.camera.top = 58;
dirLight.shadow.camera.bottom = -58;
dirLight.shadow.bias = -0.0006;
dirLight.shadow.normalBias = 0.05;
scene.add(dirLight);

const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.88);
rimLight.position.set(-45, 32, -38);
scene.add(rimLight);

const arena = createArena(scene);
setCharacterScene(scene);
const obstacleMeshes = arena.obstacles.map((o) => o.mesh);

// Shared glossy 3D liquid paint materials (Standard PBR for identical mobile/desktop rendering)
const paintBlobMats = {
  1: new THREE.MeshStandardMaterial({
    color: TEAM_COLORS[1].hex,
    emissive: TEAM_COLORS[1].hex,
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.06,
  }),
  2: new THREE.MeshStandardMaterial({
    color: TEAM_COLORS[2].hex,
    emissive: TEAM_COLORS[2].hex,
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.06,
  }),
};
const paintBlobGeo = new THREE.SphereGeometry(1, 10, 10);
const muzzleFlashMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.32, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
);
muzzleFlashMesh.visible = false;
scene.add(muzzleFlashMesh);
let muzzleFlashTimer = 0;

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
let selectedDifficulty = 'normal';
let mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'ended'
let settingsReturnTarget = 'menu';

const settings = (() => {
  const defaults = { touchSens: 1.0, gyroSens: 1.0, graphics: 'high', btnScale: 1.0 };
  try {
    const saved = JSON.parse(localStorage.getItem('inkclash_settings') || 'null');
    const merged = saved ? { ...defaults, ...saved } : defaults;
    if (merged.graphics === 'medium') merged.graphics = 'medium';
    return merged;
  } catch {
    return defaults;
  }
})();

function applyButtonScale() {
  document.documentElement.style.setProperty('--btn-scale', String(settings.btnScale || 1.0));
}
applyButtonScale();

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
const enemyArrowsEl = document.getElementById('enemy-arrows');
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
    renderer.setPixelRatio(Math.min(dpr, 1.5));
    renderer.shadowMap.enabled = true;
    dirLight.castShadow = true;
  } else {
    renderer.setPixelRatio(Math.min(dpr, 2));
    renderer.shadowMap.enabled = true;
    dirLight.castShadow = true;
  }
  arena.setGraphicsQuality(settings.graphics);
  onResize();
}
applyGraphicsQuality();

let matchTimer = 600;
const MATCH_DURATION = 600;
let currentWave = 1;
let waveBannerTimer = 0;
let players = [];
let projectiles = [];
let bombs = [];
let splashParticles = [];
let humanPlayer = null;
let teamScore = { 1: 0, 2: 0 };
let teamCaptures = { 1: 0, 2: 0 };
const WIN_CORES = 3;

// Two Base-Fixed Cores (Pink at -52.5, Green at +52.5) with Tall Sky Light Beams!
function createTeamCore(team, homeX) {
  const colorHex = TEAM_COLORS[team].hex;
  const grp = new THREE.Group();

  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 18, 18),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.45,
      roughness: 0.12,
      metalness: 0.1,
    })
  );
  grp.add(orb);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 16, 16),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  grp.add(halo);

  const coreLight = new THREE.PointLight(colorHex, 2.5, 16, 1.6);
  coreLight.position.set(0, 0.5, 0);
  grp.add(coreLight);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.25, 0.11, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  ring.rotation.x = Math.PI / 2;
  grp.add(ring);

  // Tall 42m vertical light beam + bright inner core beam so Core is visible from anywhere in the arena!
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.45, 42, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 21;
  grp.add(beam);

  const innerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.45, 42, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  innerBeam.position.y = 21;
  grp.add(innerBeam);

  const beacon = new THREE.Group();
  const beaconCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.9, 0),
    new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.4 })
  );
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.65, 16, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false })
  );
  beaconBeam.position.y = 8;
  beacon.add(beaconCrystal);
  beacon.add(beaconBeam);
  beacon.visible = false;

  const dropRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.38, 32),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.88, depthWrite: false })
  );
  dropRing.rotation.x = -Math.PI / 2;
  dropRing.visible = false;

  scene.add(grp);
  scene.add(beacon);
  scene.add(dropRing);

  return {
    team,
    homeX,
    homeZ: 0,
    homeY: 1.2,
    state: 'home', // 'home' | 'carried' | 'dropped'
    x: homeX,
    y: 1.2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    carrier: null,
    returnTimer: 10.0,
    pickupGrace: 0,
    group: grp,
    ring,
    beacon,
    dropRing,
  };
}

const teamCores = {
  1: createTeamCore(1, -52.5),
  2: createTeamCore(2, 52.5),
};

function getCarriedCore(actor) {
  if (teamCores[1].state === 'carried' && teamCores[1].carrier === actor) return teamCores[1];
  if (teamCores[2].state === 'carried' && teamCores[2].carrier === actor) return teamCores[2];
  return null;
}

function showCoreBanner(text, dur = 2.0) {
  waveBanner.textContent = text;
  waveBanner.classList.remove('hidden');
  waveBannerTimer = dur;
}
let hitmarkerTimer = 0;
let dmgVignetteTimer = 0;
let dmgVignetteTeam = 2;
let teleportFlashTimer = 0;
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
  easy: { botSpeed: 6.8, fireMult: 1.55, spread: 0.16, bombProb: 0.10, dodgeChance: 0.18, botHp: 75 },
  normal: { botSpeed: 8.2, fireMult: 1.25, spread: 0.10, bombProb: 0.16, dodgeChance: 0.30, botHp: 85 },
  hard: { botSpeed: 9.4, fireMult: 1.05, spread: 0.06, bombProb: 0.24, dodgeChance: 0.45, botHp: 100 },
};

const MAX_HP = 100;

const FLANK_ROUTES = {
  left: [
    { x: -34, z: -21 },
    { x: 0, z: -22 },
    { x: 34, z: -21 },
  ],
  center: [
    { x: -30, z: 0 },
    { x: 0, z: 0 },
    { x: 30, z: 0 },
  ],
  right: [
    { x: -34, z: 21 },
    { x: 0, z: 22 },
    { x: 34, z: 21 },
  ],
};
const ROUTE_NAMES = ['left', 'center', 'right'];
function pickRandomRoute() {
  return ROUTE_NAMES[Math.floor(Math.random() * ROUTE_NAMES.length)];
}

function spawnCharacter(team, isHuman, weaponId, index) {
  const spawnX = isHuman ? -52.5 : (team === 1 ? -53.0 : 53.0);
  const spawnZ = isHuman ? 0 : (index - 1.5) * 4.5;
  const spawnY = 0.85;
  const enemyChar = selectedChar === 'duck' ? 'croc' : 'duck';
  const species = team === 1 ? selectedChar : enemyChar;
  const meshes = createStylizedCharacter(species, team, isHuman, false);
  const dp = DIFFICULTY_PRESETS[selectedDifficulty] || DIFFICULTY_PRESETS.normal;
  const maxHp = isHuman ? MAX_HP : (team === 2 ? dp.botHp : 85);
  return {
    team,
    isHuman,
    isBoss: false,
    weapon: weaponId,
    x: spawnX,
    y: spawnY,
    vy: 0,
    z: spawnZ,
    spawnX,
    spawnZ,
    aimX: team === 1 ? 1 : -1,
    aimZ: 0,
    prevAimYaw: team === 1 ? 0 : Math.PI,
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
    lastHurtTimer: 1.0,
    hitFlashTimer: 0,
    botIndex: index,
    aiRole: isHuman ? 'human' : (team === 1 ? (index === 1 ? 'defender' : 'runner') : (index === 0 ? 'defender' : (index <= 2 ? 'runner' : 'fighter'))),
    routeName: pickRandomRoute(),
    routeStep: 0,
    avoidSign: Math.random() < 0.5 ? 1 : -1,
    avoidTimer: 0,
    stuckTimer: 0,
    portalCooldown: 0,
    teleportPopTimer: 0,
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
  arena.splatInk(-52.5, 0, 8.0, 1);
  arena.splatInk(52.5, 0, 8.0, 2);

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
  waveBannerTimer = 0;
  streakCount = 0;
  teamScore = { 1: 0, 2: 0 };
  teamCaptures = { 1: 0, 2: 0 };
  for (const t of [1, 2]) {
    const c = teamCores[t];
    c.state = 'home';
    c.x = c.homeX;
    c.y = c.homeY;
    c.z = c.homeZ;
    c.vx = 0;
    c.vy = 0;
    c.vz = 0;
    c.carrier = null;
    c.returnTimer = 10.0;
    c.pickupGrace = 0;
    c.group.visible = true;
    c.beacon.visible = false;
  }
  hitmarkerTimer = 0;
  dmgVignetteTimer = 0;
  teleportFlashTimer = 0;
  if (teleportFlashEl) teleportFlashEl.classList.add('hidden');
  clearPortals();
  portalSpawnTimer = 8 + Math.random() * 4;
  lockedEnemy = null;
  camYaw = 0;
  camPitch = -0.1;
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
  camera.position.set(humanPlayer.x - 4.6, 3.0, humanPlayer.z + 1.25);
  camera.lookAt(humanPlayer.x + 10, 1.2, humanPlayer.z + 0.55);
  mode = 'playing';
  overlayEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  touchUiEl.classList.remove('hidden');
  crosshairEl.classList.remove('hidden');
  coreCompassEl.classList.remove('hidden');
  enemyArrowsEl.classList.remove('hidden');
  enemyArrowsEl.innerHTML = '';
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
  return DIFFICULTY_PRESETS[selectedDifficulty] || DIFFICULTY_PRESETS.normal;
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
  const c = getCarriedCore(actor);
  if (!c) return;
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

  c.state = 'dropped';
  c.carrier = null;
  c.x = actor.x + tx * 0.9;
  c.y = actor.y + 1.4;
  c.z = actor.z + tz * 0.9;
  c.vx = tx * 21;
  c.vy = 8.2;
  c.vz = tz * 21;
  c.pickupGrace = 0.25;
  c.returnTimer = 10.0;
  actor.pickupLockTimer = 0.65;
  sound.coreThrow();
  if (actor.isHuman) vibrate(22);
}

function throwBomb(actor) {
  if (getCarriedCore(actor)) {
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
    mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.05,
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
    const s = 0.12 + Math.random() * 0.1;
    mesh.scale.set(s, s * 1.1, s * 1.3);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    const a = Math.random() * Math.PI * 2;
    const sp = 2.2 + Math.random() * 5.0;
    splashParticles.push({
      mesh,
      vx: Math.cos(a) * sp,
      vy: 3.0 + Math.random() * 4.0,
      vz: Math.sin(a) * sp,
      life: 0.34,
      shrink: false,
    });
  }
}

function spawnFootSplash(x, y, z, colorHex, dirX, dirZ) {
  const maxParticles = settings.graphics === 'low' ? 24 : 48;
  if (splashParticles.length >= maxParticles) return;
  const mat = getSplashMat(colorHex);
  const mesh = new THREE.Mesh(paintBlobGeo, mat);
  // Tiny, flat liquid streak right behind the heels (never round balloons!)
  mesh.scale.set(0.045, 0.024, 0.14);
  mesh.position.set(x, y, z);
  mesh.lookAt(x - dirX, y + 0.1, z - dirZ);
  scene.add(mesh);
  splashParticles.push({
    mesh,
    vx: -dirX * (1.2 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.9,
    vy: 0.65 + Math.random() * 0.55,
    vz: -dirZ * (1.2 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.9,
    life: 0.15,
    shrink: true,
  });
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
  victim.lastHurtTimer = 0;
  victim.hitFlashTimer = 0.12;
  if (victim.isHuman) {
    camShake = Math.max(camShake, 0.16);
    vibrate(30);
    dmgVignetteTimer = 0.47;
    dmgVignetteTeam = attacker && attacker.team ? attacker.team : (victim.team === 1 ? 2 : 1);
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
    const carried = getCarriedCore(victim);
    const wasCarrier = Boolean(carried);
    victim.hp = 0;
    victim.respawnTimer = victim.isHuman ? 15.0 : 4.0;
    victim.group.visible = false;
    if (carried) {
      carried.state = 'dropped';
      carried.carrier = null;
      carried.x = victim.x;
      carried.y = victim.y + 1.2;
      carried.z = victim.z;
      carried.vx = (Math.random() - 0.5) * 6.5;
      carried.vy = 7.5;
      carried.vz = (Math.random() - 0.5) * 6.5;
      carried.pickupGrace = 0.35;
      carried.returnTimer = 10.0;
      sound.coreDrop();
      showCoreBanner(carried.team === 1 ? '💥 Pink Core dropped!' : '💥 Green Core dropped!', 2.0);
    }
    if (attacker && attacker.isHuman) {
      spawnDamagePopup(victim.x, victim.y + 2.4, victim.z, wasCarrier ? 'CARRIER SPLAT! +3' : 'SPLAT!', true);
      camShake = Math.max(camShake, 0.14);
      vibrate([25, 20, 45]);
    }
    if (victim.isHuman) {
      streakCount = 0;
      sound.playerOut();
      vibrate([60, 30, 80]);
      const killerName = attacker && attacker.team
        ? (attacker.x !== undefined ? `${TEAM_COLORS[attacker.team].name} Bot` : 'Enemy Ink')
        : 'Enemy Ink';
      const dirInfo = attacker && attacker.x !== undefined
        ? getRelativeDirection(victim.x, victim.z, attacker.x, attacker.z, camYaw).label
        : 'underfoot';
      if (respawnKillerEl) respawnKillerEl.textContent = `Splatted by ${killerName} (${dirInfo})`;
    } else if (attacker && attacker.isHuman) {
      sound.splat();
    }
    arena.splatInk(victim.x, victim.z, 3.2, attacker.team);
    spawnSplash(victim.x, 1.0, victim.z, TEAM_COLORS[attacker.team].hex, 18);
    if (attacker && attacker.team) {
      const ptsNum = wasCarrier ? 3 : 1;
      teamScore[attacker.team] += ptsNum;
      if (attacker.splats !== undefined) attacker.splats += 1;
      if (attacker.special !== undefined) {
        const trailing = teamScore[attacker.team] < teamScore[attacker.team === 1 ? 2 : 1];
        attacker.special = Math.min(100, attacker.special + (trailing ? 36 : 25));
      }
      if (attacker.isHuman) {
        streakCount += 1;
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + 15);
      }
      const who = attacker.isHuman ? 'You' : `${TEAM_COLORS[attacker.team].name} Bot`;
      const whom = victim.isHuman ? 'You' : `${TEAM_COLORS[victim.team].name} Bot`;
      const wTag = attacker.weapon && WEAPONS[attacker.weapon] ? ` [${WEAPONS[attacker.weapon].name}]` : '';
      const pts = `+${ptsNum}`;
      const streakTag = attacker.isHuman && streakCount >= 2 ? ` 🔥${streakCount}x` : '';
      addKillToast(`💥 ${who}${wTag} ➔ ${whom} (${pts})${streakTag}`, attacker.team, Boolean(attacker.isHuman || victim.isHuman));
      updateHUD();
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

  // 0. Two-Core AI Roles: Grabber (steal enemy Core), Escort (protect our carrier), Hunter (chase enemy carrying our Core), Defender (guard our Core)
  const ownBaseX = bot.team === 1 ? -52.5 : 52.5;
  const enemyTeam = bot.team === 1 ? 2 : 1;
  const ownCore = teamCores[bot.team];
  const enemyCore = teamCores[enemyTeam];
  const isCarrier = enemyCore.state === 'carried' && enemyCore.carrier === bot;
  const teamCarries = enemyCore.state === 'carried' && enemyCore.carrier && enemyCore.carrier.team === bot.team;
  const enemyCarriesOurs = ownCore.state === 'carried' && ownCore.carrier && ownCore.carrier.team !== bot.team;

  const enemyCoreUnprotected = enemyCore.state === 'dropped' || (
    enemyCore.state === 'home' &&
    !players.some((pl) => pl.team === enemyTeam && pl.respawnTimer <= 0 && Math.hypot(pl.x - enemyCore.x, pl.z - enemyCore.z) < 14)
  );
  const highHp = bot.hp >= bot.maxHp * 0.78;

  let isGrabber = false;
  if (enemyCore.state !== 'carried') {
    if (bot.aiRole === 'runner' || highHp || enemyCoreUnprotected) {
      isGrabber = true;
    } else {
      let bestGrabDist = Infinity;
      let bestBot = null;
      for (const p of players) {
        if (p.team !== bot.team || p.isHuman || p.respawnTimer > 0 || p.pickupLockTimer > 0) continue;
        const d = Math.hypot(p.x - enemyCore.x, p.z - enemyCore.z);
        if (d < bestGrabDist) { bestGrabDist = d; bestBot = p; }
      }
      isGrabber = bestBot === bot;
    }
  }

  // 1. Find best enemy (prioritize enemy carrying our Core!)
  let targetEnemy = null;
  let bestDist = bot.team === 2 ? 36 : 28;
  if (enemyCarriesOurs && ownCore.carrier.respawnTimer <= 0 && bot.botIndex !== 0) {
    targetEnemy = ownCore.carrier;
    bestDist = Math.hypot(ownCore.carrier.x - bot.x, ownCore.carrier.z - bot.z);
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
  const lowHp = bot.hp < bot.maxHp * 0.42;
  const distToEnemyCore = Math.hypot(enemyCore.x - bot.x, enemyCore.z - bot.z);
  // Bots swim on their own ink when injured, low ink, or rotating out of combat to move fast like humans!
  bot.swimming = !isCarrier && standingInk === bot.team && (lowHp || bot.ink < 25 || (!targetEnemy || bestDist > 22));

  // 2. Role-based Navigation + 3-Route Flank Waypoints
  const routePts = FLANK_ROUTES[bot.routeName] || FLANK_ROUTES.center;
  const corneredOrAttacked = bestDist < 12 || bot.lastHurtTimer < 1.8;

  if (isCarrier) {
    // Immediate escape override: return to own base along safest/shortest path
    bot.botTargetX = ownBaseX;
    bot.botTargetZ = 0;
  } else if (bot.aiRole === 'defender' && (enemyCarriesOurs || ownCore.state === 'dropped')) {
    bot.botTargetX = ownCore.state === 'dropped' ? ownCore.x : ownBaseX + (bot.team === 1 ? 8 : -8);
    bot.botTargetZ = ownCore.state === 'dropped' ? ownCore.z : 0;
  } else if (bot.aiRole === 'defender' && !enemyCoreUnprotected) {
    if (targetEnemy && bestDist < 28) {
      bot.botTargetX = targetEnemy.x;
      bot.botTargetZ = targetEnemy.z;
    } else {
      bot.botTargetX = ownBaseX + (bot.team === 1 ? 14 : -14);
      bot.botTargetZ = Math.sin(envTime * 0.6 + bot.botIndex) * 14;
    }
  } else if (isGrabber && (!corneredOrAttacked || distToEnemyCore < 28)) {
    if (bot.routeStep < routePts.length && distToEnemyCore > 28) {
      const wpIdx = bot.team === 1 ? bot.routeStep : (routePts.length - 1 - bot.routeStep);
      const wp = routePts[wpIdx];
      bot.botTargetX = wp.x;
      bot.botTargetZ = wp.z;
      if (Math.hypot(wp.x - bot.x, wp.z - bot.z) < 6.5) {
        bot.routeStep += 1;
      }
    } else {
      bot.botTargetX = enemyCore.x;
      bot.botTargetZ = enemyCore.z;
    }
  } else if (teamCarries && enemyCore.carrier && bot.botIndex % 2 === 1) {
    const dirToBase = ownBaseX > enemyCore.carrier.x ? 1 : -1;
    bot.botTargetX = enemyCore.carrier.x + dirToBase * 4.5;
    bot.botTargetZ = enemyCore.carrier.z + (bot.botIndex === 1 ? -2.4 : 2.4);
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
  let finalLen = Math.hypot(moveDx, moveDz) || 1;
  moveDx /= finalLen;
  moveDz /= finalLen;

  // 4b. Multi-ray obstacle avoidance steering (so bots smoothly go around crates/walls without getting stuck!)
  if (bot.avoidTimer > 0) bot.avoidTimer -= dt;
  const feelerDist = 3.8;
  const blockedAhead = arena.segmentHitsObstacle(
    bot.x, bot.y + 0.65, bot.z,
    bot.x + moveDx * feelerDist, bot.y + 0.65, bot.z + moveDz * feelerDist
  );
  if (blockedAhead || bot.avoidTimer > 0) {
    const baseAng = Math.atan2(moveDz, moveDx);
    const s = bot.avoidSign || 1;
    const testAngles = [s * 0.78, -s * 0.78, s * 1.45, -s * 1.45, s * 2.2, -s * 2.2];
    let foundClear = false;
    for (const off of testAngles) {
      const tx = Math.cos(baseAng + off);
      const tz = Math.sin(baseAng + off);
      const hitTest = arena.segmentHitsObstacle(
        bot.x, bot.y + 0.65, bot.z,
        bot.x + tx * feelerDist, bot.y + 0.65, bot.z + tz * feelerDist
      );
      if (!hitTest) {
        moveDx = tx;
        moveDz = tz;
        if (blockedAhead) {
          bot.avoidSign = off >= 0 ? 1 : -1;
          bot.avoidTimer = 0.75;
        }
        foundClear = true;
        break;
      }
    }
    if (!foundClear && blockedAhead) {
      moveDx = -moveDx;
      moveDz = -moveDz;
      bot.avoidTimer = 0.6;
    }
  }

  // 5. Shoot only when clear Line-of-Sight exists (never blindly into walls!)
  const hasLOS = targetEnemy && arena.hasLineOfSight(
    bot.x, bot.y + 1.0, bot.z,
    targetEnemy.x, targetEnemy.y + 1.0, targetEnemy.z
  );

  const canFight = !isCarrier || bestDist < 14;
  if (targetEnemy && hasLOS && !bot.swimming && canFight) {
    const ex = targetEnemy.x - bot.x;
    const ez = targetEnemy.z - bot.z;
    const el = Math.hypot(ex, ez) || 1;
    bot.aimX = ex / el;
    bot.aimZ = ez / el;
    if (bestDist < 30 && bot.fireCooldown <= 0) fireWeapon(bot);
    if (bestDist < 18 && bot.bombCooldown <= 0 && Math.random() < waveCfg.bombProb) throwBomb(bot);
  } else if (!bot.swimming) {
    bot.aimX = moveDx;
    bot.aimZ = moveDz;
    if (!isCarrier && bot.fireCooldown <= 0 && Math.random() < 0.55) fireWeapon(bot);
  }

  if (bot.special >= 100 && targetEnemy && hasLOS) triggerSpecial(bot);

  return { mx: moveDx, mz: moveDz };
}

function updateTeamCores(dt) {
  for (const t of [1, 2]) {
    const c = teamCores[t];
    if (c.pickupGrace > 0) c.pickupGrace -= dt;

    if (c.state === 'dropped') {
      const prevX = c.x;
      const prevY = c.y;
      const prevZ = c.z;
      c.vy -= 22 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;

      const obHit = arena.segmentHitsObstacle(prevX, prevY, prevZ, c.x, c.y, c.z);
      if (obHit) {
        c.x = prevX;
        c.z = prevZ;
        c.vx *= -0.5;
        c.vz *= -0.5;
      }
      if (Math.abs(c.x) >= ARENA_HALF_X - 0.6) {
        c.x = Math.sign(c.x) * (ARENA_HALF_X - 0.6);
        c.vx *= -0.5;
      }
      if (Math.abs(c.z) >= ARENA_HALF_Z - 0.6) {
        c.z = Math.sign(c.z) * (ARENA_HALF_Z - 0.6);
        c.vz *= -0.5;
      }
      const floorC = arena.getFloorHeightAt(c.x, c.z) + 0.65;
      if (c.y <= floorC) {
        c.y = floorC;
        if (Math.abs(c.vy) > 2.2) {
          c.vy *= -0.45;
          c.vx *= 0.65;
          c.vz *= 0.65;
        } else {
          c.vy = 0;
          c.vx = 0;
          c.vz = 0;
        }
      }

      // 10s dropped timeout returns Core to its home base
      c.returnTimer -= dt;
      if (c.returnTimer <= 0) {
        c.state = 'home';
        c.x = c.homeX;
        c.y = c.homeY;
        c.z = c.homeZ;
        c.vx = 0;
        c.vy = 0;
        c.vz = 0;
        showCoreBanner(c.team === 1 ? '🔄 Pink Core returned to base!' : '🔄 Green Core returned to base!', 2.0);
      }
    }

    if (c.state === 'home' || c.state === 'dropped') {
      c.beacon.visible = false;
      c.group.visible = true;
      c.group.position.set(c.x, c.y + Math.sin(envTime * 4) * 0.16, c.z);
      c.group.rotation.y += dt * 2.4;
      c.ring.rotation.z += dt * 1.8;

      if (c.state === 'dropped') {
        const floorR = arena.getFloorHeightAt(c.x, c.z);
        c.dropRing.position.set(c.x, floorR + 0.08, c.z);
        const frac = Math.max(0.1, c.returnTimer / 10.0);
        c.dropRing.scale.setScalar(0.55 + 0.65 * frac);
        if (c.returnTimer <= 3.0) {
          c.dropRing.material.color.setHex(0xef4444);
          c.dropRing.visible = Math.floor(envTime * 10) % 2 === 0;
        } else {
          c.dropRing.material.color.setHex(0xfef08a);
          c.dropRing.visible = true;
        }
      } else {
        c.dropRing.visible = false;
      }

      if (c.pickupGrace <= 0) {
        for (const p of players) {
          if (p.respawnTimer > 0 || p.pickupLockTimer > 0) continue;
          if (Math.hypot(p.x - c.x, p.z - c.z) < 2.0 && Math.abs(p.y - c.y) < 2.2) {
            if (p.team === c.team && c.state === 'dropped') {
              // Teammate touches dropped home Core -> instant return to base!
              c.state = 'home';
              c.x = c.homeX;
              c.y = c.homeY;
              c.z = c.homeZ;
              sound.corePickup();
              showCoreBanner(c.team === 1 ? '🛡️ Pink Core returned!' : '🛡️ Green Core returned!', 2.0);
              break;
            } else if (p.team !== c.team && !getCarriedCore(p)) {
              // Enemy steals the Core!
              c.state = 'carried';
              c.carrier = p;
              p.swimming = false;
              sound.corePickup();
              if (p.isHuman) vibrate(35);
              showCoreBanner(p.team === 1 ? '🩷 Pink stole Green Core!' : '💚 Green stole Pink Core!', 2.0);
              break;
            }
          }
        }
      }
    } else if (c.state === 'carried' && c.carrier) {
      const car = c.carrier;
      if (car.respawnTimer > 0) {
        c.state = 'dropped';
        c.carrier = null;
        c.returnTimer = 10.0;
        continue;
      }
      c.x = car.x;
      c.y = car.y + 1.45;
      c.z = car.z;
      c.group.visible = true;
      c.group.position.set(car.x - car.aimX * 0.45, car.y + 1.35, car.z - car.aimZ * 0.45);
      c.group.rotation.y += dt * 3.2;

      c.beacon.visible = true;
      c.dropRing.visible = false;
      c.beacon.position.set(car.x, car.y + 3.4 + Math.sin(envTime * 5) * 0.2, car.z);
      c.beacon.rotation.y += dt * 3.0;

      // Capture when carrier reaches their OWN Base Pad!
      const carrierBaseX = car.team === 1 ? -52.5 : 52.5;
      if (Math.hypot(car.x - carrierBaseX, car.z) < 4.0) {
        const pts = matchTimer <= 10 ? 20 : 10;
        teamScore[car.team] += pts;
        teamCaptures[car.team] += 1;
        c.state = 'home';
        c.carrier = null;
        c.x = c.homeX;
        c.y = c.homeY;
        c.z = c.homeZ;
        c.beacon.visible = false;
        sound.coreCapture();
        camShake = Math.max(camShake, 0.28);
        vibrate([45, 25, 80]);
        const dblTag = matchTimer <= 10 ? ' (2× LAST-SEC!)' : '';
        showCoreBanner(
          car.team === 1 ? `🏆 Pink captured Green Core! (+${pts})${dblTag}` : `💚 Green captured Pink Core! (+${pts})${dblTag}`,
          2.4
        );
        updateHUD();
        if (teamCaptures[1] >= WIN_CORES || teamCaptures[2] >= WIN_CORES) {
          endMatch();
          return;
        }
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
      clearPortals();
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
  if (dmgVignetteTimer > 0) {
    dmgVignetteTimer = Math.max(0, dmgVignetteTimer - dt);
  }
  if (teleportFlashTimer > 0) {
    teleportFlashTimer = Math.max(0, teleportFlashTimer - dt);
    if (teleportFlashEl) {
      teleportFlashEl.classList.remove('hidden');
      teleportFlashEl.style.opacity = Math.min(1, teleportFlashTimer / 0.45).toFixed(2);
      if (teleportFlashTimer <= 0) teleportFlashEl.classList.add('hidden');
    }
  }
  if (muzzleFlashTimer > 0) {
    muzzleFlashTimer -= dt;
    if (muzzleFlashTimer <= 0) muzzleFlashMesh.visible = false;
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

  // Update all players & bots
  for (const p of players) {
    if (p.respawnTimer > 0) {
      p.respawnTimer -= dt;
      if (p.isHuman) {
        respawnBanner.classList.remove('hidden');
        respawnSecs.textContent = Math.ceil(Math.max(0, p.respawnTimer));
        const ringFg = document.getElementById('respawn-ring-fg');
        if (ringFg) ringFg.style.strokeDashoffset = (125.6 * (1 - Math.max(0, p.respawnTimer) / 15.0)).toFixed(1);
        const specEl = document.getElementById('respawn-spec-label');
        if (specEl) {
          const mate = players.find((pl) => pl.team === p.team && !pl.isHuman && pl.respawnTimer <= 0);
          specEl.textContent = mate ? 'Spectating Teammate...' : 'Returning to Base...';
        }
      }
      if (p.respawnTimer <= 0) {
        p.x = p.spawnX;
        p.z = p.spawnZ;
        p.y = 0.85;
        p.vy = 0;
        p.hp = p.maxHp;
        p.ink = 100;
        p.spawnShieldTimer = 1.6;
        p.routeName = pickRandomRoute();
        p.routeStep = 0;
        p.group.visible = true;
        if (p.isHuman) {
          respawnBanner.classList.add('hidden');
          sound.respawn();
        }
      }
      continue;
    }

    if (p.portalCooldown > 0) p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    if (p.teleportPopTimer > 0) {
      p.teleportPopTimer = Math.max(0, p.teleportPopTimer - dt);
      const s = 1.0 - 0.45 * (p.teleportPopTimer / 0.45);
      p.group.scale.setScalar(s);
    } else {
      p.group.scale.setScalar(1);
    }

    if (p.hitFlashTimer > 0) {
      p.hitFlashTimer -= dt;
      for (const m of p.flashMats) {
        m.emissive.setHex(p.hitFlashTimer > 0 ? 0xffffff : 0x000000);
        m.emissiveIntensity = p.hitFlashTimer > 0 ? 0.85 : 0;
      }
    }

    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (p.bombCooldown > 0) p.bombCooldown -= dt;
    if (p.spawnShieldTimer > 0) p.spawnShieldTimer -= dt;
    if (p.pickupLockTimer > 0) p.pickupLockTimer -= dt;
    p.lastHurtTimer += dt;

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

    // Ink surface effects only when actually touching ground-level paint (ignore paint under ramps/decks!)
    const inkUnder = p.y <= 0.28 ? arena.getInkAt(p.x, p.z) : 0;
    const waveCfg = getWaveConfig();
    const isCarryingCore = Boolean(getCarriedCore(p));
    if (isCarryingCore) p.swimming = false;

    let speed = p.isHuman ? 9.9 : (p.team === 2 ? waveCfg.botSpeed : 8.4);
    let takingInkDamage = false;
    if (isCarryingCore) {
      if (inkUnder === p.team) speed *= 1.0;
      else if (inkUnder === 0) speed *= 0.84;
      else {
        speed *= 0.45;
        takingInkDamage = true;
        p.hp -= 10 * dt;
      }
      p.ink = Math.min(100, p.ink + 8 * dt);
    } else if (p.swimming && inkUnder === p.team) {
      // Balanced Swim: 13.8 speed for human & +9 HP/s heal only after 0.6s out of combat!
      speed = p.isHuman ? 13.8 : 11.6;
      p.ink = Math.min(100, p.ink + 42 * dt);
      if (p.lastHurtTimer > 0.6) {
        p.hp = Math.min(p.maxHp, p.hp + 9 * dt);
      }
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
        dmgVignetteTimer = 0.47;
        dmgVignetteTeam = inkUnder;
      }
      if (p.hp <= 0) damageActor(p, 999, { team: inkUnder, splats: 0, special: 0, isHuman: false });
    }
    if (p.isHuman) {
      if (dmgVignetteTimer > 0) {
        damageFlashEl.classList.remove('hidden');
        damageFlashEl.dataset.team = dmgVignetteTeam === 1 ? 'pink' : 'green';
        let vigOp = 1;
        if (dmgVignetteTimer < 0.38) {
          vigOp = dmgVignetteTimer > 0.05
            ? 0.35 + 0.65 * ((dmgVignetteTimer - 0.05) / 0.33)
            : (dmgVignetteTimer / 0.05) * 0.35;
        }
        damageFlashEl.style.opacity = Math.max(0, Math.min(1, vigOp)).toFixed(2);
      } else {
        damageFlashEl.classList.add('hidden');
      }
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

    // If a bot is blocked by a container/wall, smoothly steer around it (never jump in place!)
    if (!p.isHuman && Math.hypot(mx, mz) > 0.2) {
      const moved = Math.hypot(p.x - prevBotX, p.z - prevBotZ);
      if (moved < speed * dt * 0.28) {
        p.stuckTimer += dt;
        if (p.stuckTimer > 0.2) {
          p.avoidSign = -(p.avoidSign || 1);
          p.avoidTimer = 1.05;
          p.flankSign = -p.flankSign;
          p.strafeDir = -p.strafeDir;
          p.botStateTimer = 0;
          if (p.stuckTimer > 1.0) {
            p.routeName = pickRandomRoute();
            p.routeStep = Math.min(2, p.routeStep + 1);
            p.stuckTimer = 0;
          }
        }
      } else {
        p.stuckTimer = Math.max(0, p.stuckTimer - dt * 2);
      }
    }

    // Tiny, low, fast-fading liquid splash streaks ONLY when running through painted ink!
    if (inkUnder !== 0 && Math.hypot(mx, mz) > 0.25 && p.grounded && Math.random() < 0.24) {
      spawnFootSplash(p.x - mx * 0.32, p.y + 0.05, p.z - mz * 0.32, TEAM_COLORS[inkUnder].hex, mx, mz);
    }

    // Update 3D Mesh, Weighty Run Cycle, Turn-Banking Lean, Gun Recoil & Live Ink Tank
    p.group.position.set(p.x, p.y, p.z);
    const curAimYaw = Math.atan2(p.aimX, p.aimZ);
    let dAimYaw = curAimYaw - p.prevAimYaw;
    if (dAimYaw > Math.PI) dAimYaw -= Math.PI * 2;
    if (dAimYaw < -Math.PI) dAimYaw += Math.PI * 2;
    p.prevAimYaw = curAimYaw;
    const turnRate = dt > 0.001 ? dAimYaw / dt : 0;

    p.group.rotation.y = curAimYaw;
    const isSwimVis = p.swimming && inkUnder === p.team;
    if (p.isHuman && isSwimVis !== prevHumanSwim) {
      prevHumanSwim = isSwimVis;
      sound.transform(isSwimVis);
    }
    p.standing.visible = !isSwimVis;
    p.swimBlob.visible = isSwimVis;

    const moveMag = Math.hypot(mx, mz);
    // Strafe + turning lean for grounded weight
    const rightX = -p.aimZ;
    const rightZ = p.aimX;
    const strafeAmt = mx * rightX + mz * rightZ;
    const targetLean = Math.max(-0.26, Math.min(0.26, -strafeAmt * 0.18 + turnRate * 0.045));
    p.bodyPivot.rotation.z += (targetLean - p.bodyPivot.rotation.z) * Math.min(1, dt * 12);

    if (moveMag > 0.1 && p.grounded) {
      p.walkPhase += dt * (speed * 1.55);
      const swing = Math.sin(p.walkPhase);
      p.leftFoot.position.z = 0.04 + swing * 0.36;
      p.leftFoot.position.y = Math.max(0, swing) * 0.14;
      p.rightFoot.position.z = 0.04 - swing * 0.36;
      p.rightFoot.position.y = Math.max(0, -swing) * 0.14;
      p.bodyPivot.position.y = Math.abs(Math.cos(p.walkPhase)) * 0.16;
      p.bodyPivot.rotation.x = 0.16 - p.gunRecoil * 0.32;
    } else {
      p.leftFoot.position.z *= 0.82;
      p.leftFoot.position.y *= 0.82;
      p.rightFoot.position.z *= 0.82;
      p.rightFoot.position.y *= 0.82;
      p.bodyPivot.position.y *= 0.82;
      p.bodyPivot.rotation.x = -p.gunRecoil * 0.32;
    }

    if (p.gunRecoil > 0) p.gunRecoil = Math.max(0, p.gunRecoil - dt * 1.6);
    p.gunPivot.position.z = 0.2 - p.gunRecoil;
    p.inkLiquid.scale.y = Math.max(0.02, p.ink / 100);

    if (!p.isHuman && p.hpGroup) {
      const hpRatio = Math.max(0.01, p.hp / p.maxHp);
      p.hpFill.scale.x = hpRatio;
      p.hpFill.position.x = -(1 - hpRatio) * 0.4;
      if (p.nameTag) p.nameTag.visible = lockedEnemy === p;
      p.hpGroup.lookAt(camera.position);
    }
  }

  // Update Both Team Cores (Pink Base & Green Base) & Random Portals
  updateTeamCores(dt);
  updatePortals(dt);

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

  // Update Splash Particles (fast shrink/fade for footstep streaks)
  for (let i = splashParticles.length - 1; i >= 0; i--) {
    const sp = splashParticles[i];
    sp.life -= dt;
    sp.vy -= 18 * dt;
    sp.mesh.position.x += sp.vx * dt;
    sp.mesh.position.y += sp.vy * dt;
    sp.mesh.position.z += sp.vz * dt;
    if (sp.shrink) sp.mesh.scale.multiplyScalar(0.84);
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

  const spectateMate = humanPlayer.respawnTimer > 0
    ? players.find((pl) => pl.team === humanPlayer.team && !pl.isHuman && pl.respawnTimer <= 0)
    : null;
  const camTarget = spectateMate || humanPlayer;
  const activeYaw = spectateMate ? Math.atan2(spectateMate.aimZ, spectateMate.aimX) : camYaw;

  const effPitch = Math.max(-0.68, Math.min(0.42, spectateMate ? -0.12 : camPitch));
  const fx = Math.cos(activeYaw);
  const fz = Math.sin(activeYaw);
  const rx = -Math.sin(activeYaw);
  const rz = Math.cos(activeYaw);

  const camDist = 9.0 + swimCamBlend * 2.0;
  const shoulderOffset = 1.25 * (1 - swimCamBlend * 0.35);
  const camHeight = 3.25 + swimCamBlend * 0.65 - Math.sin(effPitch) * 1.6;

  let targetCamX = Math.max(-ARENA_HALF_X - 3.5, Math.min(ARENA_HALF_X + 3.5, camTarget.x - fx * camDist + rx * shoulderOffset));
  let targetCamZ = Math.max(-ARENA_HALF_Z - 3.5, Math.min(ARENA_HALF_Z + 3.5, camTarget.z - fz * camDist + rz * shoulderOffset));
  let targetCamY = Math.max(1.0, camTarget.y + camHeight);

  // Spring-arm camera collision: pull camera in front of containers/walls so it never clips inside objects!
  const camOriginY = camTarget.y + 1.25;
  const camWallHit = arena.segmentHitsObstacle(camTarget.x, camOriginY, camTarget.z, targetCamX, targetCamY, targetCamZ);
  if (camWallHit && camWallHit.t < 0.98) {
    const safeT = Math.max(0.28, camWallHit.t * 0.86);
    targetCamX = camTarget.x + (targetCamX - camTarget.x) * safeT;
    targetCamY = camOriginY + (targetCamY - camOriginY) * safeT;
    targetCamZ = camTarget.z + (targetCamZ - camTarget.z) * safeT;
  }

  // Move camera cleanly FIRST (without recoil/kick/shake) so raycast aiming never jitters or drifts!
  camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 24);
  camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 24);
  camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 24);
  arena.setCameraPos(camera.position.x, camera.position.y, camera.position.z);

  const lookX = camTarget.x + fx * 12 + rx * 0.55;
  const lookY = camTarget.y + 0.95 + Math.sin(effPitch) * 8.0;
  const lookZ = camTarget.z + fz * 12 + rz * 0.55;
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

  // Off-screen Enemy Arrows (pooled DOM nodes so zero 60fps innerHTML thrashing on mobile!)
  const projVec = new THREE.Vector3();
  const wView = window.innerWidth;
  const hView = window.innerHeight;
  if (enemyArrowsEl) {
    while (enemyArrowsEl.children.length < 6) {
      const d = document.createElement('div');
      d.className = 'enemy-arrow';
      d.textContent = '▲';
      d.style.display = 'none';
      enemyArrowsEl.appendChild(d);
    }
    let idx = 0;
    for (const p of players) {
      if (p.team === humanPlayer.team || p.respawnTimer > 0) continue;
      projVec.set(p.x, p.y + 1.2, p.z).project(camera);
      const behind = projVec.z > 1;
      const sx = (behind ? -projVec.x : projVec.x) * 0.5 + 0.5;
      const sy = (behind ? projVec.y : -projVec.y) * 0.5 + 0.5;
      if ((behind || sx < 0.04 || sx > 0.96 || sy < 0.08 || sy > 0.92) && idx < 6) {
        const cx = Math.max(24, Math.min(wView - 24, sx * wView));
        const cy = Math.max(58, Math.min(hView - 28, sy * hView));
        const ang = (Math.atan2(cy - hView * 0.5, cx - wView * 0.5) * 180) / Math.PI + 90;
        const el = enemyArrowsEl.children[idx++];
        el.style.display = 'flex';
        el.style.left = `${cx - 12}px`;
        el.style.top = `${cy - 12}px`;
        el.style.transform = `rotate(${ang.toFixed(0)}deg)`;
      }
    }
    for (let k = idx; k < enemyArrowsEl.children.length; k++) {
      enemyArrowsEl.children[k].style.display = 'none';
    }
  }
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
  }
  const inkPct = Math.round(humanPlayer.ink);
  hudInk.textContent = `${inkPct}%`;
  const inkFillEl = document.getElementById('hud-ink-fill');
  if (inkFillEl) inkFillEl.style.width = `${inkPct}%`;
  const avatarEl = document.getElementById('hud-avatar');
  if (avatarEl) avatarEl.textContent = selectedChar === 'croc' ? '🐊' : '🦆';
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

  // Two-Core status icon & Compass arrow (points to Base if carrying, else to Enemy Core!)
  const humanCarrying = Boolean(getCarriedCore(humanPlayer));
  const greenCore = teamCores[2];
  const pinkCore = teamCores[1];
  if (hudCoreStatusEl) {
    if (humanCarrying) hudCoreStatusEl.textContent = '🏃🩷';
    else if (pinkCore.state === 'carried') hudCoreStatusEl.textContent = '🚨💚';
    else if (greenCore.state === 'carried') hudCoreStatusEl.textContent = '🩷⚔️';
    else hudCoreStatusEl.textContent = '⚔️';
  }
  btnSwim.disabled = humanCarrying;
  btnSwim.style.opacity = humanCarrying ? '0.4' : '1';
  if (coreCompassEl && compassArrowEl && compassLabelEl) {
    const compassActive = humanCarrying || pinkCore.state === 'carried' || greenCore.state === 'carried' || greenCore.state === 'dropped';
    coreCompassEl.classList.toggle('hidden', !compassActive);
    const targetX = humanCarrying ? -52.5 : (pinkCore.state === 'carried' ? pinkCore.x : greenCore.x);
    const targetZ = humanCarrying ? 0 : (pinkCore.state === 'carried' ? pinkCore.z : greenCore.z);
    const worldAng = Math.atan2(targetZ - humanPlayer.z, targetX - humanPlayer.x);
    const relDeg = ((worldAng - camYaw) * 180) / Math.PI - 90;
    compassArrowEl.style.transform = `rotate(${relDeg.toFixed(1)}deg)`;
    compassLabelEl.textContent = humanCarrying ? 'BASE!' : (pinkCore.state === 'carried' ? 'DEFEND' : 'STEAL');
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

let portals = [];
let portalSpawnTimer = 20;

const PORTAL_LANDING_POINTS = [
  { x: -46, z: -22 },
  { x: -46, z: 22 },
  { x: -24, z: -22 },
  { x: -24, z: 22 },
  { x: 0, z: -23 },
  { x: 0, z: 23 },
  { x: 24, z: -22 },
  { x: 24, z: 22 },
  { x: 46, z: -22 },
  { x: 46, z: 22 },
];

function isSafePortalSpot(x, z) {
  for (const ob of arena.obstacles) {
    if (x >= ob.minX - 1.3 && x <= ob.maxX + 1.3 && z >= ob.minZ - 1.3 && z <= ob.maxZ + 1.3) {
      return false;
    }
  }
  return true;
}

function clearPortals() {
  for (const pt of portals) {
    if (pt.group) scene.remove(pt.group);
  }
  portals = [];
}

function spawnLandingRing(x, z) {
  const grp = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.45, 32),
    new THREE.MeshBasicMaterial({ color: 0x00f5ff, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  const goldRing = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.75, 28),
    new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
  );
  goldRing.rotation.x = -Math.PI / 2;
  grp.add(ring);
  grp.add(goldRing);
  const y = arena.getFloorHeightAt(x, z) + 0.09;
  grp.position.set(x, y, z);
  scene.add(grp);
  spawnSplash(x, y + 0.8, z, 0x00f5ff, 8);
  spawnSplash(x, y + 0.8, z, 0xfde047, 6);
  portals.push({ type: 'landing', group: grp, ring, goldRing, timer: 0.6 });
}

function spawnRandomPortal() {
  const candidates = players.filter((p) => p.respawnTimer <= 0 && p.portalCooldown <= 0 && !getCarriedCore(p));
  if (candidates.length === 0) return;
  let target = null;
  if (humanPlayer && candidates.includes(humanPlayer) && Math.random() < 0.5) {
    target = humanPlayer;
  } else {
    const nearHuman = humanPlayer
      ? candidates.filter((p) => Math.hypot(p.x - humanPlayer.x, p.z - humanPlayer.z) < 30)
      : [];
    const pool = nearHuman.length > 0 ? nearHuman : candidates;
    target = pool[Math.floor(Math.random() * pool.length)];
  }
  const floorY = arena.getFloorHeightAt(target.x, target.z) + 0.08;

  const grp = new THREE.Group();
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.55, 32),
    new THREE.MeshBasicMaterial({ color: 0x00f5ff, side: THREE.DoubleSide, transparent: true, opacity: 0.96, depthWrite: false })
  );
  outerRing.rotation.x = -Math.PI / 2;
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 1.08, 32),
    new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false })
  );
  innerRing.rotation.x = -Math.PI / 2;
  const vortexCol = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.4, 5.2, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x00f5ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
  );
  vortexCol.position.y = 2.6;
  const orbs = [];
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: k % 2 === 0 ? 0x00f5ff : 0xfde047 })
    );
    orb.position.set(Math.cos(ang) * 1.35, 0.35, Math.sin(ang) * 1.35);
    grp.add(orb);
    orbs.push(orb);
  }
  grp.add(outerRing);
  grp.add(innerRing);
  grp.add(vortexCol);
  grp.position.set(target.x, floorY, target.z);
  scene.add(grp);

  if (target.isHuman) {
    showCoreBanner('🌀 PORTAL LOCKING ON! Run out to dodge!', 1.5);
  }
  if (target.isHuman || Math.hypot(target.x - humanPlayer.x, target.z - humanPlayer.z) < 32) {
    sound.portalCharge();
  }
  portals.push({
    type: 'warp',
    state: 'warning', // 'warning' | 'active'
    target,
    x: target.x,
    y: floorY,
    z: target.z,
    warningTimer: 1.5,
    activeTimer: 3.5,
    group: grp,
    outerRing,
    innerRing,
    vortexCol,
    orbs,
  });
}

function updatePortals(dt) {
  portalSpawnTimer -= dt;
  if (portalSpawnTimer <= 0) {
    portalSpawnTimer = 18 + Math.random() * 7; // 2-3 portals per minute
    spawnRandomPortal();
  }

  for (let i = portals.length - 1; i >= 0; i--) {
    const pt = portals[i];
    if (pt.type === 'landing') {
      pt.timer -= dt;
      const op = Math.max(0, pt.timer / 0.6);
      pt.ring.material.opacity = op;
      if (pt.goldRing) pt.goldRing.material.opacity = op;
      pt.group.scale.setScalar(1.0 + (0.6 - pt.timer) * 1.2);
      if (pt.timer <= 0) {
        scene.remove(pt.group);
        portals.splice(i, 1);
      }
      continue;
    }

    pt.group.rotation.y += dt * (pt.state === 'warning' ? 4.5 : 9.0);
    if (pt.state === 'warning') {
      pt.warningTimer -= dt;
      const prog = Math.min(1, 1 - pt.warningTimer / 1.5);
      // Contracting gold charge-up ring + rising cyan vortex column
      pt.innerRing.scale.setScalar(1.1 - prog * 0.85);
      pt.vortexCol.material.opacity = 0.14 + prog * 0.45;
      pt.vortexCol.scale.set(1.15 - prog * 0.3, 1, 1.15 - prog * 0.3);
      if (pt.orbs) {
        pt.orbs.forEach((o, idx) => { o.position.y = 0.25 + prog * 1.4 + Math.sin(envTime * 10 + idx) * 0.15; });
      }
      if (pt.warningTimer <= 0) {
        const tgt = pt.target;
        const stillInside = tgt && tgt.respawnTimer <= 0 && Math.hypot(tgt.x - pt.x, tgt.z - pt.z) <= 1.85;
        if (!stillInside) {
          scene.remove(pt.group);
          portals.splice(i, 1);
          continue;
        }
        const carried = getCarriedCore(tgt);
        if (carried) {
          carried.state = 'dropped';
          carried.carrier = null;
          carried.x = pt.x;
          carried.y = pt.y + 1.0;
          carried.z = pt.z;
          carried.vx = 0;
          carried.vy = 4.0;
          carried.vz = 0;
          carried.pickupGrace = 0.45;
          carried.returnTimer = 10.0;
          sound.coreDrop();
        }
        // Departure electric cyan + gold burst
        spawnSplash(pt.x, pt.y + 0.9, pt.z, 0x00f5ff, 12);
        spawnSplash(pt.x, pt.y + 1.1, pt.z, 0xfde047, 8);
        const safeOpts = PORTAL_LANDING_POINTS.filter((lp) => Math.hypot(lp.x - pt.x, lp.z - pt.z) > 18 && isSafePortalSpot(lp.x, lp.z));
        const dest = safeOpts.length > 0 ? safeOpts[Math.floor(Math.random() * safeOpts.length)] : PORTAL_LANDING_POINTS[0];
        tgt.x = dest.x;
        tgt.z = dest.z;
        tgt.y = arena.getFloorHeightAt(dest.x, dest.z) + 0.85;
        tgt.vy = 5.0;
        tgt.teleportPopTimer = 0.5;
        tgt.portalCooldown = 15 + Math.random() * 5;
        spawnLandingRing(dest.x, dest.z);
        if (tgt.isHuman) {
          teleportFlashTimer = 0.65;
          camFovOffset = 14;
          showCoreBanner('⚡ TELEPORTED!', 1.2);
          vibrate([25, 15, 35]);
        }
        sound.portalWarp();

        pt.state = 'active';
        pt.outerRing.material.color.setHex(0xfde047);
        pt.innerRing.material.color.setHex(0x00f5ff);
        pt.innerRing.material.opacity = 0.9;
        pt.vortexCol.material.color.setHex(0xfde047);
        pt.vortexCol.material.opacity = 0.52;
      }
    } else if (pt.state === 'active') {
      pt.activeTimer -= dt;
      pt.innerRing.scale.setScalar(0.85 + Math.sin(envTime * 16) * 0.2);
      pt.vortexCol.material.opacity = Math.max(0, 0.52 * (pt.activeTimer / 3.5));
      if (pt.activeTimer <= 0) {
        scene.remove(pt.group);
        portals.splice(i, 1);
      }
    }
  }
}

function updateHUD() {
  updateFastHUD();
  const sc = getCombinedTeamScores();
  hudBluePct.textContent = `${sc.pinkPct}% (${teamCaptures[1]}/${WIN_CORES})`;
  hudOrangePct.textContent = `${sc.greenPct}% (${teamCaptures[2]}/${WIN_CORES})`;
  const sum = sc.p1Total + sc.p2Total;
  const pinkShare = sum > 0 ? (sc.p1Total / sum) * 100 : 50;
  turfFillBlue.style.width = `${pinkShare}%`;
  turfFillOrange.style.width = `${100 - pinkShare}%`;
  arena.renderMinimap(minimapCtx, players, [teamCores[1], teamCores[2]]);
}

function endMatch() {
  mode = 'ended';
  sound.stopMusic();
  const sc = getCombinedTeamScores();
  const pinkWon = teamCaptures[1] !== teamCaptures[2]
    ? teamCaptures[1] > teamCaptures[2]
    : (sc.p1Total !== sc.p2Total ? sc.p1Total > sc.p2Total : sc.pinkPct >= sc.greenPct);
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

  clearPortals();
  countdownOverlayEl.classList.add('hidden');
  dmgDirWrapEl.classList.add('hidden');

  hudEl.classList.add('hidden');
  touchUiEl.classList.add('hidden');
  crosshairEl.classList.add('hidden');
  coreCompassEl.classList.add('hidden');
  enemyArrowsEl.classList.add('hidden');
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
  ads.hideMenuBanner();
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
  ads.hideMenuBanner();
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
  enemyArrowsEl.classList.add('hidden');
  killFeedEl.classList.add('hidden');
  dmgPopupsEl.classList.add('hidden');
  waveBanner.classList.add('hidden');
  minimapCanvas.classList.add('hidden');
  damageFlashEl.classList.add('hidden');
  lowHpSplatsEl.classList.add('hidden');
  respawnBanner.classList.add('hidden');
  clearPortals();
  countdownOverlayEl.classList.add('hidden');
  dmgDirWrapEl.classList.add('hidden');
  aimReticle.visible = false;
  aimLine.visible = false;
  overlayEl.classList.remove('hidden');
  pauseCard.classList.add('hidden');
  settingsCard.classList.add('hidden');
  endCard.classList.add('hidden');
  menuCard.classList.remove('hidden');
  ads.hideMenuBanner();
}

// Settings UI Wiring
const optTouchSens = document.getElementById('opt-touch-sens');
const optGyroSens = document.getElementById('opt-gyro-sens');
const optBtnScale = document.getElementById('opt-btn-scale');
const valTouchSens = document.getElementById('val-touch-sens');
const valGyroSens = document.getElementById('val-gyro-sens');
const valBtnScale = document.getElementById('val-btn-scale');
const valGfx = document.getElementById('val-gfx');

function syncSettingsUI() {
  optTouchSens.value = settings.touchSens;
  optGyroSens.value = settings.gyroSens;
  if (optBtnScale) optBtnScale.value = settings.btnScale || 1.0;
  valTouchSens.textContent = `${settings.touchSens.toFixed(1)}x`;
  valGyroSens.textContent = `${settings.gyroSens.toFixed(1)}x`;
  if (valBtnScale) valBtnScale.textContent = `${(settings.btnScale || 1.0).toFixed(2)}x`;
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
if (optBtnScale) {
  optBtnScale.addEventListener('input', () => {
    settings.btnScale = parseFloat(optBtnScale.value);
    valBtnScale.textContent = `${settings.btnScale.toFixed(2)}x`;
    applyButtonScale();
    saveSettings();
  });
}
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
