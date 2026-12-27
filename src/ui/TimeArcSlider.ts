/**
 * Semicircular "sun arc" time-of-day slider.
 * Left end = 00:00, top of the arc = 12:00, right end = 23:50 (10-minute steps).
 * Drag the sun/moon handle (mouse or touch) or tap anywhere on the arc to jump to that time.
 */
export class TimeArcSlider {
  private static readonly CX = 130;
  private static readonly CY = 124;
  private static readonly R = 100;
  private static readonly STEP = 10;
  private static readonly MAX_MIN = 1430; // 23:50

  private panel: HTMLDivElement;
  private svg: SVGSVGElement;
  private handle: SVGGElement;
  private handleIcon: SVGTextElement;
  private progressPath: SVGPathElement;
  private clockEl: HTMLDivElement;
  private dragging = false;
  private minutes = 13 * 60;
  private onChange: (minutes: number) => void;

  constructor(parent: HTMLElement, onChange: (minutes: number) => void) {
    this.onChange = onChange;
    const ns = 'http://www.w3.org/2000/svg';

    this.panel = document.createElement('div');
    this.panel.id = 'time-arc-panel';
    this.panel.className = 'time-arc-panel hidden';

    this.svg = document.createElementNS(ns, 'svg');
    this.svg.setAttribute('viewBox', '0 0 260 150');
    this.svg.setAttribute('class', 'time-arc-svg');

    const { CX, CY, R } = TimeArcSlider;
    const arcD = `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY}`;

    // Sky gradient behind the arc (night -> dawn -> day -> dusk -> night)
    const defs = document.createElementNS(ns, 'defs');
    const grad = document.createElementNS(ns, 'linearGradient');
    grad.setAttribute('id', 'time-arc-grad');
    grad.setAttribute('x1', '0%');
    grad.setAttribute('x2', '100%');
    for (const [off, col] of [
      ['0%', '#0b1224'],
      ['22%', '#1e3a5f'],
      ['28%', '#f59e0b'],
      ['38%', '#38bdf8'],
      ['62%', '#38bdf8'],
      ['72%', '#f97316'],
      ['78%', '#1e3a5f'],
      ['100%', '#0b1224'],
    ]) {
      const stop = document.createElementNS(ns, 'stop');
      stop.setAttribute('offset', off);
      stop.setAttribute('stop-color', col);
      grad.appendChild(stop);
    }
    defs.appendChild(grad);
    this.svg.appendChild(defs);

    const track = document.createElementNS(ns, 'path');
    track.setAttribute('d', arcD);
    track.setAttribute('fill', 'none');
    track.setAttribute('stroke', 'url(#time-arc-grad)');
    track.setAttribute('stroke-width', '12');
    track.setAttribute('stroke-linecap', 'round');
    this.svg.appendChild(track);

    this.progressPath = document.createElementNS(ns, 'path');
    this.progressPath.setAttribute('d', arcD);
    this.progressPath.setAttribute('fill', 'none');
    this.progressPath.setAttribute('stroke', 'rgba(255,255,255,0.28)');
    this.progressPath.setAttribute('stroke-width', '3');
    this.progressPath.setAttribute('stroke-linecap', 'round');
    this.svg.appendChild(this.progressPath);

    // Hour ticks every 3h with labels at 0, 6, 12, 18, 24
    for (let h = 0; h <= 24; h += 3) {
      const theta = Math.PI * (1 - h / 24);
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const tick = document.createElementNS(ns, 'line');
      tick.setAttribute('x1', String(CX + (R + 11) * cos));
      tick.setAttribute('y1', String(CY - (R + 11) * sin));
      tick.setAttribute('x2', String(CX + (R + (h % 6 === 0 ? 18 : 15)) * cos));
      tick.setAttribute('y2', String(CY - (R + (h % 6 === 0 ? 18 : 15)) * sin));
      tick.setAttribute('stroke', 'rgba(226,232,240,0.55)');
      tick.setAttribute('stroke-width', h % 6 === 0 ? '2' : '1');
      this.svg.appendChild(tick);
      if (h % 6 === 0) {
        const label = document.createElementNS(ns, 'text');
        label.setAttribute('x', String(CX + (R + 30) * cos));
        label.setAttribute('y', String(CY - (R + 30) * sin + 4));
        label.setAttribute('text-anchor', 'middle');
        label.setAttribute('class', 'time-arc-tick-label');
        label.textContent = h === 24 ? '24' : String(h).padStart(2, '0');
        this.svg.appendChild(label);
      }
    }

    this.handle = document.createElementNS(ns, 'g');
    this.handle.setAttribute('class', 'time-arc-handle');
    const knob = document.createElementNS(ns, 'circle');
    knob.setAttribute('r', '15');
    knob.setAttribute('fill', '#0f172a');
    knob.setAttribute('stroke', '#f8fafc');
    knob.setAttribute('stroke-width', '2.5');
    this.handleIcon = document.createElementNS(ns, 'text');
    this.handleIcon.setAttribute('text-anchor', 'middle');
    this.handleIcon.setAttribute('y', '6');
    this.handleIcon.setAttribute('font-size', '17');
    this.handle.appendChild(knob);
    this.handle.appendChild(this.handleIcon);
    this.svg.appendChild(this.handle);

    this.clockEl = document.createElement('div');
    this.clockEl.className = 'time-arc-clock';

    const presets = document.createElement('div');
    presets.className = 'time-arc-presets';
    for (const [label, mins] of [
      ['🌅 07:00', 7 * 60],
      ['☀️ 13:00', 13 * 60],
      ['🌇 18:30', 18 * 60 + 30],
      ['🌙 00:00', 0],
    ] as [string, number][]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => this.setMinutes(mins, true));
      presets.appendChild(b);
    }

