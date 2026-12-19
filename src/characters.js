import * as THREE from './lib/three.module.min.js';
import { TEAM_COLORS } from './arena.js';

function createSharedParts(team, isHuman, isBoss, color) {
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  const gunAccentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.32,
    roughness: 0.1,
  });
  const liquidMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.45,
    roughness: 0.15,
  });

  // Live Transparent Ink Tank on Back
  const tankGroup = new THREE.Group();
  const tankGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 12), glassMat);
  tankGlass.position.set(0, 0.96, -0.46);
  tankGroup.add(tankGlass);

  const inkLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.54, 12), liquidMat);
  inkLiquid.geometry.translate(0, 0.27, 0);
  inkLiquid.position.set(0, 0.68, -0.46);
  tankGroup.add(inkLiquid);

  // Detailed 2-tone Ink Blaster with Recoil Pivot
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.52, 0.86, 0.18);
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.72), darkMat);
  gunBody.position.z = 0.25;
  gunPivot.add(gunBody);
  const gunNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 10), gunAccentMat);
  gunNozzle.rotation.x = Math.PI / 2;
  gunNozzle.position.z = 0.68;
  gunPivot.add(gunNozzle);

  // Optional Boss Golden Crown
  let crown = null;
  if (isBoss) {
    crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.26, 0.28, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.45 })
    );
    crown.position.y = 2.38;
  }

  return { tankGroup, inkLiquid, gunPivot, crown };
}

