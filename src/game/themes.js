import * as THREE from 'three';
import { getWaterNormalMap, LEGO_COLORS } from './legoBuilder.js';

/**
 * Per-theme lighting, volumetric clouds, GI bounce, fog, and particle atmosphere presets.
 */
export const THEME_ATMOSPHERES = {
  island: {
    skyTop: 0x2c7dd9,
    skyMid: 0x9cd2fa,
    skyHorizon: 0xffddb5,
    cloudLit: 0xfff8eb,
    cloudShadow: 0x7da4cc,
    fogColor: 0xe6d6c3,
    fogDensity: 0.011,
    sunColor: 0xffe4b8,
    sunIntensity: 2.4,
    sunPos: [15, 19, 13],
    hemiSky: 0xcce8ff,
    hemiGround: 0x2c6b8a,
    giBounce: 0x3ec6e8,
    giIntensity: 0.58,
    rimColor: 0x8fd4ff,
    moteColor: 0xfff3cc,
    moteMode: 'drift',
  },
  meadow: {
    skyTop: 0x3b8ce2,
    skyMid: 0xb6dffa,
    skyHorizon: 0xffe3b5,
    cloudLit: 0xfff9ec,
    cloudShadow: 0x8da9c4,
    fogColor: 0xeadbc5,
    fogDensity: 0.01,
    sunColor: 0xffe8c0,
    sunIntensity: 2.45,
    sunPos: [16, 18, 12],
    hemiSky: 0xd9f0ff,
    hemiGround: 0x45733b,
    giBounce: 0x62cc56,
    giIntensity: 0.65,
    rimColor: 0xffe0a3,
    moteColor: 0xfff6c7,
    moteMode: 'drift',
  },
  temple: {
    skyTop: 0x163d7a,
    skyMid: 0x4e96cc,
    skyHorizon: 0xffdca8,
    cloudLit: 0xffe8cc,
    cloudShadow: 0x476b8f,
    fogColor: 0x7baec2,
    fogDensity: 0.012,
    sunColor: 0xffe3b5,
    sunIntensity: 2.2,
    sunPos: [-14, 18, 13],
    hemiSky: 0x9de4ff,
    hemiGround: 0x1d4d5c,
    giBounce: 0x22e3f5,
    giIntensity: 0.72,
    rimColor: 0x5ce6ff,
    moteColor: 0x80f7ff,
    moteMode: 'sparkle',
  },
  stadium: {
    skyTop: 0x236fd6,
    skyMid: 0x95c9f5,
    skyHorizon: 0xffe5c4,
    cloudLit: 0xffffff,
    cloudShadow: 0x83a0bf,
    fogColor: 0xdbe6f0,
    fogDensity: 0.009,
    sunColor: 0xfff0d4,
    sunIntensity: 2.5,
    sunPos: [14, 22, 15],
    hemiSky: 0xd8ecff,
    hemiGround: 0x3b6e42,
    giBounce: 0x5bd47a,
    giIntensity: 0.55,
    rimColor: 0x99d1ff,
    moteColor: 0xffffff,
    moteMode: 'drift',
  },
  volcano: {
    skyTop: 0x160a26,
    skyMid: 0x5e1c3a,
    skyHorizon: 0xff6224,
    cloudLit: 0xff9d5c,
    cloudShadow: 0x2d1124,
    fogColor: 0x421722,
    fogDensity: 0.0135,
    sunColor: 0xff9a52,
    sunIntensity: 2.25,
    sunPos: [-13, 15, 11],
    hemiSky: 0xff8f66,
    hemiGround: 0x8f1d00,
    giBounce: 0xff5a0d,
    giIntensity: 1.05,
    rimColor: 0xff5a1f,
    moteColor: 0xffa63b,
    moteMode: 'rise',
  },
  quarry: {
    skyTop: 0x3c7fd9,
    skyMid: 0xb5d6f5,
    skyHorizon: 0xffd299,
    cloudLit: 0xfff4e0,
    cloudShadow: 0x9c8c80,
    fogColor: 0xecd2b5,
    fogDensity: 0.0105,
    sunColor: 0xffe0ad,
    sunIntensity: 2.45,
    sunPos: [16, 17, 13],
    hemiSky: 0xffe9cc,
    hemiGround: 0x8c5630,
    giBounce: 0xf0a648,
    giIntensity: 0.62,
    rimColor: 0xffc478,
    moteColor: 0xffe8b3,
    moteMode: 'drift',
  },
};

