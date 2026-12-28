import * as THREE from 'three';
import {
  addAntenna,
  addBrick,
  addCurvedArch,
  addCylinderBrick,
  addGooglyEye,
  addGrill,
  addQuarterTile,
  addRadarDish,
  addSlope,
} from './legoBuilder.js';

export const CHARACTERS = [
  {
    id: 'schuiver',
    name: 'SCHUIVER',
    subtitle: 'De Bulldozer',
    photo: 'photos/schuiver.jpg',
    accent: '#20c4ec',
    abilityName: 'Mega-Ram',
    abilityDesc: 'Knalt hard naar voren en duwt blokken én tegenstanders weg!',
    stats: { speed: 1.0, power: 1.38, jump: 0.94 },
    stars: { speed: 3, power: 5, jump: 3 },
    abilityType: 'ram',
  },
  {
    id: 'xbot',
    name: 'X-BOT',
    subtitle: 'De Stunt-Ninja',
    photo: 'photos/xbot.jpg',
    accent: '#f7c918',
    abilityName: 'Stunt-Sprong',
    abilityDesc: 'Acrobatische hoge luchtdash met extra wendbaarheid!',
    stats: { speed: 1.15, power: 1.0, jump: 1.16 },
    stars: { speed: 5, power: 3, jump: 5 },
    abilityType: 'acrobat',
  },
  {
    id: 'hamerhaai',
    name: 'HAMERHAAI',
    subtitle: 'De Breed-Kijker',
    photo: 'photos/hamerhaai.jpg',
    accent: '#e83b3b',
    abilityName: 'Schokgolf',
    abilityDesc: 'Stampt op de grond met een schokgolf die spullen wegblaast!',
    stats: { speed: 1.02, power: 1.24, jump: 1.0 },
    stars: { speed: 3, power: 4, jump: 3 },
    abilityType: 'shockwave',
  },
  {
    id: 'brugbuggy',
    name: 'BRUG-BUGGY',
    subtitle: 'De Turbo-Rover',
    photo: 'photos/brugbuggy.jpg',
    accent: '#0b969e',
    abilityName: 'Nitro-Turbo',
    abilityDesc: 'Supersnelle turboboost met vonkenspoor over de arena!',
    stats: { speed: 1.22, power: 1.04, jump: 0.96 },
    stars: { speed: 5, power: 3, jump: 3 },
    abilityType: 'turbo',
  },
  {
    id: 'kapiteinhoed',
    name: 'KAPITEIN HOED',
    subtitle: 'De Vlieg-Robot',
    photo: 'photos/kapiteinhoed.jpg',
    accent: '#1f87f5',
    abilityName: 'Hoed-Zweef',
    abilityDesc: 'Zweeft kort boven gaten en lava terwijl zijn antenne draait!',
    stats: { speed: 1.04, power: 1.0, jump: 1.18 },
    stars: { speed: 3, power: 3, jump: 5 },
    abilityType: 'hover',
  },
  {
    id: 'grijper',
    name: 'GRIJPER',
    subtitle: 'De Schild-Mech',
    photo: 'photos/grijper.jpg',
    accent: '#1659c7',
    abilityName: 'Magneet-Schild',
    abilityDesc: 'Kaatst tegenstanders af en trekt nabije steentjes aan!',
    stats: { speed: 1.0, power: 1.32, jump: 1.0 },
    stars: { speed: 3, power: 5, jump: 3 },
    abilityType: 'magnet',
  },
  {
    id: 'snorkeluil',
    name: 'SNORKEL-UIL',
    subtitle: 'De Bubbel-Vlieger',
    photo: 'photos/snorkeluil.jpg',
    accent: '#20c4ec',
    abilityName: 'Bubbel-Stoot',
    abilityDesc: 'Schiet een stuiterende bubbel af die ballen en blokken duwt!',
    stats: { speed: 1.1, power: 1.05, jump: 1.12 },
    stars: { speed: 4, power: 3, jump: 4 },
    abilityType: 'pulse',
  },
  {
    id: 'kanonkraan',
    name: 'KANON-KRAAN',
    subtitle: 'De Laser-Toren',
    photo: 'photos/kanonkraan.jpg',
    accent: '#b91b6b',
    abilityName: 'Steentjes-Straal',
    abilityDesc: 'Vuurt een snelle energiepuls af op ballen, blokken en rivalen!',
    stats: { speed: 1.03, power: 1.2, jump: 1.08 },
    stars: { speed: 3, power: 4, jump: 4 },
    abilityType: 'beam',
  },
];

