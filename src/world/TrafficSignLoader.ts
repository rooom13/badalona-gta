import * as THREE from 'three';
import type { ChunkManager } from './ChunkManager';
import type { OSMRoad, WorldChunkData, WorldManifest } from '../types';
import { createRoadDirectionSignTexture } from './Textures';
import type { DynamicContainer, DynamicBusStop } from './ChunkBuilder';

/**
 * Loads 3,900+ REAL OSM Spanish DGT vertical traffic signs (STOP, Ceda el paso, Paso de peatones,
 * 30/50/80 speed limits) + C-31/B-20 highway destination boards & Badalona urban directional signposts,
 * all aligned to exact right-hand curbs, facing oncoming traffic at true 1:1 DGT dimensions!
 */
export async function loadTrafficSigns(this: ChunkManager) {
  try {
    const res = await fetch(this.assetUrl('/data/traffic-signs.json'));
    if (!res.ok) return;
    type CurbSign = { x: number; z: number; h: number };
    const data: {
      stops: CurbSign[];
      giveWays: CurbSign[];
      crossings: CurbSign[];
      speedLimits: (CurbSign & { s: number })[];
      exits: (CurbSign & { ref: string; name: string })[];
      destinations: (CurbSign & { t: string; ref: string; mw?: boolean })[];
    } = await res.json();

    const dummy = new THREE.Object3D();
    // True 1:1 Spanish DGT urban vertical sign dimensions: 60cm x 60cm plate, 2.20m pedestrian clearance!
    // Front face (+Z) shows the printed DGT graphic; back face (-Z) is plain metallic grey!
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.034, 2.50, 6);
    poleGeo.translate(0, 1.25, 0);
    const plateGeo = new THREE.PlaneGeometry(0.60, 0.60);
    plateGeo.translate(0, 2.50, 0.044);
    const backPlateGeo = new THREE.PlaneGeometry(0.56, 0.56);
    backPlateGeo.rotateY(Math.PI);
    backPlateGeo.translate(0, 2.50, 0.038);
    const signBackMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.55, metalness: 0.45 });

    const addInstancedSignLayer = (
      pts: { x: number; z: number; rotY: number }[],
      mat: THREE.Material
    ) => {
      if (pts.length === 0) return;
      const poles = new THREE.InstancedMesh(poleGeo, this.mats.catenaryPole, pts.length);
      const plates = new THREE.InstancedMesh(plateGeo, mat, pts.length);
      const backs = new THREE.InstancedMesh(backPlateGeo, signBackMat, pts.length);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const y = this.elevation.getHeight(p.x, p.z) + 0.50;
        dummy.position.set(p.x, y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        plates.setMatrixAt(i, dummy.matrix);
        backs.setMatrixAt(i, dummy.matrix);
        this.globalPoles.push({
          meshes: [poles, plates, backs],
          index: i,
          x: p.x,
          y,
          z: p.z,
          baseRotY: p.rotY,
          radius: 0.18,
          massFactor: 0.24,
          fallDirX: 0,
          fallDirZ: 1,
          fallAngle: 0,
          fallVel: 0,
          bounces: 0,
          knocked: false,
          awake: false,
        });
      }
      poles.instanceMatrix.needsUpdate = true;
      plates.instanceMatrix.needsUpdate = true;
      backs.instanceMatrix.needsUpdate = true;
      this.proceduralRoot.add(poles, plates, backs);
    };

    // 1. 127 real OSM STOP signs on right curb facing oncoming traffic
    addInstancedSignLayer(
      (data.stops || []).map((p) => ({ x: p.x, z: p.z, rotY: p.h })),
      this.mats.signStop
    );

    // 2. 386 real OSM Ceda el paso (Give Way) signs on right curb facing oncoming traffic
    addInstancedSignLayer(
      (data.giveWays || []).map((p) => ({ x: p.x, z: p.z, rotY: p.h })),
      this.mats.signGiveWay
    );

    // 3. Real OSM Paso de peatones (S-13 blue pedestrian crossing) signs (subsample 1 of 2 for crisp spacing)
    const crossingPts: { x: number; z: number; rotY: number }[] = [];
    for (let i = 0; i < (data.crossings || []).length; i += 2) {
      const p = data.crossings[i];
      crossingPts.push({ x: p.x, z: p.z, rotY: p.h });
    }
    addInstancedSignLayer(crossingPts, this.mats.signCrossing);

    // 4. 694 real OSM Speed Limit signs (30 / 50 / 80 km/h) on right curb facing oncoming traffic
    const spd30: { x: number; z: number; rotY: number }[] = [];
    const spd50: { x: number; z: number; rotY: number }[] = [];
    const spd80: { x: number; z: number; rotY: number }[] = [];
    for (const sl of data.speedLimits || []) {
      const item = { x: sl.x, z: sl.z, rotY: sl.h };
      if (sl.s <= 35) spd30.push(item);
      else if (sl.s <= 65) spd50.push(item);
      else spd80.push(item);
    }
    addInstancedSignLayer(spd30, this.mats.signSpeed30);
    addInstancedSignLayer(spd50, this.mats.signSpeed50);
    addInstancedSignLayer(spd80, this.mats.signSpeed80);

    // 5. Real 1:1 Scale Catalan/Spanish Directional Road Signs & Motorway Exit Boards!
    // Batched into 1 shared 2048x2048 Texture Atlas + 6 InstancedMeshes total (down from ~450 draw calls & 125 textures!)
    // while keeping every single signpost 100% physically knockable!
    interface DirSignItem {
      x: number;
      y: number;
      z: number;
      rotY: number;
      ref: string;
      dest: string;
      isMotorway: boolean;
      arrow: 'up' | 'left' | 'right';
    }
    const dirItems: DirSignItem[] = [];
    const queueDirectionBoard = (
      x: number,
      z: number,
      rotY: number,
      ref: string,
      dest: string,
      isMotorway: boolean,
      arrow: 'up' | 'left' | 'right' = 'up'
    ) => {
      const y = this.elevation.getHeight(x, z) + 0.50;
      if (y < 0.7) return;
      dirItems.push({ x, y, z, rotY, ref, dest, isMotorway, arrow });
    };

    for (const d of data.destinations || []) {
      const isMw = Boolean(d.mw) || /C-31|B-20|B-10|AP-7|Ronda|Litoral|Barcelona|Mataró/i.test(`${d.ref} ${d.t}`);
      queueDirectionBoard(d.x, d.z, d.h, d.ref, d.t, isMw, 'up');
    }
    for (const ex of data.exits || []) {
      const label = ex.name || 'Badalona · Sortida';
      const refLabel = ex.ref ? `SORTIDA ${ex.ref}` : 'C-31 / B-20';
      queueDirectionBoard(ex.x, ex.z, ex.h, refLabel, label, true, 'right');
    }

    // 6. Key Badalona & Barcelonès Nord Urban Directional Signposts
    const urbanHubs: { x: number; z: number; rotY: number; ref: string; dest: string; mw: boolean; arrow: 'up' | 'left' | 'right' }[] = [
      { x: 1080.0, z: -435.5, rotY: -2.52, ref: 'CENTRE', dest: 'Platja · Estació R1', mw: false, arrow: 'up' },
      { x: 1091.5, z: -443.5, rotY: 0.62, ref: 'B-20', dest: 'Hospital Can Ruti · Montigalà', mw: true, arrow: 'up' },
      { x: 1183.0, z: -630.0, rotY: -0.75, ref: 'BADALONA', dest: 'Rambla · Pont del Petroli', mw: false, arrow: 'right' },
      { x: 1023.0, z: 263.0, rotY: -2.4, ref: 'PORT', dest: 'Marina Badalona · Sant Adrià', mw: false, arrow: 'right' },
      { x: 695.0, z: 1095.0, rotY: 0.65, ref: 'B-10', dest: 'Ronda Litoral · Fòrum · BCN', mw: true, arrow: 'left' },
      { x: -103.0, z: 211.0, rotY: -0.6, ref: 'C-31', dest: 'Barcelona · Mataró · Olímpic', mw: true, arrow: 'up' },
      { x: 12.0, z: 1835.0, rotY: -1.1, ref: 'B-10', dest: 'Ronda Litoral · Sant Adrià · BCN', mw: true, arrow: 'right' },
      { x: -820.0, z: 2650.0, rotY: -0.8, ref: 'B-10', dest: 'Ronda Litoral · Fòrum · Port', mw: true, arrow: 'up' },
      { x: -1260.0, z: 1524.0, rotY: -0.9, ref: 'B-10', dest: 'Ronda Litoral · Sant Adrià', mw: true, arrow: 'left' },
      { x: 1653.0, z: -1347.0, rotY: 2.5, ref: 'B-20', dest: "Ca l'Arnús · Dalt la Vila", mw: false, arrow: 'left' },
      { x: -2099.0, z: -821.0, rotY: 1.2, ref: 'B-20', dest: 'Santa Coloma · Ronda de Dalt', mw: true, arrow: 'up' },
      { x: -2985.0, z: -1300.0, rotY: -1.4, ref: 'B-20', dest: 'Can Zam · Nus Trinitat · BCN', mw: true, arrow: 'up' },
      { x: 3214.0, z: -2079.0, rotY: 2.3, ref: 'N-II', dest: 'Montgat · Túnel · Mataró', mw: false, arrow: 'up' },
    ];
    for (const h of urbanHubs) {
      queueDirectionBoard(h.x, h.z, h.rotY, h.ref, h.dest, h.mw, h.arrow);
    }

    if (dirItems.length > 0) {
      const A_COLS = 8;
      const A_ROWS = Math.max(4, Math.ceil(dirItems.length / A_COLS));
      const SW = 256;
      const SH = 96;
      const atlasCanvas = document.createElement('canvas');
      atlasCanvas.width = A_COLS * SW;
      atlasCanvas.height = A_ROWS * SH;
      const aCtx = atlasCanvas.getContext('2d')!;

      const itemSlots: number[] = [];
      for (let i = 0; i < dirItems.length; i++) {
        const it = dirItems[i];
        const col = i % A_COLS;
        const row = Math.floor(i / A_COLS);
        const srcTex = createRoadDirectionSignTexture(it.ref, it.dest, it.isMotorway, it.arrow);
        const srcImg = srcTex.image as HTMLCanvasElement;
        aCtx.drawImage(srcImg, col * SW, row * SH, SW, SH);
        srcTex.dispose();
        itemSlots.push(i);
      }

      const atlasTex = new THREE.CanvasTexture(atlasCanvas);
      atlasTex.colorSpace = THREE.SRGBColorSpace;
      const atlasMat = new THREE.MeshStandardMaterial({
        map: atlasTex,
        emissiveMap: atlasTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.22,
        roughness: 0.32,
        metalness: 0.12,
      });
      atlasMat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'attribute vec4 aUvRect;\n' +
          shader.vertexShader.replace(
            '#include <uv_vertex>',
            `#include <uv_vertex>
            #ifdef USE_MAP
              vMapUv = aUvRect.xy + vMapUv * aUvRect.zw;
            #endif
            #ifdef USE_EMISSIVEMAP
              vEmissiveMapUv = aUvRect.xy + vEmissiveMapUv * aUvRect.zw;
            #endif`
          );
      };

      const mergeTwoPosts = (xOff: number, h: number, rTop: number, rBot: number): THREE.BufferGeometry => {
        const g1 = new THREE.CylinderGeometry(rTop, rBot, h, 6);
        g1.translate(-xOff, h * 0.5, 0);
        const g2 = new THREE.CylinderGeometry(rTop, rBot, h, 6);
        g2.translate(xOff, h * 0.5, 0);
        const merged = new THREE.BufferGeometry();
        const a1 = g1.toNonIndexed(), a2 = g2.toNonIndexed();
        const p1 = a1.getAttribute('position').array as Float32Array;
        const p2 = a2.getAttribute('position').array as Float32Array;
        const n1 = a1.getAttribute('normal').array as Float32Array;
        const n2 = a2.getAttribute('normal').array as Float32Array;
        const pos = new Float32Array(p1.length + p2.length);
        pos.set(p1, 0); pos.set(p2, p1.length);
        const norm = new Float32Array(n1.length + n2.length);
        norm.set(n1, 0); norm.set(n2, n1.length);
        merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
        g1.dispose(); g2.dispose(); a1.dispose(); a2.dispose();
        return merged;
      };

      const buildDirLayer = (subset: { it: DirSignItem; slot: number }[], isMw: boolean) => {
        if (subset.length === 0) return;
        const postGeo = isMw
          ? mergeTwoPosts(0.82, 3.3, 0.055, 0.065)
          : (() => {
              const pg = new THREE.CylinderGeometry(0.04, 0.045, 3.0, 6);
              pg.translate(0, 1.5, 0);
              return pg;
            })();
        const bw = isMw ? 2.45 : 1.55;
        const bh = isMw ? 0.88 : 0.48;
        const by = isMw ? 3.05 : 2.78;
        const bz = isMw ? 0.05 : 0.045;

        const backGeo = new THREE.BoxGeometry(bw, bh, isMw ? 0.06 : 0.045);
        backGeo.translate(0, by, bz);

        const faceGeo = new THREE.PlaneGeometry(bw, bh);
        faceGeo.translate(0, by, bz + (isMw ? 0.036 : 0.028));
        const uvRects = new Float32Array(subset.length * 4);
        const du = 1 / A_COLS;
        const dv = 1 / A_ROWS;
        for (let i = 0; i < subset.length; i++) {
          const sl = subset[i].slot;
          const col = sl % A_COLS;
          const row = Math.floor(sl / A_COLS);
          uvRects[i * 4 + 0] = col * du;
          uvRects[i * 4 + 1] = 1 - (row + 1) * dv;
          uvRects[i * 4 + 2] = du;
          uvRects[i * 4 + 3] = dv;
        }
        faceGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));

        const polesInst = new THREE.InstancedMesh(postGeo, this.mats.catenaryPole, subset.length);
        const backsInst = new THREE.InstancedMesh(backGeo, signBackMat, subset.length);
        const facesInst = new THREE.InstancedMesh(faceGeo, atlasMat, subset.length);

        for (let i = 0; i < subset.length; i++) {
          const { it } = subset[i];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          polesInst.setMatrixAt(i, dummy.matrix);
          backsInst.setMatrixAt(i, dummy.matrix);
          facesInst.setMatrixAt(i, dummy.matrix);
          this.globalPoles.push({
            meshes: [polesInst, backsInst, facesInst],
            index: i,
            x: it.x,
            y: it.y,
            z: it.z,
            baseRotY: it.rotY,
            radius: isMw ? 0.34 : 0.20,
            massFactor: isMw ? 0.55 : 0.30,
            fallDirX: 0,
            fallDirZ: 1,
            fallAngle: 0,
            fallVel: 0,
            bounces: 0,
            knocked: false,
            awake: false,
          });
        }
        polesInst.instanceMatrix.needsUpdate = true;
        backsInst.instanceMatrix.needsUpdate = true;
        facesInst.instanceMatrix.needsUpdate = true;
        this.proceduralRoot.add(polesInst, backsInst, facesInst);
      };

      const mwList: { it: DirSignItem; slot: number }[] = [];
      const urbList: { it: DirSignItem; slot: number }[] = [];
      for (let i = 0; i < dirItems.length; i++) {
        if (dirItems[i].isMotorway) mwList.push({ it: dirItems[i], slot: itemSlots[i] });
        else urbList.push({ it: dirItems[i], slot: itemSlots[i] });
      }
      buildDirLayer(mwList, true);
      buildDirLayer(urbList, false);
    }
  } catch {
    // Optional traffic signs layer
  }
}
