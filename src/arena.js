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
    splatCtx.fillStyle = '#cbd5e1';
    splatCtx.fillRect(0, 0, SPLAT_RES, SPLAT_RES);
    splatCtx.strokeStyle = 'rgba(100, 116, 139, 0.32)';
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
  const oceanGeo = new THREE.PlaneGeometry(440, 440, 24, 24);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.14,
    metalness: 0.22,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -1.6;
  scene.add(ocean);

  // Pier Concrete Rim & Support Pilings
  const deckRim = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA_SIZE + 2, 1.8, ARENA_SIZE + 2),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 })
  );
  deckRim.position.y = -0.95;
  scene.add(deckRim);

  // Harbor Safety Curbs & Corner Bollards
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

  // Distant Harbor Bridge & Skyline
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const bridgeSpan = new THREE.Mesh(new THREE.BoxGeometry(260, 2.5, 4), bridgeMat);
  bridgeSpan.position.set(0, 14, -98);
  scene.add(bridgeSpan);
  for (const bx of [-60, 60]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 36, 4), bridgeMat);
    tower.position.set(bx, 17, -98);
    scene.add(tower);
  }

  // Fluffy Clouds drifting across the sky
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  for (let i = 0; i < 8; i++) {
    const cg = new THREE.Group();
    const s = 1.8 + (i % 3) * 0.7;
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s * (p === 1 ? 1.3 : 0.95), 8, 8), cloudMat);
      puff.position.set((p - 1) * s * 1.1, p === 1 ? 0.5 : 0, 0);
      puff.scale.y = 0.65;
      cg.add(puff);
    }
    cg.position.set(-110 + i * 32, 26 + (i % 3) * 5, -75 - (i % 2) * 25);
    scene.add(cg);
    clouds.push({ mesh: cg, speed: 1.2 + (i % 3) * 0.4 });
  }

  // Bobbing Moored Boats outside the pier!
  const boats = [];
  function createBoat(x, z, rotY, hullColor) {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 2.0, 11.0),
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
    bg.position.set(x, -0.7, z);
    bg.rotation.y = rotY;
    scene.add(bg);
    boats.push({ mesh: bg, baseY: -0.7, phase: x * 0.1 + z * 0.05 });
  }
  createBoat(-24, -66, Math.PI / 2, 0xea580c);
  createBoat(28, -66, -Math.PI / 2, 0x0f766e);
  createBoat(66, 14, 0, 0xbe123c);

  // Fluttering Harbor Banner Flags
  const flags = [];
  function createFlag(x, z, colorHex) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.4, roughness: 0.4 })
    );
    pole.position.set(x, 3.1, z);
    scene.add(pole);

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.3, 0.08),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.2 })
    );
    flag.position.set(x + 1.2, 5.4, z);
    scene.add(flag);
    flags.push({ mesh: flag, baseX: x + 1.2, phase: x + z });
  }
  createFlag(-47, -7, 0xec4899);
  createFlag(-47, 7, 0xec4899);
  createFlag(47, -7, 0x22c55e);
  createFlag(47, 7, 0x22c55e);

  // Paintable Shipping Containers & Harbor Cover Crates
  const obstacleSpecs = [
    { x: 0, z: 0, w: 7, h: 4.2, d: 4.2, color: '#0369a1' },
    { x: -13, z: -13, w: 5.2, h: 3.4, d: 3.6, color: '#b45309' },
    { x: 13, z: 13, w: 5.2, h: 3.4, d: 3.6, color: '#b45309' },
    { x: -13, z: 13, w: 4.4, h: 2.8, d: 4.4, color: '#475569' },
    { x: 13, z: -13, w: 4.4, h: 2.8, d: 4.4, color: '#475569' },
    { x: 0, z: -26, w: 10, h: 3.6, d: 3.4, color: '#be123c' },
    { x: 0, z: 26, w: 10, h: 3.6, d: 3.4, color: '#0f766e' },
    { x: -26, z: -18, w: 4.2, h: 3.4, d: 8, color: '#1d4ed8' },
    { x: -26, z: 18, w: 4.2, h: 3.4, d: 8, color: '#b45309' },
    { x: 26, z: -18, w: 4.2, h: 3.4, d: 8, color: '#b45309' },
    { x: 26, z: 18, w: 4.2, h: 3.4, d: 8, color: '#1d4ed8' },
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

  // Harbor Barrels & Tires beside containers (small decorative cover)
  const barrelMatRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const barrelMatBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const propSpots = [
    { x: -5.5, z: 3.5, type: 'barrel', mat: barrelMatRed },
    { x: 5.5, z: -3.5, type: 'barrel', mat: barrelMatBlue },
    { x: -29.5, z: -13, type: 'tire' },
    { x: 29.5, z: 13, type: 'tire' },
  ];
  for (const ps of propSpots) {
    if (ps.type === 'barrel') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.5, 12), ps.mat);
      m.position.set(ps.x, 0.75, ps.z);
      m.castShadow = true;
      scene.add(m);
    } else {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.25, 8, 16), tireMat);
      m.rotation.x = Math.PI / 2;
      m.position.set(ps.x, 0.25, ps.z);
      m.castShadow = true;
      scene.add(m);
    }
  }

  // Climbable Elevated Sniper Decks + Ramps!
  // Deck 1 & 2 on North/South mid-lanes
  const decks = [
    { x: 0, z: -13, w: 7, d: 5, h: 1.8 },
    { x: 0, z: 13, w: 7, d: 5, h: 1.8 },
  ];
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 });
  const deckTopMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });

  // Ramps leading up onto the decks from West (-X) and East (+X)
  const ramps = [];
  for (const dk of decks) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(dk.w, dk.h, dk.d), deckTopMat);
    plat.position.set(dk.x, dk.h / 2, dk.z);
    plat.castShadow = true;
    plat.receiveShadow = true;
    scene.add(plat);

    // West ramp ascending +X
    const rLen = 4.6;
    const rAng = Math.atan2(dk.h, rLen);
    const hyp = Math.hypot(rLen, dk.h);
    const leftRamp = new THREE.Mesh(new THREE.BoxGeometry(hyp, 0.25, dk.d - 0.4), deckMat);
    leftRamp.position.set(dk.x - dk.w / 2 - rLen / 2, dk.h / 2 - 0.1, dk.z);
    leftRamp.rotation.z = rAng;
    leftRamp.receiveShadow = true;
    scene.add(leftRamp);

    ramps.push({
      minX: dk.x - dk.w / 2 - rLen,
      maxX: dk.x - dk.w / 2,
      minZ: dk.z - dk.d / 2,
      maxZ: dk.z + dk.d / 2,
      h: dk.h,
      dir: 1, // ascends toward +X
    });

    // East ramp ascending -X
    const rightRamp = new THREE.Mesh(new THREE.BoxGeometry(hyp, 0.25, dk.d - 0.4), deckMat);
    rightRamp.position.set(dk.x + dk.w / 2 + rLen / 2, dk.h / 2 - 0.1, dk.z);
    rightRamp.rotation.z = -rAng;
    rightRamp.receiveShadow = true;
    scene.add(rightRamp);

    ramps.push({
      minX: dk.x + dk.w / 2,
      maxX: dk.x + dk.w / 2 + rLen,
      minZ: dk.z - dk.d / 2,
      maxZ: dk.z + dk.d / 2,
      h: dk.h,
      dir: -1, // ascends toward -X
    });
  }

  // Glowing Spring Jump Pads (launch high into the air!)
  const jumpPads = [
    { x: -20, z: 0, radius: 1.9, power: 19.5 },
    { x: 20, z: 0, radius: 1.9, power: 19.5 },
    { x: -32, z: -30, radius: 1.8, power: 18.5 },
    { x: 32, z: 30, radius: 1.8, power: 18.5 },
  ];
  const padRings = [];
  for (const jp of jumpPads) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(jp.radius, jp.radius * 1.1, 0.28, 20),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 })
    );
    base.position.set(jp.x, 0.14, jp.z);
    scene.add(base);

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(jp.radius * 0.78, jp.radius * 0.78, 0.34, 20),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85 })
    );
    ring.position.set(jp.x, 0.18, jp.z);
    scene.add(ring);
    padRings.push({ mesh: ring, baseY: 0.18, phase: jp.x * 0.2 + jp.z * 0.1 });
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

    drawOrganicBlob(splatCtx, cx, cy, rPx * 1.07, tc.rimCss);
    drawOrganicBlob(splatCtx, cx, cy, rPx, tc.css);

    splatCtx.fillStyle = tc.lightCss;
    splatCtx.beginPath();
    splatCtx.ellipse(cx - rPx * 0.25, cy - rPx * 0.28, rPx * 0.34, rPx * 0.16, -0.5, 0, Math.PI * 2);
    splatCtx.fill();
    splatTex.needsUpdate = true;

    const bx = u * BUMP_RES;
    const by = v * BUMP_RES;
    const bPx = (radius / ARENA_SIZE) * BUMP_RES;
    drawOrganicBlob(bumpCtx, bx, by, bPx, '#ffffff');
    bumpTex.needsUpdate = true;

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
    const gx = Math.max(0, Math.min(GRID_RES - 1, Math.floor(u * GRID_RES)));
    const gz = Math.max(0, Math.min(GRID_RES - 1, Math.floor(v * GRID_RES)));
    return territoryGrid[gz * GRID_RES + gx];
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
    // Ocean bob
    ocean.position.y = -1.6 + Math.sin(time * 1.4) * 0.14;
    // Boats rocking
    for (const b of boats) {
      b.mesh.position.y = b.baseY + Math.sin(time * 1.6 + b.phase) * 0.22;
      b.mesh.rotation.z = Math.sin(time * 1.3 + b.phase) * 0.04;
    }
    // Flags fluttering
    for (const f of flags) {
      f.mesh.rotation.y = Math.sin(time * 6.5 + f.phase) * 0.24;
    }
    // Jump pad pulse
    for (const pr of padRings) {
      pr.mesh.position.y = pr.baseY + Math.sin(time * 5 + pr.phase) * 0.06;
    }
    // Clouds drifting
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 130) c.mesh.position.x = -130;
    }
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
      // Allow jumping over lower obstacles if high enough
      if (entity.y >= ob.h - 0.2) continue;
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

  return {
    obstacles,
    resetSplat,
    splatInk,
    splatObstacleAt,
    getInkAt,
    getFloorHeightAt,
    checkJumpPad,
    updateEnvironment,
    renderMinimap,
    resolveEntityCollision,
    segmentHitsObstacle,
    hasLineOfSight,
  };
}