export function getCharacterMeta(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

/**
 * Builds one of the 8 custom LEGO creatures faithfully from the user's photos.
 * Faces +Z (forward) so movement/rotation aligns intuitively in 3D space.
 */
export function buildLegoCharacterMesh(characterId) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const anim = {
    antennas: [],
    wings: [],
    limbs: [],
    wheels: [],
    head: null,
  };

  switch (characterId) {
    case 'schuiver': {
      // IMG_1344: Horizontal bulldozer with cyan curved front plow, googly eyes, cyan seat crest,
      // brown arch + orange slope + dark grey hood + antenna, red rear block on blue plate, trans-blue taillight, yellow/clear rear leg.
      addRadarDish(body, 'black', 0.34, 0.16, 0, 0.08, 0.92);
      // Curved cyan plow on tan plate at front (+Z)
      const plow = new THREE.Group();
      plow.position.set(0, 0.34, 0.92);
      addBrick(plow, 'tan', 0.92, 0.12, 0.36, 0, -0.08, 0.04, { rx: 0.45 });
      addCurvedArch(plow, 'cyan', 0.94, 0.36, 0.34, 0, 0.04, 0.06, { rx: 0.45 });
      body.add(plow);
      anim.limbs.push(plow);

      // Black nose & white head with two googly eyes
      addBrick(body, 'black', 0.56, 0.32, 0.44, 0, 0.34, 0.52);
      addCylinderBrick(body, 'teal', 0.3, 0.34, 0, 0.18, 0.15);
      addBrick(body, 'purple', 0.62, 0.42, 0.62, 0, 0.46, 0.16);

      const head = new THREE.Group();
      head.position.set(0, 0.72, 0.44);
      addBrick(head, 'white', 0.64, 0.36, 0.44, 0, 0, 0);
      addGooglyEye(head, -0.17, 0.02, 0.24, { radius: 0.16, mood: 'sleepy' });
      addGooglyEye(head, 0.17, 0.02, 0.24, { radius: 0.16, mood: 'wide' });
      // Cyan seat piece on top of head
      addBrick(head, 'cyan', 0.38, 0.12, 0.36, 0, 0.24, -0.02);
      addBrick(head, 'cyan', 0.38, 0.3, 0.1, 0, 0.38, -0.16);
      addCylinderBrick(head, 'teal', 0.16, 0.22, 0, 0.29, -0.3);
      body.add(head);
      anim.head = head;

      // Magenta spine plate stretching back
      addBrick(body, 'magenta', 0.66, 0.12, 1.38, 0, 0.68, -0.22, { studs: true, studCols: 2, studRows: 4 });

      // Tall brown sloped back + orange cheese slope + dark grey sloped hood + antenna pointing back
      addBrick(body, 'brown', 0.44, 0.56, 0.48, 0, 1.0, -0.26);
      addSlope(body, 'orange', 0.4, 0.28, 0.38, 0, 0.92, 0.08, { ry: Math.PI });
      addSlope(body, 'darkGrey', 0.46, 0.34, 0.62, 0, 1.36, -0.34);
      const ant = addAntenna(body, 0, 1.38, -0.64, { baseColor: 'black', tiltX: -1.35, length: 0.42 });
      anim.antennas.push(ant.stickPivot);

      // Rear blue plate, red 2x2 brick, trans-blue taillight cylinder, yellow+clear rear leg
      addBrick(body, 'blue', 0.72, 0.11, 0.78, 0, 0.72, -0.94);
      addBrick(body, 'red', 0.54, 0.46, 0.54, 0, 0.99, -0.84, { studs: true, studCols: 2, studRows: 2 });
      addCylinderBrick(body, 'transBlue', 0.16, 0.42, 0, 0.96, -1.24, { studs: true });

      const rearLeg = new THREE.Group();
      rearLeg.position.set(0, 0.34, -0.86);
      addBrick(rearLeg, 'transClear', 0.36, 0.26, 0.36, 0, 0.18, 0);
      addBrick(rearLeg, 'yellow', 0.44, 0.38, 0.44, 0, -0.14, 0);
      body.add(rearLeg);
      anim.limbs.push(rearLeg);

      body.scale.setScalar(0.86);
      break;
    }

    case 'xbot': {
      // IMG_1345: Dynamic X-shaped acrobat bot with tilted white diamond head, teal beak,
      // cyan wing-ears, orange tuft, black horn, yellow-base antenna, crossing yellow+blue & magenta beams,
      // clear+cyan+brown right arm, orange+red+black cannon left arm, dark-grey sloped leg + trans-blue thruster.
      // Main crossing X torso
      addBrick(body, 'magenta', 0.24, 1.48, 0.26, -0.02, 0.88, 0, { rz: 0.72, studs: true, studCols: 1, studRows: 1 });
      addBrick(body, 'yellow', 0.26, 1.72, 0.32, 0.02, 0.76, 0.08, { rz: -0.62, studs: true, studCols: 1, studRows: 1 });
      addBrick(body, 'blue', 0.12, 1.12, 0.3, 0.38, 0.44, 0.06, { rz: -0.62 });

      // Tilted diamond head
      const head = new THREE.Group();
      head.position.set(0.02, 1.56, 0.06);
      addCylinderBrick(head, 'teal', 0.24, 0.28, -0.14, -0.28, 0, { rz: 0.45 });
      addBrick(head, 'white', 0.62, 0.62, 0.36, 0, 0.06, 0, { rz: Math.PI / 4 });
      addGooglyEye(head, -0.2, 0.04, 0.22, { radius: 0.18, mood: 'wide' });
      addGooglyEye(head, 0.2, 0.04, 0.22, { radius: 0.18, mood: 'cheeky' });
      addQuarterTile(head, 'teal', 0.24, 0.14, 0, -0.14, 0.2, { rz: -Math.PI * 0.75 });
      // Cyan ear fins + orange tuft + black horn + top antenna
      addSlope(head, 'cyan', 0.12, 0.28, 0.34, -0.34, 0.32, 0, { rz: 0.65 });
      addSlope(head, 'cyan', 0.12, 0.28, 0.34, 0.34, -0.14, 0, { rz: -0.65 });
      addSlope(head, 'orange', 0.18, 0.26, 0.3, 0.32, 0.26, 0, { rz: -0.35 });
      addSlope(head, 'black', 0.1, 0.22, 0.34, -0.44, 0.12, 0, { rz: 0.8 });
      const ant = addAntenna(head, 0.12, 0.42, 0, { baseColor: 'yellow', tiltZ: -0.15, length: 0.48 });
      anim.antennas.push(ant.stickPivot);
      body.add(head);
      anim.head = head;

      // Right arm (viewer left): clear + cyan + brown fist
      const rArm = new THREE.Group();
      rArm.position.set(-0.52, 1.04, 0);
      rArm.rotation.z = -0.68;
      addBrick(rArm, 'transClear', 0.3, 0.36, 0.3, 0, -0.12, 0);
      addBrick(rArm, 'cyan', 0.32, 0.32, 0.32, 0, -0.42, 0);
      addBrick(rArm, 'brown', 0.32, 0.32, 0.32, 0, -0.7, 0);
      body.add(rArm);
      anim.limbs.push(rArm);

      // Left arm (viewer right): orange + red + black cannon glove
      const lArm = new THREE.Group();
      lArm.position.set(0.56, 1.06, 0.08);
      lArm.rotation.z = 0.68;
      addBrick(lArm, 'orange', 0.36, 0.38, 0.36, 0, -0.12, 0);
      addBrick(lArm, 'red', 0.42, 0.44, 0.42, 0.08, -0.44, 0.04);
      addSlope(lArm, 'black', 0.24, 0.3, 0.28, -0.12, -0.38, 0.14);
      body.add(lArm);
      anim.limbs.push(lArm);

      // Legs & thruster
      const rFoot = new THREE.Group();
      rFoot.position.set(0.58, 0.28, 0.02);
      addBrick(rFoot, 'tan', 0.22, 0.52, 0.3, 0, 0, 0, { rz: 0.72 });
      addSlope(rFoot, 'darkGrey', 0.26, 0.48, 0.32, 0.08, 0.04, 0, { rz: 0.72 });
      body.add(rFoot);
      anim.limbs.push(rFoot);

      addCylinderBrick(body, 'transBlue', 0.18, 0.28, 0.24, 0.56, 0.1, { rz: 0.7 });
      addRadarDish(body, 'black', 0.26, 0.12, 0.36, 0.68, 0.12, { rz: -0.7 });
      addBrick(body, 'black', 0.34, 0.34, 0.3, 0.02, 0.44, 0);

      body.scale.setScalar(0.92);
      break;
    }

    case 'hamerhaai': {
      // IMG_1347: Iconic T-shape! Long yellow 1x8 studded bar across top with googly eyes on far ends,
      // white 1x2 crown on top, vertical red 1x4 & tan 1x4 twin columns, magenta hips + dark/royal blue bricks,
      // trans-blue+black dish left foot, teal cylinder+black claw right foot.
      // Feet
      const leftFoot = new THREE.Group();
      leftFoot.position.set(-0.52, 0.26, 0);
      addRadarDish(leftFoot, 'black', 0.32, 0.16, 0, -0.18, 0);
      addCylinderBrick(leftFoot, 'transBlue', 0.18, 0.34, 0, 0.06, 0);
      body.add(leftFoot);
      anim.limbs.push(leftFoot);

      const rightFoot = new THREE.Group();
      rightFoot.position.set(0.52, 0.26, 0);
      addBrick(rightFoot, 'black', 0.58, 0.14, 0.44, 0.06, -0.19, 0);
      addCylinderBrick(rightFoot, 'teal', 0.28, 0.36, -0.02, 0.04, 0);
      body.add(rightFoot);
      anim.limbs.push(rightFoot);

      // Magenta hip bar + blue blocks
      addBrick(body, 'magenta', 1.62, 0.14, 0.42, 0, 0.54, 0, { studs: true, studCols: 6, studRows: 1 });
      addBrick(body, 'darkBlue', 0.34, 0.24, 0.36, -0.44, 0.72, 0, { studs: true, studCols: 1, studRows: 1 });
      addBrick(body, 'blue', 0.34, 0.24, 0.36, 0.44, 0.72, 0, { studs: true, studCols: 1, studRows: 1 });

      // Iconic vertical red + tan twin columns
      addBrick(body, 'red', 0.32, 1.18, 0.38, -0.17, 0.62, 0.08, { rx: Math.PI / 2, studs: true, studCols: 1, studRows: 4 });
      addBrick(body, 'tan', 0.32, 1.18, 0.38, 0.17, 0.62, 0.08, { rx: Math.PI / 2, studs: true, studCols: 1, studRows: 4 });

      // Giant yellow hammerhead T-bar with eyes at far ends!
      const head = new THREE.Group();
      head.position.set(0, 1.28, 0.06);
      addBrick(head, 'yellow', 2.08, 0.32, 0.32, 0, 0, 0);
      // Front studs along the yellow hammerhead bar
      for (let i = -2; i <= 2; i++) {
        addCylinderBrick(head, 'yellow', 0.1, 0.08, i * 0.3, 0, 0.19, { rx: Math.PI / 2 });
      }
      addBrick(head, 'white', 0.54, 0.18, 0.32, 0, 0.24, 0, { studs: true, studCols: 2, studRows: 1 });
      addGooglyEye(head, -0.92, 0, 0.2, { radius: 0.21, mood: 'sleepy' });
      addGooglyEye(head, 0.92, 0, 0.2, { radius: 0.21, mood: 'wide' });
      body.add(head);
      anim.head = head;

      body.scale.setScalar(0.95);
      break;
    }

    case 'brugbuggy': {
      // IMG_1348: Low sleek cyber-rover with curved cyan bridge arch, tan 1x4 plate behind it,
      // black clip bumper + yellow engine block + black wheel disc in front,
      // big sideways teal hollow drum wheel + white L-bracket + brown slope + yellow/black antenna at back.
      // Oriented so yellow front bumper faces +Z!
      const frontWheel = new THREE.Group();
      frontWheel.position.set(0, 0.32, 0.56);
      addBrick(frontWheel, 'yellow', 0.54, 0.42, 0.48, 0, -0.02, 0.12);
      addBrick(frontWheel, 'black', 0.52, 0.46, 0.24, 0, 0.02, 0.44);
      addCylinderBrick(frontWheel, 'black', 0.14, 0.56, 0, 0.34, 0.36, { rz: Math.PI / 2 });
      addRadarDish(frontWheel, 'black', 0.36, 0.14, 0, 0.02, -0.14, { rx: -Math.PI / 2 });
      body.add(frontWheel);
      anim.wheels.push(frontWheel);

      // Cute mini headlight eyes on front bumper so it feels alive!
      addGooglyEye(body, -0.16, 0.44, 0.9, { radius: 0.13, mood: 'wide' });
      addGooglyEye(body, 0.16, 0.44, 0.9, { radius: 0.13, mood: 'cheeky' });

      // Curved cyan arch bridge + tan 1x4 plate side rail
      addCurvedArch(body, 'cyan', 1.38, 0.44, 0.42, 0, 0.62, 0.06, { ry: Math.PI / 2 });
      addBrick(body, 'tan', 0.24, 0.2, 1.12, -0.32, 0.62, 0.12, { studs: true, studCols: 1, studRows: 4 });
      addBrick(body, 'black', 0.44, 0.16, 0.46, 0, 0.52, 0.58);

      // Rear big teal sideways drum wheel + white L-bracket + brown slope + antenna
      const rearDrum = new THREE.Group();
      rearDrum.position.set(0, 0.36, -0.58);
      addCylinderBrick(rearDrum, 'teal', 0.34, 0.58, 0, 0, 0, { rz: Math.PI / 2 });
      addCylinderBrick(rearDrum, 'darkGrey', 0.16, 0.62, 0, 0, 0, { rz: Math.PI / 2 });
      body.add(rearDrum);
      anim.wheels.push(rearDrum);

      addBrick(body, 'white', 0.56, 0.16, 0.68, 0, 0.72, -0.56);
      addBrick(body, 'white', 0.56, 0.54, 0.16, 0, 0.46, -0.84);
      addBrick(body, 'darkGrey', 0.5, 0.44, 0.09, 0, 0.28, -0.78);
      addSlope(body, 'brown', 0.44, 0.28, 0.44, 0, 0.9, -0.68, { ry: Math.PI });
      const ant = addAntenna(body, -0.16, 0.84, -0.44, { baseColor: 'yellow', tiltX: -0.18, length: 0.66 });
      anim.antennas.push(ant.stickPivot);

      body.scale.setScalar(1.0);
      break;
    }

    case 'kapiteinhoed': {
      // IMG_1352: Squat red brick base, horizontal yellow 1x6 wings sticking out left & right,
      // dark-grey grill mouth, peeking googly eyes behind clear glass brick & dangling trans-blue monocle,
      // wide tan hat brim, tall teal cylinder hat crown, yellow-base black antenna on top!
      addBrick(body, 'red', 0.96, 0.44, 0.68, 0, 0.22, 0.06, { studs: true, studCols: 3, studRows: 2 });

      // Yellow airplane wings sticking out left & right
      const lWing = new THREE.Group();
      lWing.position.set(-0.5, 0.44, -0.14);
      addBrick(lWing, 'yellow', 0.88, 0.12, 0.3, -0.35, 0, 0, { studs: true, studCols: 3, studRows: 1 });
      body.add(lWing);
      anim.wings.push({ mesh: lWing, side: -1 });

      const rWing = new THREE.Group();
      rWing.position.set(0.5, 0.44, -0.14);
      addBrick(rWing, 'yellow', 0.88, 0.12, 0.3, 0.35, 0, 0, { studs: true, studCols: 3, studRows: 1 });
      body.add(rWing);
      anim.wings.push({ mesh: rWing, side: 1 });

      // Grill mouth + peeking eyes + clear visor + trans-blue monocle
      addGrill(body, 'darkGrey', 0.62, 0.36, 0.28, 0, 0.56, 0.26);
      addBrick(body, 'blue', 0.64, 0.46, 0.48, 0, 0.86, 0.02);
      addGooglyEye(body, -0.14, 0.86, 0.28, { radius: 0.15, mood: 'sleepy' });
      addGooglyEye(body, 0.14, 0.86, 0.28, { radius: 0.15, mood: 'wide' });
      addBrick(body, 'transClear', 0.34, 0.42, 0.34, -0.22, 0.88, 0.24);
      addCylinderBrick(body, 'transBlue', 0.18, 0.44, 0.22, 0.86, 0.34);

      // Iconic giant hat (tan brim + teal cylinder crown + antenna)
      const hat = new THREE.Group();
      hat.position.set(0, 1.16, 0.04);
      addBrick(hat, 'tan', 1.38, 0.14, 0.72, 0, 0, 0, { studs: true, studCols: 4, studRows: 2 });
      addCylinderBrick(hat, 'teal', 0.34, 0.48, 0.02, 0.3, 0, { studs: true });
      const ant = addAntenna(hat, -0.18, 0.52, 0, { baseColor: 'yellow', tiltZ: 0.42, length: 0.58 });
      anim.antennas.push(ant.stickPivot);
      body.add(hat);
      anim.head = hat;

      body.scale.setScalar(0.95);
      break;
    }

    case 'grijper': {
      // IMG_1354: Single black dish pedestal + teal cylinder body, white head with cheeky/wide eyes + grey grill mouth,
      // spiky hair (brown slope, black slope, yellow brick, teal crest, angled antenna),
      // hanging tan arm + cyan scoop claw on left, brown arm + giant blue studded shield + cyan arch on right!
      addRadarDish(body, 'black', 0.36, 0.16, 0, 0.08, 0);
      addCylinderBrick(body, 'teal', 0.3, 0.5, 0, 0.4, 0);

      const head = new THREE.Group();
      head.position.set(0, 0.94, 0.04);
      addGrill(head, 'darkGrey', 0.62, 0.32, 0.28, 0, -0.2, 0.24);
      addBrick(head, 'white', 0.66, 0.38, 0.48, 0, 0.08, 0);
      addGooglyEye(head, -0.17, 0.08, 0.26, { radius: 0.17, mood: 'arch' });
      addGooglyEye(head, 0.17, 0.08, 0.26, { radius: 0.17, mood: 'wide' });
      // Spiky crest hair
      addSlope(head, 'brown', 0.28, 0.3, 0.34, -0.18, 0.38, 0.04);
      addSlope(head, 'black', 0.28, 0.3, 0.34, 0.14, 0.38, 0.04);
      addBrick(head, 'yellow', 0.34, 0.34, 0.34, 0.36, 0.36, -0.06, { studs: true, studCols: 1, studRows: 1 });
      addCylinderBrick(head, 'teal', 0.18, 0.28, 0.06, 0.5, -0.16);
      const ant = addAntenna(head, -0.16, 0.44, -0.12, { baseColor: 'black', tiltZ: 0.62, length: 0.56 });
      anim.antennas.push(ant.stickPivot);
      body.add(head);
      anim.head = head;

      // Left hanging scoop-claw arm
      const clawArm = new THREE.Group();
      clawArm.position.set(-0.46, 0.96, 0.04);
      addBrick(clawArm, 'black', 0.22, 0.44, 0.24, -0.04, 0, 0, { rz: -0.2 });
      addBrick(clawArm, 'tan', 0.14, 0.92, 0.28, -0.14, -0.44, 0.04, { rz: -0.24, studs: true, studCols: 1, studRows: 1 });
      // Cyan scoop bucket
      addBrick(clawArm, 'cyan', 0.36, 0.34, 0.32, -0.38, -0.76, 0.1, { rz: -0.24 });
      body.add(clawArm);
      anim.limbs.push(clawArm);

      // Right giant blue shield + cyan arch arm
      const shieldArm = new THREE.Group();
      shieldArm.position.set(0.42, 0.86, 0.04);
      addBrick(shieldArm, 'brown', 0.56, 0.24, 0.34, 0.2, 0.06, -0.06, { rz: -0.3 });
      addBrick(shieldArm, 'blue', 1.14, 0.18, 0.62, 0.24, -0.34, 0.26, { rz: 0.22, studs: true, studCols: 4, studRows: 2 });
      addCurvedArch(shieldArm, 'cyan', 0.72, 0.34, 0.32, 0.68, -0.04, 0.26, { rz: -1.1 });
      body.add(shieldArm);
      anim.limbs.push(shieldArm);

      body.scale.setScalar(0.95);
      break;
    }

    case 'snorkeluil': {
      // IMG_1356: Black dish + teal cylinder pedestal, white head with googly eyes,
      // sticking-out trans-blue cylinder snorkel nose, teal beak cheek, tall cyan + black + brown owl tufts,
      // royal-blue + cyan curved arch wing + black tip + yellow antenna on one side, tan 1x4 paddle wing on the other!
      addRadarDish(body, 'black', 0.36, 0.15, 0, 0.08, 0);
      addCylinderBrick(body, 'teal', 0.32, 0.42, 0, 0.34, 0);

      const head = new THREE.Group();
      head.position.set(0, 0.86, 0);
      addBrick(head, 'white', 0.64, 0.48, 0.52, 0, 0, 0);
      addBrick(head, 'purple', 0.62, 0.46, 0.28, 0, 0, -0.18);
      addGooglyEye(head, -0.15, 0.08, 0.29, { radius: 0.17, mood: 'arch' });
      addGooglyEye(head, 0.17, 0.08, 0.29, { radius: 0.17, mood: 'wide' });
      // Sticking-out translucent blue snorkel/bubble trumpet nose!
      addCylinderBrick(head, 'transBlue', 0.16, 0.42, -0.04, -0.12, 0.38, { rx: Math.PI / 2, studs: true });
      addQuarterTile(head, 'teal', 0.24, 0.12, 0.18, -0.14, 0.26, { rz: -Math.PI * 0.5 });

      // Owl ear tufts: tall cyan, black slope, brown slope
      addBrick(head, 'cyan', 0.14, 0.44, 0.3, -0.26, 0.36, -0.1);
      addSlope(head, 'black', 0.26, 0.3, 0.3, -0.12, 0.34, 0.06);
      addSlope(head, 'brown', 0.26, 0.28, 0.3, 0.16, 0.33, 0.06);
      body.add(head);
      anim.head = head;

      // Left wing (viewer left): royal blue + curved cyan arch + black tip + yellow antenna
      const lWing = new THREE.Group();
      lWing.position.set(-0.34, 0.66, 0);
      addBrick(lWing, 'blue', 0.94, 0.16, 0.4, -0.45, 0, 0, { studs: true, studCols: 3, studRows: 1 });
      addCurvedArch(lWing, 'cyan', 0.72, 0.24, 0.3, -0.58, 0.08, 0.12, { ry: Math.PI / 2 });
      addSlope(lWing, 'black', 0.14, 0.18, 0.34, -1.04, -0.02, 0, { ry: -Math.PI / 2 });
      const ant = addAntenna(lWing, -0.44, 0.14, -0.12, { baseColor: 'yellow', tiltZ: 0.45, length: 0.44 });
      anim.antennas.push(ant.stickPivot);
      body.add(lWing);
      anim.wings.push({ mesh: lWing, side: -1 });

      // Right wing (viewer right): tan 1x4 studded paddle
      const rWing = new THREE.Group();
      rWing.position.set(0.34, 0.76, 0.04);
      addBrick(rWing, 'black', 0.26, 0.14, 0.2, 0.1, -0.06, 0);
      addBrick(rWing, 'tan', 0.88, 0.14, 0.36, 0.44, 0.04, 0.06, { ry: -0.28, studs: true, studCols: 4, studRows: 1 });
      body.add(rWing);
      anim.wings.push({ mesh: rWing, side: 1 });

      body.scale.setScalar(1.0);
      break;
    }

    case 'kanonkraan': {
      // IMG_1358: Tall angled cannon/crane walker!
      // Blue 2x3 baseplate foot, black+yellow striped leg with teal quarter-round shoe,
      // steep diagonal yellow 1x8 + magenta main rail topped with clear transparent lens + orange & black tip,
      // purple/white/red/cyan/brown chassis on rail, perpendicular teal + trans-blue + black radar-dish turret!
      addBrick(body, 'blue', 0.72, 0.14, 0.92, 0, 0.07, 0, { studs: true, studCols: 2, studRows: 3 });
      addQuarterTile(body, 'teal', 0.24, 0.22, 0.12, 0.22, 0.2, { ry: Math.PI / 2 });
      addBrick(body, 'yellow', 0.34, 0.24, 0.34, 0.02, 0.34, 0.08);
      addBrick(body, 'black', 0.34, 0.28, 0.34, 0.02, 0.58, 0.08);

      // Diagonal cannon boom tilting forward-up (+Z, +Y)
      const boom = new THREE.Group();
      boom.position.set(0, 0.96, 0.06);
      boom.rotation.x = -0.78; // tilts forward and up toward +Z/+Y!

      // Main yellow 1x8 bar & magenta backing plate
      addBrick(boom, 'yellow', 0.32, 0.16, 2.05, 0, -0.08, 0.24, { studs: true, studCols: 1, studRows: 7 });
      addBrick(boom, 'magenta', 0.46, 0.14, 1.38, 0, 0.06, -0.18);
      addBrick(boom, 'red', 0.42, 0.2, 0.72, 0, -0.06, -0.58);
      // Brown tail fin at lower back
      addSlope(boom, 'brown', 0.3, 0.38, 0.58, 0, 0.28, -0.72);

      // White + purple + cyan turret mount
      addBrick(boom, 'white', 0.52, 0.14, 0.58, 0, 0.2, -0.06);
      addBrick(boom, 'purple', 0.52, 0.38, 0.54, 0, 0.44, -0.06);
      addBrick(boom, 'cyan', 0.38, 0.16, 0.22, 0, 0.36, -0.32);

      // Cute eyes on the purple turret face looking forward!
      addGooglyEye(boom, -0.14, 0.46, 0.23, { radius: 0.14, mood: 'wide' });
      addGooglyEye(boom, 0.14, 0.46, 0.23, { radius: 0.14, mood: 'cheeky' });

      // Top radar emitter: teal cylinder + trans-blue cylinder + black dish
      addCylinderBrick(boom, 'teal', 0.24, 0.34, 0, 0.78, -0.06);
      addCylinderBrick(boom, 'transBlue', 0.15, 0.34, 0, 1.08, -0.06);
      addRadarDish(boom, 'black', 0.28, 0.14, 0, 1.28, -0.06, { rx: Math.PI });

      // High tip of yellow boom: clear transparent lens + orange & black slopes!
      addBrick(boom, 'transClear', 0.34, 0.34, 0.36, 0, 0.16, 1.04);
      addSlope(boom, 'orange', 0.28, 0.26, 0.26, 0, -0.26, 0.96, { rx: Math.PI });
      addSlope(boom, 'black', 0.28, 0.24, 0.26, 0, -0.24, 1.18, { rx: Math.PI });

      body.add(boom);
      anim.head = boom;
      body.scale.setScalar(0.84);
      break;
    }

    default:
      addBrick(body, 'yellow', 0.8, 1.0, 0.8, 0, 0.5, 0, { studs: true });
  }

  body.userData.baseScale = body.scale.x;
  return { root, body, anim };
}