// Lightweight glossy LEGO scenery material cache (fast LOD shader for background dioramas)
const sceneryMatCache = new Map();
function getSceneryMat(colorKey, extra = {}) {
  const key = `${colorKey}:${JSON.stringify(extra)}`;
  if (sceneryMatCache.has(key)) return sceneryMatCache.get(key);
  const hex = typeof colorKey === 'number' ? colorKey : (LEGO_COLORS[colorKey] ?? 0xffffff);
  const isTrans = colorKey === 'transBlue' || colorKey === 'transClear';
  const mat = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: isTrans ? 0.14 : 0.34,
    metalness: 0.04,
    transparent: isTrans,
    opacity: isTrans ? (colorKey === 'transClear' ? 0.55 : 0.78) : 1,
    envMapIntensity: 1.05,
    ...extra,
  });
  sceneryMatCache.set(key, mat);
  return mat;
}

const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
const lowStudGeo = new THREE.CylinderGeometry(0.24, 0.25, 0.12, 8);

function addSceneryBrick(parent, color, sx, sy, sz, x = 0, y = 0, z = 0, opts = {}) {
  const mat = getSceneryMat(color, opts.matExtra);
  const mesh = new THREE.Mesh(unitBoxGeo, mat);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = false;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  parent.add(mesh);

  if (opts.studs) {
    const unit = opts.studUnit ?? 1.2;
    const cols = Math.min(6, Math.max(1, Math.round(sx / unit)));
    const rows = Math.min(6, Math.max(1, Math.round(sz / unit)));
    const count = cols * rows;
    const inst = new THREE.InstancedMesh(lowStudGeo, mat, count);
    inst.position.set(x, y + sy / 2 + 0.05, z);
    if (opts.ry) inst.rotation.y = opts.ry;
    const dummy = new THREE.Object3D();
    const stepX = sx / cols;
    const stepZ = sz / rows;
    let idx = 0;
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        dummy.position.set(-sx / 2 + stepX * (ix + 0.5), 0, -sz / 2 + stepZ * (iz + 0.5));
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }
  return mesh;
}

function addSceneryCyl(parent, color, radius, height, x = 0, y = 0, z = 0, opts = {}) {
  const mat = getSceneryMat(color);
  const mesh = new THREE.Mesh(unitCylGeo, mat);
  mesh.scale.set(radius, height, radius);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// ==================== REUSABLE LEGO DIORAMA PROPS ====================
function addLegoTree(parent, x, y, z, scale = 1, leafColor = 'green') {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  addSceneryCyl(g, 'brown', 0.32, 1.3, 0, 0.65, 0);
  addSceneryBrick(g, leafColor, 1.8, 0.62, 1.8, 0, 1.55, 0, { studs: true, studUnit: 0.9 });
  addSceneryBrick(g, leafColor, 1.35, 0.58, 1.35, 0, 2.1, 0, { studs: true, studUnit: 0.7 });
  addSceneryBrick(g, 'lime', 0.85, 0.48, 0.85, 0, 2.6, 0, { studs: true, studUnit: 0.85 });
  parent.add(g);
  return g;
}

function addLegoCloud(parent, x, y, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  addSceneryBrick(g, 'white', 3.4, 0.85, 1.6, 0, 0, 0, { receiveShadow: false });
  addSceneryBrick(g, 'white', 2.0, 0.72, 1.4, -0.35, 0.72, 0, { receiveShadow: false });
  addSceneryBrick(g, 'white', 1.4, 0.55, 1.1, 0.9, 0.52, 0.1, { receiveShadow: false });
  parent.add(g);
  return g;
}

function addSteppedRockBase(parent, width, depth, colorA = 'tan', colorB = 'darkGrey') {
  addSceneryBrick(parent, colorA, width + 1.4, 1.1, depth + 1.4, 0, -1.2, 0);
  addSceneryBrick(parent, colorB, width + 3.0, 1.4, depth + 3.0, 0, -2.4, 0);
}

function addWaterPlane(parent, colorHex = 0x1384c9, y = -2.35, animators = null, useWaterNormal = true) {
  const waterNormal = useWaterNormal ? getWaterNormalMap() : null;
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.09,
    metalness: 0.24,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    envMapIntensity: 1.95,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(140, 120), mat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = y;
  water.receiveShadow = true;
  water.userData.isWaterSurface = true;
  parent.add(water);

  if (animators && waterNormal) {
    animators.push((t) => {
      waterNormal.offset.set(t * 0.025, t * 0.016);
    });
  }

  // GPU-instanced LEGO stud-foam rings catching sunlight across the ocean/lagoon
  const rippleGeo = new THREE.CylinderGeometry(0.42, 0.45, 0.12, 8);
  const rippleMat = new THREE.MeshStandardMaterial({
    color: 0x62d4ff,
    roughness: 0.16,
    metalness: 0.08,
    envMapIntensity: 1.5,
  });
  const count = 56;
  const ripples = new THREE.InstancedMesh(rippleGeo, rippleMat, count);
  ripples.userData.isInstancedDetail = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (i % 5) * 0.28;
    const dist = 13 + (i % 7) * 3.4;
    dummy.position.set(Math.cos(ang) * dist * 1.25, y + 0.04, Math.sin(ang) * dist * 0.95 - 4);
    dummy.updateMatrix();
    ripples.setMatrixAt(i, dummy.matrix);
  }
  ripples.instanceMatrix.needsUpdate = true;
  parent.add(ripples);
  return { water, ripples };
}

