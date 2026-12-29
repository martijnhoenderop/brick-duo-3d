import './styles.css';
import * as THREE from 'three';
import { InputManager } from './game/input.js';
import { sound } from './game/sound.js';
import { buildLegoCharacterMesh, CHARACTERS } from './game/characters.js';
import {
  AtmosphericDust,
  createBaseplateFloor,
  ParticleSystem,
} from './game/arenas.js';
import { ChallengeController, CHALLENGES } from './game/challenges.js';
import {
  addBrick,
  addCylinderBrick,
  BrickAssemblyManager,
  setLegoMaterialLayers,
} from './game/legoBuilder.js';
import {
  applyGiToggle,
  applyThemeAtmosphere,
  createVoyagersComposer,
  createVoyagersEnvironment,
  createVoyagersLightingRig,
} from './game/voyagersPipeline.js';
import { getThemeForChallenge, ThemeEnvironmentManager } from './game/themes.js';

// ==================== FALLBACK FOR <dialog closedby="any"> (Modern Web Guidance) ====================
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

// ==================== THREE.JS + 10-LAYER RENDERING SETUP ====================
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl = renderer.getContext();
const dbgExt = gl && gl.getExtension('WEBGL_debug_renderer_info');
const glRendererStr = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL) || '') : '';
const isSoftwareGpu = /swiftshader|llvmpipe|software/i.test(glRendererStr);

renderer.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
const voyagersEnvTex = createVoyagersEnvironment(renderer);
scene.environment = voyagersEnvTex;
const lightingRig = createVoyagersLightingRig(scene, isSoftwareGpu);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 180);
camera.position.set(0, 8, 15);

const voyagersFx = createVoyagersComposer(renderer, scene, camera, isSoftwareGpu);

const renderLayers = {
  bevel: true,
  pbr: true,
  normalMap: true,
  instancing: true,
  clouds: true,
  shadows: true,
  gi: true,
  ssr: true,
  particles: true,
  bloom: true,
};

const themeMgr = new ThemeEnvironmentManager(scene, isSoftwareGpu);
const particles = new ParticleSystem(scene);
const dustMotes = new AtmosphericDust(scene, 95);
const assemblyMgr = new BrickAssemblyManager();

function applyRenderLayers() {
  // 2 & 3. PBR + Tangent-Space Normal Maps
  setLegoMaterialLayers({ pbr: renderLayers.pbr, normalMap: renderLayers.normalMap });
  // 4. GPU Instancing visibility across baseplate studs & theme foliage/ripples
  scene.traverse((obj) => {
    if (obj.isInstancedMesh) {
      obj.visible = renderLayers.instancing;
    }
  });
  // 5. Volumetric Clouds
  lightingRig.skyUniforms.uCloudsEnabled.value = renderLayers.clouds ? 1.0 : 0.0;
  // 6. Shadow Maps
  renderer.shadowMap.enabled = renderLayers.shadows;
  lightingRig.sunLight.castShadow = renderLayers.shadows;
  // 7. Multi-Bounce Global Illumination (GI)
  scene.environment = renderLayers.gi || renderLayers.pbr ? voyagersEnvTex : null;
  applyGiToggle(lightingRig, renderLayers.gi);
  voyagersFx.lensPass.uniforms.uGiContrast.value = renderLayers.gi ? 1.0 : 0.0;
  // 8. Screen-Space Reflections (SSR)
  voyagersFx.lensPass.uniforms.uSsrStrength.value = renderLayers.ssr ? 0.34 : 0.0;
  // 9. Particle System
  dustMotes.setVisible(renderLayers.particles);
  if (!renderLayers.particles) particles.clear();
  // 10. Cinematic Bloom
  voyagersFx.bloomPass.enabled = renderLayers.bloom;
  // Tilt-shift depth accompanies Voyagers GI/Bloom look
  voyagersFx.lensPass.uniforms.uBlurAmount.value = renderLayers.bevel ? 2.65 : 0.0;
}

function switchTheme(themeKey) {
  const preset = themeMgr.setTheme(themeKey);
  applyThemeAtmosphere(lightingRig, scene, preset, dustMotes, renderLayers.gi);
  applyRenderLayers();
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  voyagersFx.resize(window.innerWidth, window.innerHeight);
});

// ==================== GAME STATE ====================
const input = new InputManager();
input.onAnyUserGesture = () => sound.unlock();

const appState = {
  screen: 'title', // 'title' | 'select' | 'mode' | 'playing' | 'result'
  p1Idx: 0,
  p2Idx: 1,
  p1Locked: false,
  p2Locked: false,
  modeCursor: 0, // 0 = Tournament, 1..5 = Individual challenges
  isTournament: false,
  tournamentStep: 0,
  tournamentScores: [0, 0],
  activeChallengeId: CHALLENGES[0].id,
  lastResult: null,
};

