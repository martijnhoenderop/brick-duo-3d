import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { addBrick, addCylinderBrick, getLegoMaterial, getRealisticStudGeometry, LEGO_COLORS } from './legoBuilder.js';
import { animateLegoCharacter, buildLegoCharacterMesh, getCharacterMeta } from './characters.js';
import { createBaseplateFloor, createPlayerIndicator } from './arenas.js';
import { sound } from './sound.js';

export const CHALLENGES = [
  {
    id: 'brick-rush',
    title: 'Gouden Steentjes Jacht',
    mode: 'DUEL',
    modeLabel: 'Duel',
    icon: '🪙',
    duration: 45,
    accent: '#f7c918',
    shortDesc: 'Verzamel de meeste LEGO-steentjes en ontwijk de draaimolen!',
    tip: 'Gebruik Dash (B) of Special (X) om steentjes bij elkaar los te beuken!',
  },
  {
    id: 'coop-buttons',
    title: 'Dubbele Knoppen Puzzel',
    mode: 'COOP',
    modeLabel: 'Samenwerken',
    icon: '🤝',
    duration: 65,
    accent: '#20c4ec',
    shortDesc: 'Werk samen! Activeer tegelijk knoppen en schuif blokken om 5 poorten te openen!',
    tip: 'Jullie winnen of verliezen SAMEN — overleg wie op welke plaat staat!',
  },
  {
    id: 'brick-soccer',
    title: 'Brick Voetbal 3D',
    mode: 'DUEL',
    modeLabel: 'Duel',
    icon: '⚽',
    duration: 60,
    accent: '#25a54a',
    shortDesc: 'Knallen maar! Eerste tot 5 goals of meeste goals wint!',
    tip: 'P1 scoort rechts (Oranje doel), P2 scoort links (Blauw doel)!',
  },
  {
    id: 'falling-tiles',
    title: 'Vallende Tegels',
    mode: 'DUEL',
    modeLabel: 'Duel • Best of 3',
    icon: '🌋',
    duration: 90,
    accent: '#e83b3b',
    shortDesc: 'De vloer stort achter je in! Blijf boven de lava in 3 spannende rondes!',
    tip: 'Spring (A) en zweef of dash over gaten om je rivaal af te snijden!',
  },
  {
    id: 'tower-build',
    title: 'Toren Bouw Race',
    mode: 'COOP',
    modeLabel: 'Samen Bouwen',
    icon: '🏗️',
    duration: 60,
    accent: '#b91b6b',
    shortDesc: 'Breng samen 10 bouwstenen naar het midden en bouw de Megatoren!',
    tip: 'Loop tegen een blok om het op te tillen en breng het naar het midden!',
  },
];

function createPlayerActor(playerIndex, charId, spawnPos, arenaGroup) {
  const meta = getCharacterMeta(charId);
  const visual = buildLegoCharacterMesh(charId);
  const indicator = createPlayerIndicator(playerIndex);

  const root = new THREE.Group();
  root.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
  root.add(visual.root);
  root.add(indicator.group);
  arenaGroup.add(root);

  // Subtle magnet/shield bubble (hidden unless active)
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 18, 14),
    new THREE.MeshBasicMaterial({
      color: playerIndex === 0 ? 0x20c4ec : 0xff9d2e,
      transparent: true,
      opacity: 0.24,
      wireframe: false,
    })
  );
  shieldMesh.position.y = 0.85;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  return {
    index: playerIndex,
    charId,
    meta,
    root,
    visual,
    indicator,
    shieldMesh,
    pos: new THREE.Vector3(spawnPos.x, spawnPos.y, spawnPos.z),
    vel: new THREE.Vector3(),
    facing: playerIndex === 0 ? Math.PI / 2 : -Math.PI / 2,
    grounded: true,
    coyoteTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    specialCooldown: 0,
    hoverTimer: 0,
    turboTimer: 0,
    magnetTimer: 0,
    stunTimer: 0,
    animTime: Math.random() * 10,
    squashX: 1,
    squashY: 1,
    score: 0,
    alive: true,
    carrying: null,
    combo: 0,
    comboTimer: 0,
  };
}

export class ChallengeController {
  constructor(scene, particles, input, onHudUpdate, onFinish) {
    this.scene = scene;
    this.particles = particles;
    this.input = input;
    this.onHudUpdate = onHudUpdate;
    this.onFinish = onFinish;

    this.arenaGroup = null;
    this.players = [];
    this.challengeMeta = null;
    this.state = null;
    this.projectiles = [];
    this.shakeAmount = 0;
    this.countdownTimer = 2.6;
    this.lastCountdownInt = 4;
    this.finished = false;
    this.paused = false;
    this.bannerText = '';
    this.bannerTimer = 0;
  }

  start(challengeId, charIds) {
    this.cleanup();
    this.challengeMeta = CHALLENGES.find((c) => c.id === challengeId) || CHALLENGES[0];
    this.arenaGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);
    this.projectiles = [];
    this.finished = false;
    this.paused = false;
    this.shakeAmount = 0;
    this.countdownTimer = 2.55;
    this.lastCountdownInt = 4;
    this.bannerText = '';
    this.bannerTimer = 0;

    this.state = {
      timeLeft: this.challengeMeta.duration,
      elapsed: 0,
      coopScore: 0,
      coopGoal: 5,
      round: 1,
      roundWins: [0, 0],
      roundResetTimer: 0,
      goalResetTimer: 0,
      boundsX: 9.2,
      boundsZ: 6.7,
    };

    if (challengeId === 'brick-rush') {
      this._setupBrickRush(charIds);
    } else if (challengeId === 'coop-buttons') {
      this._setupCoopButtons(charIds);
    } else if (challengeId === 'brick-soccer') {
      this._setupBrickSoccer(charIds);
    } else if (challengeId === 'falling-tiles') {
      this._setupFallingTiles(charIds);
    } else if (challengeId === 'tower-build') {
      this._setupTowerBuild(charIds);
    }

