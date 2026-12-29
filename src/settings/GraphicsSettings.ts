export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';

export interface GraphicsSettings {
  pixelRatio: number;
  terrainSegments: number;
  shadowQuality: ShadowQuality;
  loadRadius: number;
  drawDistance: number;
  distantChunkShadows: boolean;
  showMetrics: boolean;
}

const STORAGE_KEY = 'badalona_gfx_v1';

export function isMobileDevice(): boolean {
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  );
}

export function getPresetSettings(preset: 'chusta' | 'mobile' | 'balanced' | 'ultra'): GraphicsSettings {
  if (preset === 'chusta') {
    return {
      pixelRatio: 0.75,
      terrainSegments: 48,
      shadowQuality: 'off',
      loadRadius: 720,
      drawDistance: 1000,
      distantChunkShadows: false,
      showMetrics: false,
    };
  }
  if (preset === 'mobile') {
    return {
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      terrainSegments: 96,
      shadowQuality: 'medium',
      loadRadius: 880,
      drawDistance: 1300,
      distantChunkShadows: false,
      showMetrics: false,
    };
  }
  if (preset === 'balanced') {
    return {
      pixelRatio: 1.25,
      terrainSegments: 128,
      shadowQuality: 'medium',
      loadRadius: 1180,
      drawDistance: 2100,
      distantChunkShadows: false,
      showMetrics: false,
    };
  }
  return {
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    terrainSegments: 224,
    shadowQuality: 'high',
    loadRadius: 1380,
    drawDistance: 2800,
    distantChunkShadows: true,
    showMetrics: false,
  };
}

export function loadGraphicsSettings(): GraphicsSettings {
  const fallback = getPresetSettings(isMobileDevice() ? 'mobile' : 'ultra');
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw) as Partial<GraphicsSettings>;
    return {
      pixelRatio: typeof p.pixelRatio === 'number' ? Math.max(0.75, Math.min(2, p.pixelRatio)) : fallback.pixelRatio,
      terrainSegments: typeof p.terrainSegments === 'number' ? Math.max(48, Math.min(224, p.terrainSegments)) : fallback.terrainSegments,
      shadowQuality:
        p.shadowQuality === 'off' || p.shadowQuality === 'low' || p.shadowQuality === 'medium' || p.shadowQuality === 'high'
          ? p.shadowQuality
          : fallback.shadowQuality,
      loadRadius: typeof p.loadRadius === 'number' ? Math.max(700, Math.min(1600, p.loadRadius)) : fallback.loadRadius,
      drawDistance: typeof p.drawDistance === 'number' ? Math.max(1000, Math.min(3200, p.drawDistance)) : fallback.drawDistance,
      distantChunkShadows: typeof p.distantChunkShadows === 'boolean' ? p.distantChunkShadows : fallback.distantChunkShadows,
      showMetrics: typeof p.showMetrics === 'boolean' ? p.showMetrics : fallback.showMetrics,
    };
  } catch {
    return fallback;
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
