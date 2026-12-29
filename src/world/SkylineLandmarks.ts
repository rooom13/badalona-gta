import * as THREE from 'three';
import type { ChunkManager } from './ChunkManager';
import type { OSMRoad, WorldChunkData, WorldManifest } from '../types';
import { createRoadDirectionSignTexture } from './Textures';
import type { DynamicContainer, DynamicBusStop } from './ChunkBuilder';

export function buildMediterraneanSea(this: ChunkManager) {
  const seaUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
    uSkyColor: { value: new THREE.Color('#7ec8e3') },
  };
  const seaGeo = new THREE.PlaneGeometry(16000, 16000, 64, 64);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.ShaderMaterial({
    uniforms: seaUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        float w = sin(wp.x * 0.05 + uTime * 1.35) * 0.12
                + cos(wp.z * 0.045 - uTime * 1.1) * 0.10;
        p.y += w;
        vWave = w;
        vec4 finalWp = modelMatrix * vec4(p, 1.0);
        vWorldPos = finalWp.xyz;
        gl_Position = projectionMatrix * viewMatrix * finalWp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float nx = cos(vWorldPos.x * 0.18 + uTime * 1.6) * 0.08;
        float nz = sin(vWorldPos.z * 0.16 - uTime * 1.4) * 0.08;
        vec3 normal = normalize(vec3(nx, 1.0, nz));
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
        vec3 deepColor = vec3(0.03, 0.24, 0.39);
        vec3 shallowColor = vec3(0.08, 0.48, 0.56);
        vec3 baseColor = mix(deepColor, shallowColor, clamp(0.45 + vWave * 2.2, 0.0, 1.0));
        vec3 col = mix(baseColor, uSkyColor * 0.9, fresnel * 0.65);
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 110.0);
        col += vec3(1.0, 0.96, 0.86) * spec * 1.1;
        gl_FragColor = vec4(col, 0.93);
      }
    `,
  });
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(1600, -0.05, 1200);
  return { seaMesh, seaUniforms };
}

export function buildSkylineLandmarks(this: ChunkManager): THREE.Group {
  const group = new THREE.Group();

  const makeBanner = (title: string, sub: string, bg: string, accent: string) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 144;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 144);
    ctx.fillStyle = accent; ctx.fillRect(0, 0, 22, 144);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 136);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 38px Inter, system-ui, sans-serif'; ctx.fillText(title, 264, 54);
    ctx.font = '600 22px Inter, system-ui, sans-serif'; ctx.fillText(sub, 264, 102);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  };

  // 1. LES TRES XEMENEIES BANNER (1:1 3D model is rendered by BadalonaLandmarksBuilder)
  {
    const x = 130.0;
    const z = 1932.5;
    const y = this.elevation.getHeight(x, z);
    const sp = makeBanner('LES TRES XEMENEIES', 'SANT ADRIÀ DE BESÒS · 200m', '#0f172a', '#ef4444');
    sp.position.set(x, y + 208, z);
    sp.scale.set(28, 8, 1);
    group.add(sp);
  }

  // 2. PONT DEL PETROLI BANNER (1:1 Anís del Mono statue is rendered by BadalonaLandmarksBuilder)
  {
    const x = 1083.5;
    const z = 320.8;
    const y = this.elevation.getHeight(x, z) + 0.4;
    const sp = makeBanner('PONT DEL PETROLI · ANÍS DEL MONO', 'PLATJA DE BADALONA', '#0f172a', '#f59e0b');
    sp.position.set(x, y + 6.5, z);
    sp.scale.set(9.5, 2.7, 1);
    group.add(sp);
  }

  // 3. METRO L2 BADALONA POMPEU FABRA (41.4490, 2.2442 -> x=893, z=-528)
  {
    const x = 893.0;
    const z = -528.0;
    const y = this.elevation.getHeight(x, z) + 0.42;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7 })
    );
    pole.position.y = 3.1;
    const diamond = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.7, 0.25),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: new THREE.Color('#dc2626'), emissiveIntensity: 0.55 })
    );
    diamond.position.y = 6.4;
    diamond.rotation.z = Math.PI * 0.25;
    const sp = makeBanner('METRO L2 · POMPEU FABRA', 'BADALONA CENTRE', '#6b21a8', '#dc2626');
    sp.position.set(0, 8.8, 0);
    sp.scale.set(8.5, 2.4, 1);
    g.add(pole, diamond, sp);
    group.add(g);
  }

  // 4. FÀBRICA D'ANÍS DEL MONO (Historic Red-Brick Chimney beside Pont del Petroli: x=1035, z=348)
  {
    const x = 1035, z = 348;
    const y = this.elevation.getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const brickMat = new THREE.MeshStandardMaterial({ color: '#9a4632', roughness: 0.88 });
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 34, 10), brickMat);
    chimney.position.y = 17;
    chimney.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.0, 1.4, 10), brickMat);
    crown.position.y = 34;
    const sp = makeBanner("FÀBRICA ANÍS DEL MONO", 'PATRIMONI INDUSTRIAL 1870', '#7f1d1d', '#f59e0b');
    sp.position.set(0, 38, 0);
    sp.scale.set(11, 3.1, 1);
    g.add(chimney, crown, sp);
    group.add(g);
  }

  return group;
}