    this._emitHud();
  }

  cleanup() {
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup.traverse((obj) => {
        if (obj.isMesh && obj.geometry && obj.userData.disposableGeo) {
          obj.geometry.dispose();
        }
      });
      this.arenaGroup = null;
    }
    this.players = [];
    this.projectiles = [];
    this.particles.clear();
  }

  _showBanner(text, duration = 1.6) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  _addArenaWalls(w, d, wallColor = 'white', accentColor = 'red') {
    const hw = w / 2;
    const hd = d / 2;
    const h = 0.75;
    const t = 0.55;
    addBrick(this.arenaGroup, wallColor, w + t * 2, h, t, 0, h / 2, -hd - t / 2, { studs: true, studUnit: 0.9 });
    addBrick(this.arenaGroup, wallColor, w + t * 2, h, t, 0, h / 2, hd + t / 2, { studs: true, studUnit: 0.9 });
    addBrick(this.arenaGroup, wallColor, t, h, d, -hw - t / 2, h / 2, 0, { studs: true, studUnit: 0.9 });
    addBrick(this.arenaGroup, wallColor, t, h, d, hw + t / 2, h / 2, 0, { studs: true, studUnit: 0.9 });
    // Corner beacons
    const corners = [
      [-hw - t / 2, -hd - t / 2],
      [hw + t / 2, -hd - t / 2],
      [-hw - t / 2, hd + t / 2],
      [hw + t / 2, hd + t / 2],
    ];
    for (const [cx, cz] of corners) {
      addBrick(this.arenaGroup, accentColor, 0.9, 1.35, 0.9, cx, 0.68, cz, { studs: true, studUnit: 0.45 });
    }
  }

  // ==================== 1. GOUDEN STEENTJES JACHT ====================
  _setupBrickRush(charIds) {
    this.state.boundsX = 9.2;
    this.state.boundsZ = 6.7;
    this.arenaGroup.add(createBaseplateFloor(20, 15, 0x3eb857));
    this._addArenaWalls(20, 15, 'lightGrey', 'yellow');

    // Center rotating LEGO sweeper windmill
    const hub = new THREE.Group();
    addCylinderBrick(hub, 'red', 0.72, 0.95, 0, 0.48, 0, { studs: true });
    const bar = addBrick(hub, 'yellow', 7.4, 0.42, 0.52, 0, 0.56, 0, { studs: true, studUnit: 0.75 });
    this.arenaGroup.add(hub);
    this.state.sweeper = { hub, bar, angle: 0, radius: 3.7 };

    // 2 Bouncy Spring Jump Pads
    this.state.jumpPads = [
      { x: -5.8, z: -3.5 },
      { x: 5.8, z: 3.5 },
    ].map((pos) => {
      const pad = addCylinderBrick(this.arenaGroup, 'cyan', 1.05, 0.24, pos.x, 0.12, pos.z, { studs: true });
      addCylinderBrick(this.arenaGroup, 'yellow', 0.62, 0.3, pos.x, 0.15, pos.z);
      return { ...pos, mesh: pad };
    });

    this.state.collectibles = [];
    this.state.spawnTimer = 0.2;

    this.players = [
      createPlayerActor(0, charIds[0], { x: -5.5, y: 0, z: 2.5 }, this.arenaGroup),
      createPlayerActor(1, charIds[1], { x: 5.5, y: 0, z: -2.5 }, this.arenaGroup),
    ];

    for (let i = 0; i < 8; i++) this._spawnRushBrick();
  }

  _spawnRushBrick(forcedPos = null, forcedType = null) {
    const roll = Math.random();
    const type = forcedType || (roll < 0.14 ? 'rainbow' : roll < 0.42 ? 'gold' : 'normal');
    const value = type === 'rainbow' ? 5 : type === 'gold' ? 3 : 1;
    const colors = ['red', 'cyan', 'magenta', 'blue', 'orange', 'lime'];
    const color = type === 'gold' ? 'gold' : type === 'rainbow' ? 'magenta' : colors[Math.floor(Math.random() * colors.length)];

    const group = new THREE.Group();
    if (type === 'rainbow') {
      addBrick(group, 'cyan', 0.76, 0.32, 0.76, 0, 0, 0, { studs: true, studCols: 2, studRows: 2 });
      addBrick(group, 'gold', 0.56, 0.32, 0.56, 0, 0.3, 0, { studs: true, studCols: 2, studRows: 2 });
    } else if (type === 'gold') {
      addBrick(group, 'gold', 0.72, 0.44, 0.46, 0, 0.14, 0, { studs: true, studCols: 2, studRows: 1 });
    } else {
      addBrick(group, color, 0.54, 0.38, 0.54, 0, 0.14, 0, { studs: true, studCols: 2, studRows: 2 });
    }

    const x = forcedPos ? forcedPos.x : (Math.random() - 0.5) * 16.4;
    const z = forcedPos ? forcedPos.z : (Math.random() - 0.5) * 11.4;
    const y = forcedPos ? 1.4 : 6.5 + Math.random() * 3;
    group.position.set(x, y, z);
    this.arenaGroup.add(group);

    this.state.collectibles.push({
      mesh: group,
      type,
      value,
      color,
      vy: forcedPos ? 5.2 : 0,
      vx: forcedPos ? (Math.random() - 0.5) * 6 : 0,
      vz: forcedPos ? (Math.random() - 0.5) * 6 : 0,
      bobOffset: Math.random() * Math.PI * 2,
      pickupDelay: forcedPos ? 0.38 : 0,
    });
  }

  // ==================== 2. DUBBELE KNOPPEN PUZZEL (CO-OP) ====================
  _setupCoopButtons(charIds) {
    this.state.boundsX = 9.2;
    this.state.boundsZ = 6.7;
    this.state.coopGoal = 5;
    this.state.coopScore = 0;

    this.arenaGroup.add(createBaseplateFloor(20, 15, 0x2675c7));
    this._addArenaWalls(20, 15, 'white', 'cyan');

    // Back golden monument showing 5 pillars that light up as team completes stages!
    this.state.pillars = [];
    for (let i = 0; i < 5; i++) {
      const px = -5.6 + i * 2.8;
      const base = addBrick(this.arenaGroup, 'darkGrey', 1.4, 0.7, 1.2, px, 0.35, -7.2, { studs: true, studUnit: 0.65 });
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.9, 0.95),
        new THREE.MeshStandardMaterial({ color: 0x3b4454, emissive: 0x000000, roughness: 0.3 })
      );
      glow.position.set(px, 1.55, -7.2);
      glow.castShadow = true;
      this.arenaGroup.add(glow);
      this.state.pillars.push({ base, glow });
    }

    this.state.stageGroup = new THREE.Group();
    this.arenaGroup.add(this.state.stageGroup);

    this.players = [
      createPlayerActor(0, charIds[0], { x: -4.2, y: 0, z: 3.5 }, this.arenaGroup),
      createPlayerActor(1, charIds[1], { x: 4.2, y: 0, z: 3.5 }, this.arenaGroup),
    ];

    this._buildCoopStage(0);
  }

  _buildCoopStage(stageIdx) {
    // Clear previous stage props
    while (this.state.stageGroup.children.length > 0) {
      this.state.stageGroup.remove(this.state.stageGroup.children[0]);
    }
    this.state.plates = [];
    this.state.crates = [];
    this.state.hazardBar = null;
    this.state.stageHoldTimer = 0;

    const addPlate = (x, z, colorName, requiresCrate = false) => {
      const group = new THREE.Group();
      group.position.set(x, 0.08, z);
      const base = addBrick(group, 'darkGrey', 2.2, 0.16, 2.2, 0, 0, 0);
      const padMat = new THREE.MeshStandardMaterial({
        color: LEGO_COLORS[colorName],
        emissive: LEGO_COLORS[colorName],
        emissiveIntensity: 0.15,
        roughness: 0.25,
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.2, 1.72), padMat);
      pad.position.y = 0.09;
      group.add(pad);
      this.state.stageGroup.add(group);
      this.state.plates.push({ x, z, radius: 1.25, colorName, requiresCrate, pad, padMat, pressed: false });
    };

    const addCrate = (x, z, colorName = 'yellow') => {
      const group = new THREE.Group();
      group.position.set(x, 0.6, z);
      addBrick(group, colorName, 1.24, 1.2, 1.24, 0, 0, 0, { studs: true, studUnit: 0.62 });
      this.state.stageGroup.add(group);
      this.state.crates.push({ mesh: group, pos: group.position, vel: new THREE.Vector3(), radius: 0.72 });
    };

    if (stageIdx === 0) {
      // Stage 1: Sync stand on two glowing plates!
      addPlate(-5.6, -1.8, 'cyan');
      addPlate(5.6, -1.8, 'orange');
      this._showBanner('POORT 1: Sta TEGELIJK op beide lichtplaten!', 2.4);
    } else if (stageIdx === 1) {
      // Stage 2: Push 1 crate onto yellow plate + stand on cyan plate
      addPlate(0, -3.2, 'yellow', true);
      addCrate(0, 2.2, 'yellow');
      addPlate(-6.4, 2.0, 'cyan');
      addPlate(6.4, 2.0, 'orange');
      this._showBanner('POORT 2: Duw het gele blok op de gele plaat + sta samen op de andere!', 2.8);
    } else if (stageIdx === 2) {
      // Stage 3: Rotating beam between two plates
      addPlate(-6.2, -2.8, 'cyan');
      addPlate(6.2, 2.8, 'orange');
      const pivot = new THREE.Group();
      addCylinderBrick(pivot, 'red', 0.65, 0.85, 0, 0.42, 0, { studs: true });
      addBrick(pivot, 'red', 10.6, 0.4, 0.46, 0, 0.52, 0, { studs: true, studUnit: 0.8 });
      this.state.stageGroup.add(pivot);
      this.state.hazardBar = { pivot, angle: 0, radius: 5.3, speed: 1.35 };
      this._showBanner('POORT 3: Spring over de draaibalk en druk tegelijk beide platen in!', 2.6);
    } else if (stageIdx === 3) {
      // Stage 4: Two crates onto two plates!
      addPlate(-5.2, -3.2, 'yellow', true);
      addPlate(5.2, -3.2, 'lime', true);
      addCrate(-4.0, 2.6, 'yellow');
      addCrate(4.0, 2.6, 'lime');
      this._showBanner('POORT 4: Duw samen BEIDE schuifblokken op hun plek!', 2.6);
    } else {
      // Stage 5: Final mega-sync! 1 center crate + 2 side plates + sweeper!
      addPlate(0, -3.4, 'gold', true);
      addCrate(0, 3.0, 'gold');
      addPlate(-6.8, -0.5, 'cyan');
      addPlate(6.8, -0.5, 'orange');
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, 0);
      addCylinderBrick(pivot, 'magenta', 0.6, 0.85, 0, 0.42, 0, { studs: true });
      addBrick(pivot, 'magenta', 8.0, 0.4, 0.42, 0, 0.52, 0, { studs: true, studUnit: 0.75 });
      this.state.stageGroup.add(pivot);
      this.state.hazardBar = { pivot, angle: 0, radius: 4.0, speed: 1.55 };
      this._showBanner('LAATSTE POORT: Gouden blok in het midden + beide zijplaten tegelijk!', 2.8);
    }
  }

  // ==================== 3. BRICK VOETBAL 3D ====================
  _setupBrickSoccer(charIds) {
    this.state.boundsX = 10.2;
    this.state.boundsZ = 6.4;
    this.arenaGroup.add(createBaseplateFloor(22, 14, 0x2ea64f));

    // Crisp white pitch lines sitting cleanly above the 3D studs
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 13.4), lineMat);
    midLine.position.y = 0.12;
    this.arenaGroup.add(midLine);

    const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.3, 36), lineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.125;
    this.arenaGroup.add(ring);

    // Side walls with goal openings at x = +/- 11, z in [-2.6, 2.6]
    addBrick(this.arenaGroup, 'white', 22.8, 0.85, 0.55, 0, 0.42, -7.25, { studs: true, studUnit: 0.9 });
    addBrick(this.arenaGroup, 'white', 22.8, 0.85, 0.55, 0, 0.42, 7.25, { studs: true, studUnit: 0.9 });

    // Left & Right side segments flanking the goals
    for (const side of [-1, 1]) {
      const x = side * 11.25;
      const goalColor = side === -1 ? 'cyan' : 'orange';
      addBrick(this.arenaGroup, 'white', 0.55, 0.85, 4.4, x, 0.42, -4.9, { studs: true, studUnit: 0.8 });
      addBrick(this.arenaGroup, 'white', 0.55, 0.85, 4.4, x, 0.42, 4.9, { studs: true, studUnit: 0.8 });
      // Goal posts + crossbar + back net wall
      addBrick(this.arenaGroup, goalColor, 0.42, 2.5, 0.42, x, 1.25, -2.65, { studs: true, studUnit: 0.4 });
      addBrick(this.arenaGroup, goalColor, 0.42, 2.5, 0.42, x, 1.25, 2.65, { studs: true, studUnit: 0.4 });
      addBrick(this.arenaGroup, goalColor, 0.42, 0.42, 5.7, x, 2.55, 0, { studs: true, studUnit: 0.8 });
      // Back wall of goal
      addBrick(this.arenaGroup, goalColor, 0.3, 2.4, 5.6, x + side * 1.5, 1.2, 0);
      // Colored floor inside goal
      const gFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 5.2),
        new THREE.MeshStandardMaterial({ color: LEGO_COLORS[goalColor], roughness: 0.4 })
      );
      gFloor.rotation.x = -Math.PI / 2;
      gFloor.position.set(x + side * 0.75, 0.03, 0);
      this.arenaGroup.add(gFloor);
    }

    // Speed boost pads in midfield
    this.state.boostPads = [
      { x: 0, z: -4.2 },
      { x: 0, z: 4.2 },
    ].map((pos) => {
      addBrick(this.arenaGroup, 'yellow', 1.6, 0.14, 1.0, pos.x, 0.07, pos.z, { studs: true, studUnit: 0.5 });
      return pos;
    });

    // Chunky 3D LEGO Soccer Ball
    const ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.82, 1),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.08 })
    );
    ballMesh.castShadow = true;
    ballGroup.add(ballMesh);
    // Decorative black soccer patches
    const patchGeo = new THREE.IcosahedronGeometry(0.845, 0);
    const patchWire = new THREE.Mesh(
      patchGeo,
      new THREE.MeshBasicMaterial({ color: 0x1a1e26, wireframe: true })
    );
    ballGroup.add(patchWire);
    ballGroup.position.set(0, 0.9, 0);
    this.arenaGroup.add(ballGroup);

    this.state.ball = {
      mesh: ballGroup,
      bodyMat: ballMesh.material,
      pos: ballGroup.position,
      vel: new THREE.Vector3(),
      radius: 0.85,
      isGold: false,
      goldTimer: 16,
    };

    this.players = [
      createPlayerActor(0, charIds[0], { x: -5.5, y: 0, z: 0 }, this.arenaGroup),
      createPlayerActor(1, charIds[1], { x: 5.5, y: 0, z: 0 }, this.arenaGroup),
    ];
  }

  // ==================== 4. VALLENDE TEGELS (FLOOR IS LAVA) ====================
  _setupFallingTiles(charIds) {
    this.state.boundsX = 9.5;
    this.state.boundsZ = 9.5;
    this.state.round = 1;
    this.state.roundWins = [0, 0];

    this.state.tileGroup = new THREE.Group();
    this.arenaGroup.add(this.state.tileGroup);

    this.players = [
      createPlayerActor(0, charIds[0], { x: -3.2, y: 0.2, z: 0 }, this.arenaGroup),
      createPlayerActor(1, charIds[1], { x: 3.2, y: 0.2, z: 0 }, this.arenaGroup),
    ];

    this._buildLavaGrid();
  }

  _buildLavaGrid() {
    while (this.state.tileGroup.children.length > 0) {
      this.state.tileGroup.remove(this.state.tileGroup.children[0]);
    }
    this.state.tiles = [];
    const cols = 8;
    const rows = 7;
    const tileSize = 1.95;
    const gap = 0.1;
    const step = tileSize + gap;
    const palette = ['cyan', 'yellow', 'teal', 'blue', 'lime', 'magenta'];

    const tileGeo = new RoundedBoxGeometry(tileSize, 0.45, tileSize, 2, 0.045);
    const studGeo = getRealisticStudGeometry(0.21, 0.11);

    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        const x = (ix - (cols - 1) / 2) * step;
        const z = (iz - (rows - 1) / 2) * step;
        const colorName = palette[(ix + iz) % palette.length];
        const mat = new THREE.MeshPhysicalMaterial({
          color: LEGO_COLORS[colorName],
          roughness: 0.24,
          metalness: 0.02,
          ior: 1.46,
          clearcoat: 0.82,
          clearcoatRoughness: 0.12,
          envMapIntensity: 1.35,
        });
        const tile = new THREE.Mesh(tileGeo, mat);
        tile.position.set(x, -0.22, z);
        tile.castShadow = true;
        tile.receiveShadow = true;
        // 4 realistic chamfered LEGO studs on each tile
        for (const sx of [-0.46, 0.46]) {
          for (const sz of [-0.46, 0.46]) {
            const s = new THREE.Mesh(studGeo, mat);
            s.position.set(sx, 0.215, sz);
            s.castShadow = true;
            s.receiveShadow = true;
            tile.add(s);
          }
        }
        this.state.tileGroup.add(tile);
        this.state.tiles.push({
          mesh: tile,
          mat,
          origColor: LEGO_COLORS[colorName],
          x,
          z,
          half: tileSize / 2,
          status: 'solid', // solid -> shaking -> fallen
          timer: 0,
          vy: 0,
        });
      }
    }

    // Reset players on solid opposing tiles
    const spawns = [
      { x: -3.1, y: 0.1, z: 0 },
      { x: 3.1, y: 0.1, z: 0 },
    ];
    this.players.forEach((p, i) => {
      p.pos.set(spawns[i].x, spawns[i].y, spawns[i].z);
      p.vel.set(0, 0, 0);
      p.alive = true;
      p.grounded = true;
      p.root.visible = true;
      p.root.position.copy(p.pos);
    });
    this._showBanner(`RONDE ${this.state.round} — Blijf uit de lava!`, 1.8);
  }

  // ==================== 5. TOREN BOUW RACE (CO-OP / DUO BUILDER) ====================
  _setupTowerBuild(charIds) {
    this.state.boundsX = 9.2;
    this.state.boundsZ = 6.7;
    this.state.coopGoal = 10;
    this.state.coopScore = 0;

    this.arenaGroup.add(createBaseplateFloor(20, 15, 0xf2b929));
    this._addArenaWalls(20, 15, 'darkGrey', 'orange');

    // Center Build Pad
    addCylinderBrick(this.arenaGroup, 'white', 2.45, 0.22, 0, 0.11, 0);
    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.55, 32),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, side: THREE.DoubleSide })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.24;
    this.arenaGroup.add(padRing);

    // Growing Mega-Tower Group in center
    this.state.towerGroup = new THREE.Group();
    this.arenaGroup.add(this.state.towerGroup);

    // Rotating LEGO crane sweeper arm around the build pad
    const crane = new THREE.Group();
    addBrick(crane, 'red', 1.4, 0.45, 0.5, 4.3, 0.55, 0, { studs: true, studUnit: 0.5 });
    addBrick(crane, 'black', 2.4, 0.22, 0.22, 3.0, 0.55, 0);
    addBrick(crane, 'red', 1.4, 0.45, 0.5, -4.3, 0.55, 0, { studs: true, studUnit: 0.5 });
    addBrick(crane, 'black', 2.4, 0.22, 0.22, -3.0, 0.55, 0);
    this.arenaGroup.add(crane);
    this.state.crane = { group: crane, angle: 0 };

    this.state.blocks = [];
    this.state.blockSpawnTimer = 0.5;

    this.players = [
      createPlayerActor(0, charIds[0], { x: -5.8, y: 0, z: 3.2 }, this.arenaGroup),
      createPlayerActor(1, charIds[1], { x: 5.8, y: 0, z: -3.2 }, this.arenaGroup),
    ];

    for (let i = 0; i < 4; i++) this._spawnBuildBlock();
  }

  _spawnBuildBlock() {
    const colors = ['red', 'cyan', 'blue', 'magenta', 'lime', 'orange'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const group = new THREE.Group();
    addBrick(group, color, 1.05, 0.62, 0.72, 0, 0.31, 0, { studs: true, studCols: 3, studRows: 2 });

    // Spawn near perimeter away from center build pad
    const ang = Math.random() * Math.PI * 2;
    const dist = 5.4 + Math.random() * 2.2;
    const x = THREE.MathUtils.clamp(Math.cos(ang) * dist, -8.0, 8.0);
    const z = THREE.MathUtils.clamp(Math.sin(ang) * dist, -5.4, 5.4);
    group.position.set(x, 0.05, z);
    this.arenaGroup.add(group);

    this.state.blocks.push({
      mesh: group,
      color,
      carrier: null,
      vy: 0,
      vx: 0,
      vz: 0,
      thrown: false,
    });
  }

  _addTowerLayer(color) {
    const layer = this.state.coopScore;
    const y = 0.28 + layer * 0.58;
    const rot = (layer % 2) * (Math.PI / 2);
    const size = Math.max(1.2, 2.2 - layer * 0.08);
    addBrick(this.state.towerGroup, color, size, 0.56, size * 0.78, 0, y, 0, {
      ry: rot,
      studs: true,
      studUnit: 0.6,
    });
    if (layer + 1 >= this.state.coopGoal) {
      // Golden trophy antenna on top!
      addCylinderBrick(this.state.towerGroup, 'gold', 0.55, 0.9, 0, y + 0.7, 0, { studs: true });
    }
  }

  // ==================== SHARED PLAYER PHYSICS & ABILITIES ====================
  _updatePlayer(p, dt) {
    if (!p.alive) return;
    const inp = this.input.players[p.index];

    p.animTime += dt;
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.specialCooldown = Math.max(0, p.specialCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.hoverTimer = Math.max(0, p.hoverTimer - dt);
    p.turboTimer = Math.max(0, p.turboTimer - dt);
    p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.comboTimer <= 0) p.combo = 0;

    p.shieldMesh.visible = p.magnetTimer > 0;
    if (p.magnetTimer > 0) {
      p.shieldMesh.rotation.y += dt * 4;
    }

    // Carry slowdown slightly in Tower Build
    const carryMult = p.carrying ? 0.88 : 1.0;
    const turboMult = p.turboTimer > 0 ? 1.55 : 1.0;
    const maxSpeed = 8.4 * p.meta.stats.speed * carryMult * turboMult;

    if (p.stunTimer <= 0 && p.dashTimer <= 0) {
      const targetVX = inp.moveX * maxSpeed;
      const targetVZ = inp.moveZ * maxSpeed;
      const accel = p.grounded ? 18 : 10;
      p.vel.x += (targetVX - p.vel.x) * Math.min(1, dt * accel);
      p.vel.z += (targetVZ - p.vel.z) * Math.min(1, dt * accel);

      if (Math.hypot(inp.moveX, inp.moveZ) > 0.15) {
        const targetAngle = Math.atan2(inp.moveX, inp.moveZ);
        let diff = targetAngle - p.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.facing += diff * Math.min(1, dt * 15);
      }
    } else if (p.dashTimer > 0) {
      p.vel.x *= Math.pow(0.85, dt * 10);
      p.vel.z *= Math.pow(0.85, dt * 10);
    } else {
      p.vel.x *= Math.pow(0.75, dt * 10);
      p.vel.z *= Math.pow(0.75, dt * 10);
    }

    // Jump (A button) with coyote time
    if (p.grounded) p.coyoteTimer = 0.12;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

    if (inp.justPressed.jump && p.coyoteTimer > 0 && p.stunTimer <= 0) {
      p.vel.y = 10.6 * p.meta.stats.jump;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.squashX = 0.82;
      p.squashY = 1.24;
      sound.jump();
      this.input.rumble(p.index, 0.15, 0.25, 65);
      this.particles.burst(p.pos, ['white', 'yellow'], 5, 3.2);
    }

    // Dash (B / LT)
    if (inp.justPressed.dash && p.dashCooldown <= 0 && p.stunTimer <= 0) {
      p.dashTimer = 0.2;
      p.dashCooldown = 1.15;
      const dashSpd = 16.8 * p.meta.stats.speed;
      p.vel.x = Math.sin(p.facing) * dashSpd;
      p.vel.z = Math.cos(p.facing) * dashSpd;
      p.squashX = 1.22;
      p.squashY = 0.82;
      sound.dash();
      this.input.rumble(p.index, 0.3, 0.4, 90);
      this.particles.burst(p.pos, [p.index === 0 ? 'cyan' : 'orange', 'white'], 7, 4.5);
    }

    // Unique Special Ability (X / RB / RT)!
    if (inp.justPressed.special && p.specialCooldown <= 0 && p.stunTimer <= 0) {
      this._triggerSpecial(p);
    }

    // Throw carried block with Y button in Tower Build
    if (inp.justPressed.action && p.carrying && this.challengeMeta.id === 'tower-build') {
      const blk = p.carrying;
      blk.carrier = null;
      blk.thrown = true;
      blk.vx = Math.sin(p.facing) * 11;
      blk.vz = Math.cos(p.facing) * 11;
      blk.vy = 5.5;
      p.carrying = null;
      sound.dash();
    }

    // Gravity (reduced while Hovering!)
    const grav = p.hoverTimer > 0 ? 5.5 : 27.5;
    if (p.hoverTimer > 0 && p.vel.y < -0.5) p.vel.y = -0.5;
    p.vel.y -= grav * dt;

    // Integrate position
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;

    // Floor collision (Falling Tiles uses tile support; others have solid floor y = 0)
    if (this.challengeMeta.id === 'falling-tiles') {
      let supported = false;
      for (const tile of this.state.tiles) {
        if (tile.status === 'fallen') continue;
        if (Math.abs(p.pos.x - tile.x) <= tile.half + 0.25 && Math.abs(p.pos.z - tile.z) <= tile.half + 0.25) {
          if (p.pos.y <= 0.18 && p.pos.y >= -0.6 && p.vel.y <= 0) {
            p.pos.y = 0.05;
            if (!p.grounded) {
              p.squashX = 1.18;
              p.squashY = 0.84;
            }
            p.vel.y = 0;
            p.grounded = true;
            supported = true;
            if (tile.status === 'solid' && this.countdownTimer <= 0) {
              tile.status = 'shaking';
              tile.timer = 0.78;
              sound.tileCrack();
            }
            break;
          }
        }
      }
      if (!supported) p.grounded = false;
    } else {
      if (p.pos.y <= 0) {
        if (!p.grounded && p.vel.y < -4) {
          p.squashX = 1.2;
          p.squashY = 0.82;
        }
        p.pos.y = 0;
        p.vel.y = 0;
        p.grounded = true;
      }
    }

    // Arena bounds clamping (except falling off lava arena)
    if (this.challengeMeta.id !== 'falling-tiles') {
      p.pos.x = THREE.MathUtils.clamp(p.pos.x, -this.state.boundsX, this.state.boundsX);
      p.pos.z = THREE.MathUtils.clamp(p.pos.z, -this.state.boundsZ, this.state.boundsZ);
    }

    // Smooth squash recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 10);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 10);

    // Dynamic running / turbo particle trail (Layer 9 Particle System!)
    const horizSpd = Math.hypot(p.vel.x, p.vel.z);
    if (p.grounded && horizSpd > 5.5 && Math.random() < (p.turboTimer > 0 ? 0.45 : 0.14)) {
      this.particles.burst(
        p.pos,
        p.turboTimer > 0 ? ['yellow', 'orange', 'cyan'] : ['white', 'yellow'],
        p.turboTimer > 0 ? 2 : 1,
        p.turboTimer > 0 ? 3.5 : 1.8
      );
    }

    // Apply transform & animations
    p.root.position.copy(p.pos);
    p.visual.root.rotation.y = p.facing;
    p.indicator.group.position.y = -p.pos.y;
    p.indicator.group.visible = p.pos.y > -1.0;

    animateLegoCharacter(p.visual, dt, {
      speed: horizSpd,
      animTime: p.animTime,
      grounded: p.grounded,
      dashing: p.dashTimer > 0 || p.turboTimer > 0,
      squashX: p.squashX,
      squashY: p.squashY,
    });
  }

  _triggerSpecial(p) {
    const type = p.meta.abilityType;
    p.specialCooldown = 3.2;
    sound.special();
    this.input.rumble(p.index, 0.5, 0.5, 140);

    const fxColor = p.index === 0 ? 'cyan' : 'orange';
    const fwdX = Math.sin(p.facing);
    const fwdZ = Math.cos(p.facing);

    if (type === 'ram') {
      // Schuiver: Super bulldozer ram!
      p.dashTimer = 0.34;
      p.vel.x = fwdX * 21;
      p.vel.z = fwdZ * 21;
      this.particles.ring(p.pos, 'cyan', 2.8);
      this.particles.burst(p.pos, ['cyan', 'yellow', 'red'], 14, 7);
    } else if (type === 'acrobat') {
      // X-Bot: High acrobatic air-dash!
      p.vel.y = 11.5;
      p.vel.x = fwdX * 15.5;
      p.vel.z = fwdZ * 15.5;
      p.grounded = false;
      p.dashTimer = 0.25;
      this.particles.burst(p.pos, ['yellow', 'magenta', 'cyan'], 14, 6);
    } else if (type === 'shockwave') {
      // Hamerhaai: Ground shockwave pushing rivals/ball/crates!
      this.shakeAmount = Math.max(this.shakeAmount, 0.32);
      this.particles.ring(p.pos, 'yellow', 5.2);
      this.particles.burst(p.pos, ['yellow', 'red', 'white'], 16, 7.5);
      this._applyRadialImpulse(p.pos, 4.6, 15.5, p);
    } else if (type === 'turbo') {
      // Brug-Buggy: Blazing 1.8s turbo boost!
      p.turboTimer = 1.8;
      p.vel.x = fwdX * 16;
      p.vel.z = fwdZ * 16;
      this.particles.burst(p.pos, ['teal', 'yellow', 'cyan'], 14, 6);
    } else if (type === 'hover') {
      // Kapitein Hoed: High jump + 1.5s hover glide!
      p.vel.y = Math.max(p.vel.y, 8.8);
      p.grounded = false;
      p.hoverTimer = 1.5;
      this.particles.ring(p.pos, 'transBlue', 3.0);
      this.particles.burst(p.pos, ['teal', 'yellow', 'white'], 10, 4.5);
    } else if (type === 'magnet') {
      // Grijper: Magnet shield pulls collectibles & repels rival!
      p.magnetTimer = 2.4;
      this.particles.ring(p.pos, 'blue', 3.8);
      this._applyRadialImpulse(p.pos, 3.2, 11.0, p);
    } else if (type === 'pulse' || type === 'beam') {
      // Snorkel-Uil (bubble pulse) & Kanon-Kraan (laser brick beam)
      const isBeam = type === 'beam';
      const mesh = new THREE.Mesh(
        isBeam ? new THREE.BoxGeometry(0.38, 0.38, 0.9) : new THREE.SphereGeometry(0.42, 14, 12),
        getLegoMaterial(isBeam ? 'magenta' : 'transBlue')
      );
      mesh.position.set(p.pos.x + fwdX * 1.1, p.pos.y + 0.8, p.pos.z + fwdZ * 1.1);
      mesh.rotation.y = p.facing;
      this.arenaGroup.add(mesh);
      this.projectiles.push({
        owner: p,
        mesh,
        vx: fwdX * (isBeam ? 21 : 15),
        vz: fwdZ * (isBeam ? 21 : 15),
        life: 1.2,
        power: isBeam ? 15 : 13,
      });
      this.particles.burst(mesh.position, [fxColor, 'white'], 8, 4);
    }
  }

  _applyRadialImpulse(origin, radius, force, sourcePlayer) {
    // Push other player
    for (const other of this.players) {
      if (other === sourcePlayer || !other.alive) continue;
      const dx = other.pos.x - origin.x;
      const dz = other.pos.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0.01) {
        const s = (1 - dist / radius) * force;
        other.vel.x += (dx / dist) * s;
        other.vel.z += (dz / dist) * s;
        other.vel.y = Math.max(other.vel.y, 4.5);
        other.stunTimer = 0.25;
        this.input.rumble(other.index, 0.65, 0.5, 160);
      }
    }
    // Push soccer ball
    if (this.state.ball) {
      const b = this.state.ball;
      const dx = b.pos.x - origin.x;
      const dz = b.pos.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius + 1.0 && dist > 0.01) {
        const s = (1 - dist / (radius + 1.0)) * force * 1.25;
        b.vel.x += (dx / dist) * s;
        b.vel.z += (dz / dist) * s;
        b.vel.y = Math.max(b.vel.y, 5.2);
      }
    }
    // Push puzzle crates
    if (this.state.crates) {
      for (const c of this.state.crates) {
        const dx = c.pos.x - origin.x;
        const dz = c.pos.z - origin.z;
        const dist = Math.hypot(dx, dz);
        if (dist < radius && dist > 0.01) {
          const s = (1 - dist / radius) * force * 0.65;
          c.vel.x += (dx / dist) * s;
          c.vel.z += (dz / dist) * s;
        }
      }
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.mesh.position.x += pr.vx * dt;
      pr.mesh.position.z += pr.vz * dt;
      pr.mesh.rotation.z += dt * 8;

      let hit = pr.life <= 0;
      if (Math.abs(pr.mesh.position.x) > 12 || Math.abs(pr.mesh.position.z) > 9) hit = true;

      // Hit rival player
      for (const p of this.players) {
        if (p === pr.owner || !p.alive) continue;
        if (Math.hypot(p.pos.x - pr.mesh.position.x, p.pos.z - pr.mesh.position.z) < 1.05) {
          const spd = Math.hypot(pr.vx, pr.vz) || 1;
          p.vel.x += (pr.vx / spd) * pr.power;
          p.vel.z += (pr.vz / spd) * pr.power;
          p.vel.y = 4.5;
          p.stunTimer = 0.25;
          sound.bump();
          this.input.rumble(p.index, 0.55, 0.5, 140);
          this.particles.burst(p.pos, ['cyan', 'magenta', 'yellow'], 10, 5.5);
          if (this.challengeMeta.id === 'brick-rush' && p.score > 0) {
            p.score -= 1;
            this._spawnRushBrick(p.pos, 'normal');
          }
          hit = true;
        }
      }

      // Hit soccer ball
      if (!hit && this.state.ball) {
        const b = this.state.ball;
        if (Math.hypot(b.pos.x - pr.mesh.position.x, b.pos.z - pr.mesh.position.z) < 1.3) {
          const spd = Math.hypot(pr.vx, pr.vz) || 1;
          b.vel.x += (pr.vx / spd) * pr.power * 1.15;
          b.vel.z += (pr.vz / spd) * pr.power * 1.15;
          b.vel.y = 4.5;
          sound.bump();
          this.particles.burst(b.pos, ['white', 'yellow', 'cyan'], 10, 6);
          hit = true;
        }
      }

      // Hit crates
      if (!hit && this.state.crates) {
        for (const c of this.state.crates) {
          if (Math.hypot(c.pos.x - pr.mesh.position.x, c.pos.z - pr.mesh.position.z) < 1.15) {
            const spd = Math.hypot(pr.vx, pr.vz) || 1;
            c.vel.x += (pr.vx / spd) * pr.power * 0.6;
            c.vel.z += (pr.vz / spd) * pr.power * 0.6;
            sound.bump();
            hit = true;
          }
        }
      }

      if (hit) {
        this.arenaGroup.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _resolvePlayerToPlayerCollision() {
    if (this.players.length < 2) return;
    const [p1, p2] = this.players;
    if (!p1.alive || !p2.alive) return;
    const dx = p2.pos.x - p1.pos.x;
    const dz = p2.pos.z - p1.pos.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 1.28;
    if (dist < minDist && dist > 0.001 && Math.abs(p1.pos.y - p2.pos.y) < 1.3) {
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = (minDist - dist) * 0.5;
      p1.pos.x -= nx * overlap;
      p1.pos.z -= nz * overlap;
      p2.pos.x += nx * overlap;
      p2.pos.z += nz * overlap;

      // Dashing or magnet shield knocks rival back!
      const p1Hit = p1.dashTimer > 0 || p1.magnetTimer > 0;
      const p2Hit = p2.dashTimer > 0 || p2.magnetTimer > 0;
      if (p1Hit && !p2Hit) {
        const push = 11.5 * p1.meta.stats.power;
        p2.vel.x = nx * push;
        p2.vel.z = nz * push;
        p2.vel.y = 4.2;
        p2.stunTimer = 0.28;
        sound.bump();
        this.shakeAmount = 0.22;
        this.input.rumble(0, 0.35, 0.3, 90);
        this.input.rumble(1, 0.7, 0.6, 170);
        this.particles.burst(p2.pos, ['orange', 'yellow', 'white'], 10, 5.5);
        if (this.challengeMeta.id === 'brick-rush' && p2.score > 0) {
          p2.score -= 1;
          this._spawnRushBrick(p2.pos, 'normal');
        }
      } else if (p2Hit && !p1Hit) {
        const push = 11.5 * p2.meta.stats.power;
        p1.vel.x = -nx * push;
        p1.vel.z = -nz * push;
        p1.vel.y = 4.2;
        p1.stunTimer = 0.28;
        sound.bump();
        this.shakeAmount = 0.22;
        this.input.rumble(1, 0.35, 0.3, 90);
        this.input.rumble(0, 0.7, 0.6, 170);
        this.particles.burst(p1.pos, ['cyan', 'yellow', 'white'], 10, 5.5);
        if (this.challengeMeta.id === 'brick-rush' && p1.score > 0) {
          p1.score -= 1;
          this._spawnRushBrick(p1.pos, 'normal');
        }
      }
    }
  }

  // ==================== MAIN UPDATE TICK ====================
  update(dt, camera) {
    if (this.paused || this.finished || !this.challengeMeta) return;

    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.4);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = '';
    }

    // 3-2-1-GO countdown
    if (this.countdownTimer > 0) {
      this.countdownTimer -= dt;
      const cInt = Math.ceil(this.countdownTimer);
      if (cInt !== this.lastCountdownInt && cInt >= 1 && cInt <= 3) {
        this.lastCountdownInt = cInt;
        sound.countdown(cInt);
      }
      if (this.countdownTimer <= 0) {
        sound.countdown(0);
        this._showBanner('START! 🚀', 0.9);
      }
      // Idle animate players during countdown
      for (const p of this.players) {
        p.animTime += dt;
        animateLegoCharacter(p.visual, dt, { speed: 0, animTime: p.animTime, grounded: true });
      }
      this._updateCamera(dt, camera);
      this._emitHud();
      return;
    }

    // Update players & shared collisions
    for (const p of this.players) this._updatePlayer(p, dt);
    this._resolvePlayerToPlayerCollision();
    this._updateProjectiles(dt);

    // Challenge-specific update
    this.state.elapsed += dt;
    const id = this.challengeMeta.id;
    if (id === 'brick-rush') this._updateBrickRush(dt);
    else if (id === 'coop-buttons') this._updateCoopButtons(dt);
    else if (id === 'brick-soccer') this._updateBrickSoccer(dt);
    else if (id === 'falling-tiles') this._updateFallingTiles(dt);
    else if (id === 'tower-build') this._updateTowerBuild(dt);

    this._updateCamera(dt, camera);
    this._emitHud();
  }

  _updateBrickRush(dt) {
    this.state.timeLeft = Math.max(0, this.state.timeLeft - dt);

    // Rotate sweeper bar
    const sw = this.state.sweeper;
    sw.angle += dt * (1.25 + this.state.elapsed * 0.015);
    sw.hub.rotation.y = sw.angle;

    // Sweeper collision (jump over it!)
    for (const p of this.players) {
      if (p.pos.y < 0.85) {
        const cos = Math.cos(-sw.angle);
        const sin = Math.sin(-sw.angle);
        const lx = p.pos.x * cos - p.pos.z * sin;
        const lz = p.pos.x * sin + p.pos.z * cos;
        if (Math.abs(lx) < sw.radius && Math.abs(lz) < 0.72) {
          const sign = lz >= 0 ? 1 : -1;
          const pushX = -Math.sin(sw.angle) * sign * 11;
          const pushZ = Math.cos(sw.angle) * sign * 11;
          p.vel.x = pushX;
          p.vel.z = pushZ;
          p.vel.y = 4.8;
          p.stunTimer = 0.25;
          sound.bump();
          this.input.rumble(p.index, 0.5, 0.4, 120);
        }
      }
      // Jump pads!
      for (const pad of this.state.jumpPads) {
        if (Math.hypot(p.pos.x - pad.x, p.pos.z - pad.z) < 1.05 && p.pos.y < 0.4) {
          p.vel.y = 14.5;
          p.grounded = false;
          sound.jump();
          this.particles.ring({ x: pad.x, y: 0.2, z: pad.z }, 'cyan', 2.4);
          this.input.rumble(p.index, 0.25, 0.4, 90);
        }
      }
    }

    // Spawn new bricks
    this.state.spawnTimer -= dt;
    if (this.state.spawnTimer <= 0 && this.state.collectibles.length < 15) {
      this._spawnRushBrick();
      this.state.spawnTimer = 0.72;
    }

    // Update collectibles & magnet pull
    for (let i = this.state.collectibles.length - 1; i >= 0; i--) {
      const c = this.state.collectibles[i];
      c.pickupDelay = Math.max(0, c.pickupDelay - dt);
      c.mesh.rotation.y += dt * 2.4;

      if (c.mesh.position.y > 0.28 || c.vy !== 0) {
        c.vy -= 18 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.position.x = THREE.MathUtils.clamp(c.mesh.position.x, -8.8, 8.8);
        c.mesh.position.z = THREE.MathUtils.clamp(c.mesh.position.z, -6.2, 6.2);
        if (c.mesh.position.y <= 0.28) {
          c.mesh.position.y = 0.28;
          c.vy = Math.abs(c.vy) > 2 ? Math.abs(c.vy) * 0.42 : 0;
          c.vx *= 0.65;
          c.vz *= 0.65;
        }
      } else {
        c.mesh.position.y = 0.28 + Math.sin(this.state.elapsed * 4 + c.bobOffset) * 0.08;
      }

      // Magnet pull & pickup
      let collected = false;
      for (const p of this.players) {
        const dx = p.pos.x - c.mesh.position.x;
        const dz = p.pos.z - c.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (p.magnetTimer > 0 && dist < 5.5 && dist > 0.2) {
          c.mesh.position.x += (dx / dist) * 11 * dt;
          c.mesh.position.z += (dz / dist) * 11 * dt;
        }
        if (c.pickupDelay <= 0 && dist < 1.15 && Math.abs(p.pos.y - c.mesh.position.y) < 1.6) {
          p.score += c.value;
          p.combo += 1;
          p.comboTimer = 2.5;
          sound.pickup(p.combo);
          this.input.rumble(p.index, 0.2, 0.3, 65);
          this.particles.burst(c.mesh.position, [c.color, 'gold', 'white'], c.value >= 3 ? 14 : 7, 5);
          this.arenaGroup.remove(c.mesh);
          this.state.collectibles.splice(i, 1);
          collected = true;
          break;
        }
      }
      if (collected) continue;
    }

    if (this.state.timeLeft <= 0) {
      this._finishDuelByScore('De tijd is om!');
    }
  }

  _updateCoopButtons(dt) {
    this.state.timeLeft = Math.max(0, this.state.timeLeft - dt);

    // Hazard rotating beam on stage 3 & 5
    if (this.state.hazardBar) {
      const hb = this.state.hazardBar;
      hb.angle += dt * hb.speed;
      hb.pivot.rotation.y = hb.angle;
      for (const p of this.players) {
        if (p.pos.y < 0.85) {
          const cos = Math.cos(-hb.angle);
          const sin = Math.sin(-hb.angle);
          const lx = p.pos.x * cos - p.pos.z * sin;
          const lz = p.pos.x * sin + p.pos.z * cos;
          if (Math.abs(lx) < hb.radius && Math.abs(lz) < 0.68) {
            const sign = lz >= 0 ? 1 : -1;
            p.vel.x = -Math.sin(hb.angle) * sign * 10;
            p.vel.z = Math.cos(hb.angle) * sign * 10;
            p.vel.y = 4.2;
            p.stunTimer = 0.24;
            sound.bump();
            this.input.rumble(p.index, 0.45, 0.4, 110);
          }
        }
      }
    }

    // Pushable LEGO crates
    for (const c of this.state.crates) {
      for (const p of this.players) {
        const dx = c.pos.x - p.pos.x;
        const dz = c.pos.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.3 && dist > 0.01 && p.pos.y < 1.2) {
          const pushPower = (p.dashTimer > 0 ? 10.5 : 5.2) * p.meta.stats.power;
          c.vel.x += (dx / dist) * pushPower * dt * 10;
          c.vel.z += (dz / dist) * pushPower * dt * 10;
        }
      }
      c.pos.x = THREE.MathUtils.clamp(c.pos.x + c.vel.x * dt, -8.5, 8.5);
      c.pos.z = THREE.MathUtils.clamp(c.pos.z + c.vel.z * dt, -5.8, 5.8);
      c.vel.multiplyScalar(Math.pow(0.06, dt));
    }

    // Check all pressure plates
    let allPressed = this.state.plates.length > 0;
    for (const pl of this.state.plates) {
      let pressed = false;
      if (pl.requiresCrate) {
        for (const c of this.state.crates) {
          if (Math.hypot(c.pos.x - pl.x, c.pos.z - pl.z) < pl.radius) pressed = true;
        }
      } else {
        for (const p of this.players) {
          if (Math.hypot(p.pos.x - pl.x, p.pos.z - pl.z) < pl.radius && p.pos.y < 0.7) pressed = true;
        }
        for (const c of this.state.crates) {
          if (Math.hypot(c.pos.x - pl.x, c.pos.z - pl.z) < pl.radius) pressed = true;
        }
      }
      if (pressed && !pl.pressed) {
        sound.click();
        this.particles.ring({ x: pl.x, y: 0.2, z: pl.z }, pl.colorName, 2.2);
      }
      pl.pressed = pressed;
      pl.pad.position.y = pressed ? 0.03 : 0.1;
      pl.padMat.emissiveIntensity = pressed ? 0.85 : 0.15;
      if (!pressed) allPressed = false;
    }

    if (allPressed) {
      this.state.stageHoldTimer += dt;
      if (this.state.stageHoldTimer >= 0.45) {
        const idx = this.state.coopScore;
        if (this.state.pillars[idx]) {
          this.state.pillars[idx].glow.material.color.setHex(LEGO_COLORS.gold);
          this.state.pillars[idx].glow.material.emissive.setHex(0xffa800);
          this.state.pillars[idx].glow.material.emissiveIntensity = 0.65;
          this.particles.burst(this.state.pillars[idx].glow.position, ['gold', 'cyan', 'yellow', 'white'], 18, 7);
        }
        this.state.coopScore += 1;
        this.players[0].score = this.state.coopScore;
        this.players[1].score = this.state.coopScore;
        this.state.timeLeft = Math.min(80, this.state.timeLeft + 5);
        sound.coopClear();
        this.input.rumble(0, 0.4, 0.4, 160);
        this.input.rumble(1, 0.4, 0.4, 160);

        if (this.state.coopScore >= this.state.coopGoal) {
          this._finishChallenge({
            mode: 'COOP',
            success: true,
            winner: 'TEAM',
            headline: 'ALLE 5 POORTEN GEOPEND! 🏆',
            subline: `Geweldig samengewerkt met ${Math.ceil(this.state.timeLeft)}s over!`,
            p1Score: this.state.coopScore,
            p2Score: this.state.coopScore,
            pointsAwarded: [2, 2],
          });
          return;
        } else {
          this._buildCoopStage(this.state.coopScore);
        }
      }
    } else {
      this.state.stageHoldTimer = 0;
    }

    if (this.state.timeLeft <= 0) {
      const ok = this.state.coopScore >= 3;
      this._finishChallenge({
        mode: 'COOP',
        success: ok,
        winner: ok ? 'TEAM' : 'NONE',
        headline: ok ? `GOED TEAMWERK! ${this.state.coopScore}/5 POORTEN!` : `TIJD OP! ${this.state.coopScore}/5 POORTEN`,
        subline: ok ? 'Beide spelers verdienen een teampunt!' : 'Nog een keer proberen voor alle 5 de poorten!',
        p1Score: this.state.coopScore,
        p2Score: this.state.coopScore,
        pointsAwarded: ok ? [1, 1] : [0, 0],
      });
    }
  }

  _updateBrickSoccer(dt) {
    if (this.state.goalResetTimer > 0) {
      this.state.goalResetTimer -= dt;
      if (this.state.goalResetTimer <= 0) {
        this._resetSoccerPositions();
      }
      return;
    }

    this.state.timeLeft = Math.max(0, this.state.timeLeft - dt);
    const b = this.state.ball;

    // Periodic Golden Bonus Ball (2 points!)
    b.goldTimer -= dt;
    if (b.goldTimer <= 0 && !b.isGold) {
      b.isGold = true;
      b.bodyMat.color.setHex(LEGO_COLORS.gold);
      b.bodyMat.emissive = new THREE.Color(0xffaa00);
      b.bodyMat.emissiveIntensity = 0.45;
      this._showBanner('✨ GOUDEN BAL! Dubbele punten! ✨', 2.0);
      sound.coopClear();
    }

    // Boost pads
    for (const p of this.players) {
      for (const pad of this.state.boostPads) {
        if (Math.hypot(p.pos.x - pad.x, p.pos.z - pad.z) < 1.15) {
          p.turboTimer = Math.max(p.turboTimer, 0.9);
        }
      }
    }

    // Player kicking the ball
    for (const p of this.players) {
      const dx = b.pos.x - p.pos.x;
      const dz = b.pos.z - p.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.48 && dist > 0.01 && Math.abs(p.pos.y - b.pos.y) < 1.6) {
        const nx = dx / dist;
        const nz = dz / dist;
        const kickMult = p.dashTimer > 0 ? 17.5 : 11.2;
        const power = kickMult * p.meta.stats.power;
        b.vel.x = nx * power + p.vel.x * 0.45;
        b.vel.z = nz * power + p.vel.z * 0.45;
        b.vel.y = Math.max(b.vel.y, p.dashTimer > 0 ? 5.6 : 2.6);
        b.pos.x = p.pos.x + nx * 1.5;
        b.pos.z = p.pos.z + nz * 1.5;
        sound.bump();
        this.input.rumble(p.index, 0.35, 0.3, 85);
        this.particles.burst(b.pos, ['white', 'yellow'], 6, 4);
      }
    }

    // Ball physics
    b.vel.y -= 24 * dt;
    b.pos.x += b.vel.x * dt;
    b.pos.y += b.vel.y * dt;
    b.pos.z += b.vel.z * dt;
    b.vel.x *= Math.pow(0.45, dt);
    b.vel.z *= Math.pow(0.45, dt);

    if (b.pos.y < b.radius) {
      b.pos.y = b.radius;
      b.vel.y = Math.abs(b.vel.y) > 2 ? Math.abs(b.vel.y) * 0.62 : 0;
    }

    // Spin ball visually
    b.mesh.rotation.z -= b.vel.x * dt * 0.8;
    b.mesh.rotation.x += b.vel.z * dt * 0.8;

    // Wall bounces (top & bottom Z)
    if (b.pos.z < -6.35) {
      b.pos.z = -6.35;
      b.vel.z = Math.abs(b.vel.z) * 0.85;
      sound.click();
    } else if (b.pos.z > 6.35) {
      b.pos.z = 6.35;
      b.vel.z = -Math.abs(b.vel.z) * 0.85;
      sound.click();
    }

    // Goal detection vs left/right walls!
    const inGoalMouth = Math.abs(b.pos.z) < 2.45;
    if (b.pos.x > 10.65) {
      if (inGoalMouth) {
        // P1 SCORED in Right Orange Goal!
        const pts = b.isGold ? 2 : 1;
        this.players[0].score += pts;
        this._onSoccerGoal(0, pts);
        return;
      } else {
        b.pos.x = 10.65;
        b.vel.x = -Math.abs(b.vel.x) * 0.85;
        sound.click();
      }
    } else if (b.pos.x < -10.65) {
      if (inGoalMouth) {
        // P2 SCORED in Left Cyan Goal!
        const pts = b.isGold ? 2 : 1;
        this.players[1].score += pts;
        this._onSoccerGoal(1, pts);
        return;
      } else {
        b.pos.x = -10.65;
        b.vel.x = Math.abs(b.vel.x) * 0.85;
        sound.click();
      }
    }

    if (this.state.timeLeft <= 0) {
      this._finishDuelByScore('Eindsignaal!');
    }
  }

  _onSoccerGoal(scorerIdx, pts) {
    sound.goal();
    this.shakeAmount = 0.45;
    this.input.rumble(0, 0.7, 0.6, 260);
    this.input.rumble(1, 0.7, 0.6, 260);
    this.particles.burst(this.state.ball.pos, ['gold', 'cyan', 'orange', 'white', 'red'], 30, 9.5);
    const label = scorerIdx === 0 ? 'SPELER 1' : 'SPELER 2';
    this._showBanner(`⚽ GOAL ${label}! ${pts > 1 ? '(+2 GOUDEN BAL!)' : ''}`, 1.5);

    if (this.players[scorerIdx].score >= 5) {
      this._finishDuelByScore(`${label} bereikt 5 goals!`);
      return;
    }
    this.state.goalResetTimer = 1.45;
  }

  _resetSoccerPositions() {
    const b = this.state.ball;
    b.pos.set(0, 1.4, 0);
    b.vel.set(0, 0, 0);
    b.isGold = false;
    b.goldTimer = 16;
    b.bodyMat.color.setHex(0xf8fafc);
    b.bodyMat.emissive = new THREE.Color(0x000000);
    b.bodyMat.emissiveIntensity = 0;

    this.players[0].pos.set(-5.5, 0, 0);
    this.players[0].vel.set(0, 0, 0);
    this.players[1].pos.set(5.5, 0, 0);
    this.players[1].vel.set(0, 0, 0);
  }

  _updateFallingTiles(dt) {
    // Animate pulsing lava
    if (this.state.lavaMat) {
      this.state.lavaMat.emissiveIntensity = 0.62 + Math.sin(this.state.elapsed * 3.8) * 0.16;
    }

    if (this.state.roundResetTimer > 0) {
      this.state.roundResetTimer -= dt;
      if (this.state.roundResetTimer <= 0) {
        this._buildLavaGrid();
      }
      return;
    }

    // Update shaking & falling tiles
    for (const tile of this.state.tiles) {
      if (tile.status === 'shaking') {
        tile.timer -= dt;
        tile.mesh.position.x = tile.x + (Math.random() - 0.5) * 0.12;
        tile.mesh.position.z = tile.z + (Math.random() - 0.5) * 0.12;
        tile.mat.color.setHex(tile.timer < 0.35 ? 0xff2b1a : 0xff8800);
        if (tile.timer <= 0) {
          tile.status = 'fallen';
          tile.vy = -1.5;
        }
      } else if (tile.status === 'fallen') {
        tile.vy -= 22 * dt;
        tile.mesh.position.y += tile.vy * dt;
        tile.mesh.rotation.x += dt * 1.4;
        if (tile.mesh.position.y < -6) tile.mesh.visible = false;
      }
    }

    // Check players falling into lava
    for (const p of this.players) {
      if (p.alive && p.pos.y < -2.1) {
        p.alive = false;
        p.root.visible = false;
        sound.splash();
        this.shakeAmount = 0.35;
        this.input.rumble(p.index, 0.85, 0.75, 250);
        this.particles.burst({ x: p.pos.x, y: -1.8, z: p.pos.z }, ['orange', 'red', 'yellow'], 20, 7.5);
      }
    }

    const alive = this.players.filter((p) => p.alive);
    if (alive.length <= 1) {
      if (alive.length === 1) {
        const w = alive[0].index;
        this.state.roundWins[w] += 1;
        this.players[w].score = this.state.roundWins[w];
        sound.goal();
        this._showBanner(`SPELER ${w + 1} WINT RONDE ${this.state.round}!`, 1.5);
        if (this.state.roundWins[w] >= 2) {
          this._finishChallenge({
            mode: 'DUEL',
            success: true,
            winner: w === 0 ? 'P1' : 'P2',
            headline: `SPELER ${w + 1} OVERLEEFT DE LAVA! 🌋`,
            subline: `Eindstand: ${this.state.roundWins[0]} - ${this.state.roundWins[1]}`,
            p1Score: this.state.roundWins[0],
            p2Score: this.state.roundWins[1],
            pointsAwarded: w === 0 ? [2, 0] : [0, 2],
          });
          return;
        }
      } else {
        this._showBanner('GELIJKSPEL! Beide in de lava!', 1.5);
      }
      this.state.round += 1;
      this.state.roundResetTimer = 1.6;
    }
  }

  _updateTowerBuild(dt) {
    this.state.timeLeft = Math.max(0, this.state.timeLeft - dt);

    // Rotate crane sweeper around build pad
    this.state.crane.angle += dt * (1.15 + this.state.coopScore * 0.08);
    this.state.crane.group.rotation.y = this.state.crane.angle;

    // Crane arm hits low players (jump over it!)
    for (const p of this.players) {
      if (p.pos.y < 0.82) {
        const cos = Math.cos(-this.state.crane.angle);
        const sin = Math.sin(-this.state.crane.angle);
        const lx = p.pos.x * cos - p.pos.z * sin;
        const lz = p.pos.x * sin + p.pos.z * cos;
        if (Math.abs(lx) > 2.3 && Math.abs(lx) < 5.1 && Math.abs(lz) < 0.65) {
          const sign = lz >= 0 ? 1 : -1;
          p.vel.x = -Math.sin(this.state.crane.angle) * sign * 10;
          p.vel.z = Math.cos(this.state.crane.angle) * sign * 10;
          p.vel.y = 4.2;
          p.stunTimer = 0.25;
          sound.bump();
          this.input.rumble(p.index, 0.5, 0.45, 130);
        }
      }
    }

    // Spawn blocks periodically
    this.state.blockSpawnTimer -= dt;
    if (this.state.blockSpawnTimer <= 0 && this.state.blocks.length < 5) {
      this._spawnBuildBlock();
      this.state.blockSpawnTimer = 2.0;
    }

    // Update blocks (pickup, carry above head, throw, deliver to center build pad!)
    for (let i = this.state.blocks.length - 1; i >= 0; i--) {
      const blk = this.state.blocks[i];
      if (blk.carrier) {
        const c = blk.carrier;
        blk.mesh.position.set(c.pos.x, c.pos.y + 2.15, c.pos.z);
        blk.mesh.rotation.y = c.facing;
        // Deliver when near center build pad!
        if (Math.hypot(c.pos.x, c.pos.z) < 2.65) {
          c.carrying = null;
          c.score += 1;
          this._deliverTowerBlock(blk, i);
          continue;
        }
      } else if (blk.thrown) {
        blk.vy -= 22 * dt;
        blk.mesh.position.x += blk.vx * dt;
        blk.mesh.position.y += blk.vy * dt;
        blk.mesh.position.z += blk.vz * dt;
        if (Math.hypot(blk.mesh.position.x, blk.mesh.position.z) < 2.65 && blk.mesh.position.y < 3.5) {
          this._deliverTowerBlock(blk, i);
          continue;
        }
        if (blk.mesh.position.y <= 0.05) {
          blk.mesh.position.y = 0.05;
          blk.thrown = false;
          blk.vx = 0;
          blk.vz = 0;
          blk.vy = 0;
        }
      } else {
        blk.mesh.rotation.y += dt * 1.1;
        // Check pickup by players without a block
        for (const p of this.players) {
          if (p.carrying) continue;
          if (Math.hypot(p.pos.x - blk.mesh.position.x, p.pos.z - blk.mesh.position.z) < 1.2) {
            blk.carrier = p;
            p.carrying = blk;
            sound.click();
            this.input.rumble(p.index, 0.2, 0.25, 65);
            break;
          }
        }
      }
    }

    if (this.state.timeLeft <= 0) {
      const ok = this.state.coopScore >= 6;
      this._finishChallenge({
        mode: 'COOP',
        success: ok,
        winner: ok ? 'TEAM' : 'NONE',
        headline: ok ? `TOREN GEBOUWD: ${this.state.coopScore}/${this.state.coopGoal} LAGEN!` : `TIJD OP! ${this.state.coopScore}/${this.state.coopGoal} LAGEN`,
        subline: `Bijdrage — Speler 1: ${this.players[0].score} • Speler 2: ${this.players[1].score}`,
        p1Score: this.players[0].score,
        p2Score: this.players[1].score,
        pointsAwarded: ok ? [1, 1] : [0, 0],
      });
    }
  }

  _deliverTowerBlock(blk, idx) {
    this._addTowerLayer(blk.color);
    this.state.coopScore += 1;
    this.arenaGroup.remove(blk.mesh);
    this.state.blocks.splice(idx, 1);
    sound.pickup(this.state.coopScore);
    this.particles.burst({ x: 0, y: 0.4 + this.state.coopScore * 0.55, z: 0 }, [blk.color, 'gold', 'white'], 14, 6);
    this.input.rumble(0, 0.3, 0.3, 90);
    this.input.rumble(1, 0.3, 0.3, 90);

    if (this.state.coopScore >= this.state.coopGoal) {
      sound.win();
      this.particles.burst({ x: 0, y: 6.2, z: 0 }, ['gold', 'cyan', 'magenta', 'yellow', 'red'], 36, 10);
      this._finishChallenge({
        mode: 'COOP',
        success: true,
        winner: 'TEAM',
        headline: 'MEGATONNEN LEGO TOREN VOLTOOID! 🏗️🏆',
        subline: `Voltooid met ${Math.ceil(this.state.timeLeft)}s over! (P1: ${this.players[0].score} • P2: ${this.players[1].score})`,
        p1Score: this.players[0].score,
        p2Score: this.players[1].score,
        pointsAwarded: [2, 2],
      });
    }
  }

  _finishDuelByScore(reason) {
    const s1 = this.players[0].score;
    const s2 = this.players[1].score;
    let winner = 'DRAW';
    let headline = 'GELIJKSPEL! 🤝';
    let pointsAwarded = [1, 1];
    if (s1 > s2) {
      winner = 'P1';
      headline = `SPELER 1 (${this.players[0].meta.name}) WINT! 🏆`;
      pointsAwarded = [2, 0];
    } else if (s2 > s1) {
      winner = 'P2';
      headline = `SPELER 2 (${this.players[1].meta.name}) WINT! 🏆`;
      pointsAwarded = [0, 2];
    }
    this._finishChallenge({
      mode: 'DUEL',
      success: true,
      winner,
      headline,
      subline: `${reason} — Eindstand ${s1} tegen ${s2}`,
      p1Score: s1,
      p2Score: s2,
      pointsAwarded,
    });
  }

  _finishChallenge(result) {
    if (this.finished) return;
    this.finished = true;
    sound.win();
    this._emitHud();
    this.onFinish?.({
      challenge: this.challengeMeta,
      ...result,
    });
  }

  _updateCamera(dt, camera) {
    if (this.players.length < 2) return;
    const [p1, p2] = this.players;
    const midX = (p1.pos.x + p2.pos.x) * 0.5;
    const midZ = (p1.pos.z + p2.pos.z) * 0.5;
    const sep = Math.hypot(p1.pos.x - p2.pos.x, p1.pos.z - p2.pos.z);

    // Deeper heroic diorama angle showing full arena + themed LEGO horizon behind it!
    const targetX = midX * 0.34;
    const targetY = 10.6 + Math.min(3.8, sep * 0.22);
    const targetZ = 17.8 + midZ * 0.24 + Math.min(3.4, sep * 0.2);

    const shakeX = (Math.random() - 0.5) * this.shakeAmount;
    const shakeY = (Math.random() - 0.5) * this.shakeAmount;

    camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * 5) + shakeX;
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 5) + shakeY;
    camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 5);
    camera.lookAt(midX * 0.22, 0.65, midZ * 0.16 - 1.4);
  }

  _emitHud() {
    if (!this.challengeMeta || this.players.length < 2) return;
    this.onHudUpdate?.({
      challenge: this.challengeMeta,
      timeLeft: this.state.timeLeft,
      countdown: this.countdownTimer > 0 ? Math.ceil(this.countdownTimer) : 0,
      bannerText: this.bannerText,
      coopScore: this.state.coopScore,
      coopGoal: this.state.coopGoal,
      p1: {
        name: this.players[0].meta.name,
        photo: this.players[0].meta.photo,
        score: this.players[0].score,
        specialReady: this.players[0].specialCooldown <= 0,
        specialPct: Math.max(0, Math.min(1, 1 - this.players[0].specialCooldown / 3.2)),
        abilityName: this.players[0].meta.abilityName,
      },
      p2: {
        name: this.players[1].meta.name,
        photo: this.players[1].meta.photo,
        score: this.players[1].score,
        specialReady: this.players[1].specialCooldown <= 0,
        specialPct: Math.max(0, Math.min(1, 1 - this.players[1].specialCooldown / 3.2)),
        abilityName: this.players[1].meta.abilityName,
      },
    });
  }
}