// ==================== SHOWCASE / SELECT / PODIUM 3D STAGES ====================
const showcaseGroup = new THREE.Group();
scene.add(showcaseGroup);
let showcaseCharacters = [];
let selectStageGroup = null;
let selectModels = [null, null];
let podiumGroup = null;
let podiumModels = [];
let confettiTimer = 0;

function buildTitleShowcase() {
  clearStages();
  showcaseGroup.visible = true;
  showcaseCharacters = [];

  const floor = createBaseplateFloor(18, 10, 0x269b49);
  showcaseGroup.add(floor);

  // Arrange all 8 real LEGO characters in a sunlit semi-circle & build them brick-by-brick!
  CHARACTERS.forEach((char, i) => {
    const angle = ((i / (CHARACTERS.length - 1)) - 0.5) * Math.PI * 0.85;
    const radius = 5.4;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius + 2.8;

    const pedestal = addCylinderBrick(showcaseGroup, i % 2 === 0 ? 'yellow' : 'white', 0.92, 0.25, x, 0.14, z, { studs: true });
    const visual = buildLegoCharacterMesh(char.id);
    visual.root.position.set(x, 0.28, z);
    visual.root.lookAt(0, 0.5, 9);
    showcaseGroup.add(visual.root);
    showcaseCharacters.push({ visual, pedestal, phase: i * 0.7 });

    // Staggered realistic brick-by-brick click assembly across all 8 LEGO heroes!
    assemblyMgr.assemble(visual.body, {
      stepDelay: 0.032,
      dropHeight: 1.5,
      dropDuration: 0.22,
    });
  });
}

function buildSelectStage() {
  clearStages();
  selectStageGroup = new THREE.Group();
  scene.add(selectStageGroup);

  const floor = createBaseplateFloor(16, 10, 0x1e66b8);
  selectStageGroup.add(floor);

  // Cyan P1 pedestal (left) & Orange P2 pedestal (right) — cleanly framed inside open center gap
  addCylinderBrick(selectStageGroup, 'cyan', 1.25, 0.42, -1.5, 0.22, 0.1, { studs: true });
  addCylinderBrick(selectStageGroup, 'orange', 1.25, 0.42, 1.5, 0.22, 0.1, { studs: true });

  refreshSelectModels(true, true);
}

function refreshSelectModels(animateP1 = true, animateP2 = true) {
  if (!selectStageGroup) return;

  if (animateP1 || !selectModels[0]) {
    if (selectModels[0]) {
      assemblyMgr.cancel(selectModels[0].body);
      selectStageGroup.remove(selectModels[0].root);
    }
    const m1 = buildLegoCharacterMesh(CHARACTERS[appState.p1Idx].id);
    m1.root.position.set(-1.5, 0.44, 0.1);
    m1.root.scale.setScalar(1.12);
    selectStageGroup.add(m1.root);
    selectModels[0] = m1;
    assemblyMgr.assemble(m1.body, {
      stepDelay: 0.038,
      dropHeight: 1.7,
      dropDuration: 0.22,
      onBrickSnap: (idx) => {
        if (idx % 3 === 0) sound.click();
      },
    });
  }

  if (animateP2 || !selectModels[1]) {
    if (selectModels[1]) {
      assemblyMgr.cancel(selectModels[1].body);
      selectStageGroup.remove(selectModels[1].root);
    }
    const m2 = buildLegoCharacterMesh(CHARACTERS[appState.p2Idx].id);
    m2.root.position.set(1.5, 0.44, 0.1);
    m2.root.scale.setScalar(1.12);
    selectStageGroup.add(m2.root);
    selectModels[1] = m2;
    assemblyMgr.assemble(m2.body, {
      stepDelay: 0.038,
      dropHeight: 1.7,
      dropDuration: 0.22,
      onBrickSnap: (idx) => {
        if (idx % 3 === 0) sound.click();
      },
    });
  }
}

function buildPodiumStage(winner) {
  clearStages();
  podiumGroup = new THREE.Group();
  scene.add(podiumGroup);
  podiumModels = [];

  podiumGroup.add(createBaseplateFloor(16, 10, 0x7c3aed));

  const p1H = winner === 'P1' || winner === 'TEAM' || winner === 'DRAW' ? 1.8 : 1.05;
  const p2H = winner === 'P2' || winner === 'TEAM' || winner === 'DRAW' ? 1.8 : 1.05;

  addBrick(podiumGroup, winner === 'P1' || winner === 'TEAM' ? 'gold' : 'cyan', 2.4, p1H, 2.4, -2.4, p1H / 2, 0, {
    studs: true,
    studUnit: 0.8,
  });
  addBrick(podiumGroup, winner === 'P2' || winner === 'TEAM' ? 'gold' : 'orange', 2.4, p2H, 2.4, 2.4, p2H / 2, 0, {
    studs: true,
    studUnit: 0.8,
  });

  const m1 = buildLegoCharacterMesh(CHARACTERS[appState.p1Idx].id);
  m1.root.position.set(-2.4, p1H + 0.06, 0);
  m1.root.scale.setScalar(1.3);
  podiumGroup.add(m1.root);

  const m2 = buildLegoCharacterMesh(CHARACTERS[appState.p2Idx].id);
  m2.root.position.set(2.4, p2H + 0.06, 0);
  m2.root.scale.setScalar(1.3);
  podiumGroup.add(m2.root);

  podiumModels = [m1, m2];
  particles.burst({ x: 0, y: 3.5, z: 0 }, ['gold', 'cyan', 'magenta', 'yellow', 'red'], 32, 9);
}