function addInstancedFlowers(parent, count = 120, y = -2.32) {
  const flowerGeo = new THREE.CylinderGeometry(0.2, 0.22, 0.26, 6);
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.04 });
  const inst = new THREE.InstancedMesh(flowerGeo, flowerMat, count);
  inst.userData.isInstancedDetail = true;
  const palette = [0xf4c20d, 0xeeeff2, 0xc91a1f, 0x16b5df, 0xa8155d, 0x76bc15];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (i % 9) * 0.19;
    const dist = 12.2 + (i % 11) * 1.45;
    const x = Math.cos(ang) * dist * 1.25;
    const z = Math.sin(ang) * dist * 0.9;
    if (Math.abs(x) < 11 && Math.abs(z) < 8.5) continue;
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(0.8 + (i % 3) * 0.28);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.setHex(palette[i % palette.length]);
    inst.setColorAt(i, col);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

function addDistantMountains(parent, colors = ['teal', 'blue', 'darkGrey']) {
  const peaks = [
    { x: -24, z: -26, w: 12, h: 9.5, d: 8 },
    { x: -11, z: -30, w: 15, h: 12.5, d: 9 },
    { x: 5, z: -31, w: 14, h: 11.0, d: 9 },
    { x: 20, z: -27, w: 13, h: 10.0, d: 8 },
    { x: 32, z: -22, w: 10, h: 7.5, d: 8 },
    { x: -34, z: -20, w: 11, h: 7.0, d: 8 },
  ];
  peaks.forEach((pk, i) => {
    const col = colors[i % colors.length];
    addSceneryBrick(parent, col, pk.w, pk.h * 0.55, pk.d, pk.x, pk.h * 0.27 - 2.5, pk.z, { receiveShadow: false });
    addSceneryBrick(parent, col, pk.w * 0.65, pk.h * 0.45, pk.d * 0.68, pk.x, pk.h * 0.72 - 2.5, pk.z, { receiveShadow: false });
    addSceneryBrick(parent, 'white', pk.w * 0.34, pk.h * 0.16, pk.d * 0.38, pk.x, pk.h * 0.98 - 2.5, pk.z, { receiveShadow: false });
  });
}

