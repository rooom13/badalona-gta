import * as THREE from 'three';
import type { BadalonaElevationData } from '../types';

export type FacadeStyle =
  | 'obra_vista'
  | 'finca_regia'
  | 'casa_cos'
  | 'modern_coastal'
  | 'industrial';

export interface FacadePalette {
  name: string;
  style: FacadeStyle;
  base: string;
  brickAlt?: string;
  mortar?: string;
  accent: string;
  shutter: string;
  balconySlab: string;
  railing: string;
  windowTint: string;
  litColor: string;
}

/**
 * 8 authentic Badalona architectural palettes reflecting real neighborhoods:
 * Obra vista catalana (roja & ocre), Finca Regia / Noucentista (Centre / Carrer de Mar),
 * Cases de cos (Dalt la Vila), Bloques años 70, Frente marítimo moderno, Fabril histórico.
 */
export const BADALONA_PALETTES: FacadePalette[] = [
  {
    name: 'obra_vista_roja',
    style: 'obra_vista',
    base: '#a8543d',
    brickAlt: '#934430',
    mortar: '#c4b8aa',
    accent: '#c9bfb3',
    shutter: '#3d5245',
    balconySlab: '#cfc7bc',
    railing: '#22272e',
    windowTint: '#1c2a38',
    litColor: '#ffd584',
  },
  {
    name: 'obra_vista_ocre',
    style: 'obra_vista',
    base: '#c9935b',
    brickAlt: '#b57f49',
    mortar: '#d4cabd',
    accent: '#d8cfc4',
    shutter: '#544335',
    balconySlab: '#d5cdc2',
    railing: '#2b3036',
    windowTint: '#1a2836',
    litColor: '#ffe09c',
  },
  {
    name: 'finca_regia_crema',
    style: 'finca_regia',
    base: '#e4d8c3',
    accent: '#cfc0a6',
    shutter: '#2e523f',
    balconySlab: '#d8ccb7',
    railing: '#1e242b',
    windowTint: '#1d2f42',
    litColor: '#ffe4a8',
  },
  {
    name: 'finca_regia_salmon',
    style: 'finca_regia',
    base: '#d8a68a',
    accent: '#c28f73',
    shutter: '#3b4a3f',
    balconySlab: '#d4c8bc',
    railing: '#20262e',
    windowTint: '#1c2c3d',
    litColor: '#ffd98e',
  },
  {
    name: 'casa_cos_blanca',
    style: 'casa_cos',
    base: '#ebe6dc',
    accent: '#d4ccc0',
    shutter: '#355c47',
    balconySlab: '#d9d3c7',
    railing: '#262d36',
    windowTint: '#203347',
    litColor: '#ffecb8',
  },
  {
    name: 'bloque_arenisca',
    style: 'finca_regia',
    base: '#d3be9c',
    accent: '#bba481',
    shutter: '#695848',
    balconySlab: '#cfc7bb',
    railing: '#333b45',
    windowTint: '#1b2938',
    litColor: '#ffd68a',
  },
  {
    name: 'maritim_moderno',
    style: 'modern_coastal',
    base: '#e2e6ea',
    accent: '#c3ccd4',
    shutter: '#475569',
    balconySlab: '#dce2e8',
    railing: '#334155',
    windowTint: '#19354d',
    litColor: '#eef6ff',
  },
  {
    name: 'industrial_badalona',
    style: 'industrial',
    base: '#99533e',
    brickAlt: '#7e3f2d',
    mortar: '#b8ada0',
    accent: '#78716c',
    shutter: '#27272a',
    balconySlab: '#78716c',
    railing: '#18181b',
    windowTint: '#182430',
    litColor: '#ffcf7d',
  },
];

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates high-detail 512x512 repeating architectural textures representing
 * 4 stories (12m tall) x 4 bays (12m wide) of authentic Badalona apartment facades,
 * with brick courses (obra vista), concrete balcony slabs, Catalan persianas,
 * iron railings, AC units, bump depth, and night window lights.
 */