function buildDetectiveDuck(bodyPivot, leftFoot, rightFoot, isBoss, teamColor) {
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x476268, roughness: 0.6 });
  const coatDarkMat = new THREE.MeshStandardMaterial({ color: 0x32474c, roughness: 0.65 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.6 });
  const featherMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x78533a, roughness: 0.65 });
  const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x3f2616, roughness: 0.6 });
  const btnMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  // Webbed Orange Duck Feet
  const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), beakMat);
  lLeg.position.y = 0.16;
  leftFoot.add(lLeg);
  const lWeb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.44), beakMat);
  lWeb.position.set(0, 0.035, 0.12);
  lWeb.castShadow = true;
  leftFoot.add(lWeb);

  const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), beakMat);
  rLeg.position.y = 0.16;
  rightFoot.add(rLeg);
  const rWeb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.44), beakMat);
  rWeb.position.set(0, 0.035, 0.12);
  rWeb.castShadow = true;
  rightFoot.add(rWeb);

  // Flared Trench Coat Torso
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.52, 0.68, 14), coatMat);
  coatSkirt.position.y = 0.62;
  coatSkirt.castShadow = true;
  bodyPivot.add(coatSkirt);

  const coatChest = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.37, 0.36, 14), coatMat);
  coatChest.position.y = 1.06;
  coatChest.castShadow = true;
  bodyPivot.add(coatChest);

  // Belt + Buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.4, 0.1, 14), coatDarkMat);
  belt.position.y = 0.78;
  bodyPivot.add(belt);

  // Double-breasted 6 front buttons
  for (const bx of [-0.1, 0.1]) {
    for (const by of [0.56, 0.72, 0.88]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 8), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(bx, by, 0.39);
      bodyPivot.add(btn);
    }
  }

  // Upturned Trench Coat Collar + Maroon Scarf
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.34, 0.24, 14, 1, true, Math.PI * 0.18, Math.PI * 1.64),
    coatDarkMat
  );
  collar.material.side = THREE.DoubleSide;
  collar.position.y = 1.24;
  bodyPivot.add(collar);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.22;
  bodyPivot.add(scarf);

  // Coat Arms + White Hands
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.5, 10), coatMat);
    sleeve.position.set(side * 0.44, 0.94, side === 1 ? 0.1 : 0);
    sleeve.rotation.z = side * 0.25;
    if (side === 1) sleeve.rotation.x = -0.5;
    sleeve.castShadow = true;
    bodyPivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), featherMat);
    hand.position.set(side * 0.5, 0.72, side === 1 ? 0.22 : 0);
    bodyPivot.add(hand);
  }

  // Fluffy White Duck Tail Puff sticking out the back
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 8), featherMat);
  tail.position.set(0, 0.55, -0.52);
  tail.rotation.x = -0.85;
  bodyPivot.add(tail);

  // White Feathered Duck Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.39, 14, 12), featherMat);
  head.scale.set(1.0, 1.05, 1.02);
  head.position.y = 1.56;
  head.castShadow = true;
  bodyPivot.add(head);

  // Expressive Angry-Browed Eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), eyeWhiteMat);
    eye.scale.set(0.85, 1.25, 0.6);
    eye.position.set(side * 0.13, 1.62, 0.34);
    bodyPivot.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), pupilMat);
    pupil.position.set(side * 0.12, 1.62, 0.39);
    bodyPivot.add(pupil);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), featherMat);
    brow.position.set(side * 0.13, 1.74, 0.36);
    brow.rotation.z = -side * 0.28;
    bodyPivot.add(brow);
  }

  // Wide Curved Orange Duck Bill
  const billTop = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), beakMat);
  billTop.scale.set(1.05, 0.35, 1.45);
  billTop.position.set(0, 1.45, 0.52);
  billTop.castShadow = true;
  bodyPivot.add(billTop);

  const billBottom = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), beakMat);
  billBottom.scale.set(0.95, 0.24, 1.25);
  billBottom.position.set(0, 1.37, 0.46);
  bodyPivot.add(billBottom);

  // Brown Fedora Hat + Dark Band
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.05, 18), hatMat);
  hatBrim.scale.set(1.0, 1, 1.12);
  hatBrim.position.set(0, 1.85, 0.02);
  hatBrim.rotation.x = -0.06;
  hatBrim.castShadow = true;
  bodyPivot.add(hatBrim);

  const hatBandTeamMat = new THREE.MeshStandardMaterial({ color: teamColor, emissive: teamColor, emissiveIntensity: 0.25, roughness: 0.4 });
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.355, 0.11, 16), hatBandTeamMat);
  hatBand.position.set(0, 1.91, 0.01);
  bodyPivot.add(hatBand);

  // Subtle team-color lapel trim on coat collar
  const lapelTrim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.035, 6, 16, Math.PI * 1.4), hatBandTeamMat);
  lapelTrim.rotation.x = Math.PI / 2;
  lapelTrim.rotation.z = Math.PI * 0.8;
  lapelTrim.position.y = 1.28;
  bodyPivot.add(lapelTrim);

  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.33, 0.3, 14), hatMat);
  hatCrown.position.set(0, 2.06, 0.01);
  hatCrown.castShadow = true;
  bodyPivot.add(hatCrown);

  // Team Scarf Accent Badge
  const badge = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshStandardMaterial({ color: teamColor, emissive: teamColor, emissiveIntensity: 0.4 })
  );
  badge.position.set(-0.22, 1.05, 0.38);
  bodyPivot.add(badge);

  return [coatMat, coatDarkMat, featherMat, hatMat];
}