// ==================== 1. SUNNY BRICK ARCHIPELAGO (Title / Select / Podium) ====================
function buildIslandTheme(group, animators, useWaterNormal = true) {
  addSteppedRockBase(group, 18.5, 10.5, 'tan', 'brown');
  const { ripples } = addWaterPlane(group, 0x1689cf, -2.25, animators, useWaterNormal);
  animators.push((t) => {
    ripples.position.y = Math.sin(t * 1.4) * 0.05;
  });

  // Left LEGO Lighthouse Islet
  const lh = new THREE.Group();
  lh.position.set(-13.8, -1.8, -8.5);
  addSceneryBrick(lh, 'tan', 5.2, 1.4, 5.2, 0, 0.2, 0, { studs: true, studUnit: 1.4 });
  addSceneryBrick(lh, 'green', 3.6, 0.6, 3.6, 0.2, 1.15, -0.2);
  addSceneryCyl(lh, 'white', 1.15, 1.6, 0, 2.2, 0);
  addSceneryCyl(lh, 'red', 1.05, 1.3, 0, 3.6, 0);
  addSceneryCyl(lh, 'white', 0.95, 1.3, 0, 4.9, 0);
  addSceneryCyl(lh, 'transClear', 0.85, 1.0, 0, 6.0, 0);
  addSceneryCyl(lh, 'red', 1.05, 0.65, 0, 6.8, 0);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe880 })
  );
  beacon.position.y = 6.0;
  lh.add(beacon);
  group.add(lh);

  // Right Palm & Hillside Islet
  const rightIsle = new THREE.Group();
  rightIsle.position.set(14.5, -1.7, -9.2);
  addSceneryBrick(rightIsle, 'tan', 6.5, 1.4, 5.6, 0, 0.2, 0, { studs: true, studUnit: 1.5 });
  addSceneryBrick(rightIsle, 'green', 4.6, 0.9, 4.0, 0, 1.3, 0);
  addLegoTree(rightIsle, -1.0, 1.75, -0.5, 1.25, 'green');
  addLegoTree(rightIsle, 1.3, 1.75, 0.8, 0.95, 'lime');
  group.add(rightIsle);

  // Cute LEGO Sailboat gently bobbing in the bay
  const boat = new THREE.Group();
  boat.position.set(4.5, -2.0, -13.5);
  addSceneryBrick(boat, 'red', 2.8, 0.65, 1.3, 0, 0.3, 0);
  addSceneryBrick(boat, 'white', 2.0, 0.4, 1.0, 0, 0.8, 0);
  addSceneryCyl(boat, 'brown', 0.1, 2.6, 0, 2.0, 0);
  addSceneryBrick(boat, 'yellow', 1.4, 1.6, 0.12, 0.4, 2.1, 0);
  group.add(boat);
  animators.push((t) => {
    boat.position.y = -2.0 + Math.sin(t * 1.8) * 0.14;
    boat.rotation.z = Math.sin(t * 1.3) * 0.07;
  });

  addDistantMountains(group, ['teal', 'green', 'blue']);
  const c1 = addLegoCloud(group, -11, 8.2, -18, 1.3);
  const c2 = addLegoCloud(group, 9, 9.4, -20, 1.55);
  const c3 = addLegoCloud(group, -2, 7.6, -24, 1.2);
  animators.push((t) => {
    c1.position.x = -11 + Math.sin(t * 0.18) * 2.5;
    c2.position.x = 9 + Math.cos(t * 0.14) * 3.0;
    c3.position.x = -2 + Math.sin(t * 0.12 + 1) * 2.8;
  });
}