export function createFacadeTextures(palette: FacadePalette, seed: number): FacadeTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  const ectx = emisCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  let s = (seed + 1) * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  // Base fill
  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, size, size);

  // Brick pattern for Obra Vista & Industrial Badalona!
  if (palette.style === 'obra_vista' || palette.style === 'industrial') {
    const brickH = 8;
    const brickW = 24;
    ctx.fillStyle = palette.mortar || '#c4b8aa';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#686868';
    bctx.fillRect(0, 0, size, size);

    for (let row = 0; row < size / brickH; row++) {
      const y = row * brickH;
      const offset = (row % 2) * (brickW * 0.5);
      for (let x = -brickW; x < size + brickW; x += brickW) {
        ctx.fillStyle = rand() > 0.45 ? palette.base : (palette.brickAlt || palette.base);
        ctx.fillRect(x + offset + 1, y + 1, brickW - 2, brickH - 2);
        bctx.fillStyle = '#a0a0a0';
        bctx.fillRect(x + offset + 1, y + 1, brickW - 2, brickH - 2);
      }
    }
  } else {
    // Authentic Mediterranean plaster micro-grain & subtle weathering streaks
    for (let i = 0; i < 3200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const alpha = rand() * 0.055;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const floors = 4; // 4 stories per 512px -> 1 story = 128px = 3.0m
  const cols = palette.style === 'modern_coastal' ? 3 : 4;
  const floorH = size / floors;
  const colW = size / cols;

  for (let f = 0; f < floors; f++) {
    const fy = f * floorH;

    // Concrete slab / cornice between floors
    if (palette.style === 'modern_coastal') {
      ctx.fillStyle = palette.balconySlab;
      ctx.fillRect(0, fy + floorH - 18, size, 18);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, fy, size, 6);
      bctx.fillStyle = '#e8e8e8';
      bctx.fillRect(0, fy + floorH - 18, size, 18);
    } else if (palette.style === 'finca_regia') {
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, fy, size, 7);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, fy + 7, size, 4);
      bctx.fillStyle = '#cccccc';
      bctx.fillRect(0, fy, size, 7);
    } else if (palette.style === 'obra_vista') {
      // Exposed concrete floor band typical of 1960s-80s Badalona blocks
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, fy + floorH - 10, size, 10);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(0, fy + floorH - 10, size, 10);
    }

    for (let c = 0; c < cols; c++) {
      const cx = c * colW;
      const isModern = palette.style === 'modern_coastal';
      const isIndustrial = palette.style === 'industrial';

      const wx = cx + colW * (isModern ? 0.1 : 0.2);
      const ww = colW * (isModern ? 0.8 : 0.6);
      const wy = fy + floorH * (isModern ? 0.14 : 0.16);
      const wh = floorH * (isModern ? 0.7 : 0.66);

      // Deep recessed window shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      bctx.fillStyle = '#242424';
      bctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Glass interior
      ctx.fillStyle = palette.windowTint;
      ctx.fillRect(wx, wy, ww, wh);

      // Sky gradient reflection on glass
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, 'rgba(155, 208, 240, 0.32)');
      grad.addColorStop(0.55, 'rgba(30, 50, 75, 0.12)');
      grad.addColorStop(1, 'rgba(12, 20, 32, 0.25)');
      ctx.fillStyle = grad;
      ctx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

      // Glossy glass in roughness map
      rctx.fillStyle = '#1f1f1f';
      rctx.fillRect(wx, wy, ww, wh);

      // Warm lit apartment windows at night (random curtains/blinds variation)
      const isLit = rand() < 0.34;
      const blindDrop = rand() * 0.45; // Catalan persiana partially lowered!
      if (isLit) {
        ectx.fillStyle = palette.litColor;
        const litTop = wy + wh * blindDrop;
        ectx.fillRect(wx + 3, litTop, ww - 6, Math.max(4, wh - wh * blindDrop - 4));
      }

      // Catalan rolled shutter (persiana) partially lowered from top
      if (!isIndustrial) {
        const persianaH = Math.max(10, wh * blindDrop);
        ctx.fillStyle = palette.shutter;
        ctx.fillRect(wx, wy, ww, persianaH);
        // Horizontal slats on persiana
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        for (let py = wy + 3; py < wy + persianaH; py += 4) {
          ctx.fillRect(wx, py, ww, 1.5);
        }
        // Roll-up shutter box at top
        ctx.fillStyle = palette.accent;
        ctx.fillRect(wx - 2, wy - 6, ww + 4, 8);
      }

      // Mallorquina side shutters on Finca Regia & Casa de Cos
      if (palette.style === 'finca_regia' || palette.style === 'casa_cos') {
        ctx.fillStyle = palette.shutter;
        ctx.fillRect(wx - 9, wy, 9, wh);
        ctx.fillRect(wx + ww, wy, 9, wh);
        bctx.fillStyle = '#c8c8c8';
        bctx.fillRect(wx - 9, wy, 9, wh);
        bctx.fillRect(wx + ww, wy, 9, wh);
      }

      // Window frames / mullions
      ctx.fillStyle = isIndustrial ? '#27272a' : '#d8dee6';
      ctx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.5, ww, 2.5);
      if (isIndustrial) {
        ctx.fillRect(wx + ww * 0.25, wy, 2, wh);
        ctx.fillRect(wx + ww * 0.75, wy, 2, wh);
      }

      // Balcony slab + iron or glass railing (hallmark of Badalona apartments!)
      if (!isIndustrial) {
        const railY = wy + wh * 0.54;
        const railH = wh * 0.52;
        const bx = wx - (isModern ? 6 : 10);
        const bw = ww + (isModern ? 12 : 20);

        // Cast shadow under balcony slab
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.fillRect(bx, railY + railH + 6, bw, 7);

        // Concrete balcony floor slab
        ctx.fillStyle = palette.balconySlab;
        ctx.fillRect(bx, railY + railH, bw, 7);
        bctx.fillStyle = '#f5f5f5';
        bctx.fillRect(bx, railY + railH, bw, 8);

        if (isModern) {
          // Semi-transparent glass coastal balcony
          ctx.fillStyle = 'rgba(180, 220, 240, 0.35)';
          ctx.fillRect(bx, railY, bw, railH);
          ctx.fillStyle = palette.railing;
          ctx.fillRect(bx, railY, bw, 3.5);
        } else {
          // Classic Catalan wrought-iron vertical bars
          ctx.fillStyle = palette.railing;
          ctx.fillRect(bx, railY, bw, 3.5);
          for (let rx = bx + 2; rx <= bx + bw - 2; rx += 6) {
            ctx.fillRect(rx, railY, 2, railH);
          }
          // Occasional white AC compressor unit on balcony (super realistic Badalona detail!)
          if (rand() < 0.22) {
            ctx.fillStyle = '#dce2e8';
            ctx.fillRect(bx + 4, railY + railH - 16, 18, 14);
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.arc(bx + 11, railY + railH - 9, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(colorCanvas, true),
    emissiveMap: setup(emisCanvas, true),
    roughnessMap: setup(roughCanvas, false),
    bumpMap: setup(bumpCanvas, false),
  };
}

/**
 * Dedicated Catalan ground-floor commercial storefronts & residential portals
 * (persianes metàl·liques, escaparates iluminados, toldos de colores, porterías de mármol).
 */
export function createGroundFloorTextures(): FacadeTextureSet {
  const w = 1024;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = w;
  emisCanvas.height = h;
  const ectx = emisCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  // Stone / granite street-level base wall
  ctx.fillStyle = '#7c766d';
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#b8b8b8';
  rctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, w, h);

  // Granite sidewalk plinth along bottom
  ctx.fillStyle = '#57534e';
  ctx.fillRect(0, h - 22, w, 22);
  // Cornice separating ground floor from 1st floor
  ctx.fillStyle = '#a8a29e';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 14, w, 6);

  const awnings = ['#14532d', '#7f1d1d', '#1e3a8a', '#92400e', '#0f766e'];
  const bays = 6;
  const bayW = w / bays;

  for (let i = 0; i < bays; i++) {
    const bx = i * bayW;

    if (i === 2 || i === 5) {
      // Residential building entrance portal (portería catalana)
      const px = bx + 34;
      const pw = bayW - 68;
      ctx.fillStyle = '#d6d0c4'; // marble frame
      ctx.fillRect(px - 10, 42, pw + 20, h - 42);
      ctx.fillStyle = '#292524'; // dark wood/iron door
      ctx.fillRect(px, 54, pw, h - 54);
      ctx.fillStyle = '#475569'; // glass door panes
      ctx.fillRect(px + 10, 68, pw * 0.4 - 6, 105);
      ctx.fillRect(px + pw * 0.5 + 4, 68, pw * 0.4 - 6, 105);
      // Warm lobby glow
      ectx.fillStyle = '#ffdf9e';
      ectx.fillRect(px + 12, 70, pw * 0.4 - 10, 100);
      ectx.fillRect(px + pw * 0.5 + 6, 70, pw * 0.4 - 10, 100);
      // Brass intercom + house number plaque
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(px - 8, 128, 7, 14);
    } else if (i === 1) {
      // Closed rolled metal shutter (persiana metálica)
      const sx = bx + 14;
      const sw = bayW - 28;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(sx, 50, sw, h - 50);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let sy = 54; sy < h; sy += 7) {
        ctx.fillRect(sx, sy, sw, 2);
      }
      bctx.fillStyle = '#606060';
      bctx.fillRect(sx, 50, sw, h - 50);
    } else {
      // Open Catalan local shopfront (forn de pa, farmàcia, bar, botiga)
      const sx = bx + 12;
      const sw = bayW - 24;
      // Shop fascia signboard
      const signColor = awnings[i % awnings.length];
      ctx.fillStyle = signColor;
      ctx.fillRect(sx - 4, 24, sw + 8, 30);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sx + 18, 35, sw - 36, 8);

      // Fabric awning (toldo)
      ctx.fillStyle = signColor;
      ctx.fillRect(sx - 6, 54, sw + 12, 22);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let ax = sx; ax < sx + sw; ax += 18) {
        ctx.fillRect(ax, 54, 9, 22);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(sx - 4, 76, sw + 8, 8);

      // Warm lit display window (escaparate)
      ctx.fillStyle = '#293747';
      ctx.fillRect(sx, 78, sw, h - 98);
      const shopGrad = ctx.createLinearGradient(sx, 78, sx, h - 20);
      shopGrad.addColorStop(0, '#ffe8b6');
      shopGrad.addColorStop(1, '#c99555');
      ctx.fillStyle = shopGrad;
      ctx.fillRect(sx + 5, 84, sw - 10, h - 108);

      // Night emissive storefront glow
      ectx.fillStyle = '#ffe2a6';
      ectx.fillRect(sx + 6, 85, sw - 12, h - 110);
      rctx.fillStyle = '#181818';
      rctx.fillRect(sx + 5, 84, sw - 10, h - 108);
    }
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: setup(colorCanvas, true),
    emissiveMap: setup(emisCanvas, true),
    roughnessMap: setup(roughCanvas, false),
    bumpMap: setup(bumpCanvas, false),
  };
}

