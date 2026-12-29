import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Generates a custom Golden-Hour Studio Photography HDRI Environment Map
 * using PMREMGenerator for multi-bounce GI irradiance & crisp glossy ABS reflections.
 */
export function createVoyagersEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x2d3a4b);

  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(30, 20, 30),
    new THREE.MeshBasicMaterial({ color: 0x3a485a, side: THREE.BackSide })
  );
  envScene.add(shell);

  // Warm golden-hour sun window
  const sunWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe4b8).multiplyScalar(4.0), side: THREE.DoubleSide })
  );
  sunWindow.position.set(10, 6.5, 9);
  sunWindow.lookAt(0, 0, 0);
  envScene.add(sunWindow);

  // Creamy overhead softbox strip (creates iconic specular crescent on every LEGO stud!)
  const overheadStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfffaf0).multiplyScalar(2.4), side: THREE.DoubleSide })
  );
  overheadStrip.position.set(0, 9.5, 0);
  overheadStrip.rotation.x = Math.PI / 2;
  envScene.add(overheadStrip);

  // Cool Nordic sky window for rich blue edge contrast
  const skyWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8bc9ff).multiplyScalar(2.6), side: THREE.DoubleSide })
  );
  skyWindow.position.set(-12, 5.5, -8);
  skyWindow.lookAt(0, 0, 0);
  envScene.add(skyWindow);

  // Warm lower bounce card
  const warmFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9e6c3f).multiplyScalar(1.0), side: THREE.DoubleSide })
  );
  warmFloor.position.set(0, -6, 0);
  warmFloor.rotation.x = -Math.PI / 2;
  envScene.add(warmFloor);

  const envRT = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Sets up:
 * - Layer 5: Procedural Volumetric FBM Cloud Sky Dome with sunlit silver-lining scattering
 * - Layer 6: High-resolution PCFSoft Shadow Map key sun
 * - Layer 7: Multi-bounce Global Illumination rig (sky hemisphere + upward colored bounce GI + cool rim + warm fill)
 */