function clearStages() {
  while (showcaseGroup.children.length > 0) showcaseGroup.remove(showcaseGroup.children[0]);
  showcaseGroup.visible = false;
  showcaseCharacters = [];
  if (selectStageGroup) {
    scene.remove(selectStageGroup);
    selectStageGroup = null;
    selectModels = [null, null];
  }
  if (podiumGroup) {
    scene.remove(podiumGroup);
    podiumGroup = null;
    podiumModels = [];
  }
}

// ==================== CHALLENGE CONTROLLER ====================
const challengeCtrl = new ChallengeController(scene, particles, input, updateHudDom, onChallengeFinished);

// ==================== DOM ELEMENTS ====================
const screens = {
  title: document.getElementById('screen-title'),
  select: document.getElementById('screen-select'),
  mode: document.getElementById('screen-mode'),
  result: document.getElementById('screen-result'),
};
const hudOverlay = document.getElementById('hud-overlay');
const controlsDialog = document.getElementById('dialog-controls');
const pauseDialog = document.getElementById('dialog-pause');

function setScreen(next) {
  appState.screen = next;
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === next);
  });
  hudOverlay.classList.toggle('hidden', next !== 'playing');

  if (next === 'title') {
    challengeCtrl.cleanup();
    switchTheme('island');
    buildTitleShowcase();
  } else if (next === 'select') {
    challengeCtrl.cleanup();
    switchTheme('island');
    appState.p1Locked = false;
    appState.p2Locked = false;
    buildSelectStage();
    renderSelectUI();
  } else if (next === 'mode') {
    challengeCtrl.cleanup();
    switchTheme('island');
    renderModeUI();
  }
}

// ==================== CONTROLLER STATUS BAR ====================
function renderControllerStatus(summary) {
  summary.forEach((info, idx) => {
    const pill = document.getElementById(`pad-pill-${idx}`);
    if (!pill) return;
    pill.classList.toggle('connected', info.connected);
    const label = pill.querySelector('.label');
    if (info.connected) {
      label.textContent = `P${idx + 1}: 🎮 ${info.name}`;
    } else {
      label.textContent = idx === 0 ? 'P1: Toetsenbord (WASD)' : 'P2: Toetsenbord (Pijltjes)';
    }
  });

  const bothConnected = summary[0].connected && summary[1].connected;
  document.getElementById('btn-swap-pads').classList.toggle('hidden', !bothConnected);

  // Also update Controls dialog live status
  const box = document.getElementById('dialog-pad-status');
  if (box) {
    box.innerHTML = summary
      .map(
        (info, i) => `
      <div class="pad-status-card ${info.connected ? 'connected' : ''}">
        <strong>Speler ${i + 1}:</strong>
        ${info.connected ? `✅ ${info.name} verbonden!` : '⚪ Nog geen Xbox controller gedetecteerd (druk op een knop op je controller)'}
      </div>
    `
      )
      .join('');
  }
}

input.onControllerChange = renderControllerStatus;
renderControllerStatus(input.getControllerSummary());

// ==================== CHARACTER SELECT UI ====================
const rosterGrid = document.getElementById('roster-grid');

function renderStars(count) {
  return '★'.repeat(count) + '☆'.repeat(5 - count);
}

function buildRosterCards() {
  rosterGrid.innerHTML = '';
  CHARACTERS.forEach((char, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'roster-card';
    btn.dataset.idx = String(idx);
    btn.innerHTML = `
      <div class="cursor-badges">
        <span class="c-badge p1 hidden">P1</span>
        <span class="c-badge p2 hidden">P2</span>
      </div>
      <img src="${char.photo}" alt="${char.name}" />
      <div class="r-name">${char.name}</div>
    `;
    btn.addEventListener('click', () => {
      sound.click();
      let p1Changed = false;
      let p2Changed = false;
      // Smart click: picks for P1 until locked, then P2!
      if (!appState.p1Locked) {
        appState.p1Idx = idx;
        p1Changed = true;
      } else if (!appState.p2Locked) {
        appState.p2Idx = idx;
        p2Changed = true;
      } else {
        appState.p1Locked = false;
        appState.p1Idx = idx;
        p1Changed = true;
      }
      refreshSelectModels(p1Changed, p2Changed);
      renderSelectUI();
    });
    rosterGrid.appendChild(btn);
  });
}