function buildRaincoatCroc(bodyPivot, leftFoot, rightFoot, isBoss, teamColor) {
  const slickerMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32 });
  const slickerDarkMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38 });
  const scaleMat = new THREE.MeshStandardMaterial({ color: 0x4d8b31, roughness: 0.5 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.55 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const btnMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.45 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });

  // Yellow Rain Boots
  const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.28, 10), slickerDarkMat);
  lLeg.position.y = 0.16;
  leftFoot.add(lLeg);
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.36), slickerDarkMat);
  lBoot.position.set(0, 0.06, 0.08);
  lBoot.castShadow = true;
  leftFoot.add(lBoot);

  const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.28, 10), slickerDarkMat);
  rLeg.position.y = 0.16;
  rightFoot.add(rLeg);
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.36), slickerDarkMat);
  rBoot.position.set(0, 0.06, 0.08);
  rBoot.castShadow = true;
  rightFoot.add(rBoot);

  // Yellow Raincoat Slicker
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.72, 14), slickerMat);
  coatSkirt.position.y = 0.65;
  coatSkirt.castShadow = true;
  bodyPivot.add(coatSkirt);

  const coatChest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.34, 14), slickerMat);
  coatChest.position.y = 1.08;
  coatChest.castShadow = true;
  bodyPivot.add(coatChest);

  // Turned-down Raincoat Collar + Front Buttons
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 14), slickerDarkMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.24;
  bodyPivot.add(collar);

  for (const by of [0.56, 0.76, 0.96, 1.12]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8), btnMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, by, 0.38);
    bodyPivot.add(btn);
  }

  // Yellow Sleeves + Green Scaly Hands
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.5, 10), slickerMat);
    sleeve.position.set(side * 0.43, 0.94, side === 1 ? 0.1 : 0);
    sleeve.rotation.z = side * 0.25;
    if (side === 1) sleeve.rotation.x = -0.5;
    sleeve.castShadow = true;
    bodyPivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), scaleMat);
    hand.position.set(side * 0.49, 0.72, side === 1 ? 0.22 : 0);
    bodyPivot.add(hand);
  }

  // Curving Spiky Green Crocodile Tail sticking out back!
  const tailSegments = [
    { z: -0.5, y: 0.45, r1: 0.22, r2: 0.16, len: 0.42 },
    { z: -0.82, y: 0.38, r1: 0.16, r2: 0.1, len: 0.38 },
    { z: -1.1, y: 0.35, r1: 0.1, r2: 0.03, len: 0.34 },
  ];
  for (const ts of tailSegments) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(ts.r2, ts.r1, ts.len, 10), scaleMat);
    seg.rotation.x = -Math.PI / 2.2;
    seg.position.set(0, ts.y, ts.z);
    seg.castShadow = true;
    bodyPivot.add(seg);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), bellyMat);
    spike.position.set(0, ts.y + ts.r1 + 0.04, ts.z);
    bodyPivot.add(spike);
  }

  // Green Croc Head & Long Sculpted Snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), scaleMat);
  head.position.set(0, 1.54, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.65), scaleMat);
  snout.position.set(0, 1.46, 0.48);
  snout.castShadow = true;
  bodyPivot.add(snout);

  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.56), bellyMat);
  lowerJaw.position.set(0, 1.35, 0.44);
  bodyPivot.add(lowerJaw);

  // Cute White Pointy Teeth along snout
  for (const side of [-1, 1]) {
    for (const tz of [0.34, 0.52, 0.7]) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 6), toothMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(side * 0.16, 1.37, tz);
      bodyPivot.add(tooth);
    }
    // Nostrils at tip
    const nos = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), scaleMat);
    nos.position.set(side * 0.1, 1.58, 0.74);
    bodyPivot.add(nos);

    // Big Cute Round Eyes
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), eyeWhiteMat);
    eye.position.set(side * 0.14, 1.66, 0.28);
    bodyPivot.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pupilMat);
    pupil.position.set(side * 0.14, 1.66, 0.36);
    bodyPivot.add(pupil);
  }

  // Pointed Yellow Fisherman Rain Hat!
  const hatBrim = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.22, 18), slickerDarkMat);
  hatBrim.position.set(0, 1.84, -0.02);
  hatBrim.rotation.x = -0.08;
  hatBrim.castShadow = true;
  bodyPivot.add(hatBrim);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.52, 16), slickerMat);
  hatCone.position.set(0, 2.08, -0.02);
  hatCone.rotation.x = -0.08;
  hatCone.castShadow = true;
  bodyPivot.add(hatCone);

  // Team Badge on Raincoat
  const badge = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshStandardMaterial({ color: teamColor, emissive: teamColor, emissiveIntensity: 0.4 })
  );
  badge.position.set(-0.22, 1.05, 0.36);
  bodyPivot.add(badge);

  return [slickerMat, slickerDarkMat, scaleMat];
}

