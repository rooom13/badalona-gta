import * as THREE from 'three';

/**
 * Physically-inspired Rayleigh + Mie Atmospheric Sky Dome Shader:
 * - Accurate zenith-to-horizon gradient (cobalt/indigo zenith -> rose/amber/crimson horizon at dawn & dusk)
 * - Directional Mie forward scattering (fiery glow around the sun, cooler twilight behind)
 * - Limb-darkened solar disc that turns deep red-orange at sunrise/sunset due to atmospheric extinction
 * - Subtle night starfield when the sun is well below the horizon
 */
export class SkyDome {
  public readonly mesh: THREE.Mesh;
  private readonly uniforms: {
    uSunDir: { value: THREE.Vector3 };
    uSunElev: { value: number };
    uDayAmount: { value: number };
    uGoldenBand: { value: number };
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
  };

  constructor() {
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0.7, 0.25, 0.6).normalize() },
      uSunElev: { value: 0.25 },
      uDayAmount: { value: 1.0 },
      uGoldenBand: { value: 0.0 },
      uZenithColor: { value: new THREE.Color('#2563eb') },
      uHorizonColor: { value: new THREE.Color('#bae6fd') },
    };

    const geo = new THREE.SphereGeometry(2400, 36, 22);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uSunElev;
        uniform float uDayAmount;
        uniform float uGoldenBand;
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        varying vec3 vDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          float cosTheta = dot(dir, normalize(uSunDir));
          float sunFwd = max(0.0, cosTheta);

          // 1. Rayleigh-like vertical gradient (zenith -> horizon)
          float horizonFactor = pow(1.0 - h, 2.35);
          vec3 sky = mix(uZenithColor, uHorizonColor, horizonFactor);

          // 2. Twilight / Golden-Hour atmospheric belt:
          //    Warm crimson-orange concentrated toward the sun, dusty rose-violet mid-band, cooler slate behind
          float lowBelt = exp(-h * 7.2);
          float midBelt = exp(-h * 2.8) * (1.0 - exp(-h * 8.0));
          float sunAzimuthFocus = pow(0.5 + 0.5 * cosTheta, 2.4);

          vec3 crimsonGlow = vec3(0.96, 0.24, 0.08);
          vec3 amberGlow = vec3(1.0, 0.54, 0.16);
          vec3 roseTwilight = vec3(0.72, 0.34, 0.48);

          sky = mix(sky, roseTwilight, uGoldenBand * midBelt * 0.55);
          sky += crimsonGlow * (uGoldenBand * lowBelt * (0.28 + 0.72 * sunAzimuthFocus) * 0.78);
          sky += amberGlow * (uGoldenBand * exp(-h * 4.5) * pow(sunFwd, 4.0) * 0.65);

          // 3. Mie forward-scattering solar aureole & corona
          float mieWide = pow(sunFwd, 7.0) * (0.14 + 0.42 * uGoldenBand);
          float mieTight = pow(sunFwd, 48.0) * (0.35 + 0.55 * uGoldenBand);
          vec3 sunTint = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.28, 0.08), clamp(1.0 - smoothstep(-0.02, 0.26, uSunElev), 0.0, 1.0));
          sky += sunTint * (mieWide + mieTight) * smoothstep(-0.06, 0.08, dir.y);

          // 4. Crisp limb-darkened Solar Disc (deep red at sunrise/sunset -> bright warm gold at midday)
          float horizonMask = smoothstep(-0.012, 0.014, dir.y);
          float discRadius = mix(0.99915, 0.99945, clamp(uSunElev * 3.0, 0.0, 1.0));
          float sunDisc = smoothstep(discRadius - 0.00022, discRadius + 0.00012, cosTheta) * horizonMask;
          // Subtle limb darkening inside the solar disc
          float limb = pow(clamp((cosTheta - (discRadius - 0.0002)) / 0.0008, 0.0, 1.0), 0.35);
          vec3 discCore = mix(vec3(1.0, 0.20, 0.05), vec3(1.0, 0.98, 0.90), smoothstep(0.02, 0.28, uSunElev));
          vec3 discEdge = mix(vec3(0.85, 0.08, 0.02), vec3(1.0, 0.78, 0.42), smoothstep(0.02, 0.28, uSunElev));
          vec3 solarColor = mix(discEdge, discCore, limb) * mix(2.2, 3.2, uDayAmount);
          sky = mix(sky, solarColor, sunDisc * smoothstep(-0.05, 0.02, uSunElev));

          // 5. Crisp night starfield (visible above horizon when sun is below -4 deg)
          float nightVis = (1.0 - smoothstep(0.0, 0.28, uDayAmount)) * smoothstep(0.06, 0.35, h);
          if (nightVis > 0.01) {
            vec3 starCell = floor(dir * 290.0);
            float rnd = hash31(starCell);
            if (rnd > 0.9945) {
              float twinkle = 0.55 + 0.45 * fract(rnd * 137.0);
              sky += vec3(0.85, 0.92, 1.0) * nightVis * twinkle * 0.85;
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    this.mesh.renderOrder = -10;
  }

  public update(
    sunDir: THREE.Vector3,
    sunElev: number,
    dayAmount: number,
    goldenBand: number,
    zenithColor: THREE.Color,
    horizonColor: THREE.Color
  ) {
    this.uniforms.uSunDir.value.copy(sunDir);
    this.uniforms.uSunElev.value = sunElev;
    this.uniforms.uDayAmount.value = dayAmount;
    this.uniforms.uGoldenBand.value = goldenBand;
    this.uniforms.uZenithColor.value.copy(zenithColor);
    this.uniforms.uHorizonColor.value.copy(horizonColor);
  }
}
