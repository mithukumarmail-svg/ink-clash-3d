import * as THREE from './lib/three.module.min.js';

export const ARENA_SIZE = 110;
export const ARENA_HALF = ARENA_SIZE / 2;
const SPLAT_RES = 1024;
const BUMP_RES = 512;
const GRID_RES = 128;

// Vibrant Splashout-style Hot Pink vs. Lime Green
export const TEAM_COLORS = {
  1: { hex: 0xec4899, css: '#ec4899', lightCss: '#fbcfe8', rimCss: '#9d174d', name: 'Pink' },
  2: { hex: 0x22c55e, css: '#22c55e', lightCss: '#bbf7d0', rimCss: '#166534', name: 'Green' },
};

export function createArena(scene) {
  // 1. Splat Color Canvas + Raised Liquid BumpMap Canvas
  const splatCanvas = document.createElement('canvas');
  splatCanvas.width = SPLAT_RES;
  splatCanvas.height = SPLAT_RES;
  const splatCtx = splatCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = BUMP_RES;
  bumpCanvas.height = BUMP_RES;
  const bumpCtx = bumpCanvas.getContext('2d');

  const territoryGrid = new Uint8Array(GRID_RES * GRID_RES);
  const obstacleMeshes = [];

  function resetSplat() {
    territoryGrid.fill(0);
    // Light sunny concrete pier deck
    splatCtx.fillStyle = '#cbd5e1';
    splatCtx.fillRect(0, 0, SPLAT_RES, SPLAT_RES);
    // Concrete expansion joints
    splatCtx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    splatCtx.lineWidth = 2;
    const step = SPLAT_RES / 16;
    for (let i = 0; i <= 16; i++) {
      const p = i * step;
      splatCtx.beginPath();
      splatCtx.moveTo(p, 0);
      splatCtx.lineTo(p, SPLAT_RES);
      splatCtx.moveTo(0, p);
      splatCtx.lineTo(SPLAT_RES, p);
      splatCtx.stroke();
    }
    splatTex.needsUpdate = true;

    bumpCtx.fillStyle = '#404040';
    bumpCtx.fillRect(0, 0, BUMP_RES, BUMP_RES);
    bumpTex.needsUpdate = true;

    for (const ob of obstacleMeshes) {
      ob.ctx.fillStyle = ob.baseColor;
      ob.ctx.fillRect(0, 0, 256, 256);
      // Container ribs / crate lines
      ob.ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let x = 8; x < 256; x += 24) {
        ob.ctx.fillRect(x, 0, 8, 256);
      }
      ob.tex.needsUpdate = true;
    }
  }

  const splatTex = new THREE.CanvasTexture(splatCanvas);
  splatTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);

  // Pier Floor Mesh with 3D raised liquid paint bumpMap
  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: splatTex,
    bumpMap: bumpTex,
    bumpScale: 0.28,
    roughness: 0.24,
    metalness: 0.06,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  scene.add(floor);

  // Sparkling Ocean Water around the Harbor Pier
  const oceanGeo = new THREE.PlaneGeometry(420, 420);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.15,
    metalness: 0.2,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -1.6;
  scene.add(ocean);

  // Pier Side Edge Trim & Harbor Railing Posts
  const deckRim = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_SIZE + 2, 1.8, ARENA_SIZE + 2),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
  );
  deckRim.position.y = -0.95;
  scene.add(deckRim);

  // Low yellow/dark harbor safety curbs
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const walls = [
    { x: 0, z: -ARENA_HALF - 0.4, w: ARENA_SIZE + 1, d: 0.8 },
    { x: 0, z: ARENA_HALF + 0.4, w: ARENA_SIZE + 1, d: 0.8 },
    { x: -ARENA_HALF - 0.4, z: 0, w: 0.8, d: ARENA_SIZE },
    { x: ARENA_HALF + 0.4, z: 0, w: 0.8, d: ARENA_SIZE },
  ];
  for (const w of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, 1.4, w.d), curbMat);
    m.position.set(w.x, 0.7, w.z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }

  // Distant Harbor Bridge & City Silhouettes (for Splashout waterfront look!)
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const bridgeSpan = new THREE.Mesh(new THREE.BoxGeometry(240, 2.5, 4), bridgeMat);
  bridgeSpan.position.set(0, 14, -95);
  scene.add(bridgeSpan);
  for (const bx of [-55, 55]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 34, 4), bridgeMat);
    tower.position.set(bx, 16, -95);
    scene.add(tower);
  }

  // Paintable Shipping Containers & Harbor Cover Crates
  const obstacleSpecs = [
    // Central Shipping Container & Harbor Plaza
    { x: 0, z: 0, w: 7, h: 4.2, d: 4.2, color: '#0369a1' },
    { x: -13, z: -13, w: 5.2, h: 3.4, d: 3.6, color: '#b45309' },
    { x: 13, z: 13, w: 5.2, h: 3.4, d: 3.6, color: '#b45309' },
    { x: -13, z: 13, w: 4.4, h: 2.8, d: 4.4, color: '#475569' },
    { x: 13, z: -13, w: 4.4, h: 2.8, d: 4.4, color: '#475569' },
    // Mid-lane Cargo Containers
    { x: 0, z: -26, w: 10, h: 3.6, d: 3.4, color: '#be123c' },
    { x: 0, z: 26, w: 10, h: 3.6, d: 3.4, color: '#0f766e' },
    // Outer Pier Containers
    { x: -26, z: -18, w: 4.2, h: 3.4, d: 8, color: '#1d4ed8' },
    { x: -26, z: 18, w: 4.2, h: 3.4, d: 8, color: '#b45309' },
    { x: 26, z: -18, w: 4.2, h: 3.4, d: 8, color: '#b45309' },
    { x: 26, z: 18, w: 4.2, h: 3.4, d: 8, color: '#1d4ed8' },
    // Side Crates
    { x: -18, z: -38, w: 4.8, h: 2.4, d: 4.8, color: '#a16207' },
    { x: 18, z: 38, w: 4.8, h: 2.4, d: 4.8, color: '#a16207' },
    { x: -18, z: 38, w: 4.8, h: 2.4, d: 4.8, color: '#475569' },
    { x: 18, z: -38, w: 4.8, h: 2.4, d: 4.8, color: '#475569' },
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
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ob.w, ob.h, ob.d), mat);
    mesh.position.set(ob.x, ob.h / 2, ob.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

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

  resetSplat();

  // Team Spawn Pads at -44 and +44
  const pinkPad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.0, 0.16, 28),
    new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.45 })
  );
  pinkPad.position.set(-44, 0.08, 0);
  scene.add(pinkPad);

  const greenPad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.0, 0.16, 28),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.45 })
  );
  greenPad.position.set(44, 0.08, 0);
  scene.add(greenPad);

  function worldToUV(wx, wz) {
    return {
      u: (wx + ARENA_HALF) / ARENA_SIZE,
      v: (wz + ARENA_HALF) / ARENA_SIZE,
    };
  }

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

  function splatInk(wx, wz, radius, team) {
    const { u, v } = worldToUV(wx, wz);
    const cx = u * SPLAT_RES;
    const cy = v * SPLAT_RES;
    const rPx = (radius / ARENA_SIZE) * SPLAT_RES;
    const tc = TEAM_COLORS[team];

    // Thick rim + glossy acrylic paint puddle
    drawOrganicBlob(splatCtx, cx, cy, rPx * 1.07, tc.rimCss);
    drawOrganicBlob(splatCtx, cx, cy, rPx, tc.css);

    // Wet glossy specular highlight on puddle
    splatCtx.fillStyle = tc.lightCss;
    splatCtx.beginPath();
    splatCtx.ellipse(cx - rPx * 0.25, cy - rPx * 0.28, rPx * 0.34, rPx * 0.16, -0.5, 0, Math.PI * 2);
    splatCtx.fill();
    splatTex.needsUpdate = true;

    // Raised 3D liquid height in bumpMap
    const bx = u * BUMP_RES;
    const by = v * BUMP_RES;
    const bPx = (radius / ARENA_SIZE) * BUMP_RES;
    drawOrganicBlob(bumpCtx, bx, by, bPx, '#ffffff');
    bumpTex.needsUpdate = true;

    // Territory grid update
    const gxCenter = Math.floor(u * GRID_RES);
    const gzCenter = Math.floor(v * GRID_RES);
    const gRad = Math.max(1, Math.ceil((radius / ARENA_SIZE) * GRID_RES));
    for (let dz = -gRad; dz <= gRad; dz++) {
      for (let dx = -gRad; dx <= gRad; dx++) {
        if (dx * dx + dz * dz > gRad * gRad) continue;
        const gx = gxCenter + dx;
        const gz = gzCenter + dz;
        if (gx >= 0 && gx < GRID_RES && gz >= 0 && gz < GRID_RES) {
          territoryGrid[gz * GRID_RES + gx] = team;
        }
      }
    }
  }

  // Exact impact-position UV painting + downward liquid drip on 3D containers!
  function splatObstacleAt(ob, hitX, hitY, hitZ, team) {
    const entry = obstacleMeshes[ob.canvasIdx];
    if (!entry) return;
    const tc = TEAM_COLORS[team];
    const octx = entry.ctx;

    // Map impact height & horizontal offset to container canvas (0..256)
    const v = 1 - Math.max(0, Math.min(1, hitY / ob.h));
    const dx = Math.abs(hitX - ob.x) / (ob.w / 2);
    const dz = Math.abs(hitZ - ob.z) / (ob.d / 2);
    const u = dx > dz
      ? (hitZ - ob.minZ) / ob.d
      : (hitX - ob.minX) / ob.w;

    const px = Math.max(10, Math.min(246, u * 256));
    const py = Math.max(10, Math.min(246, v * 256));
    const r = 24;

    drawOrganicBlob(octx, px, py, r * 1.08, tc.rimCss);
    drawOrganicBlob(octx, px, py, r, tc.css);

    // Liquid drip running down the container wall!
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
    const gx = Math.max(0, Math.min(GRID_RES - 1, Math.floor(u * GRID_RES)));
    const gz = Math.max(0, Math.min(GRID_RES - 1, Math.floor(v * GRID_RES)));
    return territoryGrid[gz * GRID_RES + gx];
  }

  function renderMinimap(mCtx, players) {
    const w = mCtx.canvas.width;
    const h = mCtx.canvas.height;
    mCtx.drawImage(splatCanvas, 0, 0, w, h);
    for (const p of players) {
      if (p.respawnTimer > 0) continue;
      const { u, v } = worldToUV(p.x, p.z);
      mCtx.fillStyle = p.isHuman ? '#fef08a' : TEAM_COLORS[p.team].lightCss;
      mCtx.beginPath();
      mCtx.arc(u * w, v * h, p.isHuman ? 4 : 2.5, 0, Math.PI * 2);
      mCtx.fill();
      if (p.isHuman) {
        mCtx.strokeStyle = '#0f172a';
        mCtx.lineWidth = 1.5;
        mCtx.stroke();
      }
    }
  }

  function resolveEntityCollision(entity, radius = 0.75) {
    entity.x = Math.max(-ARENA_HALF + radius, Math.min(ARENA_HALF - radius, entity.x));
    entity.z = Math.max(-ARENA_HALF + radius, Math.min(ARENA_HALF - radius, entity.z));

    for (const ob of obstacles) {
      const cx = Math.max(ob.minX, Math.min(ob.maxX, entity.x));
      const cz = Math.max(ob.minZ, Math.min(ob.maxZ, entity.z));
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
  }

  return {
    obstacles,
    resetSplat,
    splatInk,
    splatObstacleAt,
    getInkAt,
    renderMinimap,
    resolveEntityCollision,
  };
}