function renderSelectUI() {
  const cards = rosterGrid.querySelectorAll('.roster-card');
  cards.forEach((card, idx) => {
    const isP1 = idx === appState.p1Idx;
    const isP2 = idx === appState.p2Idx;
    card.classList.toggle('p1-focus', isP1);
    card.classList.toggle('p2-focus', isP2);
    card.querySelector('.c-badge.p1').classList.toggle('hidden', !isP1);
    card.querySelector('.c-badge.p2').classList.toggle('hidden', !isP2);
  });

  const updatePreview = (slot, idx, locked) => {
    const c = CHARACTERS[idx];
    const p = slot === 0 ? 'p1' : 'p2';
    document.getElementById(`${p}-photo`).src = c.photo;
    document.getElementById(`${p}-name`).textContent = c.name;
    document.getElementById(`${p}-sub`).textContent = c.subtitle;
    document.getElementById(`${p}-ability-name`).textContent = c.abilityName;
    document.getElementById(`${p}-ability-desc`).textContent = c.abilityDesc;
    document.getElementById(`${p}-stats`).innerHTML = `
      <div class="stat-line"><span>Snelheid</span><span class="stat-stars">${renderStars(c.stars.speed)}</span></div>
      <div class="stat-line"><span>Kracht</span><span class="stat-stars">${renderStars(c.stars.power)}</span></div>
      <div class="stat-line"><span>Sprong</span><span class="stat-stars">${renderStars(c.stars.jump)}</span></div>
    `;
    const cardEl = document.getElementById(`${p}-preview-card`);
    cardEl.classList.toggle('locked', locked);
    document.getElementById(`${p}-ready-chip`).textContent = locked ? 'KLAAR ✓' : 'KIES';
    document.getElementById(`btn-${p}-lock`).innerHTML = locked
      ? `<span class="btn-xbox-tag dark">B</span> Wijzig P${slot + 1}`
      : `<span class="btn-xbox-tag">A</span> Bevestig P${slot + 1}`;
  };

  updatePreview(0, appState.p1Idx, appState.p1Locked);
  updatePreview(1, appState.p2Idx, appState.p2Locked);

  const bothReady = appState.p1Locked && appState.p2Locked;
  document.getElementById('btn-to-mode').classList.toggle('hidden', !bothReady);
}

buildRosterCards();

// ==================== MODE & CHALLENGE PICKER UI ====================
const challengeGrid = document.getElementById('challenge-grid');

function buildChallengeCards() {
  challengeGrid.innerHTML = '';
  CHALLENGES.forEach((ch, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'challenge-card';
    btn.dataset.modeIdx = String(idx + 1);
    btn.innerHTML = `
      <div class="ch-icon">${ch.icon}</div>
      <span class="ch-mode ${ch.mode === 'COOP' ? 'coop' : ''}">${ch.modeLabel}</span>
      <h4>${ch.title}</h4>
      <p>${ch.shortDesc}</p>
    `;
    btn.addEventListener('click', () => {
      sound.confirm();
      startSingleChallenge(ch.id);
    });
    challengeGrid.appendChild(btn);
  });
}

function renderModeUI() {
  const c1 = CHARACTERS[appState.p1Idx];
  const c2 = CHARACTERS[appState.p2Idx];
  document.getElementById('selected-duo-mini').innerHTML = `
    <img class="p1" src="${c1.photo}" alt="${c1.name}" title="P1: ${c1.name}" />
    <span>⚡</span>
    <img class="p2" src="${c2.photo}" alt="${c2.name}" title="P2: ${c2.name}" />
  `;

  document.getElementById('btn-start-tournament').classList.toggle('selected', appState.modeCursor === 0);
  challengeGrid.querySelectorAll('.challenge-card').forEach((card, idx) => {
    card.classList.toggle('selected', appState.modeCursor === idx + 1);
  });
}

buildChallengeCards();

// ==================== LAUNCHING CHALLENGES ====================
function startTournament() {
  appState.isTournament = true;
  appState.tournamentStep = 0;
  appState.tournamentScores = [0, 0];
  launchChallenge(CHALLENGES[0].id);
}

function startSingleChallenge(challengeId) {
  appState.isTournament = false;
  launchChallenge(challengeId);
}

function launchChallenge(challengeId) {
  clearStages();
  appState.activeChallengeId = challengeId;
  switchTheme(getThemeForChallenge(challengeId));
  setScreen('playing');
  const charIds = [CHARACTERS[appState.p1Idx].id, CHARACTERS[appState.p2Idx].id];
  challengeCtrl.start(challengeId, charIds);
}