    this.panel.appendChild(this.svg);
    this.panel.appendChild(this.clockEl);
    this.panel.appendChild(presets);
    parent.appendChild(this.panel);

    this.svg.style.touchAction = 'none';
    this.svg.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.dragging = true;
      this.svg.setPointerCapture(e.pointerId);
      this.updateFromPointer(e);
    });
    this.svg.addEventListener('pointermove', (e) => {
      if (this.dragging) {
        e.preventDefault();
        this.updateFromPointer(e);
      }
    });
    const end = () => {
      this.dragging = false;
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);

    this.render();
  }

  public toggle() {
    this.panel.classList.toggle('hidden');
  }

  public isOpen(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  public getMinutes(): number {
    return this.minutes;
  }

  public setMinutes(minutes: number, emit = false) {
    const snapped =
      Math.round(minutes / TimeArcSlider.STEP) * TimeArcSlider.STEP;
    this.minutes = Math.max(0, Math.min(TimeArcSlider.MAX_MIN, snapped));
    this.render();
    if (emit) this.onChange(this.minutes);
  }

  public static formatClock(minutes: number): string {
    const h = Math.floor(minutes / 60) % 24;
    const m = Math.floor(minutes % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  private updateFromPointer(e: PointerEvent) {
    const rect = this.svg.getBoundingClientRect();
    const scale = rect.width / 260;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    const dx = x - TimeArcSlider.CX;
    const dy = TimeArcSlider.CY - y;
    let theta = Math.atan2(dy, dx);
    // Below the arc baseline -> snap to the nearest end (00:00 on the left, 23:50 on the right)
    if (dy < 0) theta = dx < 0 ? Math.PI : 0;
    theta = Math.max(0, Math.min(Math.PI, theta));
    const frac = 1 - theta / Math.PI;
    const prev = this.minutes;
    this.setMinutes(frac * 1440);
    if (this.minutes !== prev) this.onChange(this.minutes);
  }

  private render() {
    const { CX, CY, R } = TimeArcSlider;
    const frac = this.minutes / 1440;
    const theta = Math.PI * (1 - frac);
    const hx = CX + R * Math.cos(theta);
    const hy = CY - R * Math.sin(theta);
    this.handle.setAttribute('transform', `translate(${hx.toFixed(1)} ${hy.toFixed(1)})`);

    const hour = this.minutes / 60;
    const icon = hour >= 7.5 && hour < 17.5 ? '☀️' : hour >= 5.5 && hour < 20.5 ? '🌅' : '🌙';
    this.handleIcon.textContent = icon;

    const arcLen = Math.PI * R;
    this.progressPath.setAttribute('stroke-dasharray', `${(arcLen * frac).toFixed(1)} ${arcLen.toFixed(1)}`);
    this.clockEl.textContent = TimeArcSlider.formatClock(this.minutes);
  }
}
