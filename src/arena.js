import * as THREE from './lib/three.module.min.js';

export const ARENA_W = 96; // X: -48 .. +48 (Pink -X to Green +X)
export const ARENA_D = 56; // Z: -28 .. +28 (Left -Z to Right +Z)
export const ARENA_HALF_X = ARENA_W / 2;
export const ARENA_HALF_Z = ARENA_D / 2;
export const ARENA_HALF = ARENA_HALF_X;

const SPLAT_W = 1024;
const SPLAT_H = 600;
const BUMP_W = 512;
const BUMP_H = 300;
const GRID_X = 128;
const GRID_Z = 76;

export const TEAM_COLORS = {
  1: { hex: 0xff2e93, css: '#ff2e93', lightCss: '#fbcfe8', rimCss: '#9d174d', name: 'Pink' },
  2: { hex: 0x22d35a, css: '#22d35a', lightCss: '#bbf7d0', rimCss: '#15803d', name: 'Green' },
};

function createChainLinkTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardStripeTex(repeatX = 24) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(64, 0);
  ctx.lineTo(32, 64);
  ctx.lineTo(-32, 64);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(128, 0);
  ctx.lineTo(96, 64);
  ctx.lineTo(32, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArena(scene) {
  // 0. Atmospheric Unlit Gradient Sky Dome + Glowing Sun (follows camera, matched 1:1 to fog!)
  const sunDir = new THREE.Vector3(42, 68, 32).normalize();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(340, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x0284c7) },
        uMidColor: { value: new THREE.Color(0x38bdf8) },
        uHorizonColor: { value: new THREE.Color(0xbae6fd) },
        uSunDir: { value: sunDir },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          sky = mix(sky, uTopColor, smoothstep(0.28, 0.85, h));
          float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
          sky += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 14.0) * 0.48;
          sky += vec3(1.0, 0.98, 0.88) * smoothstep(0.9965, 0.9992, sunAmt) * 1.1;
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  // 1. Splat Color, Raised Liquid Bump & Wet Roughness Canvases
  const splatCanvas = document.createElement('canvas');
  splatCanvas.width = SPLAT_W;
  splatCanvas.height = SPLAT_H;
  const splatCtx = splatCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = BUMP_W;
  bumpCanvas.height = BUMP_H;
  const bumpCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = BUMP_W;
  roughCanvas.height = BUMP_H;
  const roughCtx = roughCanvas.getContext('2d');

  const territoryGrid = new Uint8Array(GRID_X * GRID_Z);
  const obstacleMeshes = [];
  let gfxLevel = 'high';
  let splatDirty = false;
  let bumpDirty = false;
  let roughDirty = false;
  let texFlushTimer = 0;

  // Pool of real 3D raised glossy paint puddles
  const MAX_MOUNDS = 520;
  const puddlePts = [];
  for (let i = 0; i <= 10; i++) {
    const r = 1 - i / 10;
    const h = Math.pow(Math.cos(r * Math.PI * 0.5), 1.65);
    puddlePts.push(new THREE.Vector2(r, h));
  }
  const moundGeo = new THREE.LatheGeometry(puddlePts, 24);
  const moundMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const moundInst = new THREE.InstancedMesh(moundGeo, moundMat, MAX_MOUNDS);
  moundInst.receiveShadow = true;
  moundInst.frustumCulled = false;
  scene.add(moundInst);

  const moundPool = [];
  let moundCursor = 0;
  const moundDummy = new THREE.Object3D();
  const teamThreeColors = {
    1: new THREE.Color(TEAM_COLORS[1].hex),
    2: new THREE.Color(TEAM_COLORS[2].hex),
  };

  function clearMounds() {
    moundPool.length = 0;
    moundCursor = 0;
    moundDummy.position.set(0, -10, 0);
    moundDummy.scale.set(0, 0, 0);
    moundDummy.updateMatrix();
    for (let i = 0; i < MAX_MOUNDS; i++) {
      moundInst.setMatrixAt(i, moundDummy.matrix);
      moundInst.setColorAt(i, teamThreeColors[1]);
    }
    moundInst.instanceMatrix.needsUpdate = true;
    if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;
  }

  function worldToUV(wx, wz) {
    return {
      u: (wx + ARENA_HALF_X) / ARENA_W,
      v: (wz + ARENA_HALF_Z) / ARENA_D,
    };
  }

  function drawYellowHatch(ctx2d, wx, wz, wMeters, dMeters) {
    const { u, v } = worldToUV(wx, wz);
    const x = u * SPLAT_W - (wMeters / ARENA_W) * SPLAT_W * 0.5;
    const y = v * SPLAT_H - (dMeters / ARENA_D) * SPLAT_H * 0.5;
    const pw = (wMeters / ARENA_W) * SPLAT_W;
    const ph = (dMeters / ARENA_D) * SPLAT_H;
    ctx2d.save();
    ctx2d.strokeStyle = 'rgba(234, 179, 8, 0.55)';
    ctx2d.lineWidth = 3;
    ctx2d.strokeRect(x, y, pw, ph);
    ctx2d.beginPath();
    ctx2d.rect(x, y, pw, ph);
    ctx2d.clip();
    for (let d = -ph; d < pw + ph; d += 18) {
      ctx2d.beginPath();
      ctx2d.moveTo(x + d, y);
      ctx2d.lineTo(x + d - ph, y + ph);
      ctx2d.stroke();
    }
    ctx2d.restore();
  }

  function resetSplat() {
    territoryGrid.fill(0);
    splatCtx.fillStyle = '#d6dfe9';
    splatCtx.fillRect(0, 0, SPLAT_W, SPLAT_H);

    // Concrete deck expansion joints
    splatCtx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
    splatCtx.lineWidth = 2;
    for (let i = 0; i <= 16; i++) {
      const px = (i / 16) * SPLAT_W;
      splatCtx.beginPath();
      splatCtx.moveTo(px, 0);
      splatCtx.lineTo(px, SPLAT_H);
      splatCtx.stroke();
    }
    for (let j = 0; j <= 10; j++) {
      const py = (j / 10) * SPLAT_H;
      splatCtx.beginPath();
      splatCtx.moveTo(0, py);
      splatCtx.lineTo(SPLAT_W, py);
      splatCtx.stroke();
    }

    // Yellow harbor caution hatch zones matching Map 1 render
    drawYellowHatch(splatCtx, -8, -23.5, 9, 5.5);
    drawYellowHatch(splatCtx, 8, -23.5, 9, 5.5);
    drawYellowHatch(splatCtx, 0, -23.5, 6, 5.5);
    splatTex.needsUpdate = true;

    bumpCtx.fillStyle = '#202020';
    bumpCtx.fillRect(0, 0, BUMP_W, BUMP_H);
    bumpTex.needsUpdate = true;

    roughCtx.fillStyle = '#d8d8d8';
    roughCtx.fillRect(0, 0, BUMP_W, BUMP_H);
    roughTex.needsUpdate = true;

    clearMounds();

    for (const ob of obstacleMeshes) {
      ob.ctx.fillStyle = ob.baseColor;
      ob.ctx.fillRect(0, 0, 256, 256);
      for (let x = 6; x < 256; x += 22) {
        ob.ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ob.ctx.fillRect(x, 0, 6, 256);
        ob.ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ob.ctx.fillRect(x + 6, 0, 3, 256);
      }
      ob.ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ob.ctx.lineWidth = 8;
      ob.ctx.strokeRect(4, 4, 248, 248);
      ob.tex.needsUpdate = true;
    }
  }

  const splatTex = new THREE.CanvasTexture(splatCanvas);
  splatTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  const roughTex = new THREE.CanvasTexture(roughCanvas);

  // Main Paintable Harbor Pier Deck (96m x 56m)
  const floorGeo = new THREE.PlaneGeometry(ARENA_W, ARENA_D);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: splatTex,
    bumpMap: bumpTex,
    bumpScale: 0.48,
    roughnessMap: roughTex,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.12,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  scene.add(floor);

  // Outer Concrete Pier Apron + Black/Yellow Hazard Curb Rim
  const pierOuterW = ARENA_W + 14;
  const pierOuterD = ARENA_D + 16;
  const pierBase = new THREE.Mesh(
    new THREE.BoxGeometry(pierOuterW, 2.2, pierOuterD),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 })
  );
  pierBase.position.y = -1.12;
  pierBase.receiveShadow = true;
  scene.add(pierBase);

  const stripeTexLong = createHazardStripeTex(32);
  const stripeTexShort = createHazardStripeTex(20);
  const curbMatLong = new THREE.MeshStandardMaterial({ map: stripeTexLong, roughness: 0.5 });
  const curbMatShort = new THREE.MeshStandardMaterial({ map: stripeTexShort, roughness: 0.5 });
  for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(pierOuterW, 0.35, 0.8), curbMatLong);
    c.position.set(0, 0.15, sz * (pierOuterD / 2 - 0.4));
    scene.add(c);
  }
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, pierOuterD), curbMatShort);
    c.position.set(sx * (pierOuterW / 2 - 0.4), 0.15, 0);
    scene.add(c);
  }

  // Mooring Bollards along outer pier edge
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.3 });
  for (let bx = -44; bx <= 44; bx += 11) {
    for (const sz of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.75, 10), bollardMat);
      b.position.set(bx, 0.38, sz * (pierOuterD / 2 - 1.3));
      b.castShadow = true;
      scene.add(b);
    }
  }

  // Sparkling Ocean Water
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(480, 480, 24, 24).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.09, metalness: 0.32 })
  );
  ocean.position.y = -1.75;
  scene.add(ocean);

  // Neighboring Quay Piers + Giant Red & Blue Harbor Gantry Cranes
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
  for (const sz of [-1, 1]) {
    const quay = new THREE.Mesh(new THREE.BoxGeometry(150, 2.4, 28), quayMat);
    quay.position.set(0, -1.1, sz * 66);
    scene.add(quay);
  }

  function createGantryCrane(x, z, rotY, colorHex) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.25 });
    for (const lx of [-3.5, 3.5]) {
      for (const lz of [-2.5, 2.5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18, 1.1), mat);
        leg.position.set(lx, 9, lz);
        g.add(leg);
      }
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 28), mat);
    boom.position.set(0, 18, -6);
    g.add(boom);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.8, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    cab.position.set(0, 14.5, -3);
    g.add(cab);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  }
  createGantryCrane(26, -60, 0, 0xea580c);
  createGantryCrane(-28, 60, Math.PI, 0x0284c7);

  // Floating Harbor Buoy Chains across the water channels
  const buoyMats = [
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  ];
  const buoys = [];
  for (const sz of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const bz = sz * (36 + i * 1.5);
      const bx = 38;
      const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 10), buoyMats[i % 3]);
      bm.rotation.x = Math.PI / 2;
      bm.position.set(bx, -1.5, bz);
      scene.add(bm);
      buoys.push({ mesh: bm, phase: i * 0.6 + sz });
    }
  }

  // Moored Harbor Boats
  const boats = [];
  function createBoat(x, z, rotY, hullColor) {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 2.0, 11.2),
      new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.5 })
    );
    hull.position.y = 0.4;
    bg.add(hull);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.2, 3.6),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    cabin.position.set(0, 2.4, -1.6);
    bg.add(cabin);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.3, 4.0),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
    );
    roof.position.set(0, 3.6, -1.6);
    bg.add(roof);
    bg.position.set(x, -0.8, z);
    bg.rotation.y = rotY;
    scene.add(bg);
    boats.push({ mesh: bg, baseY: -0.8, phase: x * 0.1 + z * 0.05 });
  }
  createBoat(-14, -47, Math.PI / 2, 0xea580c);
  createBoat(16, 47, -Math.PI / 2, 0x0f766e);

  // Fluffy Drifting Clouds
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    const s = 1.9 + (i % 3) * 0.7;
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s * (p === 1 ? 1.3 : 0.95), 8, 8), cloudMat);
      puff.position.set((p - 1) * s * 1.1, p === 1 ? 0.5 : 0, 0);
      puff.scale.y = 0.65;
      cg.add(puff);
    }
    cg.position.set(-110 + i * 32, 28 + (i % 3) * 5, -75 - (i % 2) * 25);
    scene.add(cg);
    clouds.push({ mesh: cg, speed: 1.2 + (i % 3) * 0.4 });
  }

  // Chain-Link Perimeter Fences & Metal Posts around Playable Arena
  const chainTex = createChainLinkTex();
  const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.3 });

  function addFenceSegment(x, z, len, isAlongX) {
    const tex = chainTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(len / 3)), 1);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.6,
    });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.4), mat);
    f.position.set(x, 1.2, z);
    if (!isAlongX) f.rotation.y = Math.PI / 2;
    scene.add(f);

    const steps = Math.max(2, Math.round(len / 8));
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps - 0.5) * len;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.5, 8), fencePostMat);
      post.position.set(isAlongX ? x + t : x, 1.25, isAlongX ? z : z + t);
      scene.add(post);
    }
  }
  addFenceSegment(0, -ARENA_HALF_Z, ARENA_W, true);
  addFenceSegment(0, ARENA_HALF_Z, ARENA_W, true);
  addFenceSegment(-ARENA_HALF_X, 0, ARENA_D, false);
  addFenceSegment(ARENA_HALF_X, 0, ARENA_D, false);

  // Team Spawn Banners & Harbor Streetlamps
  const flags = [];
  function createFlag(x, z, colorHex) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 5.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.4, roughness: 0.4 })
    );
    pole.position.set(x, 2.6, z);
    scene.add(pole);

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.8, 1.2),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.22 })
    );
    flag.position.set(x, 4.4, z + 0.65);
    scene.add(flag);
    flags.push({ mesh: flag, phase: x + z });
  }
  createFlag(-ARENA_HALF_X - 0.2, -9, 0xff2e93);
  createFlag(-ARENA_HALF_X - 0.2, 9, 0xff2e93);
  createFlag(ARENA_HALF_X + 0.2, -9, 0x22d35a);
  createFlag(ARENA_HALF_X + 0.2, 9, 0x22d35a);

  // Decorative Outer Pier Containers (outside the fence, matching render!)
  const outerCrateSpecs = [
    { x: -30, z: -31.5, w: 5.5, h: 2.8, d: 2.8, color: 0xd97706 },
    { x: -12, z: 31.5, w: 5.5, h: 2.8, d: 2.8, color: 0x0284c7 },
    { x: 14, z: -31.5, w: 5.5, h: 2.8, d: 2.8, color: 0xbe123c },
    { x: 28, z: 31.5, w: 5.5, h: 2.8, d: 2.8, color: 0xb45309 },
  ];
  for (const oc of outerCrateSpecs) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(oc.w, oc.h, oc.d),
      new THREE.MeshStandardMaterial({ color: oc.color, roughness: 0.5 })
    );
    m.position.set(oc.x, oc.h / 2, oc.z);
    m.castShadow = true;
    scene.add(m);
  }

  // Paintable Playable Arena Obstacles matching exact Map 1 3-Lane Blueprint!
  // Left Lane (-Z): 4 wide container cover rows (each paired visually)
  // Middle Lane (Z ~ 0): 4 small container pairs + 2 mid-flank containers + 2-tier center stack + spawn half-walls
  const obstacleSpecs = [
    // Left Lane (-Z): Pink side wide cover rows
    { x: -24, z: -19.5, w: 3.2, h: 2.8, d: 8.6, color: '#0369a1' },
    { x: -14, z: -16.5, w: 3.2, h: 2.8, d: 8.6, color: '#be123c' },
    // Left Lane (-Z): Green side wide cover rows
    { x: 14, z: -16.5, w: 3.2, h: 2.8, d: 8.6, color: '#b45309' },
    { x: 24, z: -19.5, w: 3.2, h: 2.8, d: 8.6, color: '#0369a1' },

    // Middle Lane: 2 small container pairs on Pink half
    { x: -18, z: -5.5, w: 3.2, h: 2.5, d: 3.6, color: '#0f766e' },
    { x: -18, z: 5.5, w: 3.2, h: 2.5, d: 3.6, color: '#d97706' },
    // Middle Lane: 2 small container pairs on Green half
    { x: 18, z: -5.5, w: 3.2, h: 2.5, d: 3.6, color: '#be123c' },
    { x: 18, z: 5.5, w: 3.2, h: 2.5, d: 3.6, color: '#0369a1' },

    // Middle Lane: Centerpiece Stacked 2-Tier Container shielding the exact (0,0) Core Pedestal!
    { x: 0, z: -4.4, w: 4.8, h: 5.2, d: 3.4, color: '#0369a1', topColor: '#ea580c' },
    // Mid-Flanks
    { x: 0, z: -11.5, w: 2.8, h: 2.8, d: 4.2, color: '#ea580c' },
    { x: 0, z: 10.5, w: 2.8, h: 2.8, d: 4.6, color: '#be123c' },

    // Spawn Concrete Half-Walls (with wide open center ramp at Z = -6.5 .. +6.5!)
    { x: -37.5, z: -17.5, w: 1.2, h: 2.1, d: 20.5, color: '#94a3b8' },
    { x: -37.5, z: 17.5, w: 1.2, h: 2.1, d: 20.5, color: '#94a3b8' },
    { x: 37.5, z: -17.5, w: 1.2, h: 2.1, d: 20.5, color: '#94a3b8' },
    { x: 37.5, z: 17.5, w: 1.2, h: 2.1, d: 20.5, color: '#94a3b8' },
  ];

  const obstacles = [];
  for (const ob of obstacleSpecs) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const octx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1 });
    const hMesh = ob.topColor ? ob.h * 0.52 : ob.h;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ob.w, hMesh, ob.d), mat);
    mesh.position.set(ob.x, hMesh / 2, ob.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    if (ob.topColor) {
      const topMesh = new THREE.Mesh(
        new THREE.BoxGeometry(ob.w * 0.96, ob.h * 0.48, ob.d * 0.94),
        new THREE.MeshStandardMaterial({ color: ob.topColor, roughness: 0.38, metalness: 0.1 })
      );
      topMesh.position.set(ob.x, hMesh + (ob.h * 0.48) / 2, ob.z);
      topMesh.castShadow = true;
      topMesh.receiveShadow = true;
      scene.add(topMesh);
    }

    const idx = obstacleMeshes.length;
    obstacleMeshes.push({ ctx: octx, tex, baseColor: ob.color, mesh });

    obstacles.push({
      x: ob.x,
      z: ob.z,
      w: ob.w,
      h: ob.h,
      d: ob.d,
      minX: ob.x - ob.w / 2,
      maxX: ob.x + ob.w / 2,
      minZ: ob.z - ob.d / 2,
      maxZ: ob.z + ob.d / 2,
      canvasIdx: idx,
      mesh,
    });
  }

  // Harbor Tires & Barrels inside corners
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 });
  for (const [tx, tz] of [[-35, -25.5], [35, -25.5], [-34, 25.5], [34, 25.5]]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.24, 8, 16), tireMat);
    t.rotation.x = Math.PI / 2;
    t.position.set(tx, 0.24, tz);
    scene.add(t);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.25, 12), barrelMat);
    b.position.set(tx + (tx < 0 ? 1.4 : -1.4), 0.62, tz);
    b.castShadow = true;
    scene.add(b);
  }

  // Elevated Spawn Platforms + Center Spawn Ramps + Right-Lane Wooden Sniper Decks!
  const decks = [
    // Pink & Green elevated spawn pads
    { x: -43.5, z: 0, w: 9.0, d: 55.6, h: 0.85, matType: 'concrete' },
    { x: 43.5, z: 0, w: 9.0, d: 55.6, h: 0.85, matType: 'concrete' },
    // Right Lane (+Z) High-Ground Wooden Sniper Decks!
    { x: -23.5, z: 20.5, w: 12.0, d: 11.0, h: 2.3, matType: 'wood' },
    { x: 23.5, z: 20.5, w: 12.0, d: 11.0, h: 2.3, matType: 'wood' },
  ];

  const concreteDeckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 });
  const woodDeckMat = new THREE.MeshStandardMaterial({ color: 0xb47b48, roughness: 0.72 });
  const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x7c4d25, roughness: 0.8 });

  const ramps = [];
  for (const dk of decks) {
    if (dk.matType === 'concrete') {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(dk.w, dk.h, dk.d), concreteDeckMat);
      plat.position.set(dk.x, dk.h / 2, dk.z);
      plat.receiveShadow = true;
      scene.add(plat);
    } else {
      // Wooden Sniper Deck on Timber Support Posts + Railings
      const top = new THREE.Mesh(new THREE.BoxGeometry(dk.w, 0.32, dk.d), woodDeckMat);
      top.position.set(dk.x, dk.h - 0.16, dk.z);
      top.castShadow = true;
      top.receiveShadow = true;
      scene.add(top);

      for (const px of [dk.x - dk.w / 2 + 0.5, dk.x + dk.w / 2 - 0.5]) {
        for (const pz of [dk.z - dk.d / 2 + 0.5, dk.z + dk.d / 2 - 0.5]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, dk.h, 0.45), woodPostMat);
          post.position.set(px, dk.h / 2, pz);
          post.castShadow = true;
          scene.add(post);
        }
      }
      // Low wooden railing along front (-Z) edge
      const rail = new THREE.Mesh(new THREE.BoxGeometry(dk.w, 0.25, 0.25), woodPostMat);
      rail.position.set(dk.x, dk.h + 0.65, dk.z - dk.d / 2 + 0.2);
      scene.add(rail);
    }
  }

  // Spawn Center Ramps (from spawn platforms down into middle lane)
  const spawnRamps = [
    { minX: -39.0, maxX: -34.5, minZ: -6.5, maxZ: 6.5, h: 0.85, dir: -1, mat: concreteDeckMat },
    { minX: 34.5, maxX: 39.0, minZ: -6.5, maxZ: 6.5, h: 0.85, dir: 1, mat: concreteDeckMat },
    // Right Lane Inward Wooden Ramps ascending onto Wooden Sniper Decks!
    { minX: -17.5, maxX: -11.5, minZ: 17.0, maxZ: 24.0, h: 2.3, dir: -1, mat: woodDeckMat },
    { minX: 11.5, maxX: 17.5, minZ: 17.0, maxZ: 24.0, h: 2.3, dir: 1, mat: woodDeckMat },
  ];
  for (const sr of spawnRamps) {
    const rLen = sr.maxX - sr.minX;
    const rWid = sr.maxZ - sr.minZ;
    const rAng = Math.atan2(sr.h, rLen);
    const hyp = Math.hypot(rLen, sr.h);
    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(hyp, 0.28, rWid), sr.mat);
    rampMesh.position.set((sr.minX + sr.maxX) / 2, sr.h / 2 - 0.1, (sr.minZ + sr.maxZ) / 2);
    rampMesh.rotation.z = sr.dir === 1 ? rAng : -rAng;
    rampMesh.receiveShadow = true;
    rampMesh.castShadow = true;
    scene.add(rampMesh);
    ramps.push(sr);
  }

  // 2 Glowing Blue Spring Jump Pads in Left Lane (matching blueprint!)
  const jumpPads = [
    { x: -33, z: -21, radius: 2.0, power: 20.0 },
    { x: 33, z: -21, radius: 2.0, power: 20.0 },
  ];
  const padRings = [];
  for (const jp of jumpPads) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(jp.radius, jp.radius * 1.12, 0.28, 20),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 })
    );
    base.position.set(jp.x, 0.14, jp.z);
    scene.add(base);

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(jp.radius * 0.78, jp.radius * 0.78, 0.34, 20),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 })
    );
    ring.position.set(jp.x, 0.18, jp.z);
    scene.add(ring);
    padRings.push({ mesh: ring, baseY: 0.18, phase: jp.x * 0.2 + jp.z * 0.1 });
  }

  resetSplat();

  // Glowing Center Core Pedestal at exact (0, 0)
  const corePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.4, 0.14, 24),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.45, roughness: 0.3 })
  );
  corePedestal.position.set(0, 0.07, 0);
  scene.add(corePedestal);

  // Team Spawn Pads on elevated spawn platforms (-43.5 and +43.5) with glowing delivery rings
  const pinkPad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.6, 0.18, 28),
    new THREE.MeshStandardMaterial({ color: 0xff2e93, emissive: 0xdb2777, emissiveIntensity: 0.65 })
  );
  pinkPad.position.set(-43.5, 0.94, 0);
  scene.add(pinkPad);

  const pinkBaseRing = new THREE.Mesh(
    new THREE.RingGeometry(3.6, 4.15, 32),
    new THREE.MeshBasicMaterial({ color: 0xf9a8d4, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  pinkBaseRing.rotation.x = -Math.PI / 2;
  pinkBaseRing.position.set(-43.5, 0.96, 0);
  scene.add(pinkBaseRing);

  const greenPad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.6, 0.18, 28),
    new THREE.MeshStandardMaterial({ color: 0x22d35a, emissive: 0x16a34a, emissiveIntensity: 0.55 })
  );
  greenPad.position.set(43.5, 0.94, 0);
  scene.add(greenPad);

  function drawOrganicBlob(ctx2d, cx, cy, rPx, fillStyle) {
    ctx2d.fillStyle = fillStyle;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx2d.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (cx + cy) * 0.03;
      const d = rPx * (0.55 + ((i * 37) % 10) * 0.05);
      const dr = rPx * (0.28 + ((i * 19) % 10) * 0.03);
      ctx2d.beginPath();
      ctx2d.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, dr, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }

  function place3DMound(wx, wz, radius, team) {
    if (getFloorHeightAt(wx, wz) > 0.12) return;
    const col = teamThreeColors[team];

    for (let i = 0; i < moundPool.length; i++) {
      const m = moundPool[i];
      if (Math.hypot(m.x - wx, m.z - wz) < radius * 0.72) {
        m.team = team;
        moundInst.setColorAt(m.idx, col);
        if (m.r < radius * 0.8) {
          m.r = Math.min(2.3, radius * 0.72);
          moundDummy.position.set(m.x, 0.005, m.z);
          moundDummy.rotation.set(0, m.rot, 0);
          moundDummy.scale.set(m.r * m.sx, Math.min(0.16, 0.065 + m.r * 0.032), m.r * m.sz);
          moundDummy.updateMatrix();
          moundInst.setMatrixAt(m.idx, moundDummy.matrix);
        }
        moundInst.instanceMatrix.needsUpdate = true;
        if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;
        return;
      }
    }

    const idx = moundCursor;
    moundCursor = (moundCursor + 1) % MAX_MOUNDS;
    const r = Math.min(2.4, radius * 0.72);
    const rot = Math.random() * Math.PI * 2;
    const sx = 0.88 + Math.random() * 0.28;
    const sz = 0.88 + Math.random() * 0.28;
    const sy = Math.min(0.16, 0.065 + r * 0.032);

    moundDummy.position.set(wx, 0.005, wz);
    moundDummy.rotation.set(0, rot, 0);
    moundDummy.scale.set(r * sx, sy, r * sz);
    moundDummy.updateMatrix();
    moundInst.setMatrixAt(idx, moundDummy.matrix);
    moundInst.setColorAt(idx, col);
    moundInst.instanceMatrix.needsUpdate = true;
    if (moundInst.instanceColor) moundInst.instanceColor.needsUpdate = true;

    const entry = { idx, x: wx, z: wz, r, rot, sx, sz, team };
    if (moundPool.length < MAX_MOUNDS) moundPool.push(entry);
    else moundPool[idx] = entry;
  }

  function splatInk(wx, wz, radius, team) {
    const { u, v } = worldToUV(wx, wz);
    const cx = u * SPLAT_W;
    const cy = v * SPLAT_H;
    const rPx = (radius / ARENA_W) * SPLAT_W;
    const tc = TEAM_COLORS[team];

    drawOrganicBlob(splatCtx, cx, cy, rPx * 1.09, tc.rimCss);
    const grad = splatCtx.createRadialGradient(cx - rPx * 0.22, cy - rPx * 0.22, rPx * 0.1, cx, cy, rPx * 1.15);
    grad.addColorStop(0, tc.lightCss);
    grad.addColorStop(0.28, tc.css);
    grad.addColorStop(0.92, tc.css);
    grad.addColorStop(1, tc.rimCss);
    drawOrganicBlob(splatCtx, cx, cy, rPx, grad);

    splatCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    splatCtx.beginPath();
    splatCtx.ellipse(cx - rPx * 0.26, cy - rPx * 0.3, rPx * 0.28, rPx * 0.12, -0.55, 0, Math.PI * 2);
    splatCtx.fill();
    splatDirty = true;

    if (gfxLevel !== 'low') {
      const bx = u * BUMP_W;
      const by = v * BUMP_H;
      const bPx = (radius / ARENA_W) * BUMP_W;
      const bGrad = bumpCtx.createRadialGradient(bx, by, bPx * 0.1, bx, by, bPx * 1.15);
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.68, '#d4d4d4');
      bGrad.addColorStop(1, '#585858');
      drawOrganicBlob(bumpCtx, bx, by, bPx * 1.04, bGrad);
      bumpDirty = true;

      drawOrganicBlob(roughCtx, bx, by, bPx * 1.04, '#141414');
      roughDirty = true;

      if (radius >= 1.1) place3DMound(wx, wz, radius, team);
    }
    splatDirty = true;

    const gxCenter = Math.floor(u * GRID_X);
    const gzCenter = Math.floor(v * GRID_Z);
    const gRadX = Math.max(1, Math.ceil((radius / ARENA_W) * GRID_X));
    const gRadZ = Math.max(1, Math.ceil((radius / ARENA_D) * GRID_Z));
    for (let dz = -gRadZ; dz <= gRadZ; dz++) {
      for (let dx = -gRadX; dx <= gRadX; dx++) {
        if ((dx / gRadX) ** 2 + (dz / gRadZ) ** 2 > 1.05) continue;
        const gx = gxCenter + dx;
        const gz = gzCenter + dz;
        if (gx >= 0 && gx < GRID_X && gz >= 0 && gz < GRID_Z) {
          territoryGrid[gz * GRID_X + gx] = team;
        }
      }
    }
  }

  function splatObstacleAt(ob, hitX, hitY, hitZ, team) {
    const entry = obstacleMeshes[ob.canvasIdx];
    if (!entry) return;
    const tc = TEAM_COLORS[team];
    const octx = entry.ctx;

    const v = 1 - Math.max(0, Math.min(1, hitY / ob.h));
    const dx = Math.abs(hitX - ob.x) / (ob.w / 2);
    const dz = Math.abs(hitZ - ob.z) / (ob.d / 2);
    const u = dx > dz ? (hitZ - ob.minZ) / ob.d : (hitX - ob.minX) / ob.w;

    const px = Math.max(10, Math.min(246, u * 256));
    const py = Math.max(10, Math.min(246, v * 256));
    const r = 24;

    drawOrganicBlob(octx, px, py, r * 1.08, tc.rimCss);
    drawOrganicBlob(octx, px, py, r, tc.css);

    octx.fillStyle = tc.css;
    for (let i = -1; i <= 1; i++) {
      octx.beginPath();
      octx.roundRect(px + i * 10 - 3, py, 6, 22 + Math.random() * 26, 3);
      octx.fill();
    }

    octx.fillStyle = tc.lightCss;
    octx.beginPath();
    octx.arc(px - 6, py - 6, 6, 0, Math.PI * 2);
    octx.fill();
    entry.tex.needsUpdate = true;
  }

  function getInkAt(wx, wz) {
    const { u, v } = worldToUV(wx, wz);
    const gx = Math.max(0, Math.min(GRID_X - 1, Math.floor(u * GRID_X)));
    const gz = Math.max(0, Math.min(GRID_Z - 1, Math.floor(v * GRID_Z)));
    return territoryGrid[gz * GRID_X + gx];
  }

  function getFloorHeightAt(x, z) {
    let h = 0;
    for (const dk of decks) {
      if (x >= dk.x - dk.w / 2 && x <= dk.x + dk.w / 2 && z >= dk.z - dk.d / 2 && z <= dk.z + dk.d / 2) {
        h = Math.max(h, dk.h);
      }
    }
    for (const r of ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t = r.dir === 1
          ? (x - r.minX) / (r.maxX - r.minX)
          : 1 - (x - r.minX) / (r.maxX - r.minX);
        h = Math.max(h, t * r.h);
      }
    }
    return h;
  }

  function checkJumpPad(x, z, y) {
    if (y > 0.65) return 0;
    for (const jp of jumpPads) {
      if (Math.hypot(x - jp.x, z - jp.z) <= jp.radius) {
        return jp.power;
      }
    }
    return 0;
  }

  function updateEnvironment(time, dt) {
    // Batch GPU texture uploads once per frame/interval instead of per bullet hit!
    texFlushTimer += dt;
    const flushInterval = gfxLevel === 'low' ? 0.05 : gfxLevel === 'medium' ? 0.032 : 0.016;
    if (texFlushTimer >= flushInterval) {
      texFlushTimer = 0;
      if (splatDirty) { splatTex.needsUpdate = true; splatDirty = false; }
      if (bumpDirty) { bumpTex.needsUpdate = true; bumpDirty = false; }
      if (roughDirty) { roughTex.needsUpdate = true; roughDirty = false; }
    }

    ocean.position.y = -1.75 + Math.sin(time * 1.4) * 0.14;
    for (const b of boats) {
      b.mesh.position.y = b.baseY + Math.sin(time * 1.6 + b.phase) * 0.22;
      b.mesh.rotation.z = Math.sin(time * 1.3 + b.phase) * 0.04;
    }
    for (const bu of buoys) {
      bu.mesh.position.y = -1.55 + Math.sin(time * 2.2 + bu.phase) * 0.12;
    }
    for (const f of flags) {
      f.mesh.rotation.y = Math.sin(time * 6.5 + f.phase) * 0.24;
    }
    for (const pr of padRings) {
      pr.mesh.position.y = pr.baseY + Math.sin(time * 5 + pr.phase) * 0.06;
    }
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 130) c.mesh.position.x = -130;
    }
  }

  function setCameraPos(x, y, z) {
    skyDome.position.set(x, y, z);
  }

  function renderMinimap(mCtx, players, core = null) {
    const w = mCtx.canvas.width;
    const h = mCtx.canvas.height;
    mCtx.fillStyle = '#1e293b';
    mCtx.fillRect(0, 0, w, h);

    // Crisp territory cells (high-contrast Pink vs Green so colors never blur together)
    const cw = w / GRID_X;
    const ch = h / GRID_Z;
    for (let gz = 0; gz < GRID_Z; gz += 2) {
      for (let gx = 0; gx < GRID_X; gx += 2) {
        const t = territoryGrid[gz * GRID_X + gx];
        if (t === 0) continue;
        mCtx.fillStyle = t === 1 ? '#ff2e93' : '#22d35a';
        mCtx.fillRect(gx * cw, gz * ch, cw * 2 + 0.5, ch * 2 + 0.5);
      }
    }

    // Obstacle silhouettes for clear lane landmarks
    mCtx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    for (const ob of obstacles) {
      const { u, v } = worldToUV(ob.minX, ob.minZ);
      const rw = (ob.w / ARENA_W) * w;
      const rh = (ob.d / ARENA_D) * h;
      mCtx.fillRect(u * w, v * h, rw, rh);
    }

    // Enemy & ally dots + directional player arrow
    for (const p of players) {
      if (p.respawnTimer > 0) continue;
      const { u, v } = worldToUV(p.x, p.z);
      const px = u * w;
      const py = v * h;
      if (p.isHuman) {
        const ang = Math.atan2(p.aimZ, p.aimX);
        mCtx.save();
        mCtx.translate(px, py);
        mCtx.rotate(ang);
        mCtx.fillStyle = '#fef08a';
        mCtx.strokeStyle = '#0f172a';
        mCtx.lineWidth = 1.6;
        mCtx.beginPath();
        mCtx.moveTo(6.5, 0);
        mCtx.lineTo(-4.5, -4.2);
        mCtx.lineTo(-2.5, 0);
        mCtx.lineTo(-4.5, 4.2);
        mCtx.closePath();
        mCtx.fill();
        mCtx.stroke();
        mCtx.restore();
      } else {
        mCtx.fillStyle = p.team === 2 ? '#4ade80' : '#f9a8d4';
        mCtx.strokeStyle = p.team === 2 ? '#7f1d1d' : '#831843';
        mCtx.lineWidth = 1.4;
        mCtx.beginPath();
        mCtx.arc(px, py, p.isBoss ? 4.2 : 2.8, 0, Math.PI * 2);
        mCtx.fill();
        mCtx.stroke();
      }
    }

    if (core && core.state !== 'waiting') {
      const { u, v } = worldToUV(core.x, core.z);
      const cx = u * w;
      const cy = v * h;
      mCtx.fillStyle = core.state === 'carried' && core.carrier
        ? TEAM_COLORS[core.carrier.team].css
        : (core.isGolden ? '#facc15' : '#ffffff');
      mCtx.strokeStyle = '#0f172a';
      mCtx.lineWidth = 2;
      mCtx.beginPath();
      mCtx.arc(cx, cy, 4.8, 0, Math.PI * 2);
      mCtx.fill();
      mCtx.stroke();
    }
  }

  function isPointOnRamp(x, z) {
    for (const r of ramps) {
      if (x >= r.minX - 0.6 && x <= r.maxX + 0.6 && z >= r.minZ - 0.2 && z <= r.maxZ + 0.2) {
        return true;
      }
    }
    return false;
  }

  function pushOutBox(entity, radius, minX, maxX, minZ, maxZ) {
    const cx = Math.max(minX, Math.min(maxX, entity.x));
    const cz = Math.max(minZ, Math.min(maxZ, entity.z));
    const dx = entity.x - cx;
    const dz = entity.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        entity.x += (dx / dist) * push;
        entity.z += (dz / dist) * push;
      } else {
        entity.x += radius;
      }
    }
  }

  function resolveEntityCollision(entity, radius = 0.75) {
    entity.x = Math.max(-ARENA_HALF_X + radius, Math.min(ARENA_HALF_X - radius, entity.x));
    entity.z = Math.max(-ARENA_HALF_Z + radius, Math.min(ARENA_HALF_Z - radius, entity.z));

    for (const ob of obstacles) {
      if (entity.y >= ob.h - 0.2) continue;
      pushOutBox(entity, radius, ob.minX, ob.maxX, ob.minZ, ob.maxZ);
    }

    // Prevent characters from snapping up onto elevated decks through side walls (allow ramp entry!)
    const onRamp = isPointOnRamp(entity.x, entity.z);
    for (const dk of decks) {
      if (onRamp || entity.y >= dk.h - 0.45) continue;
      pushOutBox(entity, radius, dk.x - dk.w / 2, dk.x + dk.w / 2, dk.z - dk.d / 2, dk.z + dk.d / 2);
    }
  }

  function intersectBoxSegment(x1, y1, z1, x2, y2, z2, minX, maxX, minY, maxY, minZ, maxZ) {
    let tmin = 0;
    let tmax = 1;
    const axes = [
      [x1, x2 - x1, minX, maxX],
      [y1, y2 - y1, minY, maxY],
      [z1, z2 - z1, minZ, maxZ],
    ];
    for (const [p, d, bmin, bmax] of axes) {
      if (Math.abs(d) < 1e-6) {
        if (p < bmin || p > bmax) return null;
      } else {
        let t1 = (bmin - p) / d;
        let t2 = (bmax - p) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return null;
      }
    }
    return tmin;
  }

  function segmentHitsObstacle(x1, y1, z1, x2, y2, z2) {
    let best = null;
    for (const ob of obstacles) {
      const t = intersectBoxSegment(x1, y1, z1, x2, y2, z2, ob.minX, ob.maxX, 0, ob.h, ob.minZ, ob.maxZ);
      if (t !== null && (!best || t < best.t)) {
        best = {
          ob,
          t,
          x: x1 + (x2 - x1) * t,
          y: y1 + (y2 - y1) * t,
          z: z1 + (z2 - z1) * t,
        };
      }
    }
    for (const dk of decks) {
      const t = intersectBoxSegment(
        x1, y1, z1, x2, y2, z2,
        dk.x - dk.w / 2, dk.x + dk.w / 2, 0, dk.h, dk.z - dk.d / 2, dk.z + dk.d / 2
      );
      if (t !== null && (!best || t < best.t)) {
        best = {
          ob: null,
          t,
          x: x1 + (x2 - x1) * t,
          y: y1 + (y2 - y1) * t,
          z: z1 + (z2 - z1) * t,
        };
      }
    }
    return best;
  }

  function hasLineOfSight(x1, y1, z1, x2, y2, z2) {
    return segmentHitsObstacle(x1, y1, z1, x2, y2, z2) === null;
  }

  function getTerritoryStats() {
    let p1 = 0;
    let p2 = 0;
    const total = territoryGrid.length;
    for (let i = 0; i < total; i++) {
      const v = territoryGrid[i];
      if (v === 1) p1++;
      else if (v === 2) p2++;
    }
    return {
      pinkPct: Math.round((p1 / total) * 100),
      greenPct: Math.round((p2 / total) * 100),
    };
  }

  function setGraphicsQuality(level) {
    gfxLevel = level;
    moundInst.visible = level !== 'low';
    moundInst.count = level === 'medium' ? 220 : MAX_MOUNDS;
    floorMat.bumpScale = level === 'low' ? 0 : 0.48;
  }

  return {
    obstacles,
    resetSplat,
    splatInk,
    splatObstacleAt,
    getInkAt,
    getTerritoryStats,
    setGraphicsQuality,
    setCameraPos,
    getFloorHeightAt,
    checkJumpPad,
    updateEnvironment,
    renderMinimap,
    resolveEntityCollision,
    segmentHitsObstacle,
    hasLineOfSight,
  };
}