// ==================== HUD UPDATES (diffed so DOM never thrashes per frame) ====================
const hudCache = {};
function setHudText(id, val) {
  if (hudCache[id] === val) return;
  hudCache[id] = val;
  document.getElementById(id).textContent = val;
}
function setHudSrc(id, val) {
  if (hudCache[id] === val) return;
  hudCache[id] = val;
  document.getElementById(id).src = val;
}

function updateHudDom(data) {
  setHudSrc('hud-p1-photo', data.p1.photo);
  setHudText('hud-p1-name', data.p1.name);
  setHudText('hud-p1-score', String(data.p1.score));
  const p1W = `${Math.round(data.p1.specialPct * 100)}%`;
  if (hudCache.p1W !== p1W) {
    hudCache.p1W = p1W;
    document.getElementById('hud-p1-special').style.width = p1W;
  }
  setHudText('hud-p1-ability', data.p1.specialReady ? `X: ${data.p1.abilityName}!` : 'Laden...');

  setHudSrc('hud-p2-photo', data.p2.photo);
  setHudText('hud-p2-name', data.p2.name);
  setHudText('hud-p2-score', String(data.p2.score));
  const p2W = `${Math.round(data.p2.specialPct * 100)}%`;
  if (hudCache.p2W !== p2W) {
    hudCache.p2W = p2W;
    document.getElementById('hud-p2-special').style.width = p2W;
  }
  setHudText('hud-p2-ability', data.p2.specialReady ? `X: ${data.p2.abilityName}!` : 'Laden...');

  setHudText(
    'hud-challenge-name',
    appState.isTournament
      ? `Ronde ${appState.tournamentStep + 1}/5 • ${data.challenge.title}`
      : data.challenge.title
  );

  const timerEl = document.getElementById('hud-timer');
  const sec = Math.ceil(data.timeLeft);
  const timerTxt = data.challenge.id === 'falling-tiles' ? `R${challengeCtrl.state.round}` : `${sec}s`;
  setHudText('hud-timer', timerTxt);
  timerEl.classList.toggle('urgent', data.challenge.id !== 'falling-tiles' && sec <= 10);

  const coopBar = document.getElementById('hud-coop-bar');
  if (data.challenge.mode === 'COOP') {
    coopBar.classList.remove('hidden');
    const pct = `${Math.min(100, Math.round((data.coopScore / data.coopGoal) * 100))}%`;
    if (hudCache.coopPct !== pct) {
      hudCache.coopPct = pct;
      document.getElementById('hud-coop-fill').style.width = pct;
    }
    setHudText('hud-coop-text', `TEAM: ${data.coopScore} / ${data.coopGoal}`);
  } else {
    coopBar.classList.add('hidden');
  }

  const cdEl = document.getElementById('hud-countdown');
  if (data.countdown > 0) {
    cdEl.classList.remove('hidden');
    setHudText('hud-countdown', String(data.countdown));
  } else {
    cdEl.classList.add('hidden');
  }

  const banEl = document.getElementById('hud-banner');
  if (data.bannerText) {
    banEl.classList.remove('hidden');
    setHudText('hud-banner', data.bannerText);
  } else {
    banEl.classList.add('hidden');
  }

  setHudText('hud-tip', `💡 ${data.challenge.tip}`);
}

// ==================== RESULTS & TOURNAMENT PODIUM ====================
function onChallengeFinished(result) {
  appState.lastResult = result;
  if (appState.isTournament) {
    appState.tournamentScores[0] += result.pointsAwarded[0];
    appState.tournamentScores[1] += result.pointsAwarded[1];
  }

  const isFinalTournament = appState.isTournament && appState.tournamentStep >= CHALLENGES.length - 1;
  challengeCtrl.cleanup();

  let podiumWinner = result.winner;
  if (isFinalTournament) {
    const [t1, t2] = appState.tournamentScores;
    podiumWinner = t1 > t2 ? 'P1' : t2 > t1 ? 'P2' : 'TEAM';
  }
  buildPodiumStage(podiumWinner);
  setScreen('result');

  const c1 = CHARACTERS[appState.p1Idx];
  const c2 = CHARACTERS[appState.p2Idx];

  document.getElementById('res-p1-photo').src = c1.photo;
  document.getElementById('res-p1-name').textContent = `P1 • ${c1.name}`;
  document.getElementById('res-p1-score').textContent = String(result.p1Score);

  document.getElementById('res-p2-photo').src = c2.photo;
  document.getElementById('res-p2-name').textContent = `P2 • ${c2.name}`;
  document.getElementById('res-p2-score').textContent = String(result.p2Score);

  const cup1 = document.getElementById('res-p1-cup');
  const cup2 = document.getElementById('res-p2-cup');
  const nextBtn = document.getElementById('btn-result-next');

  if (appState.isTournament) {
    cup1.classList.remove('hidden');
    cup2.classList.remove('hidden');
    cup1.textContent = `🏆 Totaal: ${appState.tournamentScores[0]} pt`;
    cup2.textContent = `🏆 Totaal: ${appState.tournamentScores[1]} pt`;

    if (isFinalTournament) {
      const [t1, t2] = appState.tournamentScores;
      document.getElementById('result-badge').textContent = '🏆 TOERNOOI EINDSTAND 🏆';
      document.getElementById('result-headline').textContent =
        t1 > t2
          ? `SPELER 1 (${c1.name}) IS KAMPIOEN! 👑`
          : t2 > t1
            ? `SPELER 2 (${c2.name}) IS KAMPIOEN! 👑`
            : 'GEDEELDE GOUDEN KAMPIOENEN! 🤝👑';
      document.getElementById('result-subline').textContent = `Eindstand na 5 uitdagingen: ${t1} tegen ${t2} toernooipunten!`;
      nextBtn.innerHTML = '<span class="btn-xbox-tag">A</span> Nieuw Toernooi!';
    } else {
      const upcoming = CHALLENGES[appState.tournamentStep + 1];
      document.getElementById('result-badge').textContent = `RONDE ${appState.tournamentStep + 1} VAN 5 VOLTOOID`;
      document.getElementById('result-headline').textContent = result.headline;
      document.getElementById('result-subline').textContent = result.subline;
      nextBtn.innerHTML = `<span class="btn-xbox-tag">A</span> Volgende: ${upcoming.icon} ${upcoming.title}`;
    }
  } else {
    cup1.classList.add('hidden');
    cup2.classList.add('hidden');
    document.getElementById('result-badge').textContent = `${result.challenge.icon} ${result.challenge.title.toUpperCase()}`;
    document.getElementById('result-headline').textContent = result.headline;
    document.getElementById('result-subline').textContent = result.subline;
    nextBtn.innerHTML = '<span class="btn-xbox-tag">A</span> Nog Een Keer!';
  }
}