export function createAsphaltTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Sun-bleached Mediterranean slate charcoal asphalt (crisp contrast without turning pitch black in street shadows)
  ctx.fillStyle = '#323842';
  ctx.fillRect(0, 0, w, h);

  // Subtle darker tire wear tracks in both lanes
  ctx.fillStyle = 'rgba(7, 9, 13, 0.32)';
  ctx.fillRect(w * 0.18, 0, 58, h);
  ctx.fillRect(w * 0.70, 0, 58, h);

  // Fine crisp aggregate grain
  let s = 12345;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 16000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = 38 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Dark gutter shadow right next to the 3D raised granite curb
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(0, 0, 12, h);
  ctx.fillRect(w - 12, 0, 12, h);

  // Crisp continuous white road shoulder lines
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(18, 0, 8, h);
  ctx.fillRect(w - 26, 0, 8, h);

  // Sharp dashed white center lane divider
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(w / 2 - 6, 28, 12, 185);
  ctx.fillRect(w / 2 - 6, 284, 12, 185);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1-way narrow Badalona residential street asphalt (NO center divider, white forward arrow, parking bay tick).
 */
export function createOneWayAsphaltTexture(): THREE.CanvasTexture {
  const w = 512, h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#343b45';
  ctx.fillRect(0, 0, w, h);

  let s = 23456;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 12000; i++) {
    const v = 40 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  // Subtle gutter shadows + dashed blue Zona Blava parking bay line on right side
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(0, 0, 12, h);
  ctx.fillRect(w - 12, 0, 12, h);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(w - 110, 24, 6, 180);
  ctx.fillRect(w - 110, 268, 6, 180);

  // Subtle white forward arrow in center lane
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.fillRect(w * 0.42 - 7, 175, 14, 145);
  ctx.beginPath();
  ctx.moveTo(w * 0.42, 120);
  ctx.lineTo(w * 0.42 + 28, 182);
  ctx.lineTo(w * 0.42 - 28, 182);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Multi-lane Badalona arterial / highway asphalt (C-31, B-20, Via Augusta, Martí Pujol):
 * 3 lanes with crisp dashed dividers, solid shoulders, and subtle red/white bus-lane accent.
 */
export function createMultiLaneAsphaltTexture(): THREE.CanvasTexture {
  const w = 512, h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2f353f';
  ctx.fillRect(0, 0, w, h);

  let s = 34567;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 14000; i++) {
    const v = 36 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 5})`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  // Tire tracks across 3 lanes
  ctx.fillStyle = 'rgba(5,7,10,0.34)';
  ctx.fillRect(w * 0.14, 0, 38, h);
  ctx.fillRect(w * 0.46, 0, 38, h);
  ctx.fillRect(w * 0.78, 0, 38, h);

  // Continuous white outer shoulder lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 0, 8, h);
  ctx.fillRect(w - 22, 0, 8, h);

  // Two dashed lane dividers (3 lanes!)
  for (const lx of [w * 0.333, w * 0.666]) {
    ctx.fillRect(lx - 4, 24, 8, 175);
    ctx.fillRect(lx - 4, 280, 8, 175);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Compacted warm Catalan sand-gravel (Sauló) for La Rambla de Badalona!
 */
export function createSauloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d6c3a5';
  ctx.fillRect(0, 0, size, size);
  let s = 3131;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 4500; i++) {
    const v = 185 + Math.floor(rand() * 38);
    ctx.fillStyle = `rgb(${v + 20}, ${v + 4}, ${v - 22})`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  ctx.fillStyle = '#c4bdb2';
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Historic grey granite cobblestones (Dalt la Vila & Carrer de Mar).
 */
export function createCobbleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6f6b65';
  ctx.fillRect(0, 0, size, size);
  const bw = 24, bh = 16;
  let s = 6161;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let row = 0; row < size / bh; row++) {
    const y = row * bh;
    const off = (row % 2) * (bw * 0.5);
    for (let x = -bw; x < size + bw; x += bw) {
      const v = 122 + Math.floor(rand() * 34);
      ctx.fillStyle = `rgb(${v + 4}, ${v + 1}, ${v - 3})`;
      ctx.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Authentic Catalan speed bump / coixí berlinès texture (red/yellow & black chevron stripes).
 */
export function createSpeedBumpTexture(): THREE.CanvasTexture {
  const w = 256, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e2229';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#eab308';
  for (let x = 0; x < w; x += 48) {
    ctx.fillRect(x, 0, 24, h);
  }
  // White directional triangle arrow in center
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 16);
  ctx.lineTo(w * 0.5 + 22, h - 18);
  ctx.lineTo(w * 0.5 - 22, h - 18);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Iconic Catalan pedestrian stone paving (Carrer de Mar, La Rambla, plazas):
 * Warm Mediterranean sandstone/beige pavers with terracotta side trim so pedestrian streets
 * stand out immediately from dark charcoal car roads!
 */
export function createPanotPavingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c9b79c';
  ctx.fillRect(0, 0, size, size);

  const tile = 32;
  let s = 4242;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const v = 195 + Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${v + 14}, ${v}, ${v - 22})`;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      ctx.strokeStyle = 'rgba(110, 88, 64, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 4, y + 4, tile - 8, tile - 8);
    }
  }

  // Distinct terracotta edge bands framing pedestrian walkways
  ctx.fillStyle = '#a86448';
  ctx.fillRect(0, 0, 14, size);
  ctx.fillRect(size - 14, 0, 14, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Clean Catalan plaza stone paving (without side stripes) for wide squares like
 * Plaça de Pompeu Fabra, Plaça de la Vila, and La Rambla.
 */
export function createPlazaPanotTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d2c8b8';
  ctx.fillRect(0, 0, size, size);

  const tile = 32;
  let s = 5353;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const v = 200 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${v + 8}, ${v + 2}, ${v - 10})`;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      ctx.strokeStyle = 'rgba(100, 90, 76, 0.24)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}



/**
 * High-resolution 512x512 Catalan panot de flor sidewalk texture with crisp granite curb stone border.
 */
export function createSidewalkTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d4d8de';
  ctx.fillRect(0, 0, size, size);

  const tile = 32;
  let s = 8181;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const v = 206 + Math.floor(rand() * 16);
      ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      // Crisp grout lines & subtle Catalan panot cross motif
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
      ctx.fillStyle = 'rgba(100, 116, 139, 0.16)';
      ctx.fillRect(x + tile * 0.42, y + 5, tile * 0.16, tile - 10);
      ctx.fillRect(x + 5, y + tile * 0.42, tile - 10, tile * 0.16);
    }
  }

  // Bright dressed granite curb blocks along both edges (super sharp boundary vs dark asphalt!)
  ctx.fillStyle = '#e5e9ef';
  ctx.fillRect(0, 0, 26, size);
  ctx.fillRect(size - 26, 0, 26, size);
  ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
  for (let y = 0; y < size; y += 64) {
    ctx.fillRect(0, y, 26, 2);
    ctx.fillRect(size - 26, y, 26, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}



/**
 * Authentic Catalan brick-red bike lane (Carril Bici) texture.
 */
export function createCyclewayTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9e3b33';
  ctx.fillRect(0, 0, size, size);

  // White edge lines + dashed center line
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(8, 0, 8, size);
  ctx.fillRect(size - 16, 0, 8, size);
  ctx.fillRect(size / 2 - 3, 24, 6, 80);
  ctx.fillRect(size / 2 - 3, 152, 6, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp white painted zebra crosswalk (paso de cebra) texture.
 */
export function createCrosswalkTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  const stripes = 6;
  const step = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillRect(i * step + 6, 8, step - 14, h - 16);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pale coastal concrete slabs of Badalona's Passeig Marítim.
 */
export function createCoastalConcreteTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfc8bc';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(100, 95, 86, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWoodBoardwalkTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9c7853';
  ctx.fillRect(0, 0, size, size);

  const plankH = 16;
  for (let y = 0; y < size; y += plankH) {
    const shade = ((y * 17) % 24) - 12;
    ctx.fillStyle = `rgb(${156 + shade}, ${120 + shade}, ${83 + shade})`;
    ctx.fillRect(0, y + 1, size, plankH - 2);
    ctx.fillStyle = 'rgba(40,25,12,0.45)';
    ctx.fillRect(0, y, size, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoofTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Catalan flat terracotta tile terrace (rasilla catalana)
  ctx.fillStyle = '#9c6852';
  ctx.fillRect(0, 0, size, size);

  let s = 7777;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  for (let i = 0; i < 1800; i++) {
    const v = 95 + Math.floor(rand() * 52);
    ctx.fillStyle = `rgba(${v + 38}, ${v + 4}, ${v - 12}, 0.25)`;
    ctx.fillRect(rand() * size, rand() * size, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function lonToTileX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * Math.pow(2, zoom);
}

function latToTileY(lat: number, zoom: number): number {
  const latRad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * Math.pow(2, zoom);
}

export function createICGCOrthophotoTexture(
  elevData: BadalonaElevationData
): THREE.CanvasTexture {
  const canvasSize = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, canvasSize, canvasSize);
  grad.addColorStop(0, '#7e8378');
  grad.addColorStop(0.62, '#999282');
  grad.addColorStop(0.75, '#d4c19a');
  grad.addColorStop(0.82, '#1c6b8a');
  grad.addColorStop(1, '#0e4966');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const { minLat, maxLat, minLon, maxLon } = elevData.boundsLatLon;
  const zoom = 16;

  const txMinF = lonToTileX(minLon, zoom);
  const txMaxF = lonToTileX(maxLon, zoom);
  const tyMinF = latToTileY(maxLat, zoom);
  const tyMaxF = latToTileY(minLat, zoom);

  const xStart = Math.floor(txMinF);
  const xEnd = Math.floor(txMaxF);
  const yStart = Math.floor(tyMinF);
  const yEnd = Math.floor(tyMaxF);

  const spanX = txMaxF - txMinF;
  const spanY = tyMaxF - tyMinF;

  for (let ty = yStart; ty <= yEnd; ty++) {
    for (let tx = xStart; tx <= xEnd; tx++) {
      const url = `https://geoserveis.icgc.cat/icc_mapesmultibase/noutm/wmts/orto/GRID3857/${zoom}/${tx}/${ty}.jpeg`;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const dx = ((tx - txMinF) / spanX) * canvasSize;
        const dy = ((ty - tyMinF) / spanY) * canvasSize;
        const dw = (1 / spanX) * canvasSize + 1;
        const dh = (1 / spanY) * canvasSize + 1;
        ctx.drawImage(img, dx, dy, dw, dh);
        texture.needsUpdate = true;
      };
      img.src = url;
    }
  }

  return texture;
}

