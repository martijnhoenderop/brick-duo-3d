import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Authentic LEGO ABS plastic sRGB color palette (slightly richer/deeper for ACES Filmic lighting)
export const LEGO_COLORS = {
  yellow: 0xf4c20d,
  red: 0xc91a1f,
  blue: 0x104eb8,
  darkBlue: 0x102c5c,
  cyan: 0x16b5df,
  teal: 0x07858c,
  magenta: 0xa8155d,
  purple: 0x411c6b,
  orange: 0xe36b0b,
  brown: 0x562912,
  tan: 0x8f8368,
  white: 0xeeeff2,
  black: 0x16191f,
  darkGrey: 0x464d57,
  lightGrey: 0xa4acb5,
  green: 0x1f9440,
  lime: 0x76bc15,
  gold: 0xf5b916,
  transBlue: 0x1680f5,
  transClear: 0xeaf6ff,
};

// Real physical LEGO micro-seam tolerance (creates crisp shadow lines between stacked bricks)
const SEAM_GAP = 0.008;

const materialCache = new Map();
const roundedBoxCache = new Map();
const eyeTextureCache = new Map();

let absNormalTex = null;
let absRoughnessTex = null;
let waterNormalTex = null;
let realisticStudGeo = null;
let studRingAoMat = null;
let studRingAoGeo = null;

/**
 * Converts a 2D heightfield array into a crisp tangent-space RGB Normal Map texture.
 */
function heightfieldToNormalTexture(heightData, size, strength = 2.0, repeat = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

/**
 * Generates real tangent-space Normal Maps + PBR Roughness Map for injection-molded LEGO ABS plastic
 * (subtle micro-pebble grain, faint mold sheen variation, and delicate handling micro-scuffs).
 */
function ensureAbsTextures() {
  if (absNormalTex && absRoughnessTex) return;

  const size = 256;
  const height = new Float32Array(size * size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#363636'; // ~0.21 crisp glossy ABS base roughness
  rCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Subtle periodic ABS plastic micro-grain
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const grain =
        Math.sin(u * 14 + v * 9) * 0.14 +
        Math.cos(u * 23 - v * 17) * 0.1 +
        (rand() - 0.5) * 0.12;
      height[y * size + x] = grain;
    }
  }

  // Faint plastic injection swirl patches on roughness map
  for (let i = 0; i < 48; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 18 + rand() * 38;
    const g = rCtx.createRadialGradient(x, y, 2, x, y, rad);
    const tone = rand() > 0.5 ? 'rgba(92,92,92,0.14)' : 'rgba(24,24,24,0.14)';
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(54,54,54,0)');
    rCtx.fillStyle = g;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine molded micro-scuffs etched into both heightfield (normal map) and roughness map
  for (let i = 0; i < 85; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const len = 10 + rand() * 28;
    const ang = rand() * Math.PI * 2;
    const steps = Math.ceil(len);
    for (let s = 0; s < steps; s++) {
      const px = Math.floor(x0 + Math.cos(ang) * s);
      const py = Math.floor(y0 + Math.sin(ang) * s);
      const wx = ((px % size) + size) % size;
      const wy = ((py % size) + size) % size;
      height[wy * size + wx] -= 0.35;
    }
    rCtx.strokeStyle = `rgba(145,145,145,${0.06 + rand() * 0.08})`;
    rCtx.lineWidth = 0.9;
    rCtx.beginPath();
    rCtx.moveTo(x0, y0);
    rCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    rCtx.stroke();
  }

  absNormalTex = heightfieldToNormalTexture(height, size, 1.45, 2);

  absRoughnessTex = new THREE.CanvasTexture(roughCanvas);
  absRoughnessTex.wrapS = THREE.RepeatWrapping;
  absRoughnessTex.wrapT = THREE.RepeatWrapping;
  absRoughnessTex.repeat.set(2, 2);
}

/**
 * Generates an animated tileable tangent-space Water Wave Normal Map for glossy ocean/lagoon reflections!
 */
export function getWaterNormalMap() {
  if (waterNormalTex) return waterNormalTex;
  const size = 256;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const w1 = Math.sin(u * 4 + v * 2) * 0.45;
      const w2 = Math.cos(u * 3 - v * 5) * 0.35;
      const w3 = Math.sin(u * 9 + v * 7) * 0.16;
      const w4 = Math.cos(u * 13 - v * 11) * 0.08;
      height[y * size + x] = w1 + w2 + w3 + w4;
    }
  }
  waterNormalTex = heightfieldToNormalTexture(height, size, 2.2, 8);
  return waterNormalTex;
}

