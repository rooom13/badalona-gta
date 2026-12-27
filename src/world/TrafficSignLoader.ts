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
    const dirGroup = new THREE.Group();
    const urbanPoleGeo = new THREE.CylinderGeometry(0.04, 0.045, 3.0, 6);
    urbanPoleGeo.translate(0, 1.5, 0);
    const urbanBoardGeo = new THREE.BoxGeometry(1.55, 0.48, 0.05);

    const hwPoleGeo = new THREE.CylinderGeometry(0.055, 0.065, 3.3, 6);
    hwPoleGeo.translate(0, 1.65, 0);
    const hwBoardGeo = new THREE.BoxGeometry(2.45, 0.88, 0.07);

    const dirEdgeMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.4 });

    const mountDirectionBoard = (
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
      const tex = createRoadDirectionSignTexture(ref, dest, isMotorway, arrow);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.22,
        roughness: 0.32,
        metalness: 0.12,
      });
      // Single-sided printing: +Z (front) faces oncoming traffic in front of the pole; -Z (back) is plain galvanized steel!
      const mats = [dirEdgeMat, dirEdgeMat, dirEdgeMat, dirEdgeMat, faceMat, signBackMat];

      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = rotY;

      if (isMotorway) {
        // Twin galvanized highway posts + 2.45m x 0.88m blue motorway sign
        const pL = new THREE.Mesh(hwPoleGeo, this.mats.catenaryPole);
        pL.position.x = -0.82;
        const pR = new THREE.Mesh(hwPoleGeo, this.mats.catenaryPole);
        pR.position.x = 0.82;
        const board = new THREE.Mesh(hwBoardGeo, mats);
        board.position.set(0, 3.05, 0.05);
        holder.add(pL, pR, board);
      } else {
        // Single urban sidewalk post + realistic 1.55m x 0.48m white directional blade
        const pole = new THREE.Mesh(urbanPoleGeo, this.mats.catenaryPole);
        const board = new THREE.Mesh(urbanBoardGeo, mats);
        board.position.set(0, 2.78, 0.045);
        holder.add(pole, board);
      }
      dirGroup.add(holder);
      this.globalPoles.push({
        group: holder,
        x,
        y,
        z,
        baseRotY: rotY,
        radius: isMotorway ? 0.34 : 0.20,
        massFactor: isMotorway ? 0.55 : 0.30,
        fallDirX: 0,
        fallDirZ: 1,
        fallAngle: 0,
        fallVel: 0,
        bounces: 0,
        knocked: false,
        awake: false,
      });
    };

    // Render ALL real OSM destination & motorway exit boards (no truncation!)
    for (const d of data.destinations || []) {
      const isMw = Boolean(d.mw) || /C-31|B-20|B-10|AP-7|Ronda|Litoral|Barcelona|Mataró/i.test(`${d.ref} ${d.t}`);
      mountDirectionBoard(d.x, d.z, d.h, d.ref, d.t, isMw, 'up');
    }

    for (const ex of data.exits || []) {
      const label = ex.name || 'Badalona · Sortida';
      const refLabel = ex.ref ? `SORTIDA ${ex.ref}` : 'C-31 / B-20';
      mountDirectionBoard(ex.x, ex.z, ex.h, refLabel, label, true, 'right');
    }

    // 6. Key Badalona & Barcelonès Nord Urban Directional Signposts (right-hand sidewalks, facing oncoming traffic!)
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
      mountDirectionBoard(h.x, h.z, h.rotY, h.ref, h.dest, h.mw, h.arrow);
    }

    this.proceduralRoot.add(dirGroup);
  } catch {
    // Optional traffic signs layer
  }
}