// ==================== 2. GOLDEN WINDMILL MEADOW (Gouden Steentjes Jacht) ====================
function buildMeadowTheme(group, animators) {
  addSteppedRockBase(group, 20.6, 15.6, 'brown', 'darkGrey');

  const meadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 120),
    getSceneryMat('green', { roughness: 0.55 })
  );
  meadowFloor.rotation.x = -Math.PI / 2;
  meadowFloor.position.y = -2.4;
  meadowFloor.receiveShadow = true;
  group.add(meadowFloor);

  // Winding translucent blue LEGO river behind the meadow
  addSceneryBrick(group, 'cyan', 64, 0.22, 5.2, 0, -2.3, -13.8, { ry: 0.08 });

  // Terraced green & lime LEGO hills framing the arena
  const hills = [
    { x: -16.5, y: -1.4, z: -10.5, w: 7.5, h: 2.2, d: 6.5, c: 'lime' },
    { x: -18.5, y: -1.1, z: 2.5, w: 6.2, h: 2.6, d: 8.5, c: 'green' },
    { x: 17.5, y: -1.3, z: -8.5, w: 7.8, h: 2.4, d: 7.5, c: 'lime' },
    { x: 18.8, y: -1.6, z: 4.5, w: 6.0, h: 1.8, d: 7.0, c: 'green' },
    { x: -6.0, y: -0.9, z: -20.5, w: 11.0, h: 3.4, d: 7.5, c: 'green' },
    { x: 8.5, y: -0.6, z: -21.5, w: 12.0, h: 4.0, d: 8.0, c: 'lime' },
  ];
  for (const h of hills) {
    addSceneryBrick(group, h.c, h.w, h.h, h.d, h.x, h.y, h.z, { studs: true, studUnit: 1.8 });
  }

  // Iconic Rotating LEGO Windmill on the right hillside!
  const mill = new THREE.Group();
  mill.position.set(16.8, -0.1, -9.2);
  mill.rotation.y = -0.45;
  addSceneryBrick(mill, 'white', 3.0, 2.4, 3.0, 0, 1.2, 0);
  addSceneryBrick(mill, 'white', 2.4, 2.2, 2.4, 0, 3.4, 0);
  addSceneryBrick(mill, 'red', 2.8, 1.1, 2.8, 0, 5.0, 0);
  const sails = new THREE.Group();
  sails.position.set(0, 4.1, 1.45);
  addSceneryCyl(sails, 'yellow', 0.35, 0.45, 0, 0, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2;
    addSceneryBrick(blade, 'brown', 0.24, 3.0, 0.12, 0, 1.5, 0);
    addSceneryBrick(blade, 'yellow', 0.85, 2.2, 0.08, 0.45, 1.75, 0.04);
    sails.add(blade);
  }
  mill.add(sails);
  group.add(mill);
  animators.push((t) => {
    sails.rotation.z = -t * 0.75;
  });

  // Cozy LEGO cottage on the left hill
  const house = new THREE.Group();
  house.position.set(-16.2, -0.3, -10.2);
  house.rotation.y = 0.42;
  addSceneryBrick(house, 'yellow', 3.4, 2.2, 2.8, 0, 1.1, 0);
  addSceneryBrick(house, 'red', 3.9, 1.1, 3.3, 0, 2.75, 0);
  addSceneryBrick(house, 'red', 2.5, 0.9, 2.1, 0, 3.7, 0);
  addSceneryBrick(house, 'cyan', 0.8, 0.8, 0.15, -0.7, 1.2, 1.42);
  addSceneryBrick(house, 'brown', 0.8, 1.3, 0.15, 0.6, 0.65, 1.42);
  group.add(house);

  addLegoTree(group, -17.5, 0.15, 1.5, 1.35, 'green');
  addLegoTree(group, -15.2, -0.3, -5.8, 1.05, 'lime');
  addLegoTree(group, 17.8, -0.7, 3.5, 1.3, 'green');
  addLegoTree(group, -7.5, 0.8, -19.5, 1.4, 'green');
  addLegoTree(group, 5.5, 1.4, -20.5, 1.5, 'green');
  addInstancedFlowers(group, 120, -2.28);

  addDistantMountains(group, ['green', 'teal', 'blue']);
  const c1 = addLegoCloud(group, -13, 10.5, -22, 1.5);
  const c2 = addLegoCloud(group, 11, 11.2, -24, 1.65);
  animators.push((t) => {
    c1.position.x = -13 + Math.sin(t * 0.15) * 3.0;
    c2.position.x = 11 + Math.cos(t * 0.13) * 3.2;
  });
}

// ==================== 3. MYSTIC BRICK TEMPLE (Dubbele Knoppen Puzzel) ====================
function buildTempleTheme(group, animators, useWaterNormal = true) {
  addSteppedRockBase(group, 20.6, 15.6, 'darkGrey', 'tan');
  const { ripples } = addWaterPlane(group, 0x0b7b8f, -2.35, animators, useWaterNormal);
  animators.push((t) => {
    ripples.position.y = Math.sin(t * 1.5) * 0.06;
  });

  const pillarSpots = [
    [-15.5, -10.5, 6.2],
    [-17.2, -1.5, 4.8],
    [-15.2, 6.8, 3.6],
    [15.5, -10.5, 6.5],
    [17.2, -1.5, 5.0],
    [15.2, 6.8, 3.8],
  ];
  const crystals = [];
  pillarSpots.forEach(([px, pz, h], idx) => {
    const col = new THREE.Group();
    col.position.set(px, -2.3, pz);
    addSceneryBrick(col, 'tan', 3.4, 1.4, 3.4, 0, 0.7, 0);
    addSceneryBrick(col, 'darkGrey', 2.0, h, 2.0, 0, 1.4 + h / 2, 0);
    addSceneryBrick(col, 'tan', 2.6, 0.65, 2.6, 0, 1.4 + h + 0.3, 0);
    const crys = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? 0x20e0ff : 0xffcc22,
        emissive: idx % 2 === 0 ? 0x00b8e6 : 0xff9900,
        emissiveIntensity: 0.85,
        roughness: 0.18,
      })
    );
    crys.position.y = 1.4 + h + 1.55;
    col.add(crys);
    crystals.push({ mesh: crys, baseY: crys.position.y, phase: idx * 0.9 });
    group.add(col);
  });

  // Grand Ancient LEGO Temple Archway + Waterfall behind the arena!
  const arch = new THREE.Group();
  arch.position.set(0, -2.3, -17.5);
  addSceneryBrick(arch, 'darkGrey', 18, 2.5, 5.0, 0, 1.25, 0);
  addSceneryBrick(arch, 'tan', 3.2, 8.2, 3.2, -6.5, 6.5, 0);
  addSceneryBrick(arch, 'tan', 3.2, 8.2, 3.2, 6.5, 6.5, 0);
  addSceneryBrick(arch, 'darkGrey', 17.5, 2.0, 3.8, 0, 11.4, 0);
  addSceneryBrick(arch, 'gold', 6.5, 1.2, 2.6, 0, 12.9, 0);
  addSceneryBrick(arch, 'transBlue', 5.2, 8.5, 0.8, 0, 6.2, 0.2);
  group.add(arch);

  animators.push((t) => {
    for (const c of crystals) {
      c.mesh.rotation.y = t * 1.4 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(t * 2.4 + c.phase) * 0.25;
    }
  });
}