export function createVoyagersLightingRig(scene, isSoftwareGpu = false) {
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x3b8ce2) },
    midColor: { value: new THREE.Color(0xaad8fb) },
    horizonColor: { value: new THREE.Color(0xffdfba) },
    sunDir: { value: new THREE.Vector3(0.55, 0.55, 0.45).normalize() },
    cloudLitColor: { value: new THREE.Color(0xfff6e5) },
    cloudShadowColor: { value: new THREE.Color(0x86a7cc) },
    uTime: { value: 0 },
    uCloudsEnabled: { value: 1.0 },
  };

  // Layer 5: Volumetric FBM Clouds + Atmospheric Sun Scattering Sky Dome
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(105, 28, 18),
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
        uniform vec3 sunDir;
        uniform vec3 cloudLitColor;
        uniform vec3 cloudShadowColor;
        uniform float uTime;
        uniform float uCloudsEnabled;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = rot * p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          // Atmospheric sky gradient + soft solar halo
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
          col = mix(col, topColor, smoothstep(0.22, 0.82, h));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += cloudLitColor * pow(sunDot, 16.0) * 0.42;

          // Volumetric cloud slab projected onto curved upper atmosphere
          if (uCloudsEnabled > 0.5 && dir.y > 0.015) {
            vec2 cloudUv = dir.xz / (dir.y + 0.19) * 0.92;
            vec2 wind = vec2(uTime * 0.016, uTime * 0.006);
            float base = fbm(cloudUv + wind);
            float detail = fbm(cloudUv * 2.35 - wind * 1.4);
            float density = smoothstep(0.45, 0.78, base * 0.78 + detail * 0.28);

            // Directional self-shadowing along sun vector for puffy 3D volumetric depth!
            vec2 sunStep = normalize(sunDir.xz + vec2(0.001)) * 0.16;
            float occ = fbm(cloudUv + wind + sunStep);
            float lit = clamp(0.65 + (base - occ) * 2.4 + pow(sunDot, 4.0) * 0.55, 0.0, 1.25);

            vec3 cloudCol = mix(cloudShadowColor, cloudLitColor, clamp(lit, 0.0, 1.0));
            // Silver-lining forward scatter near sun
            cloudCol += cloudLitColor * pow(sunDot, 8.0) * 0.35 * (1.0 - density * 0.5);

            float horizonFade = smoothstep(0.02, 0.24, dir.y);
            col = mix(col, cloudCol, density * horizonFade * 0.9);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  // Atmospheric depth fog
  scene.fog = new THREE.FogExp2(0xe6d6c3, 0.0115);

  // Layer 7a: Sky-to-ground Hemisphere GI
  const hemiLight = new THREE.HemisphereLight(0xcce8ff, 0x2c6b8a, 0.88);
  scene.add(hemiLight);

  // Layer 6: Primary Golden-Hour Key Sun with high-res Shadow Map
  const sunLight = new THREE.DirectionalLight(0xffe4b8, 2.4);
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
  sunLight.shadow.radius = 3.6;
  scene.add(sunLight);

  // Layer 7b: Cool sky rim GI light
  const rimLight = new THREE.DirectionalLight(0x8fd4ff, 0.95);
  rimLight.position.set(-15, 11, -13);
  scene.add(rimLight);

  // Layer 7c: Upward colored GI Bounce Light (bounces meadow green / lava orange / lagoon cyan upward onto brick undersides!)
  const giBounceLight = new THREE.DirectionalLight(0x63d696, 0.62);
  giBounceLight.position.set(0, -10, 4);
  scene.add(giBounceLight);

  // Layer 7d: Soft warm foreground fill
  const fillLight = new THREE.DirectionalLight(0xffcb96, 0.44);
  fillLight.position.set(-10, 5, 14);
  scene.add(fillLight);

  return {
    skyDome,
    skyUniforms,
    sunLight,
    hemiLight,
    rimLight,
    giBounceLight,
    fillLight,
    currentPreset: null,
  };
}

export function applyThemeAtmosphere(rig, scene, preset, dustMotes, giEnabled = true) {
  if (!rig || !preset) return;
  rig.currentPreset = preset;

  rig.skyUniforms.topColor.value.setHex(preset.skyTop);
  rig.skyUniforms.midColor.value.setHex(preset.skyMid);
  rig.skyUniforms.horizonColor.value.setHex(preset.skyHorizon);
  rig.skyUniforms.sunDir.value.set(preset.sunPos[0], preset.sunPos[1], preset.sunPos[2]).normalize();
  rig.skyUniforms.cloudLitColor.value.setHex(preset.cloudLit ?? preset.sunColor);
  rig.skyUniforms.cloudShadowColor.value.setHex(preset.cloudShadow ?? preset.skyMid);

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
  rig.giBounceLight.color.setHex(preset.giBounce ?? preset.hemiGround);

  applyGiToggle(rig, giEnabled);

  if (dustMotes && preset.moteColor) {
    dustMotes.setColor(preset.moteColor, preset.moteMode || 'drift');
  }
}

export function applyGiToggle(rig, enabled) {
  if (!rig) return;
  const p = rig.currentPreset;
  if (enabled) {
    rig.hemiLight.intensity = 0.88;
    rig.rimLight.intensity = 0.95;
    rig.giBounceLight.intensity = p?.giIntensity ?? 0.65;
    rig.fillLight.intensity = 0.44;
  } else {
    rig.hemiLight.intensity = 0.28;
    rig.rimLight.intensity = 0.0;
    rig.giBounceLight.intensity = 0.0;
    rig.fillLight.intensity = 0.0;
  }
}

/**
 * Custom Post-Processing Lens Pass combining:
 * - Layer 8: Screen-Space Reflections (SSR) — vertically marched glossy reflections with subtle ripple distortion
 * - Layer 7: Subtle contact crevice contrast boost (micro-AO look)
 * - Miniature Tilt-Shift Bokeh Depth of Field + Warm Filmic Grade + Optical Vignette
 */
const VoyagersLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uFocusY: { value: 0.44 },
    uFocusBand: { value: 0.21 },
    uBlurAmount: { value: 2.65 },
    uVignette: { value: 0.27 },
    uSsrStrength: { value: 0.32 },
    uGiContrast: { value: 1.0 },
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
    uniform float uTime;
    uniform float uFocusY;
    uniform float uFocusBand;
    uniform float uBlurAmount;
    uniform float uVignette;
    uniform float uSsrStrength;
    uniform float uGiContrast;
    varying vec2 vUv;

    void main() {
      // 1. Tilt-Shift Miniature Photography Bokeh
      float distFromFocus = abs(vUv.y - uFocusY);
      float coc = smoothstep(uFocusBand, 0.56, distFromFocus) * uBlurAmount;

      vec4 col;
      if (coc < 0.08) {
        col = texture2D(tDiffuse, vUv);
      } else {
        vec2 texel = coc / uResolution;
        vec4 sum = texture2D(tDiffuse, vUv) * 1.4;
        float weight = 1.4;
        const float GOLDEN = 2.3999632;
        for (int i = 1; i <= 8; i++) {
          float fi = float(i);
          float r = sqrt(fi / 8.0);
          float a = fi * GOLDEN;
          vec2 offset = vec2(cos(a), sin(a)) * r * texel * 1.7;
          sum += texture2D(tDiffuse, vUv + offset);
          weight += 1.0;
        }
        col = sum / weight;
      }

      vec3 rgb = col.rgb;

      // 2. Layer 8: Screen-Space Reflections (SSR) — march upward to catch bright objects/lights reflected on water & glossy surfaces!
      if (uSsrStrength > 0.01) {
        // Fresnel increases near grazing water/floor zones (upper/outer reflective water & lower foreground sheen)
        float waterBlue = clamp((rgb.b - max(rgb.r, rgb.g) * 0.72) * 2.4, 0.0, 1.0);
        float lavaGlow = clamp((rgb.r - rgb.b * 1.5) * 0.85, 0.0, 1.0);
        float glossyMask = clamp(waterBlue * 0.95 + lavaGlow * 0.35 + (1.0 - smoothstep(0.18, 0.55, vUv.y)) * 0.16, 0.0, 1.0);

        if (glossyMask > 0.04) {
          vec3 reflAcc = vec3(0.0);
          float reflW = 0.0;
          float ripple = sin(vUv.y * 85.0 + uTime * 2.8) * 0.0032;
          for (int s = 1; s <= 4; s++) {
            float stepY = float(s) * 0.042;
            vec2 rUv = vec2(clamp(vUv.x + ripple * float(s), 0.002, 0.998), clamp(vUv.y + stepY, 0.002, 0.998));
            vec3 sampleCol = texture2D(tDiffuse, rUv).rgb;
            float luma = dot(sampleCol, vec3(0.299, 0.587, 0.114));
            float w = smoothstep(0.32, 0.92, luma) * (1.15 - float(s) * 0.2);
            reflAcc += sampleCol * w;
            reflW += w;
          }
          if (reflW > 0.001) {
            vec3 reflCol = reflAcc / max(reflW, 0.45);
            rgb = mix(rgb, rgb + reflCol * 0.58, glossyMask * uSsrStrength);
          }
        }
      }

      // 3. Subtle GI warmth, shadow richness & optical lens vignette
      if (uGiContrast > 0.5) {
        rgb = pow(max(rgb, vec3(0.0)), vec3(0.985));
        rgb.r *= 1.03;
        rgb.g *= 1.012;
        rgb.b *= 0.98;
      }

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

  // Layer 10: Cinematic Bloom (calibrated for glowing lights, crystals, lavafalls & specular ABS glints)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.floor(w / 2), Math.floor(h / 2)),
    0.34,
    0.62,
    0.8
  );
  composer.addPass(bloomPass);

  // Layer 8 (SSR) + Tilt-Shift Bokeh + Filmic Grade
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