/**
 * Official Spanish DGT R-2 STOP sign (red octagon with white border & STOP text, alpha outside octagon).
 */
export function createDgtStopTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const drawOctagon = (r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  drawOctagon(120);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  drawOctagon(112);
  ctx.fillStyle = '#c8102e';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STOP', 128, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Official Spanish DGT R-1 Ceda el paso (inverted white triangle with thick red border).
 */
export function createDgtGiveWayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.moveTo(16, 24);
  ctx.lineTo(240, 24);
  ctx.lineTo(128, 232);
  ctx.closePath();
  ctx.fillStyle = '#c8102e';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(54, 46);
  ctx.lineTo(202, 46);
  ctx.lineTo(128, 184);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Official Spanish DGT S-13 Paso de peatones (blue square with white triangle & pedestrian crossing zebra).
 */
export function createDgtCrossingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0b4aa2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.beginPath();
  ctx.moveTo(128, 32);
  ctx.lineTo(222, 212);
  ctx.lineTo(34, 212);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Zebra stripes
  ctx.fillStyle = '#0f172a';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(68 + i * 32, 186, 18, 16);
  }
  // Pedestrian figure
  ctx.beginPath();
  ctx.arc(128, 96, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 112);
  ctx.lineTo(124, 150);
  ctx.moveTo(126, 122);
  ctx.lineTo(106, 144);
  ctx.moveTo(126, 122);
  ctx.lineTo(148, 138);
  ctx.moveTo(124, 150);
  ctx.lineTo(108, 182);
  ctx.moveTo(124, 150);
  ctx.lineTo(146, 182);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Official Spanish DGT R-301 Speed Limit sign (30, 50, 80 km/h — circular white with thick red ring).
 */