// ==================== 4. LEGO MEGASTADION (Brick Voetbal 3D) ====================
function buildStadiumTheme(group, animators) {
  addSteppedRockBase(group, 22.8, 14.8, 'lightGrey', 'darkGrey');

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 120),
    getSceneryMat('darkGrey', { roughness: 0.6 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.4;
  ground.receiveShadow = true;
  group.add(ground);

  // 4-Tier North LEGO Grandstand
  const stand = new THREE.Group();
  stand.position.set(0, -2.2, -13.2);
  for (let tier = 0; tier < 4; tier++) {
    addSceneryBrick(stand, tier % 2 === 0 ? 'white' : 'lightGrey', 28, 1.25, 2.4, 0, 0.65 + tier * 1.25, -tier * 1.75);
  }
  addSceneryBrick(stand, 'blue', 30, 0.85, 5.5, 0, 7.6, -4.6);
  addSceneryBrick(stand, 'yellow', 9.0, 2.0, 0.8, 0, 6.5, -1.8);
  group.add(stand);

  // Side fan grandstands (Cyan left, Orange right)
  for (const side of [-1, 1]) {
    const sStand = new THREE.Group();
    sStand.position.set(side * 17.5, -2.2, 0);
    for (let tier = 0; tier < 3; tier++) {
      addSceneryBrick(
        sStand,
        side === -1 ? 'cyan' : 'orange',
        2.2,
        1.2,
        16,
        side * tier * 1.65,
        0.6 + tier * 1.2,
        0
      );
    }
    group.add(sStand);
  }

  // Cheering colorful LEGO spectators (single InstancedMesh!)
  const specGeo = new THREE.BoxGeometry(0.68, 0.92, 0.68);
  const specMat = new THREE.MeshStandardMaterial({ roughness: 0.35 });
  const specCount = 56;
  const spectators = new THREE.InstancedMesh(specGeo, specMat, specCount);
  const fanPalette = [0xf4c20d, 0xc91a1f, 0x16b5df, 0xe36b0b, 0xa8155d, 0x76bc15, 0xeeeff2];
  const specData = [];
  const dummy = new THREE.Object3D();
  const colorObj = new THREE.Color();

  for (let i = 0; i < specCount; i++) {
    const tier = i % 4;
    const colIdx = Math.floor(i / 4);
    const x = -11.5 + colIdx * 1.75 + (tier % 2) * 0.4;
    const y = -0.5 + tier * 1.25;
    const z = -13.1 - tier * 1.75;
    specData.push({ x, y, z, phase: i * 0.65 });
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    spectators.setMatrixAt(i, dummy.matrix);
    colorObj.setHex(fanPalette[i % fanPalette.length]);
    spectators.setColorAt(i, colorObj);
  }
  spectators.instanceMatrix.needsUpdate = true;
  spectators.instanceColor.needsUpdate = true;
  group.add(spectators);

  animators.push((t) => {
    for (let i = 0; i < specCount; i++) {
      const s = specData[i];
      dummy.position.set(s.x, s.y + Math.abs(Math.sin(t * 4.2 + s.phase)) * 0.24, s.z);
      dummy.updateMatrix();
      spectators.setMatrixAt(i, dummy.matrix);
    }
    spectators.instanceMatrix.needsUpdate = true;
  });

  // 4 Towering LEGO Stadium Floodlights
  const corners = [
    [-15.5, -10.5],
    [15.5, -10.5],
    [-15.5, 9.5],
    [15.5, 9.5],
  ];
  for (const [cx, cz] of corners) {
    addSceneryCyl(group, 'darkGrey', 0.55, 11.5, cx, 3.4, cz);
    addSceneryBrick(group, 'white', 2.4, 1.5, 0.9, cx, 9.5, cz, { ry: Math.atan2(-cx, -cz) });
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.0, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
    );
    lamp.position.set(cx * 0.96, 9.5, cz * 0.96);
    lamp.lookAt(0, 0, 0);
    group.add(lamp);
  }
}