function handleResultNext() {
  sound.confirm();
  if (appState.isTournament) {
    if (appState.tournamentStep >= CHALLENGES.length - 1) {
      startTournament();
    } else {
      appState.tournamentStep += 1;
      launchChallenge(CHALLENGES[appState.tournamentStep].id);
    }
  } else {
    launchChallenge(appState.activeChallengeId);
  }
}

// ==================== BUTTON EVENT LISTENERS ====================
document.getElementById('btn-play-start').addEventListener('click', () => {
  sound.unlock();
  sound.confirm();
  setScreen('select');
});

document.getElementById('btn-open-controls-title').addEventListener('click', () => {
  sound.click();
  renderControllerStatus(input.getControllerSummary());
  controlsDialog.showModal();
});

document.getElementById('btn-controls').addEventListener('click', () => {
  sound.click();
  renderControllerStatus(input.getControllerSummary());
  controlsDialog.showModal();
});

document.getElementById('btn-test-rumble').addEventListener('click', () => {
  sound.special();
  input.rumble(0, 0.8, 0.7, 240);
  input.rumble(1, 0.8, 0.7, 240);
});

document.getElementById('btn-swap-pads').addEventListener('click', () => {
  sound.click();
  input.swapControllers();
});

document.getElementById('btn-mute').addEventListener('click', (e) => {
  const muted = sound.toggleMute();
  e.currentTarget.textContent = muted ? '🔇 Gedempt' : '🔊 Geluid';
  e.currentTarget.setAttribute('aria-pressed', String(muted));
});

const layersPanel = document.getElementById('render-layers-panel');
const btnVoyagers = document.getElementById('btn-voyagers');
if (layersPanel && btnVoyagers) {
  layersPanel.addEventListener('toggle', (e) => {
    btnVoyagers.setAttribute('aria-expanded', String(e.newState === 'open'));
  });
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    btnVoyagers.addEventListener('click', () => {
      if (layersPanel.open) layersPanel.close();
      else layersPanel.show();
      btnVoyagers.setAttribute('aria-expanded', String(layersPanel.open));
    });
  }
}

const layerCheckboxes = document.querySelectorAll('#layers-list input[data-layer]');
function syncLayerCheckboxes() {
  layerCheckboxes.forEach((cb) => {
    cb.checked = Boolean(renderLayers[cb.dataset.layer]);
  });
}
layerCheckboxes.forEach((cb) => {
  cb.addEventListener('change', () => {
    sound.click();
    renderLayers[cb.dataset.layer] = cb.checked;
    applyRenderLayers();
  });
});
document.getElementById('btn-layers-all').addEventListener('click', () => {
  sound.confirm();
  Object.keys(renderLayers).forEach((k) => {
    renderLayers[k] = true;
  });
  syncLayerCheckboxes();
  applyRenderLayers();
});
document.getElementById('btn-layers-raw').addEventListener('click', () => {
  sound.back();
  Object.keys(renderLayers).forEach((k) => {
    renderLayers[k] = false;
  });
  syncLayerCheckboxes();
  applyRenderLayers();
});