export function createStylizedCharacter(species, team, isHuman, isBoss = false) {
  const group = new THREE.Group();
  const color = TEAM_COLORS[team].hex;
  const { tankGroup, inkLiquid, gunPivot, crown } = createSharedParts(team, isHuman, isBoss, color);

  const standing = new THREE.Group();
  const leftFoot = new THREE.Group();
  leftFoot.position.set(-0.21, 0, 0);
  standing.add(leftFoot);

  const rightFoot = new THREE.Group();
  rightFoot.position.set(0.21, 0, 0);
  standing.add(rightFoot);

  const bodyPivot = new THREE.Group();
  standing.add(bodyPivot);

  const flashMats = species === 'croc'
    ? buildRaincoatCroc(bodyPivot, leftFoot, rightFoot, isBoss, color)
    : buildDetectiveDuck(bodyPivot, leftFoot, rightFoot, isBoss, color);

  bodyPivot.add(tankGroup);
  bodyPivot.add(gunPivot);
  if (crown) bodyPivot.add(crown);

  // Human ring indicator on ground
  if (isHuman) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 0.96, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);
  }

  // Thick team outline (shows through walls & prevents blending into floor/containers!)
  if (!isHuman) {
    const outlineColor = team === 2 ? 0xff3b3b : 0xf472b6;
    const outlineMat = new THREE.MeshBasicMaterial({
      color: outlineColor,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: team === 2 ? 0.85 : 0.45,
    });
    const outlineMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 2.05, 12), outlineMat);
    outlineMesh.position.y = 1.05;
    outlineMesh.renderOrder = 1;
    standing.add(outlineMesh);
  }

  // Swim squid/blob form
  const swimBlob = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 14, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.38, roughness: 0.15 })
  );
  swimBlob.scale.set(1.1, 0.45, 1.45);
  swimBlob.position.y = 0.25;
  swimBlob.visible = false;

  // Compact, clean Health Pips above head + aim-only name tag (no oversized always-on labels!)
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, 2.48, 0);
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  const hpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.065),
    new THREE.MeshBasicMaterial({ color: team === 2 ? 0x22d35a : color, side: THREE.DoubleSide })
  );
  hpFill.position.z = 0.01;
  hpGroup.add(hpBg);
  hpGroup.add(hpFill);

  let nameTag = null;
  if (!isHuman) {
    const nc = document.createElement('canvas');
    nc.width = 160;
    nc.height = 40;
    const nctx = nc.getContext('2d');
    nctx.fillStyle = team === 2 ? 'rgba(22, 101, 52, 0.9)' : 'rgba(157, 23, 77, 0.9)';
    nctx.fillRect(10, 4, 140, 32);
    nctx.font = 'bold 20px sans-serif';
    nctx.textAlign = 'center';
    nctx.textBaseline = 'middle';
    nctx.fillStyle = '#ffffff';
    nctx.fillText(team === 2 ? 'ENEMY' : 'ALLY', 80, 20);
    const nTex = new THREE.CanvasTexture(nc);
    nTex.colorSpace = THREE.SRGBColorSpace;
    nameTag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.23),
      new THREE.MeshBasicMaterial({ map: nTex, transparent: true, side: THREE.DoubleSide })
    );
    nameTag.position.set(0, 0.2, 0.01);
    nameTag.visible = false; // Shown ONLY when directly aimed at!
    hpGroup.add(nameTag);
  }
  if (isHuman) hpGroup.visible = false;

  group.add(standing);
  group.add(swimBlob);
  group.add(hpGroup);
  sceneRefAdd(group);

  return {
    group,
    standing,
    bodyPivot,
    leftFoot,
    rightFoot,
    gunPivot,
    inkLiquid,
    swimBlob,
    hpGroup,
    hpFill,
    nameTag,
    flashMats,
  };
}

let activeScene = null;
export function setCharacterScene(scene) {
  activeScene = scene;
}
function sceneRefAdd(obj) {
  if (activeScene) activeScene.add(obj);
}