/**
 * Animates a character's bouncy walk, jump squash-and-stretch, wing flaps, and antenna wiggle.
 */
export function animateLegoCharacter(charVisual, dt, state) {
  const { body, anim } = charVisual;
  const speed = state.speed || 0;
  const t = state.animTime || 0;

  // Bouncy waddle when moving, subtle idle breathing when still
  const moveFactor = Math.min(1, speed / 7);
  const hop = state.grounded ? Math.abs(Math.sin(t * 11)) * 0.14 * moveFactor : 0;
  const idleBob = state.grounded ? Math.sin(t * 3.2) * 0.03 * (1 - moveFactor) : 0;

  body.position.y = hop + idleBob;
  body.rotation.z = state.grounded ? Math.sin(t * 11) * 0.08 * moveFactor : 0;
  body.rotation.x = state.dashing ? 0.28 : moveFactor * 0.08;

  // Squash & stretch
  const targetSX = state.squashX ?? 1;
  const targetSY = state.squashY ?? 1;
  body.scale.x += (body.userData.baseScale * targetSX - body.scale.x) * Math.min(1, dt * 14);
  body.scale.y += (body.userData.baseScale * targetSY - body.scale.y) * Math.min(1, dt * 14);
  body.scale.z += (body.userData.baseScale * targetSX - body.scale.z) * Math.min(1, dt * 14);

  // Wiggle antennas
  for (const ant of anim.antennas) {
    ant.rotation.x = Math.sin(t * 8 + speed) * (0.12 + moveFactor * 0.22);
  }
  // Flap wings
  for (const w of anim.wings) {
    const flapSpeed = state.grounded ? 7 + moveFactor * 10 : 24;
    const amp = state.grounded ? 0.1 + moveFactor * 0.2 : 0.45;
    w.mesh.rotation.z = w.side * Math.sin(t * flapSpeed) * amp;
  }
  // Spin wheels
  for (const wh of anim.wheels) {
    wh.rotation.x += speed * dt * 0.6;
  }
}
