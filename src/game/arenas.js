import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  addBrick,
  addCylinderBrick,
  getLegoMaterial,
  getRealisticStudGeometry,
  LEGO_COLORS,
} from './legoBuilder.js';

function createWoodPbrTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Rich warm European oak wood (like the user's tabletop in golden-hour light)
  ctx.fillStyle = '#b48352';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle plank bands
  for (let p = 0; p < 4; p++) {
    const py = (p / 4) * size;
    const tone = p % 2 === 0 ? 'rgba(92, 55, 24, 0.08)' : 'rgba(245, 206, 155, 0.07)';
    ctx.fillStyle = tone;
    ctx.fillRect(0, py, size, size / 4);
    // Plank seam line
    ctx.fillStyle = 'rgba(56, 30, 12, 0.22)';
    ctx.fillRect(0, py, size, 2);
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(0, py, size, 2);
  }

  for (let i = 0; i < 180; i++) {
    const y = (i * 2.85) % size;
    const alpha = 0.05 + (i % 5) * 0.02;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(236, 198, 148, ${alpha})` : `rgba(82, 46, 18, ${alpha})`;
    ctx.lineWidth = 1 + (i % 2);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i * 0.7) * 7, 340, y - Math.cos(i * 0.5) * 7, size, y);
    ctx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? 'rgba(155,155,155,0.22)' : 'rgba(100,100,100,0.22)';
    bCtx.lineWidth = 1;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.bezierCurveTo(170, y + Math.sin(i * 0.7) * 7, 340, y - Math.cos(i * 0.5) * 7, size, y);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);

  return { map, bumpMap };
}

/**
 * Builds the sunlit golden-hour oak tabletop diorama surrounding the active LEGO arena,
 * complete with beveled decorative bricks, LEGO challenge cards, and floating sunlit dust motes!
 */
export function buildTabletopEnvironment(scene) {
  const env = new THREE.Group();

  const { map, bumpMap } = createWoodPbrTextures();
  const woodMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.015,
    roughness: 0.64,
    metalness: 0.0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.85,
  });
  const table = new THREE.Mesh(new THREE.BoxGeometry(94, 1.4, 70), woodMat);
  table.position.set(0, -1.4, 0);
  table.receiveShadow = true;
  env.add(table);

  // Decorative beveled oversized LEGO bricks around the tabletop perimeter
  const props = [
    { color: 'red', sx: 3.4, sy: 1.4, sz: 1.7, x: -16.2, y: 0.0, z: -12.6, ry: 0.42 },
    { color: 'yellow', sx: 4.0, sy: 0.7, sz: 2.0, x: 16.5, y: -0.35, z: -12.2, ry: -0.35 },
    { color: 'cyan', sx: 2.6, sy: 1.4, sz: 2.6, x: -17.6, y: 0.0, z: 7.4, ry: 0.8 },
    { color: 'magenta', sx: 3.2, sy: 0.8, sz: 1.6, x: 17.2, y: -0.3, z: 8.2, ry: 0.25 },
    { color: 'blue', sx: 2.8, sy: 1.4, sz: 1.4, x: -11.8, y: 0.0, z: -15.6, ry: -0.2 },
    { color: 'orange', sx: 2.2, sy: 1.4, sz: 2.2, x: 11.8, y: 0.0, z: -15.2, ry: 0.55 },
  ];
  for (const p of props) {
    addBrick(env, p.color, p.sx, p.sy, p.sz, p.x, p.y, p.z, {
      ry: p.ry,
      studs: true,
      studUnit: 0.85,
    });
  }

  // Softly beveled LEGO challenge cards resting on the oak table (nod to user's photos!)
  const cardColors = [0x6ec3f4, 0xf6de52, 0x76d687, 0xf2a7c3];
  cardColors.forEach((hex, idx) => {
    const card = new THREE.Mesh(
      new RoundedBoxGeometry(3.5, 0.055, 5.0, 2, 0.02),
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.36,
        clearcoat: 0.35,
        clearcoatRoughness: 0.28,
      })
    );
    card.position.set(-15.8 + idx * 0.48, -0.66 + idx * 0.06, -2.5 + idx * 0.35);
    card.rotation.y = 0.2 + idx * 0.14;
    card.castShadow = true;
    card.receiveShadow = true;
    env.add(card);
  });

  // Stacked mini LEGO bricks on the right side
  addCylinderBrick(env, 'teal', 1.05, 1.75, 16.0, 0.18, -4.4, { studs: true });
  addBrick(env, 'white', 1.75, 1.05, 1.75, 16.0, 1.58, -4.4, { ry: 0.3, studs: true, studUnit: 0.85 });

  scene.add(env);
  return env;
}

/**
 * Floating golden-hour sunlit dust motes (signature LEGO Voyagers diorama atmosphere).
 */
export class AtmosphericDust {
  constructor(scene, count = 95) {
    const positions = new Float32Array(count * 3);
    this.phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 32;
      positions[i * 3 + 1] = 0.8 + Math.random() * 11;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 26;
      this.phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 245, 210, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 224, 155, 0.35)');
    grad.addColorStop(1, 'rgba(255, 220, 140, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.mat = mat;
    this.points = new THREE.Points(geo, mat);
    this.time = 0;
    this.mode = 'drift';
    scene.add(this.points);
  }

  setColor(hex, mode = 'drift') {
    this.mat.color.setHex(hex);
    this.mode = mode;
    this.mat.size = mode === 'rise' ? 0.3 : mode === 'sparkle' ? 0.28 : 0.24;
  }

  setVisible(v) {
    this.points.visible = v;
  }

  update(dt) {
    if (!this.points.visible) return;
    this.time += dt;
    const posAttr = this.points.geometry.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const ph = this.phases[i];
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      if (this.mode === 'rise') {
        // Rising fiery volcanic embers & sparks!
        y += (1.1 + (i % 5) * 0.28) * dt;
        x += Math.sin(this.time * 1.8 + ph) * dt * 0.45;
      } else if (this.mode === 'sparkle') {
        // Floating temple fireflies!
        y += Math.sin(this.time * 1.4 + ph) * dt * 0.35;
        x += Math.cos(this.time * 1.1 + ph) * dt * 0.35;
      } else {
        y += Math.sin(this.time * 0.65 + ph) * dt * 0.14;
        x += Math.cos(this.time * 0.42 + ph) * dt * 0.12;
      }
      if (y > 12) y = 0.6;
      if (y < 0.4) y = 11.0;
      posAttr.setXY(i, x, y);
    }
    posAttr.needsUpdate = true;
  }
}

/**
 * Creates a PHOTOREALISTIC LEGO baseplate with beveled edges AND real 3D chamfered LEGO studs
 * rendered in a single ultra-fast InstancedMesh draw call!
 */
export function createBaseplateFloor(width, depth, colorHex = 0x269b49) {
  const group = new THREE.Group();

  const mat = getLegoMaterial(colorHex, {
    roughness: 0.29,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });

  // Beveled thick baseplate slab
  const plateGeo = new RoundedBoxGeometry(width, 0.7, depth, 1, 0.045);
  const plate = new THREE.Mesh(plateGeo, mat);
  plate.position.y = -0.35;
  plate.receiveShadow = true;
  plate.castShadow = true;
  plate.userData.disposableGeo = true;
  group.add(plate);

  // Real 3D Chamfered LEGO Studs via single InstancedMesh!
  const pitch = 0.85;
  const cols = Math.floor((width - 0.5) / pitch);
  const rows = Math.floor((depth - 0.5) / pitch);
  const total = cols * rows;

  const studGeo = getRealisticStudGeometry(0.24, 0.12);
  const studs = new THREE.InstancedMesh(studGeo, mat, total);
  studs.castShadow = false;
  studs.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const startX = -((cols - 1) * pitch) / 2;
  const startZ = -((rows - 1) * pitch) / 2;

  let idx = 0;
  for (let ix = 0; ix < cols; ix++) {
    for (let iz = 0; iz < rows; iz++) {
      dummy.position.set(startX + ix * pitch, -0.008, startZ + iz * pitch);
      dummy.updateMatrix();
      studs.setMatrixAt(idx++, dummy.matrix);
    }
  }
  studs.instanceMatrix.needsUpdate = true;
  group.add(studs);

  return group;
}

/**
 * Tumbling 3D LEGO brick & stud particle burst system with beveled plastic pieces.
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.brickGeo = new RoundedBoxGeometry(0.24, 0.16, 0.24, 2, 0.025);
    this.studGeo = getRealisticStudGeometry(0.11, 0.085);
  }

  burst(pos, colors = ['yellow', 'cyan', 'red', 'white'], count = 12, speed = 6.5) {
    for (let i = 0; i < count; i++) {
      const col = colors[i % colors.length];
      const mesh = new THREE.Mesh(
        i % 2 === 0 ? this.brickGeo : this.studGeo,
        getLegoMaterial(col)
      );
      mesh.castShadow = true;
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.4,
        pos.y + 0.4 + Math.random() * 0.4,
        pos.z + (Math.random() - 0.5) * 0.4
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.7) * speed;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 3.2 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        life: 0.55 + Math.random() * 0.4,
        maxLife: 0.95,
      });
    }
  }

  ring(pos, color = 'cyan', maxScale = 3.2) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: LEGO_COLORS[color] ?? color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.14, pos.y + 0.14), pos.z);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      isRing: true,
      maxScale,
      life: 0.36,
      maxLife: 0.36,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        if (p.isRing) {
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
        }
        this.particles.splice(i, 1);
        continue;
      }

      if (p.isRing) {
        const prog = 1 - p.life / p.maxLife;
        const s = 1 + prog * p.maxScale;
        p.mesh.scale.set(s, s, 1);
        p.mesh.material.opacity = (1 - prog) * 0.85;
      } else {
        p.vy -= 18 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.mesh.position.y < 0.16) {
          p.mesh.position.y = 0.16;
          p.vy = Math.abs(p.vy) * 0.45;
          p.vx *= 0.72;
          p.vz *= 0.72;
        }
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        const scale = Math.min(1, p.life / 0.25);
        p.mesh.scale.setScalar(scale);
      }
    }
  }

  clear() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      if (p.isRing) {
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
      }
    }
    this.particles = [];
  }
}

/**
 * Crisp glowing P1 (cyan) or P2 (orange) indicator ring hovering just above the real 3D studs.
 */
export function createPlayerIndicator(playerIndex) {
  const color = playerIndex === 0 ? 0x00e0ff : 0xff921c;
  const group = new THREE.Group();

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.94, 32),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.13;
  group.add(ring);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.26,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.115;
  group.add(shadow);

  return { group, ring };
}