// ==================== 5. VOLCANIC LAVA CALDERA (Vallende Tegels) ====================
function buildVolcanoTheme(group, animators) {
  const lavaMat = new THREE.MeshStandardMaterial({
    color: 0xff3b00,
    emissive: 0xff4500,
    emissiveIntensity: 0.95,
    roughness: 0.4,
  });
  const magma = new THREE.Mesh(new THREE.PlaneGeometry(140, 120), lavaMat);
  magma.rotation.x = -Math.PI / 2;
  magma.position.y = -2.3;
  group.add(magma);

  const cliffs = [
    { x: -16.5, z: -12.5, w: 8.5, h: 7.2, d: 7.5 },
    { x: -6.5, z: -17.5, w: 10.5, h: 9.5, d: 7.0 },
    { x: 6.5, z: -18.0, w: 11.0, h: 10.8, d: 7.5 },
    { x: 17.0, z: -11.5, w: 8.5, h: 7.8, d: 7.5 },
    { x: -18.5, z: 2.0, w: 6.5, h: 5.5, d: 9.5 },
    { x: 18.5, z: 2.5, w: 6.5, h: 5.8, d: 9.5 },
  ];
  cliffs.forEach((c, i) => {
    addSceneryBrick(group, 'black', c.w, c.h * 0.6, c.d, c.x, c.h * 0.3 - 2.4, c.z);
    addSceneryBrick(group, 'darkGrey', c.w * 0.68, c.h * 0.45, c.d * 0.7, c.x, c.h * 0.78 - 2.4, c.z);
    if (i === 1 || i === 2) {
      const chute = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, c.h * 0.9, 0.8),
        new THREE.MeshBasicMaterial({ color: 0xff8011 })
      );
      chute.position.set(c.x, c.h * 0.42 - 2.4, c.z + c.d * 0.36);
      group.add(chute);
    }
  });

  const bubbleGeo = new THREE.SphereGeometry(0.6, 8, 6);
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xffb326 });
  const bubbles = new THREE.InstancedMesh(bubbleGeo, bubbleMat, 24);
  const bData = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const dist = 10.8 + (i % 5) * 2.2;
    bData.push({ x: Math.cos(ang) * dist * 1.15, z: Math.sin(ang) * dist * 0.9, phase: i * 1.1 });
  }
  group.add(bubbles);

  animators.push((t) => {
    lavaMat.emissiveIntensity = 0.82 + Math.sin(t * 3.2) * 0.18;
    for (let i = 0; i < bData.length; i++) {
      const b = bData[i];
      const pulse = (Math.sin(t * 2.5 + b.phase) + 1) * 0.5;
      dummy.position.set(b.x, -2.25 + pulse * 0.35, b.z);
      dummy.scale.setScalar(0.35 + pulse * 0.85);
      dummy.updateMatrix();
      bubbles.setMatrixAt(i, dummy.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  });
}

// ==================== 6. SUNNY LEGO QUARRY & CRANE (Toren Bouw Race) ====================
function buildQuarryTheme(group, animators) {
  addSteppedRockBase(group, 20.6, 15.6, 'tan', 'brown');

  const canyonFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 120),
    getSceneryMat('tan', { roughness: 0.65 })
  );
  canyonFloor.rotation.x = -Math.PI / 2;
  canyonFloor.position.y = -2.4;
  canyonFloor.receiveShadow = true;
  group.add(canyonFloor);

  const mesas = [
    { x: -16.5, z: -13.5, w: 10, h: 6.2, d: 6.5, c: 'orange' },
    { x: 0, z: -18.5, w: 15, h: 7.5, d: 7.0, c: 'brown' },
    { x: 17.5, z: -12.5, w: 10, h: 6.8, d: 6.5, c: 'orange' },
    { x: -18.5, z: 3.0, w: 6.5, h: 3.8, d: 9.0, c: 'tan' },
  ];
  for (const m of mesas) {
    addSceneryBrick(group, m.c, m.w, m.h * 0.6, m.d, m.x, m.h * 0.3 - 2.4, m.z);
    addSceneryBrick(group, 'tan', m.w * 0.72, m.h * 0.4, m.d * 0.72, m.x, m.h * 0.78 - 2.4, m.z);
  }

  // Towering Giant Yellow LEGO Construction Crane!
  const crane = new THREE.Group();
  crane.position.set(15.2, -2.3, -9.8);
  addSceneryBrick(crane, 'darkGrey', 3.4, 1.4, 3.4, 0, 0.7, 0);
  addSceneryBrick(crane, 'yellow', 1.6, 11.5, 1.6, 0, 7.1, 0);
  const boom = new THREE.Group();
  boom.position.set(0, 12.6, 0);
  addSceneryBrick(boom, 'yellow', 14.5, 1.1, 1.4, -3.5, 0, 0);
  addSceneryBrick(boom, 'red', 2.4, 1.4, 1.8, 3.6, 0.1, 0);
  addSceneryCyl(boom, 'black', 0.1, 4.0, -8.5, -2.2, 0);
  addSceneryBrick(boom, 'orange', 1.4, 0.9, 1.0, -8.5, -4.4, 0);
  crane.add(boom);
  group.add(crane);
  animators.push((t) => {
    boom.rotation.y = Math.sin(t * 0.35) * 0.32;
  });

  addSceneryBrick(group, 'blue', 4.4, 2.0, 2.2, -15.5, -1.3, -4.5, { ry: 0.25, studs: true, studUnit: 1.3 });
  addSceneryBrick(group, 'red', 4.4, 2.0, 2.2, -15.5, 0.7, -4.5, { ry: 0.1, studs: true, studUnit: 1.3 });
  addSceneryBrick(group, 'cyan', 4.4, 2.0, 2.2, 16.5, -1.3, 4.2, { ry: -0.3, studs: true, studUnit: 1.3 });

  addLegoCloud(group, -10, 11, -22, 1.4);
  addLegoCloud(group, 12, 12, -25, 1.6);
}