export function createDgtSpeedLimitTexture(limit: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fillStyle = '#c8102e';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 104px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(limit), 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Authentic Catalan/Spanish directional road sign:
 * - Blue motorway panel (#0b4aa2) for C-31 / B-20 exits & overhead gantries
 * - Crisp white urban directional panel (#f8fafc) for Badalona avenues & landmarks
 */
export function createRoadDirectionSignTexture(
  ref: string,
  destination: string,
  isMotorway: boolean,
  arrow: 'up' | 'left' | 'right' | 'down' = 'up'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 168;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = isMotorway ? '#0b4aa2' : '#f8fafc';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = isMotorway ? '#ffffff' : '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);

  // Route shield badge (e.g. C-31, B-20, N-II, SORTIDA 213)
  let textStartX = 28;
  if (ref) {
    const cleanRef = ref.slice(0, 12).toUpperCase();
    const badgeW = Math.min(138, Math.max(84, cleanRef.length * 16 + 24));
    ctx.fillStyle = /C-31|B-20|AP-7/.test(cleanRef)
      ? '#0284c7'
      : /N-II|N-2/.test(cleanRef)
        ? '#dc2626'
        : '#f59e0b';
    ctx.fillRect(22, 24, badgeW, 44);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 24, badgeW, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanRef, 22 + badgeW * 0.5, 47);
    textStartX = 22;
  }

  if (arrow === 'down') {
    // Overhead motorway gantry style: title next to route shield + 3 bold white lane arrows along bottom!
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = destination.toUpperCase();
    ctx.font = label.length > 22 ? '900 26px Inter, Arial, sans-serif' : '900 32px Inter, Arial, sans-serif';
    ctx.fillText(label.length > 30 ? `${label.slice(0, 29)}…` : label, ref ? 150 : 28, 52);

    ctx.textAlign = 'center';
    ctx.font = '900 50px Inter, Arial, sans-serif';
    ctx.fillText('↓      ↓      ↓', 256, 124);
  } else {
    // Directional arrow on right
    ctx.fillStyle = isMotorway ? '#ffffff' : '#0b4aa2';
    ctx.font = '900 66px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const arrowChar = arrow === 'left' ? '←' : arrow === 'right' ? '→' : '↑';
    ctx.fillText(arrowChar, 462, 88);

    // Destination text
    ctx.fillStyle = isMotorway ? '#ffffff' : '#0f172a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const label = destination.toUpperCase();
    ctx.font = label.length > 22 ? '800 28px Inter, Arial, sans-serif' : '900 34px Inter, Arial, sans-serif';
    const yPos = ref ? 116 : 86;
    ctx.fillText(label.length > 28 ? `${label.slice(0, 27)}…` : label, textStartX, yPos);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Loads sharp z=17 ICGC Catalunya aerial orthophoto tiles (~0.95m/px, 1024x1024 per km²)
 * through the local Vite disk cache (/api/icgc-ortho/{z}/{x}/{y}.jpg) for instant repeat loads!
 */
export function createChunkICGCOrthophotoTexture(
  minLat: number,
  maxLat: number,
  minLon: number,
  maxLon: number
): THREE.CanvasTexture {
  const canvasSize = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8b867b';
  ctx.fillRect(0, 0, canvasSize, canvasSize);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;

  const zoom = 18;
  const txMinF = lonToTileX(minLon, zoom);
  const txMaxF = lonToTileX(maxLon, zoom);
  const tyMinF = latToTileY(maxLat, zoom);
  const tyMaxF = latToTileY(minLat, zoom);

  const xStart = Math.floor(txMinF);
  const xEnd = Math.floor(txMaxF);
  const yStart = Math.floor(tyMinF);
  const yEnd = Math.floor(tyMaxF);

  const spanX = txMaxF - txMinF;
  const spanY = tyMaxF - tyMinF;

  for (let ty = yStart; ty <= yEnd; ty++) {
    for (let tx = xStart; tx <= xEnd; tx++) {
      const url = import.meta.env.PROD
        ? `https://geoserveis.icgc.cat/icc_mapesmultibase/noutm/wmts/orto/GRID3857/${zoom}/${tx}/${ty}.jpeg`
        : `/api/icgc-ortho/${zoom}/${tx}/${ty}.jpg`;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const dx = ((tx - txMinF) / spanX) * canvasSize;
        const dy = ((ty - tyMinF) / spanY) * canvasSize;
        const dw = (1 / spanX) * canvasSize + 1;
        const dh = (1 / spanY) * canvasSize + 1;
        ctx.drawImage(img, dx, dy, dw, dh);
        texture.needsUpdate = true;
      };
      img.src = url;
    }
  }

  return texture;
}

let cachedTerrainDetailBump: THREE.CanvasTexture | null = null;

/**
 * Shared seamless 256x256 procedural micro-detail bump map (soil, gravel, rock & Mediterranean scrub grain)
 * tiled across every terrain chunk independently of the 1km orthophoto UV so slopes look tactile up close.
 */
export function getTerrainDetailBumpTexture(): THREE.CanvasTexture {
  if (cachedTerrainDetailBump) return cachedTerrainDetailBump;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  // Deterministic tileable hash value noise (3 octaves)
  const hash2 = (ix: number, iy: number, period: number, seed: number) => {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const smoothNoise = (u: number, v: number, freq: number, seed: number) => {
    const fx = u * freq;
    const fy = v * freq;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = hash2(ix, iy, freq, seed);
    const b = hash2(ix + 1, iy, freq, seed);
    const c = hash2(ix, iy + 1, freq, seed);
    const d = hash2(ix + 1, iy + 1, freq, seed);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = smoothNoise(u, v, 8, 11);
      const n2 = smoothNoise(u, v, 24, 37);
      const n3 = smoothNoise(u, v, 64, 91);
      const val = Math.round(Math.min(255, Math.max(0, (n1 * 0.5 + n2 * 0.32 + n3 * 0.18) * 255)));
      const o = (y * size + x) * 4;
      data[o] = val;
      data[o + 1] = val;
      data[o + 2] = val;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(95, 95);
  tex.anisotropy = 8;
  cachedTerrainDetailBump = tex;
  return tex;
}