export function setLegoMaterialLayers({ pbr = true, normalMap = true }) {
  ensureAbsTextures();
  for (const mat of materialCache.values()) {
    if (!mat.isMeshPhysicalMaterial) continue;
    const isTrans = mat.transparent;
    const isGold = mat.metalness > 0.5;
    if (pbr) {
      mat.clearcoat = isTrans ? 1.0 : isGold ? 0.92 : 0.82;
      mat.roughness = isTrans ? 0.06 : isGold ? 0.16 : 0.28;
      mat.envMapIntensity = isTrans ? 2.1 : isGold ? 1.55 : 1.35;
    } else {
      mat.clearcoat = 0.0;
      mat.roughness = 0.82;
      mat.envMapIntensity = 0.15;
    }
    if (!isTrans && !isGold) {
      mat.normalMap = normalMap ? absNormalTex : null;
      mat.normalScale.set(normalMap ? 0.34 : 0, normalMap ? 0.34 : 0);
      mat.roughnessMap = pbr ? absRoughnessTex : null;
    }
    mat.needsUpdate = true;
  }
}

/**
 * Realistic chamfered LEGO stud LatheGeometry with bottom fillet, vertical glossy wall,
 * chamfered upper bevel, and subtle molded rim ring.
 */
export function getRealisticStudGeometry(radius = 0.115, height = 0.082) {
  if (radius === 0.115 && height === 0.082 && realisticStudGeo) {
    return realisticStudGeo;
  }
  const r = radius;
  const h = height;
  const pts = [
    new THREE.Vector2(r * 1.04, 0),
    new THREE.Vector2(r, h * 0.78),
    new THREE.Vector2(r * 0.82, h),
    new THREE.Vector2(0, h),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  if (radius === 0.115 && height === 0.082) {
    realisticStudGeo = geo;
  }
  return geo;
}

function getStudCreviceMesh(radius = 0.115) {
  if (!studRingAoGeo) {
    studRingAoGeo = new THREE.RingGeometry(0.112, 0.142, 12);
    studRingAoGeo.rotateX(-Math.PI / 2);
  }
  if (!studRingAoMat) {
    studRingAoMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
  }
  const ring = new THREE.Mesh(studRingAoGeo, studRingAoMat);
  const s = radius / 0.115;
  ring.scale.set(s, 1, s);
  return ring;
}

function getBeveledBoxGeometry(sx, sy, sz, radius = 0.022) {
  const w = Math.max(0.04, sx - SEAM_GAP);
  const h = Math.max(0.04, sy - SEAM_GAP * 0.7);
  const d = Math.max(0.04, sz - SEAM_GAP);
  const r = Math.min(radius, w * 0.24, h * 0.24, d * 0.24);
  const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${r.toFixed(3)}`;
  if (roundedBoxCache.has(key)) return roundedBoxCache.get(key);
  const geo = new RoundedBoxGeometry(w, h, d, 1, r);
  roundedBoxCache.set(key, geo);
  return geo;
}

export function getLegoMaterial(colorKey, extra = {}) {
  ensureAbsTextures();
  const isTrans = colorKey === 'transBlue' || colorKey === 'transClear';
  const cacheKey = `${colorKey}:${JSON.stringify(extra)}`;
  if (materialCache.has(cacheKey)) return materialCache.get(cacheKey);

  const hex = typeof colorKey === 'number' ? colorKey : (LEGO_COLORS[colorKey] ?? 0xffffff);
  let mat;
  if (isTrans) {
    // Glossy translucent polycarbonate without triggering Three.js's hidden full-scene transmission render pass
    mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: colorKey === 'transClear' ? 0.48 : 0.74,
      ior: 1.585,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.1,
      ...extra,
    });
  } else {
    const isGold = colorKey === 'gold';
    mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: isGold ? 0.16 : 0.28,
      metalness: isGold ? 0.78 : 0.02,
      ior: 1.46, // Exact LEGO ABS plastic refractive index
      reflectivity: 0.68,
      clearcoat: isGold ? 0.92 : 0.82,
      clearcoatRoughness: isGold ? 0.1 : 0.12,
      roughnessMap: isGold ? null : absRoughnessTex,
      normalMap: isGold ? null : absNormalTex,
      normalScale: new THREE.Vector2(0.34, 0.34),
      envMapIntensity: isGold ? 1.55 : 1.35,
      ...extra,
    });
  }
  materialCache.set(cacheKey, mat);
  return mat;
}

function markBrickPiece(obj) {
  obj.userData.isLegoPiece = true;
  return obj;
}

export function addBrick(parent, color, sx, sy, sz, x = 0, y = 0, z = 0, opts = {}) {
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const mat = getLegoMaterial(color, opts.matExtra);
  const bevel = opts.bevel ?? Math.min(0.028, Math.min(sx, sy, sz) * 0.12);
  const body = new THREE.Mesh(getBeveledBoxGeometry(sx, sy, sz, bevel), mat);
  body.castShadow = opts.castShadow ?? true;
  body.receiveShadow = opts.receiveShadow ?? true;
  group.add(body);

  if (opts.studs) {
    const unit = opts.studUnit ?? 0.36;
    const cols = opts.studCols ?? Math.max(1, Math.round(sx / unit));
    const rows = opts.studRows ?? Math.max(1, Math.round(sz / unit));
    const stepX = sx / cols;
    const stepZ = sz / rows;
    const studRadius = Math.min(0.115, Math.min(stepX, stepZ) * 0.32);
    const sGeo = getRealisticStudGeometry(studRadius, studRadius * 0.72);
    const topY = (sy - SEAM_GAP * 0.7) / 2;
    const totalStuds = cols * rows;

    if (totalStuds > 4) {
      const inst = new THREE.InstancedMesh(sGeo, mat, totalStuds);
      inst.castShadow = false;
      inst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let ix = 0; ix < cols; ix++) {
        for (let iz = 0; iz < rows; iz++) {
          dummy.position.set(
            -sx / 2 + stepX * (ix + 0.5),
            topY - 0.004,
            -sz / 2 + stepZ * (iz + 0.5)
          );
          dummy.updateMatrix();
          inst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    } else {
      for (let ix = 0; ix < cols; ix++) {
        for (let iz = 0; iz < rows; iz++) {
          const px = -sx / 2 + stepX * (ix + 0.5);
          const pz = -sz / 2 + stepZ * (iz + 0.5);
          const stud = new THREE.Mesh(sGeo, mat);
          stud.position.set(px, topY - 0.004, pz);
          stud.castShadow = true;
          stud.receiveShadow = true;
          group.add(stud);

          const ao = getStudCreviceMesh(studRadius);
          ao.position.set(px, topY + 0.002, pz);
          group.add(ao);
        }
      }
    }
  }

  parent.add(group);
  return group;
}

export function addCylinderBrick(parent, color, radius, height, x = 0, y = 0, z = 0, opts = {}) {
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const mat = getLegoMaterial(color);
  // Chamfered round LEGO brick via LatheGeometry so top & bottom edges catch rim light!
  const h2 = Math.max(0.04, (height - SEAM_GAP * 0.6) / 2);
  const bev = Math.min(0.022, radius * 0.12, h2 * 0.25);
  const pts = [
    new THREE.Vector2(0, -h2),
    new THREE.Vector2(radius - bev, -h2),
    new THREE.Vector2(radius, -h2 + bev),
    new THREE.Vector2(radius, h2 - bev),
    new THREE.Vector2(radius - bev, h2),
    new THREE.Vector2(0, h2),
  ];
  const cyl = new THREE.Mesh(new THREE.LatheGeometry(pts, 22), mat);
  cyl.castShadow = true;
  cyl.receiveShadow = true;
  group.add(cyl);

  if (opts.studs) {
    const sRad = Math.min(radius * 0.56, 0.28);
    const stud = new THREE.Mesh(getRealisticStudGeometry(sRad, sRad * 0.7), mat);
    stud.position.y = h2 - 0.004;
    stud.castShadow = true;
    stud.receiveShadow = true;
    group.add(stud);

    const ao = getStudCreviceMesh(sRad);
    ao.position.y = h2 + 0.002;
    group.add(ao);
  }

  parent.add(group);
  return group;
}

export function addRadarDish(parent, color, radius, height, x = 0, y = 0, z = 0, opts = {}) {
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const mat = getLegoMaterial(color);
  // Smooth curved LEGO parabolic dish via LatheGeometry!
  const pts = [
    new THREE.Vector2(0, height * 0.5),
    new THREE.Vector2(radius * 0.36, height * 0.5),
    new THREE.Vector2(radius * 0.72, height * 0.18),
    new THREE.Vector2(radius, -height * 0.38),
    new THREE.Vector2(radius * 0.95, -height * 0.5),
    new THREE.Vector2(0, -height * 0.5),
  ];
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat);
  dish.castShadow = true;
  dish.receiveShadow = true;
  group.add(dish);
  parent.add(group);
  return group;
}

export function addSlope(parent, color, w, h, d, x = 0, y = 0, z = 0, opts = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2, -h / 2);
  shape.lineTo(d / 2, -h / 2);
  shape.lineTo(d / 2, -h / 2 + h * 0.22);
  shape.lineTo(-d / 2, h / 2);
  shape.closePath();

  const bev = Math.min(0.018, w * 0.09, h * 0.09);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, w - bev * 2),
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -(w - bev * 2) / 2);
  geo.rotateY(Math.PI / 2);

  const mesh = markBrickPiece(new THREE.Mesh(geo, getLegoMaterial(color)));
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function addCurvedArch(parent, color, length, width, height, x = 0, y = 0, z = 0, opts = {}) {
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const shape = new THREE.Shape();
  const half = length / 2;
  const thick = height * 0.48;
  shape.moveTo(-half, -height / 2);
  shape.quadraticCurveTo(0, height * 0.85, half, -height / 2);
  shape.lineTo(half, -height / 2 + thick);
  shape.quadraticCurveTo(0, height * 0.85 + thick, -half, -height / 2 + thick);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.03,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -(width - 0.03) / 2);

  const mesh = new THREE.Mesh(geo, getLegoMaterial(color));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  parent.add(group);
  return group;
}

export function addQuarterTile(parent, color, r, thick, x = 0, y = 0, z = 0, opts = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(r, 0);
  shape.absarc(0, 0, r, 0, Math.PI / 2, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, thick - 0.02),
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.translate(-r * 0.4, -r * 0.4, -(thick - 0.02) / 2);

  const mesh = markBrickPiece(new THREE.Mesh(geo, getLegoMaterial(color)));
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function getEyeTexture(mood = 'wide') {
  if (eyeTextureCache.has(mood)) return eyeTextureCache.get(mood);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, 256, 256);

  // Molded tile edge shading
  const rimGrad = ctx.createRadialGradient(128, 128, 92, 128, 128, 128);
  rimGrad.addColorStop(0, 'rgba(0,0,0,0)');
  rimGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#0e1116';
  if (mood === 'wide') {
    ctx.beginPath();
    ctx.arc(128, 132, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(104, 102, 24, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'cheeky' || mood === 'sleepy') {
    ctx.beginPath();
    ctx.arc(128, 140, 72, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0e1116';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(52, 132);
    ctx.quadraticCurveTo(128, mood === 'sleepy' ? 164 : 104, 204, 132);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(112, 164, 20, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'arch') {
    ctx.beginPath();
    ctx.arc(128, 136, 72, Math.PI, 0);
    ctx.lineTo(200, 172);
    ctx.quadraticCurveTo(128, 128, 56, 172);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(116, 104, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  eyeTextureCache.set(mood, tex);
  return tex;
}

export function addGooglyEye(parent, x = 0, y = 0, z = 0, opts = {}) {
  const r = opts.radius ?? 0.2;
  const mood = opts.mood ?? 'wide';
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const whiteMat = getLegoMaterial('white');
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: getEyeTexture(mood),
    roughness: 0.16,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r * 1.03, 0.09, 24),
    [whiteMat, faceMat, whiteMat]
  );
  cyl.rotation.x = Math.PI / 2;
  cyl.castShadow = true;
  cyl.receiveShadow = true;
  group.add(cyl);

  parent.add(group);
  return group;
}

export function addAntenna(parent, x = 0, y = 0, z = 0, opts = {}) {
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const baseColor = opts.baseColor ?? 'yellow';
  const baseMat = getLegoMaterial(baseColor);
  const blackMat = getLegoMaterial('black');

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 16), baseMat);
  base.position.y = 0.09;
  base.castShadow = true;
  group.add(base);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), baseMat);
  dome.position.y = 0.18;
  group.add(dome);

  const stickPivot = new THREE.Group();
  stickPivot.position.y = 0.18;
  stickPivot.rotation.z = opts.tiltZ ?? 0.25;
  stickPivot.rotation.x = opts.tiltX ?? 0;

  const len = opts.length ?? 0.56;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, len, 10), blackMat);
  rod.position.y = len / 2;
  rod.castShadow = true;
  stickPivot.add(rod);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), blackMat);
  tip.position.y = len;
  stickPivot.add(tip);

  group.add(stickPivot);
  parent.add(group);
  return { group, stickPivot };
}

export function addGrill(parent, color, w, h, d, x = 0, y = 0, z = 0, opts = {}) {
  const group = markBrickPiece(new THREE.Group());
  group.position.set(x, y, z);
  if (opts.rx) group.rotation.x = opts.rx;
  if (opts.ry) group.rotation.y = opts.ry;
  if (opts.rz) group.rotation.z = opts.rz;

  const mat = getLegoMaterial(color);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.92, d * 0.45), getLegoMaterial('black'));
  back.position.z = -d * 0.2;
  group.add(back);

  const topBar = new THREE.Mesh(getBeveledBoxGeometry(w, h * 0.2, d, 0.012), mat);
  topBar.position.y = h * 0.4;
  group.add(topBar);
  const botBar = new THREE.Mesh(getBeveledBoxGeometry(w, h * 0.2, d, 0.012), mat);
  botBar.position.y = -h * 0.4;
  group.add(botBar);

  const slats = 5;
  for (let i = 0; i < slats; i++) {
    const slat = new THREE.Mesh(getBeveledBoxGeometry(w * 0.12, h, d, 0.01), mat);
    slat.position.x = -w * 0.42 + (w * 0.84 * i) / (slats - 1);
    slat.castShadow = true;
    group.add(slat);
  }

  parent.add(group);
  return group;
}

/**
 * Brick-by-Brick LEGO Assembly Animator!
 * Drops every individual LEGO brick of a model or arena sequentially from above
 * with tactile click-snap overshoot physics — just like LEGO Voyagers!
 */
export class BrickAssemblyManager {
  constructor() {
    this.activeJobs = [];
  }

  assemble(rootObject, opts = {}) {
    const stepDelay = opts.stepDelay ?? 0.045;
    const dropHeight = opts.dropHeight ?? 1.65;
    const dropDuration = opts.dropDuration ?? 0.24;
    const onBrickSnap = opts.onBrickSnap ?? null;

    // Collect direct/nested marked LEGO pieces sorted bottom-to-top
    const pieces = [];
    rootObject.updateMatrixWorld(true);
    const tmpPos = new THREE.Vector3();

    rootObject.traverse((child) => {
      if (child.userData.isLegoPiece) {
        child.getWorldPosition(tmpPos);
        pieces.push({
          obj: child,
          targetY: child.position.y,
          targetScale: child.scale.clone(),
          worldY: tmpPos.y,
          snapped: false,
        });
      }
    });

    if (pieces.length === 0) return;

    // Sort bottom-to-top so base bricks click in first, antennas & eyes last!
    pieces.sort((a, b) => a.worldY - b.worldY);

    // Cancel any existing assembly on this exact rootObject
    this.cancel(rootObject);

    // Initialize hidden above target
    for (const p of pieces) {
      p.obj.visible = false;
      p.obj.position.y = p.targetY + dropHeight;
    }

    this.activeJobs.push({
      root: rootObject,
      pieces,
      elapsed: 0,
      stepDelay,
      dropHeight,
      dropDuration,
      onBrickSnap,
    });
  }

  cancel(rootObject) {
    for (let i = this.activeJobs.length - 1; i >= 0; i--) {
      if (this.activeJobs[i].root === rootObject) {
        for (const p of this.activeJobs[i].pieces) {
          p.obj.visible = true;
          p.obj.position.y = p.targetY;
          p.obj.scale.copy(p.targetScale);
        }
        this.activeJobs.splice(i, 1);
      }
    }
  }

  update(dt) {
    for (let i = this.activeJobs.length - 1; i >= 0; i--) {
      const job = this.activeJobs[i];
      job.elapsed += dt;
      let allDone = true;

      for (let idx = 0; idx < job.pieces.length; idx++) {
        const p = job.pieces[idx];
        const startT = idx * job.stepDelay;
        const localT = job.elapsed - startT;
        if (localT < 0) {
          allDone = false;
          continue;
        }
        p.obj.visible = true;
        const u = Math.min(1, localT / job.dropDuration);

        if (u < 1) {
          allDone = false;
          // Crisp gravity drop + tactile plastic snap overshoot!
          const ease = 1 - Math.pow(1 - u, 3);
          const snapBounce = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) * 0.07 : 0;
          p.obj.position.y = p.targetY + (1 - ease) * job.dropHeight + snapBounce;
          const sq = 1 + snapBounce * 0.75;
          p.obj.scale.set(p.targetScale.x * sq, p.targetScale.y / sq, p.targetScale.z * sq);
        } else {
          p.obj.position.y = p.targetY;
          p.obj.scale.copy(p.targetScale);
          if (!p.snapped) {
            p.snapped = true;
            job.onBrickSnap?.(idx, job.pieces.length);
          }
        }
      }

      if (allDone) {
        this.activeJobs.splice(i, 1);
      }
    }
  }
}