/**
 * Manages swapping the full 3D themed LEGO diorama environment per screen & challenge.
 */
export class ThemeEnvironmentManager {
  constructor(scene, isSoftwareGpu = false) {
    this.scene = scene;
    this.isSoftwareGpu = isSoftwareGpu;
    this.currentKey = null;
    this.group = null;
    this.animators = [];
    this.time = 0;
  }

  setTheme(themeKey) {
    if (this.currentKey === themeKey && this.group) return THEME_ATMOSPHERES[themeKey] || THEME_ATMOSPHERES.island;
    this.clear();

    this.currentKey = themeKey;
    this.group = new THREE.Group();
    this.animators = [];

    if (themeKey === 'meadow') buildMeadowTheme(this.group, this.animators);
    else if (themeKey === 'temple') buildTempleTheme(this.group, this.animators, !this.isSoftwareGpu);
    else if (themeKey === 'stadium') buildStadiumTheme(this.group, this.animators);
    else if (themeKey === 'volcano') buildVolcanoTheme(this.group, this.animators);
    else if (themeKey === 'quarry') buildQuarryTheme(this.group, this.animators);
    else buildIslandTheme(this.group, this.animators, !this.isSoftwareGpu);

    this.scene.add(this.group);
    return THEME_ATMOSPHERES[themeKey] || THEME_ATMOSPHERES.island;
  }

  update(dt) {
    this.time += dt;
    for (const fn of this.animators) fn(this.time);
  }

  clear() {
    if (this.group) {
      this.scene.remove(this.group);
      this.group = null;
    }
    this.animators = [];
    this.currentKey = null;
  }
}

export function getThemeForChallenge(challengeId) {
  switch (challengeId) {
    case 'brick-rush':
      return 'meadow';
    case 'coop-buttons':
      return 'temple';
    case 'brick-soccer':
      return 'stadium';
    case 'falling-tiles':
      return 'volcano';
    case 'tower-build':
      return 'quarry';
    default:
      return 'island';
  }
}