document.getElementById('btn-music').addEventListener('click', (e) => {
  sound.unlock();
  const on = sound.toggleMusic();
  e.currentTarget.textContent = on ? '🎵 Muziek' : '🎵 Uit';
  e.currentTarget.setAttribute('aria-pressed', String(on));
});

document.getElementById('btn-back-title').addEventListener('click', () => {
  sound.back();
  setScreen('title');
});

document.getElementById('btn-p1-lock').addEventListener('click', () => {
  appState.p1Locked = !appState.p1Locked;
  sound[appState.p1Locked ? 'confirm' : 'back']();
  renderSelectUI();
});

document.getElementById('btn-p2-lock').addEventListener('click', () => {
  appState.p2Locked = !appState.p2Locked;
  sound[appState.p2Locked ? 'confirm' : 'back']();
  renderSelectUI();
});

document.getElementById('btn-to-mode').addEventListener('click', () => {
  sound.confirm();
  setScreen('mode');
});

document.getElementById('btn-back-select').addEventListener('click', () => {
  sound.back();
  setScreen('select');
});

document.getElementById('btn-start-tournament').addEventListener('click', () => {
  sound.confirm();
  startTournament();
});

document.getElementById('btn-result-next').addEventListener('click', handleResultNext);
document.getElementById('btn-result-retry').addEventListener('click', () => {
  sound.confirm();
  launchChallenge(appState.activeChallengeId);
});
document.getElementById('btn-result-menu').addEventListener('click', () => {
  sound.back();
  setScreen('mode');
});

// Pause handling
function openPause() {
  if (appState.screen !== 'playing' || pauseDialog.open) return;
  challengeCtrl.paused = true;
  sound.click();
  pauseDialog.showModal();
}

function closePause() {
  if (pauseDialog.open) pauseDialog.close();
  challengeCtrl.paused = false;
}

pauseDialog.addEventListener('close', () => {
  pauseDialog.returnValue = '';
  challengeCtrl.paused = false;
});

document.getElementById('btn-pause-hud').addEventListener('click', openPause);
document.getElementById('btn-resume').addEventListener('click', () => {
  sound.confirm();
  closePause();
});
document.getElementById('btn-pause-restart').addEventListener('click', () => {
  sound.confirm();
  closePause();
  launchChallenge(appState.activeChallengeId);
});
document.getElementById('btn-pause-challenges').addEventListener('click', () => {
  sound.back();
  closePause();
  setScreen('mode');
});
document.getElementById('btn-pause-select').addEventListener('click', () => {
  sound.back();
  closePause();
  setScreen('select');
});

// ==================== XBOX CONTROLLER MENU NAVIGATION ====================
function handleMenuInput() {
  const [p1, p2] = input.players;
  const anyA = p1.justPressed.jump || p2.justPressed.jump;
  const anyB = p1.justPressed.back || p2.justPressed.back;
  const anyPause = p1.justPressed.pause || p2.justPressed.pause;

  if (controlsDialog.open) {
    if (anyB || anyPause) {
      sound.back();
      controlsDialog.close();
    }
    return;
  }

  if (pauseDialog.open) {
    if (anyA || anyPause || anyB) {
      sound.confirm();
      closePause();
    }
    return;
  }

  if (appState.screen === 'title') {
    if (anyA) {
      sound.confirm();
      setScreen('select');
    }
  } else if (appState.screen === 'select') {
    // Independent P1 & P2 cursor movement!
    if (!appState.p1Locked) {
      if (p1.justPressed.navRight) {
        appState.p1Idx = (appState.p1Idx + 1) % CHARACTERS.length;
        sound.click();
        refreshSelectModels(true, false);
        renderSelectUI();
      } else if (p1.justPressed.navLeft) {
        appState.p1Idx = (appState.p1Idx + CHARACTERS.length - 1) % CHARACTERS.length;
        sound.click();
        refreshSelectModels(true, false);
        renderSelectUI();
      }
    }
    if (!appState.p2Locked) {
      if (p2.justPressed.navRight) {
        appState.p2Idx = (appState.p2Idx + 1) % CHARACTERS.length;
        sound.click();
        refreshSelectModels(false, true);
        renderSelectUI();
      } else if (p2.justPressed.navLeft) {
        appState.p2Idx = (appState.p2Idx + CHARACTERS.length - 1) % CHARACTERS.length;
        sound.click();
        refreshSelectModels(false, true);
        renderSelectUI();
      }
    }

    if (p1.justPressed.jump) {
      if (appState.p1Locked && appState.p2Locked) {
        sound.confirm();
        setScreen('mode');
        return;
      }
      appState.p1Locked = true;
      sound.confirm();
      input.rumble(0, 0.35, 0.35, 90);
      renderSelectUI();
    }
    if (p2.justPressed.jump) {
      if (appState.p1Locked && appState.p2Locked) {
        sound.confirm();
        setScreen('mode');
        return;
      }
      appState.p2Locked = true;
      sound.confirm();
      input.rumble(1, 0.35, 0.35, 90);
      renderSelectUI();
    }

    if (p1.justPressed.back) {
      if (appState.p1Locked) {
        appState.p1Locked = false;
        sound.back();
        renderSelectUI();
      } else {
        sound.back();
        setScreen('title');
      }
    }
    if (p2.justPressed.back && appState.p2Locked) {
      appState.p2Locked = false;
      sound.back();
      renderSelectUI();
    }
  } else if (appState.screen === 'mode') {
    const total = CHALLENGES.length + 1;
    if (p1.justPressed.navRight || p2.justPressed.navRight || p1.justPressed.navDown || p2.justPressed.navDown) {
      appState.modeCursor = (appState.modeCursor + 1) % total;
      sound.click();
      renderModeUI();
    } else if (p1.justPressed.navLeft || p2.justPressed.navLeft || p1.justPressed.navUp || p2.justPressed.navUp) {
      appState.modeCursor = (appState.modeCursor + total - 1) % total;
      sound.click();
      renderModeUI();
    }
    if (anyA) {
      sound.confirm();
      if (appState.modeCursor === 0) startTournament();
      else startSingleChallenge(CHALLENGES[appState.modeCursor - 1].id);
    } else if (anyB) {
      sound.back();
      setScreen('select');
    }
  } else if (appState.screen === 'playing') {
    if (anyPause) openPause();
  } else if (appState.screen === 'result') {
    if (anyA) handleResultNext();
    else if (anyB) {
      sound.back();
      setScreen('mode');
    }
  }
}

