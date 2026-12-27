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

  // 1. LES TRES XEMENEIES (Sant Adrià de Besòs — 41.4280, 2.2348 -> x=108.5, z=1809)
  //    3 iconic 200m concrete chimneys + brutalist turbine hall visible across the whole coast!
  {
    const x = 108.5;
    const z = 1809.0;
    const y = this.elevation.getHeight(x, z);
    const tx = new THREE.Group();
    tx.position.set(x, y, z);
    tx.rotation.y = -0.62;

    const concMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.9 });
    const redBandMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(115, 28, 38), concMat);
    hall.position.set(0, 14, 0);
    hall.castShadow = true;
    tx.add(hall);

    for (const offset of [-38, 0, 38]) {
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 6.8, 185, 14), concMat);
      chimney.position.set(offset, 92.5, 0);
      chimney.castShadow = true;
      tx.add(chimney);

      // Iconic red/white aviation stripes near top of each chimney
      const band = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.5, 14, 14), redBandMat);
      band.position.set(offset, 174, 0);
      tx.add(band);
    }

    const sp = makeBanner('LES TRES XEMENEIES', 'SANT ADRIÀ DE BESÒS · 200m', '#0f172a', '#ef4444');
    sp.position.set(0, 206, 0);
    sp.scale.set(28, 8, 1);
    tx.add(sp);
    group.add(tx);
  }

  // 2. PONT DEL PETROLI & ANÍS DEL MONO (41.44137, 2.24648 -> x=1083.1, z=320.6)
  {
    const x = 1083.1;
    const z = 320.6;
    const y = this.elevation.getHeight(x, z) + 0.4;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const ped = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.4, 1.6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 })
    );
    ped.position.y = 0.7;
    const bronze = new THREE.MeshStandardMaterial({ color: '#6b4c2a', roughness: 0.35, metalness: 0.8 });
    const mono = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), bronze);
    mono.position.y = 1.9;
    const sp = makeBanner('PONT DEL PETROLI · ANÍS DEL MONO', 'PLATJA DE BADALONA', '#0f172a', '#f59e0b');
    sp.position.set(0, 5.5, 0);
    sp.scale.set(9.5, 2.7, 1);
    g.add(ped, mono, sp);
    group.add(g);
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

  // 4. ESTACIÓ RODALIES R1 BADALONA (41.4457, 2.2491 -> x=1302, z=-161)
  {
    const x = 1302.0;
    const z = -161.0;
    const y = this.elevation.getHeight(x, z) + 0.42;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.4, 5.5),
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5 })
    );
    canopy.position.set(0, 4.4, 0);
    const sp = makeBanner('RODALIES R1 · BADALONA', 'ESTACIÓ · LA RAMBLA', '#ea580c', '#facc15');
    sp.position.set(0, 7.2, 0);
    sp.scale.set(9.2, 2.6, 1);
    g.add(canopy, sp);
    group.add(g);
  }

  // 5. CASA DE LA VILA (AJUNTAMENT DE BADALONA — Plaça de la Vila: x=1172, z=-648)
  {
    const x = 1172.0;
    const z = -648.0;
    const y = this.elevation.getHeight(x, z) + 0.45;
    const g = new THREE.Group();
    g.position.set(x, y, z);

    // Iconic tall Mediterranean cypresses (xiprers) flanking Casa de la Vila
    const cypMat = new THREE.MeshStandardMaterial({ color: '#294d2b', roughness: 0.9 });
    for (const cx of [-9.5, 9.5]) {
      const cyp = new THREE.Mesh(new THREE.ConeGeometry(1.15, 9.5, 7), cypMat);
      cyp.position.set(cx, 5.2, 2.5);
      cyp.castShadow = true;
      g.add(cyp);
    }

    // 4 institutional flagpoles (Catalunya, Badalona, España, UE)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7 });
    const flagColors = ['#eab308', '#0284c7', '#dc2626', '#1d4ed8'];
    for (let i = 0; i < 4; i++) {
      const fx = -3.0 + i * 2.0;
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 5.5, 5), poleMat);
      fp.position.set(fx, 8.2, 0);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.65, 0.05),
        new THREE.MeshStandardMaterial({ color: flagColors[i], roughness: 0.8 })
      );
      flag.position.set(fx + 0.55, 10.5, 0);
      g.add(fp, flag);
    }

    const sp = makeBanner('AJUNTAMENT DE BADALONA', 'PLAÇA DE LA VILA · CASA DE LA VILA', '#d6c7ae', '#a8543d');
    sp.position.set(0, 13.5, 0);
    sp.scale.set(9.5, 2.6, 1);
    g.add(sp);
    group.add(g);
  }

  // 6. PALAU MUNICIPAL D'ESPORTS DE BADALONA (OLÍMPIC — x=-113.5, z=204.8)
  {
    const x = -113.5, z = 204.8;
    const y = this.elevation.getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.45, metalness: 0.15 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(82, 16, 62), whiteMat);
    base.position.y = 8;
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(31, 31, 84, 16, 1, false, 0, Math.PI), whiteMat);
    vault.rotation.z = Math.PI * 0.5;
    vault.position.y = 16;
    const sp = makeBanner("PALAU OLÍMPIC DE BADALONA", 'JOVENTUT · BARCELONA 92', '#14532d', '#22c55e');
    sp.position.set(0, 36, 0);
    sp.scale.set(16, 4.5, 1);
    g.add(base, vault, sp);
    group.add(g);
  }

  // 7. FÀBRICA D'ANÍS DEL MONO (Historic Red-Brick Chimney beside Pont del Petroli: x=1035, z=348)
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

  // 8. ESGLÉSIA DE SANTA MARIA DE BADALONA (Dalt la Vila Campanar: x=1315, z=-755)
  {
    const x = 1315, z = -755;
    const y = this.elevation.getHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8ccb4', roughness: 0.88 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 32, 6.8), stoneMat);
    tower.position.y = 16;
    tower.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.5, 7.5, 4), this.mats.pitchedRoof);
    spire.position.y = 35.5;
    spire.rotation.y = Math.PI * 0.25;
    const sp = makeBanner('SANTA MARIA DE BADALONA', 'DALT LA VILA · CAMPANAR', '#78350f', '#fbbf24');
    sp.position.set(0, 42, 0);
    sp.scale.set(11, 3.1, 1);
    g.add(tower, spire, sp);
    group.add(g);
  }

  return group;
}
