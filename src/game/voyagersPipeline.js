import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Generates a custom Golden-Hour Studio Photography HDRI Environment Map
 * using PMREMGenerator. Gives every glossy beveled LEGO brick and stud crisp
 * warm window reflections and cool Nordic sky bounce — inspired by LEGO Voyagers.
 */
export function createVoyagersEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2d3a4b);

  // Soft studio interior shell
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(30, 20, 30),
    new THREE.MeshBasicMaterial({ color: 0x3a485a, side: THREE.BackSide })
  );
  envScene.add(shell);

  // Warm golden-hour sun window (right-front)
  const sunWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe4b8).multiplyScalar(3.8), side: THREE.DoubleSide })
  );
  sunWindow.position.set(10, 6.5, 9);
  sunWindow.lookAt(0, 0, 0);
  envScene.add(sunWindow);

  // Creamy overhead softbox strip (creates iconic specular crescent on every LEGO stud top!)
  const overheadStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfffaf0).multiplyScalar(2.2), side: THREE.DoubleSide })
  );
  overheadStrip.position.set(0, 9.5, 0);
  overheadStrip.rotation.x = Math.PI / 2;
  envScene.add(overheadStrip);

  // Cool Nordic sky window (left-back) for soft blue specular edge contrast
  const skyWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8bc9ff).multiplyScalar(2.4), side: THREE.DoubleSide })
  );
  skyWindow.position.set(-12, 5.5, -8);
  skyWindow.lookAt(0, 0, 0);
  envScene.add(skyWindow);

  // Warm wood floor bounce card underneath
  const warmFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9e6c3f).multiplyScalar(0.9), side: THREE.DoubleSide })
  );
  warmFloor.position.set(0, -6, 0);
  warmFloor.rotation.x = -Math.PI / 2;
  envScene.add(warmFloor);

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Sets up the golden-hour LEGO Voyagers lighting rig + warm atmospheric horizon sky dome.
 */
export function createVoyagersLightingRig(scene, isSoftwareGpu = false) {
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x3b8ce2) },
    midColor: { value: new THREE.Color(0xaad8fb) },
    horizonColor: { value: new THREE.Color(0xffdfba) },
  };
  // Smooth afternoon sky dome (warm sunlit horizon fading into calm Nordic sky blue)
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.22, 0.78, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  // Atmospheric depth fog blending distant mountains/cliffs into the horizon
  scene.fog = new THREE.FogExp2(0xe6d6c3, 0.0115);

  // Sky-to-ground Hemisphere bounce light
  const hemiLight = new THREE.HemisphereLight(0xcce8ff, 0x2c6b8a, 0.85);
  scene.add(hemiLight);

  // Primary Golden-Hour Key Sun (casts crisp yet soft-penumbra miniature shadows)
  const sunLight = new THREE.DirectionalLight(0xffe4b8, 2.35);
  sunLight.position.set(15, 19, 13);
  sunLight.castShadow = true;
  const shadowRes = isSoftwareGpu ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 65;
  sunLight.shadow.camera.left = -20;
  sunLight.shadow.camera.right = 20;
  sunLight.shadow.camera.top = 18;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.028;
  sunLight.shadow.radius = 3.5;
  scene.add(sunLight);

  // Cool Nordic back-left rim light to separate translucent bricks & silhouettes
  const rimLight = new THREE.DirectionalLight(0x8fd4ff, 0.9);
  rimLight.position.set(-15, 11, -13);
  scene.add(rimLight);

  // Subtle warm foreground bounce fill
  const fillLight = new THREE.DirectionalLight(0xffcb96, 0.42);
  fillLight.position.set(-10, 5, 14);
  scene.add(fillLight);

  return { skyDome, skyUniforms, sunLight, hemiLight, rimLight, fillLight };
}

export function applyThemeAtmosphere(rig, scene, preset, dustMotes) {
  if (!rig || !preset) return;
  rig.skyUniforms.topColor.value.setHex(preset.skyTop);
  rig.skyUniforms.midColor.value.setHex(preset.skyMid);
  rig.skyUniforms.horizonColor.value.setHex(preset.skyHorizon);

  if (scene.fog) {
    scene.fog.color.setHex(preset.fogColor);
    scene.fog.density = preset.fogDensity;
  }

  rig.sunLight.color.setHex(preset.sunColor);
  rig.sunLight.intensity = preset.sunIntensity;
  rig.sunLight.position.set(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]);

  rig.hemiLight.color.setHex(preset.hemiSky);
  rig.hemiLight.groundColor.setHex(preset.hemiGround);
  rig.rimLight.color.setHex(preset.rimColor);

  if (dustMotes && preset.moteColor) {
    dustMotes.setColor(preset.moteColor);
  }
}

/**
 * Custom Tilt-Shift Miniature Bokeh + Warm LEGO Voyagers Color Grade + Optical Vignette Shader.
 * Runs at full 60fps without depth-halo artifacts while creating genuine macro miniature photography depth!
 */
const VoyagersLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uFocusY: { value: 0.44 },
    uFocusBand: { value: 0.21 },
    uBlurAmount: { value: 2.75 },
    uVignette: { value: 0.28 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uFocusY;
    uniform float uFocusBand;
    uniform float uBlurAmount;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      // Miniature tilt-shift blur strength (zero inside central focal plane, smooth circular bokeh near top & bottom)
      float distFromFocus = abs(vUv.y - uFocusY);
      float coc = smoothstep(uFocusBand, 0.56, distFromFocus) * uBlurAmount;

      vec4 col;
      if (coc < 0.08) {
        col = texture2D(tDiffuse, vUv);
      } else {
        vec2 texel = coc / uResolution;
        vec4 sum = texture2D(tDiffuse, vUv) * 1.4;
        float weight = 1.4;
        // 8-tap golden-angle disc bokeh kernel (fast & creamy!)
        const float GOLDEN = 2.3999632;
        for (int i = 1; i <= 8; i++) {
          float fi = float(i);
          float r = sqrt(fi / 8.0);
          float a = fi * GOLDEN;
          vec2 offset = vec2(cos(a), sin(a)) * r * texel * 1.75;
          sum += texture2D(tDiffuse, vUv + offset);
          weight += 1.0;
        }
        col = sum / weight;
      }

      // Subtle LEGO Voyagers golden-hour warmth & contrast lift
      vec3 rgb = col.rgb;
      rgb = pow(max(rgb, vec3(0.0)), vec3(0.985));
      rgb.r *= 1.032;
      rgb.g *= 1.012;
      rgb.b *= 0.978;

      // Soft photographic lens vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette * 2.0;
      rgb *= clamp(vig, 0.72, 1.0);

      gl_FragColor = vec4(rgb, col.a);
    }
  `,
};

export function createVoyagersComposer(renderer, scene, camera, isSoftwareGpu = false) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Soft creamy specular & lava glow (half-res bloom buffer for smooth speed)
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.floor(w / 2), Math.floor(h / 2)), 0.22, 0.55, 0.88);
  composer.addPass(bloomPass);

  // Miniature tilt-shift bokeh + golden-hour film grade
  const lensPass = new ShaderPass(VoyagersLensShader);
  lensPass.uniforms.uResolution.value.set(w, h);
  composer.addPass(lensPass);

  // ACES Filmic tone mapping + sRGB output
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    bloomPass,
    lensPass,
    resize(nw, nh) {
      composer.setSize(nw, nh);
      bloomPass.resolution.set(Math.floor(nw / 2), Math.floor(nh / 2));
      lensPass.uniforms.uResolution.value.set(nw, nh);
    },
  };
}