// ==================== MAIN ANIMATION LOOP ====================
let lastTime = performance.now();
let clockTime = 0;

setScreen('title');

function scheduleNextFrame() {
  if (isSoftwareGpu) {
    setTimeout(() => requestAnimationFrame(loop), 220);
  } else {
    requestAnimationFrame(loop);
  }
}

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  clockTime += dt;

  input.update(dt);
  handleMenuInput();

  if (appState.screen === 'title') {
    // Heroic diorama view framing all 8 LEGO heroes with lighthouse, ocean, islands & clouds behind!
    camera.position.set(
      Math.sin(clockTime * 0.24) * 3.8,
      4.4 + Math.sin(clockTime * 0.5) * 0.22,
      13.6
    );
    camera.lookAt(0, -0.35, -1.2);
    showcaseCharacters.forEach((item) => {
      item.visual.body.position.y = Math.abs(Math.sin(clockTime * 3.2 + item.phase)) * 0.16;
      item.visual.root.rotation.y = Math.sin(clockTime * 0.9 + item.phase) * 0.35;
      for (const ant of item.visual.anim.antennas) {
        ant.rotation.x = Math.sin(clockTime * 6 + item.phase) * 0.2;
      }
      for (const w of item.visual.anim.wings) {
        w.mesh.rotation.z = w.side * Math.sin(clockTime * 8 + item.phase) * 0.22;
      }
    });
  } else if (appState.screen === 'select' || appState.screen === 'mode') {
    camera.position.set(0, 3.05, 12.2);
    camera.lookAt(0, 1.05, -0.4);
    selectModels.forEach((m, i) => {
      if (!m) return;
      m.root.rotation.y = clockTime * 0.95 + i * 0.6;
      m.body.position.y = Math.sin(clockTime * 3.6 + i) * 0.06;
    });
  } else if (appState.screen === 'playing') {
    challengeCtrl.update(dt, camera);
  } else if (appState.screen === 'result') {
    camera.position.set(Math.sin(clockTime * 0.4) * 2.4, 3.8, 10.2);
    camera.lookAt(0, 1.5, -0.6);
    podiumModels.forEach((m, i) => {
      m.root.rotation.y = Math.sin(clockTime * 1.4 + i) * 0.4;
      m.body.position.y = Math.abs(Math.sin(clockTime * 6 + i)) * 0.28;
    });
    confettiTimer -= dt;
    if (confettiTimer <= 0) {
      particles.burst(
        { x: (Math.random() - 0.5) * 6, y: 3.5, z: (Math.random() - 0.5) * 2 },
        ['gold', 'cyan', 'magenta', 'yellow', 'red'],
        10,
        6.5
      );
      confettiTimer = 0.85;
    }
  }

  lightingRig.skyUniforms.uTime.value = clockTime;
  voyagersFx.lensPass.uniforms.uTime.value = clockTime;
  themeMgr.update(dt);
  assemblyMgr.update(dt);
  dustMotes.update(dt);
  particles.update(dt);

  const needsPost = renderLayers.bloom || renderLayers.ssr || renderLayers.bevel || renderLayers.gi;
  if (needsPost) {
    voyagersFx.composer.render();
  } else {
    renderer.render(scene, camera);
  }

  scheduleNextFrame();
}

scheduleNextFrame();
