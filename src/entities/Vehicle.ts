import * as THREE from 'three';
import { ElevationService } from '../world/ElevationService';
import { SpatialGrid } from '../world/SpatialGrid';

export type VehiclePreset = 'supercar' | 'moto' | 'taxi' | 'suv';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (left = +1, right = -1)
  handbrake: boolean;
  turbo?: boolean;
  wheelie?: boolean;
}

export type SurfaceHeightSampler = (x: number, z: number, refY: number) => number;

export class Vehicle {
  public readonly name: string;
  public readonly preset: VehiclePreset;
  public readonly isMoto: boolean;
  public readonly root = new THREE.Group();
  private readonly bodyTiltGroup = new THREE.Group();
  public occupied = false;
  public wheelieActive = false;

  // Spatial & true 2D world velocity state (enables authentic slip-angle drifting!)
  public position = new THREE.Vector3();
  public heading = 0; // radians; 0 faces -Z (North)
  public velX = 0;
  public velZ = 0;
  public speed = 0; // signed forward speed (m/s)
  public lateralSpeed = 0; // signed lateral slide speed (m/s)
  public yawRate = 0;
  public steerAngle = 0;
  public rpm = 0.11; // normalized 0..1 (850..8200 RPM)
  public rpmValue = 850;
  public autoTransmission = true;
  private preFlipAutoMode: boolean | null = null;
  public gearNum = 1; // -1 = R, 0 = N, 1..6 = realistic 6-speed manual / auto
  public gear: string = '1';
  public drifting = false;
  public driftIntensity = 0; // 0..1 tire slip intensity for realistic tire screech
  public sportMode = false; // Default: Normal mode (X toggles Sport mode)
  public turboActive = false;
  public airborne = false;
  public flipped = false;
  public tumbling = false;
  public crashIntensity = 0; // consumed each frame by main.ts for crash audio & sparks
  public scraping = false;
  public scrapeIntensity = 0; // 0..1 continuous wall-grinding spark & screech intensity
  public crashPoint = new THREE.Vector3();
  public crashNormal = new THREE.Vector3();
  public headlightsOn = false;
  public backfireEvent: 'none' | 'single' | 'double' = 'none';
  private shiftCutTimer = 0;
  private backfireTimer = 0;
  private limiterPopCooldown = 0;
  private overrunCooldown = 0;
  private wasThrottling = false;
  private crashCooldown = 0;
  private brakeRamp = 0;

  // Realistic European street-car 6-speed gear limits (m/s at redline):
  // 1st: 34 km/h, 2nd: 68 km/h, 3rd: 112 km/h, 4th: 160 km/h, 5th: 220 km/h, 6th: 305 km/h
  private static readonly GEAR_MAX_MS = [0, 9.4, 18.9, 31.1, 44.4, 61.1, 84.7];
  private static readonly GEAR_TORQUE = [0, 1.55, 1.28, 1.08, 0.92, 0.80, 0.72];

  // Realistic 400 km/h Hypersport Motorcycle 6-speed sequential gearbox (m/s at 13,500 RPM redline):
  // 1st: 18 km/h (ultra-short launch gear — chokes immediately if held!),
  // 2nd: 52 km/h, 3rd: 108 km/h, 4th: 185 km/h, 5th: 285 km/h, 6th: 400 km/h!
  private static readonly MOTO_GEAR_MAX_MS = [0, 5.0, 14.44, 30.0, 51.39, 79.17, 111.15];
  private static readonly MOTO_GEAR_TORQUE = [0, 1.48, 1.32, 1.15, 1.02, 0.91, 0.82];

  // 4-wheel spring-damper suspension + true ballistic jump/gravity state
  private heaveOffset = 0;
  private heaveVel = 0;
  private prevGroundY = 0;
  private pitchAngle = 0;
  private pitchVel = 0;
  private rollAngle = 0;
  private rollVel = 0;
  private wheelBaseY: number[] = [];
  private wheelLocalCoords: [number, number][] = [];
  private wheelPivots: THREE.Group[] = [];
  private frontWheelPivots: THREE.Group[] = [];
  private wheelMeshes: THREE.Object3D[] = [];
  private wheelRadius = 0.35;

  // Performance specs
  private maxSpeed: number;
  private accel: number;
  private brakeForce: number;
  private baseGrip: number;
  private rollStiffness: number;

  // Visual components
  private brakeLightMat!: THREE.MeshStandardMaterial;
  private headlightMat!: THREE.MeshStandardMaterial;
  private spotLights: THREE.SpotLight[] = [];
  private nitroFlames: THREE.Mesh[] = [];
  private backfireFlames: THREE.Mesh[] = [];
  private backfireLight!: THREE.PointLight;
  private exteriorCabinMeshes: THREE.Object3D[] = [];
  private cockpitGroup = new THREE.Group();
  private steeringWheelSpin = new THREE.Group();
  private cockpitEyeAnchor = new THREE.Object3D();
  private cockpitRpmBar!: THREE.Mesh;
  private cockpitRpmMat!: THREE.MeshBasicMaterial;
  private cockpitViewActive = false;
  private motoHandlebarGroup: THREE.Group | null = null;
  private motoRiderGroup: THREE.Group | null = null;
  private motoLeftLeg: THREE.Group | null = null;
  private motoRightLeg: THREE.Group | null = null;
  private motoKickstand: THREE.Object3D | null = null;

  // Reusable math vectors
  private tmpNormal = new THREE.Vector3();
  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpMat = new THREE.Matrix4();
  private targetQuat = new THREE.Quaternion();

  constructor(preset: VehiclePreset, colorHex?: string) {
    this.preset = preset;
    this.isMoto = preset === 'moto';
    if (preset === 'moto') {
      this.name = 'Badalona Moto 1000RR';
      this.maxSpeed = 111.15; // 400 km/h top speed in 6th gear!
      this.accel = 35.0;
      this.brakeForce = 15.8;
      this.baseGrip = 22.0;
      this.rollStiffness = 62;
    } else if (preset === 'supercar') {
      this.name = 'Badalona GT Supercar';
      this.maxSpeed = 62.0; // ~223 km/h top speed!
      this.accel = 25.5;
      this.brakeForce = 14.5; // Realistic ~1.45G carbon-ceramic braking (~27m from 100 km/h in Sport, ~35m in Normal)
      this.baseGrip = 18.5; // Razor-sharp planted cornering grip!
      this.rollStiffness = 42;
    } else if (preset === 'taxi') {
      this.name = 'Taxi Badalona (AMB)';
      this.maxSpeed = 46.5; // ~167 km/h
      this.accel = 16.5;
      this.brakeForce = 10.5;
      this.baseGrip = 14.5;
      this.rollStiffness = 30;
    } else {
      this.name = 'SUV Mediterrani 4x4';
      this.maxSpeed = 43.5; // ~156 km/h
      this.accel = 15.0;
      this.brakeForce = 9.8;
      this.baseGrip = 13.5;
      this.rollStiffness = 24;
    }

    this.root.add(this.bodyTiltGroup);
    if (this.isMoto) {
      this.buildMotoMesh(colorHex);
    } else {
      this.buildMesh(preset, colorHex);
    }
  }

  public setOccupied(occupied: boolean) {
    this.occupied = occupied;
    if (this.motoRiderGroup) {
      this.motoRiderGroup.visible = occupied && !this.cockpitViewActive;
    }
    if (this.motoKickstand) {
      this.motoKickstand.visible = !occupied;
    }
  }

  /**
   * Builds a 1:1 scale 1000cc Supersport Motorcycle with rounded slick tires, gold USD forks,
   * animated handlebars, live TFT RPM dash, Akrapovic exhaust + flames, kickstand & leaning rider!
   */
  private buildMotoMesh(customColor?: string) {
    const mainColor = customColor || '#0284c7';
    this.wheelRadius = 0.31;
    const frontR = 0.302;
    const rearR = 0.315;

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.18,
      metalness: 0.68,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const accentStripeMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.25,
      metalness: 0.3,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#12161f',
      roughness: 0.5,
      metalness: 0.42,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#1a1f29',
      roughness: 0.3,
      metalness: 0.58,
    });
    const goldForkMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      roughness: 0.22,
      metalness: 0.88,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.14,
      metalness: 0.94,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#101216',
      roughness: 0.84,
      metalness: 0.06,
    });
    const discMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.32,
      metalness: 0.88,
    });
    const caliperMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.28,
      metalness: 0.42,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0b192c',
      transparent: true,
      opacity: 0.76,
      roughness: 0.05,
      metalness: 0.25,
      clearcoat: 1.0,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#fff7d6'),
      emissiveIntensity: 0.75,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      emissive: new THREE.Color('#ff1e1e'),
      emissiveIntensity: 0.55,
    });

    const extrudeMotoProfile = (shape: THREE.Shape, width: number, bevel = 0.032) => {
      const innerW = Math.max(0.03, width - bevel * 2);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: innerW,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel * 0.85,
        bevelSegments: 3,
      });
      geo.translate(0, 0, -innerW * 0.5);
      geo.rotateY(Math.PI / 2);
      geo.computeVertexNormals();
      return geo;
    };

    // 1. Sculpted Supersport Nose Fairing, Muscular Fuel Tank & Upswept MotoGP Tail Cowl
    const fairingShape = new THREE.Shape();
    fairingShape.moveTo(0.84, 0.58); // aggressive nose beak
    fairingShape.quadraticCurveTo(0.68, 0.84, 0.46, 0.92); // upper cowl
    fairingShape.lineTo(0.32, 0.78); // tank junction
    fairingShape.quadraticCurveTo(0.18, 0.96, -0.04, 0.91); // sculpted fuel tank crown
    fairingShape.lineTo(-0.18, 0.77); // rider seat dip
    fairingShape.lineTo(-0.42, 0.79); // saddle rear
    fairingShape.lineTo(-0.84, 0.95); // sharp MotoGP tail tip
    fairingShape.lineTo(-0.76, 0.82); // tail underside
    fairingShape.lineTo(-0.34, 0.64); // subframe
    fairingShape.lineTo(0.28, 0.34); // lower bellypan rear
    fairingShape.lineTo(0.56, 0.36); // aerodynamic bellypan chin
    fairingShape.lineTo(0.46, 0.62); // front wheel cutout
    fairingShape.closePath();

    const mainFairing = new THREE.Mesh(extrudeMotoProfile(fairingShape, 0.36, 0.038), paintMat);
    mainFairing.castShadow = true;
    this.bodyTiltGroup.add(mainFairing);

    // Racing side-fairing white/silver winglet stripes
    for (const sx of [-0.192, 0.192]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.065, 0.46), accentStripeMat);
      stripe.position.set(sx, 0.66, -0.34);
      stripe.rotation.x = 0.28;
      this.bodyTiltGroup.add(stripe);

      // MotoGP aerodynamic downforce front winglets!
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.018, 0.16), carbonMat);
      winglet.position.set(sx * 1.18, 0.64, -0.62);
      winglet.rotation.z = sx < 0 ? 0.18 : -0.18;
      this.bodyTiltGroup.add(winglet);
    }

    // Smoked aerodynamic double-bubble racing windscreen
    const bubbleShape = new THREE.Shape();
    bubbleShape.moveTo(0.76, 0.72);
    bubbleShape.quadraticCurveTo(0.56, 0.99, 0.37, 1.02);
    bubbleShape.lineTo(0.42, 0.88);
    bubbleShape.closePath();
    const windscreen = new THREE.Mesh(extrudeMotoProfile(bubbleShape, 0.27, 0.02), glassMat);
    this.bodyTiltGroup.add(windscreen);

    // Sculpted black leather rider saddle & tank grip pad
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.065, 0.34), darkTrimMat);
    saddle.position.set(0, 0.785, 0.24);
    saddle.rotation.x = -0.05;
    this.bodyTiltGroup.add(saddle);

    // Exposed inline-4 dark engine casing, clutch cover & aluminum twin-spar frame
    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.30, 0.38), carbonMat);
    engineBlock.position.set(0, 0.46, -0.06);
    this.bodyTiltGroup.add(engineBlock);
    const clutchCover = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.33, 14), goldForkMat);
    clutchCover.rotation.z = Math.PI / 2;
    clutchCover.position.set(0, 0.42, 0.02);
    this.bodyTiltGroup.add(clutchCover);

    // Twin-sided aluminum rear swingarm + red monoshock spring
    for (const sx of [-0.125, 0.125]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.075, 0.62), chromeMat);
      arm.position.set(sx, 0.34, 0.42);
      arm.rotation.x = 0.05;
      this.bodyTiltGroup.add(arm);
    }
    const monoShock = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.24, 10), caliperMat);
    monoShock.position.set(0, 0.52, 0.24);
    monoShock.rotation.x = 0.48;
    this.bodyTiltGroup.add(monoShock);

    // Upswept right-side carbon/titanium Akrapovic sport exhaust + nitro & anti-lag backfire flames!
    const exhaustGroup = new THREE.Group();
    exhaustGroup.position.set(0.175, 0.47, 0.52);
    exhaustGroup.rotation.x = 0.30;
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.42, 12), carbonMat);
    muffler.rotation.x = Math.PI / 2;
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.07, 12), chromeMat);
    endCap.rotation.x = Math.PI / 2;
    endCap.position.z = 0.23;
    exhaustGroup.add(muffler, endCap);

    const flameGeo = new THREE.ConeGeometry(0.085, 0.72, 7);
    flameGeo.rotateX(Math.PI / 2);
    const nitroFlame = new THREE.Mesh(
      flameGeo,
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.92 })
    );
    nitroFlame.position.z = 0.60;
    nitroFlame.visible = false;
    exhaustGroup.add(nitroFlame);
    this.nitroFlames.push(nitroFlame);

    const bfGeo = new THREE.ConeGeometry(0.125, 0.92, 7);
    bfGeo.rotateX(Math.PI / 2);
    const bfFlame = new THREE.Mesh(
      bfGeo,
      new THREE.MeshBasicMaterial({ color: '#ff6b1a', transparent: true, opacity: 0.96 })
    );
    bfFlame.position.z = 0.68;
    bfFlame.visible = false;
    exhaustGroup.add(bfFlame);
    this.backfireFlames.push(bfFlame);
    this.bodyTiltGroup.add(exhaustGroup);

    this.backfireLight = new THREE.PointLight('#ff7722', 0, 8, 1.8);
    this.backfireLight.position.set(0.22, 0.55, 0.98);
    this.bodyTiltGroup.add(this.backfireLight);

    // Twin hawk-eye LED headlights, front spotlight & sharp tail brake blade
    for (const sx of [-0.095, 0.095]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.042, 0.06), this.headlightMat);
      hl.position.set(sx, 0.66, -0.81);
      hl.rotation.y = sx < 0 ? 0.22 : -0.22;
      hl.rotation.z = sx < 0 ? -0.15 : 0.15;
      this.bodyTiltGroup.add(hl);
    }
    const spot = new THREE.SpotLight('#fff6d9', 0, 62, Math.PI * 0.26, 0.55, 1.4);
    spot.position.set(0, 0.68, -0.84);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.1, -24);
    this.bodyTiltGroup.add(spotTarget);
    spot.target = spotTarget;
    this.bodyTiltGroup.add(spot);
    this.spotLights.push(spot);

    const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.06), this.brakeLightMat);
    tailLight.position.set(0, 0.91, 0.83);
    this.bodyTiltGroup.add(tailLight);

    // Retractable left kickstand (pata de cabra, visible when parked unoccupied!)
    const standGroup = new THREE.Group();
    const standLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.34, 6), darkTrimMat);
    standLeg.position.set(-0.19, 0.15, 0.08);
    standLeg.rotation.z = -0.38;
    standLeg.rotation.x = 0.16;
    standGroup.add(standLeg);
    this.motoKickstand = standGroup;
    this.bodyTiltGroup.add(standGroup);

    // 2. Steerable Gold USD Front Forks, Clip-on Handlebars & Live TFT Digital Dash!
    const steerHead = new THREE.Group();
    steerHead.position.set(0, 0.86, -0.43);
    this.motoHandlebarGroup = steerHead;
    this.bodyTiltGroup.add(steerHead);

    const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.03, 0.09), darkTrimMat);
    steerHead.add(tripleClamp);

    // Gold inverted USD fork tubes raked down toward the front axle (-0.70 - (-0.43) = -0.27 in Z, -0.56 in Y)
    const forkLen = 0.62;
    const forkRake = -0.43;
    for (const sx of [-0.105, 0.105]) {
      const upperTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, forkLen * 0.62, 10), goldForkMat);
      upperTube.position.set(sx, -0.17, -0.082);
      upperTube.rotation.x = forkRake;
      const lowerSlider = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, forkLen * 0.55, 10), chromeMat);
      lowerSlider.position.set(sx, -0.38, -0.185);
      lowerSlider.rotation.x = forkRake;
      steerHead.add(upperTube, lowerSlider);

      // Clip-on handlebar bars, black rubber grips & brake/clutch levers
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.21, 8), chromeMat);
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = sx < 0 ? 0.22 : -0.22;
      bar.position.set(sx * 1.75, 0.015, 0.04);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 10), darkTrimMat);
      grip.rotation.z = Math.PI / 2;
      grip.rotation.y = sx < 0 ? 0.22 : -0.22;
      grip.position.set(sx * 2.25, 0.015, 0.055);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.014), chromeMat);
      lever.rotation.y = sx < 0 ? 0.30 : -0.30;
      lever.position.set(sx * 2.2, 0.012, 0.015);
      steerHead.add(bar, grip, lever);
    }

    // Live TFT Color Digital Motorcycle Dashboard (visible in 3rd-person & 1st-person Handlebar POV!)
    const tftBezel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.088, 0.025), darkTrimMat);
    tftBezel.position.set(0, 0.055, -0.065);
    tftBezel.rotation.x = -0.52;
    steerHead.add(tftBezel);

    const tftScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.142, 0.072),
      new THREE.MeshBasicMaterial({ color: '#0a192f' })
    );
    tftScreen.position.set(0, 0.056, -0.051);
    tftScreen.rotation.x = -0.52;
    steerHead.add(tftScreen);

    this.cockpitRpmMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    this.cockpitRpmBar = new THREE.Mesh(new THREE.PlaneGeometry(0.124, 0.018), this.cockpitRpmMat);
    this.cockpitRpmBar.position.set(0, 0.066, -0.045);
    this.cockpitRpmBar.rotation.x = -0.52;
    steerHead.add(this.cockpitRpmBar);

    // First-person helmet eye anchor right above tank looking over TFT dash, handlebars & road!
    this.cockpitEyeAnchor.position.set(0, 1.24, -0.02);
    this.bodyTiltGroup.add(this.cockpitEyeAnchor);

    // 3. Rounded MotoGP Slick Tires (TorusGeometry so leaning 50 deg in corners shows true curved tire profile!)
    const buildMotoWheel = (radius: number, tubeR: number, zPos: number, isFront: boolean) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, radius, zPos);

      const spinGroup = new THREE.Group();
      const slickGeo = new THREE.TorusGeometry(radius - tubeR, tubeR, 14, 28);
      slickGeo.rotateY(Math.PI / 2);
      const tire = new THREE.Mesh(slickGeo, tireMat);
      tire.castShadow = true;
      spinGroup.add(tire);

      const rimR = radius - tubeR * 0.92;
      const rimWidth = tubeR * 1.35;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, rimWidth + 0.03, 12), darkTrimMat);
      hub.rotation.z = Math.PI / 2;
      spinGroup.add(hub);

      // Gold anodized rim-stripe rings on both sides
      const ringGeo = new THREE.TorusGeometry(rimR, 0.011, 8, 24);
      ringGeo.rotateY(Math.PI / 2);
      for (const sx of [-rimWidth * 0.48, rimWidth * 0.48]) {
        const ring = new THREE.Mesh(ringGeo, goldForkMat);
        ring.position.x = sx;
        spinGroup.add(ring);
      }

      // 6 Y-style alloy spokes
      const spokeGeo = new THREE.BoxGeometry(rimWidth * 0.72, rimR * 1.88, 0.026);
      for (let s = 0; s < 3; s++) {
        const sp = new THREE.Mesh(spokeGeo, darkTrimMat);
        sp.rotation.x = (s * Math.PI) / 3;
        spinGroup.add(sp);
      }

      // Drilled metallic brake discs (dual front discs, single right rear disc + gold left sprocket)
      const discGeo = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.012, 18);
      discGeo.rotateZ(Math.PI / 2);
      if (isFront) {
        for (const sx of [-0.058, 0.058]) {
          const d = new THREE.Mesh(discGeo, discMat);
          d.position.x = sx;
          spinGroup.add(d);
          const cal = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.085, 0.055), caliperMat);
          cal.position.set(sx * 1.12, 0.04, 0.11);
          pivot.add(cal);
        }
        // Sculpted painted front fender hugging the slick tire
        const fender = new THREE.Mesh(new THREE.BoxGeometry(tubeR * 2.15, 0.045, 0.28), paintMat);
        fender.position.set(0, radius - 0.015, -0.03);
        fender.rotation.x = 0.22;
        pivot.add(fender);
      } else {
        const rearDisc = new THREE.Mesh(discGeo, discMat);
        rearDisc.position.x = 0.075;
        spinGroup.add(rearDisc);
        const sprocket = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, 0.012, 16),
          goldForkMat
        );
        sprocket.rotation.z = Math.PI / 2;
        sprocket.position.x = -0.078;
        spinGroup.add(sprocket);
      }

      pivot.add(spinGroup);
      // Add inside bodyTiltGroup so BOTH wheels lean 50 deg together with the bike frame!
      this.bodyTiltGroup.add(pivot);
      return { pivot, spinGroup };
    };

    const frontW = buildMotoWheel(frontR, 0.058, -0.70, true);
    const rearW = buildMotoWheel(rearR, 0.084, 0.70, false);

    // Populate the 4-slot suspension arrays (2 front + 2 rear contact samples along centerline)
    this.wheelPivots.push(frontW.pivot, frontW.pivot, rearW.pivot, rearW.pivot);
    this.wheelBaseY.push(frontR, frontR, rearR, rearR);
    this.wheelLocalCoords.push([0, -0.70], [0, -0.70], [0, 0.70], [0, 0.70]);
    this.wheelMeshes.push(frontW.spinGroup, rearW.spinGroup, rearW.spinGroup, rearW.spinGroup);
    this.frontWheelPivots.push(frontW.pivot);

    // 4. Articulated Rider Seated in Sportbike Tuck (leans body & flares inside knee into corners!)
    const rider = new THREE.Group();
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 });
    const jacketAccentMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: '#244c8a', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#6b3a1e', roughness: 0.45 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55 });

    // Rider hips on saddle
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.22), jeansMat);
    pelvis.position.set(0, 0.84, 0.24);
    pelvis.castShadow = true;
    rider.add(pelvis);

    // Forward-pitched rider torso & shoulders over fuel tank
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.89, 0.22);
    torsoPivot.rotation.x = -0.62; // sporty 35 deg forward lean toward handlebars
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.145, 0.44, 12), jacketMat);
    torso.scale.set(1.12, 1.0, 0.78);
    torso.position.set(0, 0.22, 0);
    torso.castShadow = true;
    const backProtector = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.05), jacketAccentMat);
    backProtector.position.set(0, 0.24, 0.10);
    torsoPivot.add(torso, backProtector);

    // Full-face aerodynamic helmet (kept upright relative to horizon pitch so rider looks down the street!)
    const helmetGroup = new THREE.Group();
    helmetGroup.position.set(0, 0.49, -0.02);
    helmetGroup.rotation.x = 0.54;
    const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 14), paintMat);
    helmetShell.scale.set(0.92, 1.0, 1.12);
    helmetShell.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 14, 10, -Math.PI * 0.82, Math.PI * 0.64, Math.PI * 0.28, Math.PI * 0.32),
      glassMat
    );
    visor.scale.set(0.93, 1.0, 1.13);
    helmetGroup.add(helmetShell, visor);
    torsoPivot.add(helmetGroup);

    // Rider arms reaching forward to grip the clip-on handlebars
    for (const sx of [-1, 1]) {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.28, 10), jacketMat);
      upperArm.position.set(sx * 0.19, 0.33, -0.10);
      upperArm.rotation.x = -0.65;
      upperArm.rotation.z = sx * -0.18;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.035, 0.26, 10), jacketAccentMat);
      forearm.position.set(sx * 0.22, 0.24, -0.31);
      forearm.rotation.x = -1.15;
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.040, 8, 8), gloveMat);
      glove.position.set(sx * 0.23, 0.18, -0.44);
      torsoPivot.add(upperArm, forearm, glove);
    }
    rider.add(torsoPivot);

    // Rider legs hugging the tank with rearset footpegs (articulated at hip so inside knee flares out in corners!)
    for (const sx of [-1, 1]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(sx * 0.13, 0.83, 0.22);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 10), jeansMat);
      thigh.position.set(sx * 0.035, -0.10, -0.14);
      thigh.rotation.x = -1.02;
      thigh.castShadow = true;

      const kneeSlider = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), jacketAccentMat);
      kneeSlider.position.set(sx * 0.052, -0.19, -0.28);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.33, 10), jeansMat);
      shin.position.set(sx * 0.045, -0.33, -0.16);
      shin.rotation.x = 0.68;

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.065, 0.20), shoeMat);
      boot.position.set(sx * 0.045, -0.46, -0.09);

      legPivot.add(thigh, kneeSlider, shin, boot);
      rider.add(legPivot);
      if (sx < 0) this.motoLeftLeg = legPivot;
      else this.motoRightLeg = legPivot;
    }

    rider.visible = false; // Shown automatically when player mounts the moto!
    this.motoRiderGroup = rider;
    this.bodyTiltGroup.add(rider);
    this.rollAngle = 0.11; // Rests on left kickstand while parked
  }

  private buildMesh(preset: VehiclePreset, customColor?: string) {
    const isSuv = preset === 'suv';
    const isTaxi = preset === 'taxi';
    const isSuper = preset === 'supercar';

    // True compact European city-car proportions so the car fits cleanly inside Badalona's narrow lanes!
    const bodyW = isSuv ? 1.66 : isTaxi ? 1.56 : 1.62;
    const bodyL = isSuper ? 3.85 : isSuv ? 3.8 : 3.68;
    const bodyH = isSuper ? 0.38 : isSuv ? 0.58 : 0.44;
    const cabinH = isSuper ? 0.34 : isSuv ? 0.52 : 0.44;
    this.wheelRadius = isSuv ? 0.34 : 0.29;
    const wheelR = this.wheelRadius;

    const mainColor =
      customColor || (isSuper ? '#dc2626' : isTaxi ? '#111827' : '#2563eb');

    // Showroom automotive clearcoat paint & glossy reflective tinted glass
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: mainColor,
      roughness: 0.2,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const yellowTaxiMat = new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      roughness: 0.24,
      metalness: 0.32,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#12151c',
      roughness: 0.52,
      metalness: 0.38,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#181c24',
      roughness: 0.32,
      metalness: 0.55,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.14,
      metalness: 0.94,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0a1624',
      roughness: 0.05,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
    });
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#fff7d6'),
      emissiveIntensity: 0.55,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      emissive: new THREE.Color('#ff1e1e'),
      emissiveIntensity: 0.45,
    });

    const baseY = wheelR * 0.82;
    const halfL = bodyL * 0.5;
    const cabinBottomY = baseY + bodyH;
    const cabinW = bodyW * (isSuper ? 0.76 : 0.82);
    const cabinL = isSuper ? bodyL * 0.44 : isSuv ? bodyL * 0.56 : bodyL * 0.48;
    const cabinZ = isSuper ? 0.14 : isSuv ? 0.16 : 0.1;

    // Helper: extrude a 2D side profile (x = +front .. -rear, y = height) across width with smooth bevels
    const extrudeSideProfile = (
      shape: THREE.Shape,
      width: number,
      bevelT = 0.05,
      bevelS = 0.04
    ) => {
      const innerW = Math.max(0.05, width - bevelT * 2);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: innerW,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: bevelS,
        bevelSegments: 3,
      });
      geo.translate(0, 0, -innerW * 0.5);
      geo.rotateY(Math.PI / 2); // +shapeX -> -Z (front), +shapeY -> +Y (up), depth -> X (left..right)
      geo.computeVertexNormals();
      return geo;
    };

    // 1. Sculpted Aerodynamic Lower Body Silhouette (no more boxy rectangles!)
    const bodyShape = new THREE.Shape();
    if (isSuper) {
      bodyShape.moveTo(halfL, baseY + 0.05); // aggressive low nose lip
      bodyShape.lineTo(halfL * 0.96, baseY + bodyH * 0.62); // nose tip
      bodyShape.quadraticCurveTo(halfL * 0.68, baseY + bodyH * 0.88, halfL * 0.34, cabinBottomY); // sleek hood
      bodyShape.lineTo(-halfL * 0.38, cabinBottomY + 0.04); // rising sport beltline
      bodyShape.quadraticCurveTo(-halfL * 0.72, cabinBottomY + 0.08, -halfL * 0.98, cabinBottomY + 0.02); // rear haunch
      bodyShape.lineTo(-halfL, baseY + 0.11); // Kammback tail
      bodyShape.lineTo(-halfL * 0.84, baseY + 0.03); // diffuser undercut
      bodyShape.lineTo(halfL * 0.88, baseY + 0.02); // flat underbody
      bodyShape.closePath();
    } else if (isSuv) {
      bodyShape.moveTo(halfL, baseY + 0.08);
      bodyShape.lineTo(halfL * 0.95, cabinBottomY - 0.06);
      bodyShape.lineTo(halfL * 0.42, cabinBottomY);
      bodyShape.lineTo(-halfL * 0.94, cabinBottomY);
      bodyShape.lineTo(-halfL, baseY + 0.12);
      bodyShape.lineTo(halfL * 0.9, baseY + 0.06);
      bodyShape.closePath();
    } else {
      bodyShape.moveTo(halfL, baseY + 0.06);
      bodyShape.lineTo(halfL * 0.94, baseY + bodyH * 0.76);
      bodyShape.lineTo(halfL * 0.38, cabinBottomY);
      bodyShape.lineTo(-halfL * 0.94, cabinBottomY + 0.02);
      bodyShape.lineTo(-halfL, baseY + 0.1);
      bodyShape.lineTo(halfL * 0.88, baseY + 0.04);
      bodyShape.closePath();
    }

    const sculptedBody = new THREE.Mesh(
      extrudeSideProfile(bodyShape, bodyW, 0.055, 0.038),
      paintMat
    );
    sculptedBody.castShadow = true;
    sculptedBody.receiveShadow = true;
    this.bodyTiltGroup.add(sculptedBody);

    // Sculpted sport hood power-dome & side aero intakes on supercar
    if (isSuper) {
      const hoodDome = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.42, 0.035, bodyL * 0.24), paintMat);
      hoodDome.position.set(0, cabinBottomY - 0.04, -bodyL * 0.28);
      hoodDome.rotation.x = 0.12;
      this.bodyTiltGroup.add(hoodDome);

      for (const sx of [-bodyW * 0.502, bodyW * 0.502]) {
        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.035, bodyH * 0.56, 0.44), carbonMat);
        intake.position.set(sx, baseY + bodyH * 0.54, bodyL * 0.14);
        this.bodyTiltGroup.add(intake);
      }
    }

    // Carbon front splitter, side skirts & 4-fin rear racing diffuser
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.98, 0.045, 0.36), carbonMat);
    splitter.position.set(0, baseY + 0.015, -bodyL * 0.46);
    this.bodyTiltGroup.add(splitter);
    const skirts = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.05, 0.065, bodyL * 0.54), carbonMat);
    skirts.position.set(0, baseY + 0.035, 0.0);
    this.bodyTiltGroup.add(skirts);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, 0.13, 0.16), carbonMat);
    diffuser.position.set(0, baseY + 0.075, bodyL * 0.465);
    this.bodyTiltGroup.add(diffuser);
    for (const fx of [-0.26, -0.09, 0.09, 0.26]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.16), darkTrimMat);
      fin.position.set(fx, baseY + 0.07, bodyL * 0.485);
      this.bodyTiltGroup.add(fin);
    }

    // Quad / Dual chrome sport exhaust tips
    const exhaustGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.16, 10);
    exhaustGeo.rotateX(Math.PI / 2);
    const exhaustXs = isSuper ? [-0.46, -0.34, 0.34, 0.46] : [-0.38, 0.38];
    for (const sx of exhaustXs) {
      const tip = new THREE.Mesh(exhaustGeo, chromeMat);
      tip.position.set(sx, baseY + 0.085, bodyL * 0.495);
      this.bodyTiltGroup.add(tip);
    }

    // Classic Barcelona/Badalona AMB Taxi yellow doors!
    if (isTaxi) {
      const doorStripe = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW + 0.025, bodyH * 0.92, bodyL * 0.44),
        yellowTaxiMat
      );
      doorStripe.position.set(0, baseY + bodyH * 0.5, 0.04);
      this.bodyTiltGroup.add(doorStripe);
    }

    // 2. Seamless Extruded Glass Canopy + Flush Painted Roof & A/B/C Pillars (zero sticking-out glass boxes!)
    const glassShape = new THREE.Shape();
    const roofTopY = cabinBottomY + cabinH;
    if (isSuper) {
      // Flowing fastback coupe canopy: raked windshield -> curved roof -> fastback rear glass
      glassShape.moveTo(halfL * 0.33, cabinBottomY - 0.03);
      glassShape.lineTo(halfL * 0.03, roofTopY);
      glassShape.quadraticCurveTo(-halfL * 0.14, roofTopY + 0.03, -halfL * 0.30, roofTopY - 0.01);
      glassShape.lineTo(-halfL * 0.68, cabinBottomY + 0.02);
      glassShape.closePath();
    } else if (isSuv) {
      glassShape.moveTo(halfL * 0.38, cabinBottomY - 0.02);
      glassShape.lineTo(halfL * 0.18, roofTopY);
      glassShape.lineTo(-halfL * 0.72, roofTopY);
      glassShape.lineTo(-halfL * 0.88, cabinBottomY - 0.01);
      glassShape.closePath();
    } else {
      glassShape.moveTo(halfL * 0.34, cabinBottomY - 0.02);
      glassShape.lineTo(halfL * 0.12, roofTopY);
      glassShape.lineTo(-halfL * 0.44, roofTopY);
      glassShape.lineTo(-halfL * 0.70, cabinBottomY - 0.01);
      glassShape.closePath();
    }

    const glassCanopy = new THREE.Mesh(
      extrudeSideProfile(glassShape, cabinW, 0.04, 0.025),
      glassMat
    );
    glassCanopy.castShadow = true;
    this.bodyTiltGroup.add(glassCanopy);

    // Flush painted roof skin sitting cleanly atop the glass canopy
    const roofShape = new THREE.Shape();
    if (isSuper) {
      roofShape.moveTo(halfL * 0.05, roofTopY - 0.025);
      roofShape.quadraticCurveTo(-halfL * 0.13, roofTopY + 0.042, -halfL * 0.32, roofTopY - 0.015);
      roofShape.lineTo(-halfL * 0.34, roofTopY - 0.045);
      roofShape.lineTo(halfL * 0.03, roofTopY - 0.05);
      roofShape.closePath();
    } else if (isSuv) {
      roofShape.moveTo(halfL * 0.19, roofTopY - 0.02);
      roofShape.lineTo(halfL * 0.17, roofTopY + 0.025);
      roofShape.lineTo(-halfL * 0.73, roofTopY + 0.025);
      roofShape.lineTo(-halfL * 0.74, roofTopY - 0.02);
      roofShape.closePath();
    } else {
      roofShape.moveTo(halfL * 0.13, roofTopY - 0.02);
      roofShape.lineTo(halfL * 0.11, roofTopY + 0.025);
      roofShape.lineTo(-halfL * 0.45, roofTopY + 0.025);
      roofShape.lineTo(-halfL * 0.46, roofTopY - 0.02);
      roofShape.closePath();
    }
    const roofSkin = new THREE.Mesh(
      extrudeSideProfile(roofShape, cabinW * 0.94, 0.03, 0.015),
      paintMat
    );
    this.bodyTiltGroup.add(roofSkin);

    // Painted exterior A-pillars, B-pillars & C-pillars framing the flush side windows
    const exteriorPillarGroup = new THREE.Group();
    const addExteriorPillar = (
      xTop: number,
      yTop: number,
      xBot: number,
      yBot: number,
      thick: number,
      mat: THREE.Material
    ) => {
      const zTop = -xTop;
      const zBot = -xBot;
      const len = Math.hypot(yTop - yBot, zTop - zBot);
      const tilt = Math.atan2(zTop - zBot, yTop - yBot);
      for (const sx of [-cabinW * 0.485, cabinW * 0.485]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.036, len, thick), mat);
        p.position.set(sx, (yTop + yBot) * 0.5, (zTop + zBot) * 0.5);
        p.rotation.x = tilt;
        exteriorPillarGroup.add(p);
      }
    };

    if (isSuper) {
      addExteriorPillar(halfL * 0.03, roofTopY - 0.01, halfL * 0.32, cabinBottomY, 0.048, paintMat); // A-pillar
      addExteriorPillar(-halfL * 0.11, roofTopY, -halfL * 0.13, cabinBottomY + 0.01, 0.04, darkTrimMat); // B-pillar
      addExteriorPillar(-halfL * 0.29, roofTopY - 0.01, -halfL * 0.65, cabinBottomY + 0.02, 0.075, paintMat); // C-pillar
    } else if (isSuv) {
      addExteriorPillar(halfL * 0.18, roofTopY, halfL * 0.37, cabinBottomY, 0.05, paintMat);
      addExteriorPillar(-halfL * 0.18, roofTopY, -halfL * 0.18, cabinBottomY, 0.045, darkTrimMat);
      addExteriorPillar(-halfL * 0.71, roofTopY, -halfL * 0.86, cabinBottomY, 0.07, paintMat);
    } else {
      addExteriorPillar(halfL * 0.12, roofTopY, halfL * 0.33, cabinBottomY, 0.048, paintMat);
      addExteriorPillar(-halfL * 0.14, roofTopY, -halfL * 0.14, cabinBottomY, 0.042, darkTrimMat);
      addExteriorPillar(-halfL * 0.43, roofTopY, -halfL * 0.68, cabinBottomY, 0.068, paintMat);
    }
    this.bodyTiltGroup.add(exteriorPillarGroup);
    this.exteriorCabinMeshes.push(glassCanopy, roofSkin, exteriorPillarGroup);

    // Aerodynamic wing mirrors on slim stalks
    for (const sx of [-bodyW * 0.535, bodyW * 0.535]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.10), paintMat);
      mirror.position.set(sx, cabinBottomY + 0.09, -halfL * 0.18);
      this.bodyTiltGroup.add(mirror);
    }

    // === FIRST-PERSON DRIVER COCKPIT INTERIOR (Left-hand drive, shown in Cockpit POV) ===
    this.buildCockpitInterior(bodyW, cabinW, cabinH, cabinL, cabinZ, cabinBottomY, darkTrimMat, chromeMat);

    if (isTaxi) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.14, 0.18),
        new THREE.MeshStandardMaterial({
          color: '#22c55e',
          emissive: new THREE.Color('#22c55e'),
          emissiveIntensity: 0.7,
        })
      );
      sign.position.set(0, cabinBottomY + cabinH + 0.07, cabinZ - 0.08);
      this.bodyTiltGroup.add(sign);
    }

    // Swan-neck carbon rear GT wing with side endplates!
    if (isSuper) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, 0.038, 0.22), carbonMat);
      wing.position.set(0, cabinBottomY + 0.25, bodyL * 0.43);
      wing.rotation.x = 0.08;
      wing.castShadow = true;
      this.bodyTiltGroup.add(wing);
      for (const sx of [-bodyW * 0.48, bodyW * 0.48]) {
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.26), carbonMat);
        endplate.position.set(sx, cabinBottomY + 0.24, bodyL * 0.43);
        this.bodyTiltGroup.add(endplate);
      }
      for (const sx of [-0.36, 0.36]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.10), carbonMat);
        strut.position.set(sx, cabinBottomY + 0.13, bodyL * 0.42);
        strut.rotation.x = -0.18;
        this.bodyTiltGroup.add(strut);
      }
    }

    // Aggressive front honeycomb grille, twin side air intakes & sleek angular LED headlights
    const grille = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.56, bodyH * 0.32, 0.06), darkTrimMat);
    grille.position.set(0, baseY + bodyH * 0.24, -bodyL * 0.495);
    this.bodyTiltGroup.add(grille);

    for (const sx of [-bodyW * 0.35, bodyW * 0.35]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.08), darkTrimMat);
      housing.position.set(sx, baseY + bodyH * 0.56, -bodyL * 0.485);
      housing.rotation.y = sx < 0 ? 0.18 : -0.18;
      this.bodyTiltGroup.add(housing);

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.085), this.headlightMat);
      hl.position.set(sx, baseY + bodyH * 0.57, -bodyL * 0.49);
      hl.rotation.y = sx < 0 ? 0.18 : -0.18;
      this.bodyTiltGroup.add(hl);
    }

    // Full-width sleek modern LED taillight blade with dark housing
    const rearHousing = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.90, 0.12, 0.06), darkTrimMat);
    rearHousing.position.set(0, baseY + bodyH * 0.68, bodyL * 0.485);
    this.bodyTiltGroup.add(rearHousing);
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.86, 0.055, 0.07), this.brakeLightMat);
    lightBar.position.set(0, baseY + bodyH * 0.69, bodyL * 0.49);
    this.bodyTiltGroup.add(lightBar);

    // Dual blue nitro exhaust flames (visible during double-W 300 km/h turbo!)
    const flameGeo = new THREE.ConeGeometry(0.11, 0.82, 7);
    flameGeo.rotateX(Math.PI / 2);
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
    });
    for (const sx of [-0.38, 0.38]) {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(sx, baseY + 0.09, bodyL * 0.5 + 0.38);
      flame.visible = false;
      this.bodyTiltGroup.add(flame);
      this.nitroFlames.push(flame);
    }

    // Fiery Orange-Yellow Anti-Lag / Shift Backfire Flames ("petardeo / lanzallamas") + ground flash light!
    const bfGeo = new THREE.ConeGeometry(0.16, 1.05, 7);
    bfGeo.rotateX(Math.PI / 2);
    const bfMat = new THREE.MeshBasicMaterial({
      color: '#ff6b1a',
      transparent: true,
      opacity: 0.95,
    });
    for (const sx of [-0.38, 0.38]) {
      const bf = new THREE.Mesh(bfGeo, bfMat);
      bf.position.set(sx, baseY + 0.09, bodyL * 0.5 + 0.48);
      bf.visible = false;
      this.bodyTiltGroup.add(bf);
      this.backfireFlames.push(bf);
    }
    this.backfireLight = new THREE.PointLight('#ff7722', 0, 9, 1.8);
    this.backfireLight.position.set(0, baseY + 0.15, bodyL * 0.5 + 0.55);
    this.bodyTiltGroup.add(this.backfireLight);

    for (const sx of [-0.52, 0.52]) {
      const spot = new THREE.SpotLight('#fff6d9', 0, 62, Math.PI * 0.24, 0.55, 1.4);
      spot.position.set(sx, baseY + bodyH * 0.56, -bodyL * 0.52);
      const target = new THREE.Object3D();
      target.position.set(sx * 0.8, 0.1, -bodyL * 0.52 - 24);
      this.bodyTiltGroup.add(target);
      spot.target = target;
      this.bodyTiltGroup.add(spot);
      this.spotLights.push(spot);
    }

    // Sculpted 5-spoke sport alloy wheels with dark tires, brake discs & stationary red brake calipers!
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.23, 22);
    wheelGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.88 });
    const barrelGeo = new THREE.CylinderGeometry(wheelR * 0.72, wheelR * 0.72, 0.238, 18);
    barrelGeo.rotateZ(Math.PI / 2);
    const rimRingGeo = new THREE.TorusGeometry(wheelR * 0.68, 0.016, 8, 22);
    rimRingGeo.rotateY(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.022, wheelR * 1.32, 0.034);
    const hubGeo = new THREE.CylinderGeometry(wheelR * 0.2, wheelR * 0.2, 0.252, 10);
    hubGeo.rotateZ(Math.PI / 2);
    const brakeDiscGeo = new THREE.CylinderGeometry(wheelR * 0.52, wheelR * 0.52, 0.025, 16);
    brakeDiscGeo.rotateZ(Math.PI / 2);
    const discMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.88 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.28, metalness: 0.4 });
    const caliperGeo = new THREE.BoxGeometry(0.055, wheelR * 0.42, wheelR * 0.26);

    const wheelCoords: [number, number, boolean][] = [
      [-bodyW * 0.48, -bodyL * 0.30, true],
      [bodyW * 0.48, -bodyL * 0.30, true],
      [-bodyW * 0.48, bodyL * 0.30, false],
      [bodyW * 0.48, bodyL * 0.30, false],
    ];

    for (const [wx, wz, isFront] of wheelCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelR, wz);
      const outerSign = Math.sign(wx);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const barrel = new THREE.Mesh(barrelGeo, darkTrimMat);
      const rimRing = new THREE.Mesh(rimRingGeo, chromeMat);
      rimRing.position.x = outerSign * 0.105;
      const hub = new THREE.Mesh(hubGeo, darkTrimMat);
      spinGroup.add(tire, barrel, rimRing, hub);

      // 5 sport alloy spokes on the outer face
      for (let s = 0; s < 5; s++) {
        const spoke = new THREE.Mesh(spokeGeo, chromeMat);
        spoke.position.x = outerSign * 0.102;
        spoke.rotation.x = (s * Math.PI) / 5;
        spinGroup.add(spoke);
      }

      // Metallic brake disc + stationary red sport brake caliper
      const disc = new THREE.Mesh(brakeDiscGeo, discMat);
      disc.position.x = outerSign * 0.055;
      spinGroup.add(disc);

      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(outerSign * 0.068, 0.02, isFront ? 0.08 : -0.08);
      pivot.add(caliper);

      pivot.add(spinGroup);
      this.root.add(pivot);
      this.wheelPivots.push(pivot);
      this.wheelBaseY.push(wheelR);
      this.wheelLocalCoords.push([wx, wz]);
      this.wheelMeshes.push(spinGroup);
      if (isFront) this.frontWheelPivots.push(pivot);
    }
  }

  private buildCockpitInterior(
    bodyW: number,
    cabinW: number,
    cabinH: number,
    cabinL: number,
    cabinZ: number,
    cabinBottomY: number,
    darkTrimMat: THREE.Material,
    chromeMat: THREE.Material
  ) {
    const interiorMat = new THREE.MeshStandardMaterial({
      color: '#11161f',
      roughness: 0.78,
      metalness: 0.18,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#1c222d',
      roughness: 0.62,
      metalness: 0.12,
    });
    const redStripeMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const screenMat = new THREE.MeshBasicMaterial({ color: '#0f2942' });

    const driverX = -cabinW * 0.24;
    const eyeY = cabinBottomY + Math.max(0.34, cabinH * 0.88);
    const eyeZ = cabinZ - 0.04;
    const dashZ = eyeZ - 0.62;
    const dashY = eyeY - 0.27;
    const roofY = eyeY + 0.26;

    // Driver eye anchor inside bodyTiltGroup so camera moves with suspension, pitch, roll & jumps!
    this.cockpitEyeAnchor.position.set(driverX, eyeY, eyeZ);
    this.bodyTiltGroup.add(this.cockpitEyeAnchor);

    // Sleek low-profile dashboard (leaves top 70% of viewport completely open for the road!)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.98, 0.11, 0.30), interiorMat);
    dash.position.set(0, dashY, dashZ);
    this.cockpitGroup.add(dash);

    // Compact driver instrument cluster hood + digital display
    const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.15), leatherMat);
    binnacle.position.set(driverX, dashY + 0.068, dashZ + 0.03);
    this.cockpitGroup.add(binnacle);

    const clusterBg = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.052), screenMat);
    clusterBg.position.set(driverX, dashY + 0.068, dashZ + 0.107);
    this.cockpitGroup.add(clusterBg);

    // Live glowing cockpit RPM bar inside the instrument cluster
    this.cockpitRpmMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    this.cockpitRpmBar = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.015), this.cockpitRpmMat);
    this.cockpitRpmBar.position.set(driverX, dashY + 0.078, dashZ + 0.109);
    this.cockpitGroup.add(this.cockpitRpmBar);

    // Low center console + sleek infotainment screen + gear shifter
    const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.58), interiorMat);
    centerConsole.position.set(0, dashY - 0.06, dashZ + 0.36);
    this.cockpitGroup.add(centerConsole);

    const navScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.075),
      new THREE.MeshBasicMaterial({ color: '#164e63' })
    );
    navScreen.position.set(0, dashY + 0.065, dashZ + 0.13);
    navScreen.rotation.x = -0.15;
    this.cockpitGroup.add(navScreen);

    const shifterStick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.09, 8), chromeMat);
    shifterStick.position.set(0, dashY + 0.02, dashZ + 0.36);
    this.cockpitGroup.add(shifterStick);
    const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), leatherMat);
    shifterKnob.position.set(0, dashY + 0.07, dashZ + 0.36);
    this.cockpitGroup.add(shifterKnob);

    // Left & right inner door sills
    for (const sx of [-bodyW * 0.45, bodyW * 0.45]) {
      const doorSill = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, cabinL * 0.82), interiorMat);
      doorSill.position.set(sx, dashY - 0.01, cabinZ);
      this.cockpitGroup.add(doorSill);
    }

    // Slim angled A-pillars framing the wide panoramic windshield
    const pillarTopZ = eyeZ - 0.34;
    const pillarBotZ = dashZ - 0.14;
    const pillarH = Math.hypot(roofY - dashY, pillarTopZ - pillarBotZ);
    const pillarTilt = Math.atan2(pillarTopZ - pillarBotZ, roofY - dashY);
    for (const sx of [-cabinW * 0.47, cabinW * 0.47]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.036, pillarH, 0.038), darkTrimMat);
      pillar.position.set(sx, (dashY + roofY) * 0.5, (pillarBotZ + pillarTopZ) * 0.5);
      pillar.rotation.x = pillarTilt;
      this.cockpitGroup.add(pillar);
    }

    // Slim interior roof header & compact rear-view mirror near top edge
    const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.96, 0.032, 0.07), interiorMat);
    roofHeader.position.set(0, roofY, pillarTopZ + 0.02);
    this.cockpitGroup.add(roofHeader);

    const rearViewMirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.038, 0.022), darkTrimMat);
    rearViewMirror.position.set(0, roofY - 0.048, pillarTopZ - 0.01);
    this.cockpitGroup.add(rearViewMirror);
    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.125, 0.028),
      new THREE.MeshBasicMaterial({ color: '#334155' })
    );
    mirrorGlass.position.set(0, roofY - 0.048, pillarTopZ + 0.004);
    this.cockpitGroup.add(mirrorGlass);

    // Compact motorsport steering wheel sitting naturally in the lower third of the view
    const wheelMount = new THREE.Group();
    wheelMount.position.set(driverX, eyeY - 0.225, eyeZ - 0.45);
    wheelMount.rotation.x = 0.24;

    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.22, 10), interiorMat);
    column.rotation.x = Math.PI / 2;
    column.position.set(0, 0, -0.13);
    wheelMount.add(column);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.013, 10, 28), leatherMat);
    this.steeringWheelSpin.add(rim);

    // Sleek red motorsport top-center marker at 12 o'clock
    const topStripe = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.027, 0.028), redStripeMat);
    topStripe.position.set(0, 0.112, 0);
    this.steeringWheelSpin.add(topStripe);

    // 3 metallic spokes + flush central hub
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.02, 0.012), chromeMat);
    spokeH.position.set(0, -0.006, 0);
    this.steeringWheelSpin.add(spokeH);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 0.012), chromeMat);
    spokeV.position.set(0, -0.055, 0);
    this.steeringWheelSpin.add(spokeV);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 14), interiorMat);
    hub.rotation.x = Math.PI / 2;
    this.steeringWheelSpin.add(hub);

    wheelMount.add(this.steeringWheelSpin);
    this.cockpitGroup.add(wheelMount);

    this.cockpitGroup.visible = false;
    this.bodyTiltGroup.add(this.cockpitGroup);
  }

  public setCockpitView(active: boolean) {
    if (this.cockpitViewActive === active) return;
    this.cockpitViewActive = active;
    if (this.isMoto) {
      if (this.motoRiderGroup) {
        this.motoRiderGroup.visible = this.occupied && !active;
      }
      return;
    }
    this.cockpitGroup.visible = active;
    for (const m of this.exteriorCabinMeshes) {
      m.visible = !active;
    }
  }

  public getCockpitCameraPose(outPos: THREE.Vector3, outQuat: THREE.Quaternion) {
    this.root.updateMatrixWorld(true);
    this.cockpitEyeAnchor.getWorldPosition(outPos);
    this.cockpitEyeAnchor.getWorldQuaternion(outQuat);
  }

  public setHeadlights(on: boolean) {
    this.headlightsOn = on;
    this.headlightMat.emissiveIntensity = on ? 2.4 : 0.25;
    for (const spot of this.spotLights) {
      spot.intensity = on ? 65 : 0;
    }
  }

  private triggerBackfire(doublePop = false) {
    this.backfireTimer = doublePop ? 0.2 : 0.14;
    this.backfireEvent = doublePop ? 'double' : 'single';
  }

  public shiftUp() {
    this.autoTransmission = false;
    if (this.gearNum < 6) {
      this.gearNum++;
      this.shiftCutTimer = this.isMoto ? 0.068 : 0.16;
      if (this.speed > 2.5) {
        this.pitchVel -= this.isMoto ? 0.45 : 0.78;
        this.triggerBackfire(false); // Quickshifter / anti-lag exhaust bark & pop on upshift!
      }
    }
  }

  public shiftDown() {
    if (this.autoTransmission) return;
    if (this.gearNum === -1) {
      // One step left past R enters 'A' (Automatic), matching the visual strip: A R N 1 2 3 4 5 6!
      this.setAutoTransmission(true);
      return;
    }
    if (this.gearNum > -1) {
      this.gearNum--;
      this.shiftCutTimer = 0.11;
      if (this.speed > 2.8 && this.gearNum >= 1) {
        this.pitchVel -= 0.65;
        this.rpm = Math.min(0.98, this.rpm + 0.16);
        this.triggerBackfire(true);
      }
    }
  }

  public setAutoTransmission(enabled: boolean) {
    this.autoTransmission = enabled;
    if (enabled && this.gearNum === 0) {
      this.gearNum = 1;
    }
  }

  public toggleSportMode(): boolean {
    this.sportMode = !this.sportMode;
    return this.sportMode;
  }

  /**
   * Speed-proportional obstacle impact:
   * - Slow speed (strength < 0.2): gentle bump & minor slowdown (~8-15%)
   * - High speed (strength >= 0.8..1.5): violent accident! Heavy slowdown (45-65%),
   *   hard nose-dive, off-center spin-out kick & chassis roll destabilization.
   */
  public applyObstacleImpact(strength: number, hitPos: THREE.Vector3) {
    const s = Math.min(1.5, Math.max(0.05, strength));
    // Slow = ~0.90 retained speed; fast accident = ~0.38..0.55 retained speed!
    const slowFactor = THREE.MathUtils.clamp(0.92 - s * 0.38, 0.36, 0.92);
    this.velX *= slowFactor;
    this.velZ *= slowFactor;
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);
    this.speed = this.velX * fx + this.velZ * fz;
    this.lateralSpeed = this.velX * rx + this.velZ * rz;

    // Suspension nose-dive & chassis jolt proportional to crash energy
    this.pitchVel -= Math.min(3.4, 0.2 + s * 2.1);

    // Off-center bumper hit imparts spin-out yaw & at high speed even a body roll jolt!
    const relX = hitPos.x - this.position.x;
    const relZ = hitPos.z - this.position.z;
    const side = relX * rx + relZ * rz;
    const sideSign = side >= 0 ? 1 : -1;
    this.yawRate -= sideSign * Math.min(3.6, s * 1.9);
    if (s > 0.75) {
      this.rollVel += sideSign * Math.min(4.2, (s - 0.65) * 3.4);
    }
  }

  /**
   * GTA-style car recovery (R key): flips an overturned/rolled car back onto all 4 wheels,
   * preserving the exact transmission mode (Automatic or Manual) the player was using!
   */
  public resetUpright(elevation: ElevationService) {
    const restoreAuto = this.preFlipAutoMode !== null ? this.preFlipAutoMode : this.autoTransmission;
    this.preFlipAutoMode = null;
    const groundY = elevation.getHeight(this.position.x, this.position.z) + 0.55;
    this.position.y = Math.max(this.position.y + 0.6, groundY + 0.35);
    this.prevGroundY = this.position.y;
    this.flipped = false;
    this.tumbling = false;
    this.airborne = false;
    this.rollAngle = 0;
    this.rollVel = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.heaveVel = 0;
    this.heaveOffset = 0;
    this.velX = 0;
    this.velZ = 0;
    this.speed = 0;
    this.lateralSpeed = 0;
    this.yawRate = 0;
    this.autoTransmission = restoreAuto;
    if (restoreAuto || this.isMoto) {
      this.gearNum = 1;
      this.gear = '1';
    }
  }

  public placeAt(x: number, z: number, heading: number, elevation: ElevationService) {
    const startY = elevation.getHeight(x, z) + 0.50;
    this.position.set(x, startY, z);
    this.prevGroundY = startY;
    this.heading = heading;
    this.velX = 0;
    this.velZ = 0;
    this.speed = 0;
    this.lateralSpeed = 0;
    this.yawRate = 0;
    this.gearNum = 1;
    this.gear = '1';
    this.heaveOffset = 0;
    this.heaveVel = 0;
    this.airborne = false;
    this.flipped = false;
    this.tumbling = false;
    this.crashIntensity = 0;
    this.pitchAngle = 0;
    this.pitchVel = 0;
    this.rollAngle = this.isMoto && !this.occupied ? 0.11 : 0;
    this.rollVel = 0;
    this.syncTransform(elevation, 0, this.rollAngle, 1);
  }

  public update(
    dt: number,
    input: VehicleInput,
    elevation: ElevationService,
    collider: SpatialGrid,
    surfaceSampler?: SurfaceHeightSampler
  ) {
    const clampedDt = Math.min(dt, 0.05);

    // Local forward (-Z) and right (+X) unit vectors in world XZ
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    // Decompose true 2D world velocity into car-local forward & lateral components!
    let vForward = this.velX * fx + this.velZ * fz;
    let vLateral = this.velX * rx + this.velZ * rz;

    const motoWheelieCmd = Boolean(
      this.isMoto && input.wheelie && input.throttle > 0.25 && vForward > 1.8 && !input.handbrake && !this.airborne && !this.flipped
    );
    const effHandbrake = Boolean(input.handbrake);

    const turboOn = Boolean(this.sportMode && input.turbo && input.throttle > 0.1 && !effHandbrake);
    this.turboActive = turboOn;
    const modeAccelMult = this.sportMode ? 1.0 : this.isMoto ? 0.68 : 0.48;
    const modeMaxSpeed = this.isMoto
      ? this.maxSpeed // 6th gear reaches 400 km/h (111.15 m/s); Sport & Turbo reach it much faster!
      : this.sportMode
        ? this.maxSpeed
        : Math.min(this.maxSpeed, 44.5);
    const effMaxSpeed = turboOn
      ? this.preset === 'moto'
        ? 111.2 // 400 km/h hypersport ceiling in 6th gear!
        : this.preset === 'supercar'
          ? 84.2 // ~303 km/h double-W Turbo in Sport!
          : this.maxSpeed * 1.35
      : modeMaxSpeed;

    // Speed-sensitive steering angle (responsive at low speed, rock-solid planted at 400 km/h)
    const speedRatio = Math.min(1, Math.abs(vForward) / effMaxSpeed);
    const maxSteer = THREE.MathUtils.lerp(
      this.isMoto ? 0.74 : 0.68,
      this.isMoto ? 0.11 : 0.16,
      Math.pow(speedRatio, 0.66)
    );
    const targetSteer = input.steer * maxSteer;
    this.steerAngle = THREE.MathUtils.lerp(
      this.steerAngle,
      targetSteer,
      Math.min(1, clampedDt * (effHandbrake ? 12.5 : this.isMoto ? 13.5 : 11.5))
    );

    // Manual gearbox longitudinal acceleration, 2-phase shift nose-dive -> squat re-engagement!
    if (this.crashCooldown > 0) this.crashCooldown -= clampedDt;
    const prevShiftTimer = this.shiftCutTimer;
    if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - clampedDt);
    // Phase 2: the instant clutch re-engages while on throttle, rear squats and nose lifts back up!
    if (prevShiftTimer > 0 && this.shiftCutTimer === 0 && input.throttle > 0.2 && this.gearNum >= 1) {
      this.pitchVel += 0.42;
    }

    let longAccel = 0;
    const groundedFactor = this.airborne || this.flipped || this.tumbling ? 0.0 : 1.0;
    const clutchFactor = this.shiftCutTimer > 0 ? 0.0 : 1.0;
    const gearTable = this.isMoto ? Vehicle.MOTO_GEAR_MAX_MS : Vehicle.GEAR_MAX_MS;
    const torqueTable = this.isMoto ? Vehicle.MOTO_GEAR_TORQUE : Vehicle.GEAR_TORQUE;
    const gearScale =
      this.preset === 'moto'
        ? 1.0
        : this.preset === 'supercar'
          ? 1.0
          : this.preset === 'taxi'
            ? 0.76
            : 0.72;

    // Automatic transmission: W = forward (1..6), S = brake when moving forward / reverse (R) when stopped or reversing!
    if (this.autoTransmission) {
      if (input.brake > 0.1 && vForward <= 0.6 && input.throttle < 0.1) {
        this.gearNum = -1;
      } else if (input.throttle > 0.1 && vForward >= -0.6) {
        if (this.gearNum <= 0) this.gearNum = 1;
        const upRatio = this.isMoto ? 0.94 : this.sportMode ? 0.90 : 0.74;
        const upSpeed = gearTable[this.gearNum] * gearScale * upRatio;
        if (this.gearNum < 6 && vForward >= upSpeed) {
          this.gearNum++;
          this.shiftCutTimer = this.isMoto ? 0.065 : 0.14;
          this.pitchVel -= this.sportMode ? 0.62 : 0.36;
          if (this.sportMode || this.isMoto) {
            this.triggerBackfire(false); // Quickshifter bark on Moto & anti-lag pop in Sport!
          }
        }
      }
      if (this.gearNum > 1) {
        const downRatio = this.isMoto ? 0.76 : this.sportMode ? 0.72 : 0.62;
        const downSpeed = gearTable[this.gearNum - 1] * gearScale * downRatio;
        if (vForward < downSpeed) {
          this.gearNum--;
          // Auto-downshift rev-match blip + double-pop exhaust flames ("petardeo al reducir") in Sport!
          if (vForward > 4.5 && (this.sportMode || this.isMoto)) {
            this.pitchVel -= 0.45;
            this.rpm = Math.min(0.96, this.rpm + 0.15);
            this.triggerBackfire(true);
          }
        }
      }
    }

    // Overrun / lift-off deceleration burbles ("petardeo en retención" when releasing throttle at high RPM!)
    if (this.overrunCooldown > 0) this.overrunCooldown -= clampedDt;
    if (!this.airborne && this.gearNum >= 1 && this.rpm > 0.48 && vForward > 9) {
      if (this.wasThrottling && input.throttle === 0 && this.overrunCooldown <= 0) {
        // Immediate crackle on sudden throttle lift-off!
        this.triggerBackfire(true);
        this.overrunCooldown = 0.42;
      } else if (input.throttle === 0 && this.overrunCooldown <= 0 && Math.random() < clampedDt * 2.2) {
        // Occasional overrun exhaust pop while decelerating/braking in gear
        this.triggerBackfire(false);
        this.overrunCooldown = 0.48 + Math.random() * 0.35;
      }
    }
    this.wasThrottling = input.throttle > 0.2;

    const currentGearMax =
      this.gearNum >= 1
        ? Math.min(
            effMaxSpeed,
            gearTable[this.gearNum] * gearScale * (turboOn && !this.isMoto ? 1.05 : 1.0)
          )
        : 0;

    if (input.throttle > 0) {
      if (this.autoTransmission && vForward < -0.6) {
        // In Auto mode, pressing W while reversing brakes smoothly back to a stop
        longAccel += input.throttle * this.brakeForce * groundedFactor;
      } else if (this.gearNum === -1 && !this.autoTransmission) {
        if (vForward > -16) {
          longAccel -= input.throttle * this.accel * 0.65 * groundedFactor * clutchFactor;
        }
      } else if (this.gearNum >= 1) {
        if (vForward < currentGearMax) {
          const gearSpeedFrac = Math.max(0, vForward) / Math.max(1, currentGearMax);
          // Tall-gear low-RPM lugging penalty (trying to launch in 3rd..6th gear feels bogged until RPM climbs!)
          const lugThreshold = this.isMoto ? 0.34 : 0.25;
          const lugPenalty =
            this.gearNum >= 3 && gearSpeedFrac < lugThreshold
              ? (this.isMoto ? 0.18 : 0.28) + (this.isMoto ? 0.82 : 0.72) * (gearSpeedFrac / lugThreshold)
              : this.gearNum === 2 && gearSpeedFrac < 0.22
                ? 0.45 + 0.55 * (gearSpeedFrac / 0.22)
                : 1.0;
          // On Moto, power chokes off sharply right at the top 7% of the gear ("se ahoga al llegar al corte")!
          const topChoke =
            this.isMoto && gearSpeedFrac > 0.93
              ? Math.max(0, (1.0 - gearSpeedFrac) / 0.07)
              : 1.0;
          const gearTorque = torqueTable[this.gearNum];
          const turboMult = turboOn ? (this.isMoto ? 1.45 : 1.58) : 1.0;
          longAccel +=
            input.throttle *
            this.accel *
            modeAccelMult *
            gearTorque *
            lugPenalty *
            topChoke *
            turboMult *
            groundedFactor *
            clutchFactor;
        } else {
          // Hard fuel-cut choke at gear redline: ZERO speed gain until the rider upshifts!
          longAccel -= (this.isMoto ? 14.0 : 5.5) * groundedFactor;
          if (this.isMoto && !this.airborne) {
            // Subtle fuel-starvation bogging judder felt in the forks
            this.pitchVel += Math.sin(performance.now() * 0.055) * 0.22;
          }
          if (this.limiterPopCooldown <= 0) {
            this.triggerBackfire(false);
            this.limiterPopCooldown = this.isMoto ? 0.28 : 0.22;
          }
        }
      }
    }

    // Engine braking if speed exceeds current gear's mechanical redline (e.g. downshift or steep downhill in 1st gear)
    const overRevMargin = this.isMoto ? 0.05 : 1.5;
    if (!this.airborne && this.gearNum >= 1 && vForward > currentGearMax + overRevMargin) {
      longAccel -= Math.min(this.isMoto ? 28 : 14, (vForward - currentGearMax) * (this.isMoto ? 6.5 : 1.4));
    }

    // Progressive brake pedal modulation (0..1 over ~0.18s) so braking feels smooth & realistic instead of abrupt!
    const effBrakeForce = this.sportMode ? this.brakeForce : Math.min(this.brakeForce, 11.0);
    if (input.brake > 0) {
      this.brakeRamp = Math.min(1, this.brakeRamp + clampedDt * 5.5);
      const progBrake = input.brake * (0.35 + 0.65 * this.brakeRamp);
      if (this.autoTransmission) {
        if (vForward > 0.6) {
          longAccel -= progBrake * effBrakeForce * groundedFactor;
        } else if (vForward > -16) {
          // In Auto mode, holding S cleanly accelerates backwards in Reverse!
          longAccel -= input.brake * (this.accel * modeAccelMult * 0.68) * groundedFactor;
        }
      } else if (vForward > 1.0) {
        longAccel -= progBrake * effBrakeForce * groundedFactor;
      } else if (vForward < -1.0) {
        longAccel += progBrake * effBrakeForce * groundedFactor;
      } else {
        longAccel -= input.brake * (this.accel * modeAccelMult * 0.48) * groundedFactor;
      }
    } else {
      this.brakeRamp = 0;
    }

    // Real ICGC 2m LiDAR hill slope gravity (only pulls along slope while grounded)
    const hAhead = elevation.getHeight(this.position.x + fx * 2.4, this.position.z + fz * 2.4);
    const hBehind = elevation.getHeight(this.position.x - fx * 2.4, this.position.z - fz * 2.4);
    const slope = (hAhead - hBehind) / 4.8;
    if (!this.airborne) {
      longAccel -= slope * 18.5;
    }

    // Handbrake (Space) rear brake drag + drift initiation (on Moto, Space+W pulls a Wheelie instead!)
    if (effHandbrake && !this.airborne) {
      longAccel -= Math.sign(vForward) * Math.min(Math.abs(vForward) * 4.5, 11.5);
    }

    // Rolling resistance + quadratic aerodynamic drag (calibrated on Moto so 6th gear pulls all the way to 400 km/h!)
    const dragCoeff = this.isMoto
      ? turboOn
        ? 0.00062
        : 0.00086
      : turboOn
        ? 0.0014
        : 0.0024;
    const rollDrag = this.airborne ? 0.03 : this.isMoto ? 0.042 : 0.12;
    const aeroDrag = vForward * rollDrag + vForward * Math.abs(vForward) * dragCoeff;
    vForward += (longAccel - aeroDrag) * clampedDt;
    const minRevSpeed = this.isMoto && this.gearNum >= 1 ? -4.5 : -16;
    vForward = THREE.MathUtils.clamp(vForward, minRevSpeed, effMaxSpeed);

    // Hard mechanical gear ceiling on the motorcycle: holding W in 1st (18 km/h) or any gear NEVER creeps faster unless you upshift!
    if (this.isMoto && !this.airborne && this.gearNum >= 1 && input.throttle > 0.05 && vForward > currentGearMax) {
      vForward = currentGearMax;
    }

    if (
      !this.airborne &&
      input.throttle === 0 &&
      input.brake === 0 &&
      Math.abs(vForward) < 0.15 &&
      Math.abs(slope) < 0.025
    ) {
      vForward = 0;
    }

    // Yaw dynamics + Handbrake Drift (no tire turning while airborne — preserves mid-air trajectory!)
    const turnSign = vForward >= -0.05 ? 1 : -1;
    const turnAuthority = Math.min(1, Math.abs(vForward) / 3.5) * (this.airborne ? 0.08 : 1.0);
    const handbrakeYawBoost = effHandbrake ? 1.72 : 1.0;
    const yawGain = this.isMoto ? 3.05 : 2.75;
    const targetYawRate = this.steerAngle * yawGain * turnAuthority * handbrakeYawBoost * turnSign;
    this.yawRate = THREE.MathUtils.lerp(
      this.yawRate,
      targetYawRate,
      Math.min(1, clampedDt * (this.airborne ? 2.0 : effHandbrake ? 7.5 : 14.0))
    );
    this.heading += this.yawRate * clampedDt;

    const nfx = -Math.sin(this.heading);
    const nfz = -Math.cos(this.heading);
    const nrx = Math.cos(this.heading);
    const nrz = -Math.sin(this.heading);

    const preVelX = fx * vForward + rx * vLateral;
    const preVelZ = fz * vForward + rz * vLateral;
    let newForward = preVelX * nfx + preVelZ * nfz;
    let newLateral = preVelX * nrx + preVelZ * nrz;

    // High lateral tire grip on asphalt (still drops sharply with Space handbrake for clean drifts!)
    const latGrip = this.airborne
      ? 0.2
      : effHandbrake
        ? 1.55
        : this.baseGrip * (1.0 - speedRatio * 0.12);
    newLateral *= Math.exp(-latGrip * clampedDt);

    if (!this.airborne && effHandbrake && Math.abs(newForward) > 6 && Math.abs(input.steer) > 0.1) {
      newLateral -= input.steer * Math.abs(newForward) * 0.35 * clampedDt;
    }

    this.speed = newForward;
    this.lateralSpeed = newLateral;
    this.velX = nfx * newForward + nrx * newLateral;
    this.velZ = nfz * newForward + nrz * newLateral;
    const absLat = Math.abs(this.lateralSpeed);
    const absSpd = Math.abs(this.speed);
    this.drifting =
      !this.airborne &&
      ((absLat > 1.7 && absSpd > 5.0) ||
        (effHandbrake && absSpd > 4.2));
    this.driftIntensity = this.drifting
      ? Math.min(1, Math.max(absLat / 7.5, effHandbrake ? absSpd / 18 : 0))
      : 0;

    // Integrate world XZ position
    const nextX = this.position.x + this.velX * clampedDt;
    const nextZ = this.position.z + this.velZ * clampedDt;

    const bounds = elevation.getBounds();
    let clampedX = THREE.MathUtils.clamp(nextX, bounds.minX + 35, bounds.maxX - 35);
    let clampedZ = THREE.MathUtils.clamp(nextZ, bounds.minZ + 35, bounds.maxZ - 35);

    const nextH = elevation.getHeight(clampedX, clampedZ);
    if (nextH < 0.06) {
      clampedX = this.position.x;
      clampedZ = this.position.z;
      this.velX *= -0.25;
      this.velZ *= -0.25;
    }

    const colRadius = this.isMoto ? 0.52 : 1.05;
    const col = collider.resolveCircle(clampedX, clampedZ, colRadius);
    this.position.x = col.x;
    this.position.z = col.z;
    this.scraping = false;
    this.scrapeIntensity = 0;

    if (col.hit) {
      const vn = this.velX * col.nx + this.velZ * col.nz;
      const impactSpeed = vn < 0 ? -vn : 0;

      // Exact contact point on the wall/obstacle for continuous sparks & flash!
      const contactX = col.x - col.nx * colRadius;
      const contactY = this.position.y + 0.52;
      const contactZ = col.z - col.nz * colRadius;
      this.crashPoint.set(contactX, contactY, contactZ);
      this.crashNormal.set(col.nx, 0.22, col.nz).normalize();

      if (vn < 0) {
        // Realistic angled collision spin-out torque (tangent cross normal)
        const tangentDot = nfx * -col.nz + nfz * col.nx;
        this.yawRate += tangentDot * impactSpeed * 0.16;

        // Shallow angle graze slides smoothly along the wall (grinding sparks!); hard head-on bounces!
        const bounce = impactSpeed > 4.5 ? 1.28 : 1.02;
        this.velX -= bounce * vn * col.nx;
        this.velZ -= bounce * vn * col.nz;
        const wallDrag = impactSpeed > 4.5 ? 0.72 : 0.94;
        this.velX *= wallDrag;
        this.velZ *= wallDrag;

        if (impactSpeed > 5.5) {
          this.pitchVel -= Math.min(2.4, impactSpeed * 0.09);

          // High-speed motorcycle wall slam causes a lowside wipeout (recoverable with R!)
          const sideImpact = nrx * col.nx + nrz * col.nz;
          if (this.isMoto && impactSpeed > 15.0) {
            if (this.preFlipAutoMode === null) this.preFlipAutoMode = this.autoTransmission;
            this.tumbling = true;
            this.rollVel += (sideImpact >= 0 ? -1 : 1) * 5.8;
          } else if (!this.isMoto && impactSpeed > 12 && Math.abs(sideImpact) > 0.25) {
            const rollDir = sideImpact >= 0 ? -1 : 1;
            this.rollVel += rollDir * Math.min(4.8, (impactSpeed - 10) * 0.14 * Math.abs(sideImpact));
          }
        }
      }

      // Continuous wall-scraping sparks & metallic screech for as long as the car stays in contact!
      const slideSpeed = Math.hypot(this.velX, this.velZ);
      if (slideSpeed > 0.8 || impactSpeed > 1.2) {
        this.scraping = true;
        this.scrapeIntensity = Math.min(1, Math.max(0.28, Math.max(slideSpeed, impactSpeed) / 20));
      }

      // One-shot impact thud + big burst on initial slam
      if (impactSpeed > 2.2 && this.crashCooldown <= 0) {
        this.crashIntensity = Math.min(1, Math.max(0.25, impactSpeed / 26));
        this.crashCooldown = 0.24;
      }

      this.speed = this.velX * nfx + this.velZ * nfz;
    }

    // === 4-WHEEL SPRING-DAMPER SUSPENSION + 3D BRIDGES, UNDERGROUND TUNNELS & CURB PHYSICS ===
    const wheelHeights: number[] = [0, 0, 0, 0];
    let avgWheelGround = 0;
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = this.wheelLocalCoords[i];
      const wx = this.position.x + nrx * lx - nfx * lz;
      const wz = this.position.z + nrz * lx - nfz * lz;
      const gh = surfaceSampler
        ? surfaceSampler(wx, wz, this.position.y)
        : elevation.getHeight(wx, wz) + 0.50;
      wheelHeights[i] = gh;
      avgWheelGround += gh;
    }
    avgWheelGround *= 0.25;

    // === TRUE BALLISTIC GRAVITY, CREST JUMPS & LANDING SHOCK COMPRESSION ===
    const targetY = avgWheelGround;
    const groundRiseVel = clampedDt > 1e-4 ? (targetY - this.prevGroundY) / clampedDt : 0;
    this.prevGroundY = targetY;

    // Real gravity acceleration (heavy, authentic 16.5 m/s² feels weighty & punchy!)
    const GRAVITY = 16.5;

    if (this.airborne) {
      // Pure parabolic free-fall under real gravity
      this.heaveVel -= GRAVITY * clampedDt;
      this.position.y += this.heaveVel * clampedDt;

      // Touchdown check!
      if (this.position.y <= targetY) {
        const impactSpeed = -this.heaveVel;
        this.position.y = targetY;
        this.airborne = false;

        // Realistic landing shock compression & nose-dive thump!
        if (impactSpeed > 1.8) {
          this.heaveOffset = -Math.min(0.24, impactSpeed * 0.028);
          this.pitchVel -= Math.min(1.4, impactSpeed * 0.12);
          this.heaveVel = Math.min(2.2, impactSpeed * 0.18); // slight shock rebound
        } else {
          this.heaveVel = 0;
        }
      }
    } else {
      // Grounded: check if fast speed over a steep hill crest / sudden drop launches the car into the air!
      const predictedY = this.position.y + this.heaveVel * clampedDt - 0.5 * GRAVITY * clampedDt * clampedDt;
      const clearance = predictedY - targetY;

      if (clearance > 0.08 && (this.heaveVel > 0.6 || Math.abs(this.speed) > 16)) {
        // LAUNCH! Car leaves the ground preserving its real upward ramp velocity!
        this.airborne = true;
        this.heaveVel -= GRAVITY * clampedDt;
        this.position.y += this.heaveVel * clampedDt;
      } else {
        // Stay glued to slope, inheriting real terrain rise velocity so hitting a crest at 200 km/h launches upward!
        this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, clampedDt * 22));
        this.heaveVel = THREE.MathUtils.lerp(
          this.heaveVel,
          THREE.MathUtils.clamp(groundRiseVel, -12, 16),
          Math.min(1, clampedDt * 18)
        );
        // Smoothly recover any landing shock compression
        this.heaveOffset = THREE.MathUtils.lerp(this.heaveOffset, 0, Math.min(1, clampedDt * 11));
      }
    }

    // Move each of the 4 wheels independently: full droop (-0.14m) when airborne, hug curbs/bumps when grounded!
    for (let i = 0; i < 4; i++) {
      const wheelDelta = this.airborne
        ? -0.14
        : THREE.MathUtils.clamp(wheelHeights[i] - this.position.y, -0.16, 0.22);
      this.wheelPivots[i].position.y = THREE.MathUtils.lerp(
        this.wheelPivots[i].position.y,
        this.wheelBaseY[i] + wheelDelta,
        Math.min(1, clampedDt * 22)
      );
    }

    // Curb-induced differential roll & pitch (zeroed smoothly into aerodynamic nose-dip when airborne!)
    const curbRollTarget = this.airborne
      ? 0
      : ((wheelHeights[1] + wheelHeights[3]) - (wheelHeights[0] + wheelHeights[2])) * 0.18;
    const curbPitchTarget = this.airborne
      ? THREE.MathUtils.clamp(this.heaveVel * 0.028, -0.22, 0.24)
      : ((wheelHeights[0] + wheelHeights[1]) - (wheelHeights[2] + wheelHeights[3])) * 0.11;

    // === MOTORCYCLE CORNERING LEAN ("TUMBADA EN CURVAS") vs CAR ROLLOVER PHYSICS ===
    const lateralG = this.airborne || this.flipped ? 0 : this.speed * this.yawRate;
    let normRoll =
      (((this.rollAngle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const absRoll = Math.abs(normRoll);

    if (this.isMoto) {
      if (!this.tumbling && !this.flipped) {
        let targetLean = 0;
        if (!this.occupied && Math.abs(this.speed) < 0.25) {
          // Rests naturally at ~6.3 deg on its left kickstand when parked unoccupied!
          targetLean = 0.11;
        } else if (!this.airborne) {
          // True MotoGP centripetal lean INWARD into the turn: theta = atan(v * omega / g) + countersteer roll-in!
          const physLean = Math.atan2(lateralG, 13.0);
          const speedBlend = Math.min(1, Math.abs(this.speed) / 6.5);
          const fwdSign = this.speed >= -0.1 ? 1 : -1;
          const steerLean = this.steerAngle * speedBlend * 0.36 * fwdSign;
          const maxLean = this.sportMode ? 0.88 : 0.72; // ~50.4 deg in Sport, ~41.2 deg in Normal!
          targetLean = THREE.MathUtils.clamp(physLean * 1.15 + steerLean, -maxLean, maxLean);
        } else {
          // Gently level out slightly while flying through a jump
          targetLean = normRoll * 0.92;
        }
        const rollAccel = (targetLean - normRoll) * this.rollStiffness - this.rollVel * 12.2;
        this.rollVel += rollAccel * clampedDt;
        this.rollAngle += this.rollVel * clampedDt;

        // Animate rider leaning into the apex & flaring inside knee MotoGP-style!
        if (this.motoRiderGroup) {
          this.motoRiderGroup.position.x = -Math.sin(this.rollAngle) * 0.11;
          this.motoRiderGroup.rotation.z = this.rollAngle * 0.20;
          const leftKneeOut = Math.max(0, (this.rollAngle - 0.12) * 0.55);
          const rightKneeOut = Math.max(0, (-this.rollAngle - 0.12) * 0.55);
          if (this.motoLeftLeg) this.motoLeftLeg.rotation.z = -leftKneeOut;
          if (this.motoRightLeg) this.motoRightLeg.rotation.z = rightKneeOut;
        }
      } else {
        // Wiped out after a high-speed wall slam: slide onto side (~80 deg) until player presses R
        const sign = Math.sign(normRoll) || 1;
        const settleTarget = sign * 1.40;
        this.rollVel += (settleTarget - normRoll) * 16.0 * clampedDt;
        this.rollVel *= Math.exp(-4.2 * clampedDt);
        this.rollAngle += this.rollVel * clampedDt;
        if (!this.airborne) {
          this.velX *= Math.exp(-2.6 * clampedDt);
          this.velZ *= Math.exp(-2.6 * clampedDt);
          this.speed = this.velX * nfx + this.velZ * nfz;
          if (Math.abs(this.rollVel) < 0.35 && Math.abs(this.rollAngle) > 0.95) {
            this.flipped = true;
          }
        }
      }
    } else {
      const tippingAngle = this.preset === 'suv' ? 0.56 : 0.68; // ~32 deg (SUV) / ~39 deg (Supercar)
      if (absRoll < tippingAngle && !this.flipped) {
        // Below tipping point: proportional lean from lateral G + curb tilt; gravity restores back to 4 wheels!
        this.tumbling = absRoll > 0.42;
        const rawLean = -lateralG * (this.preset === 'suv' ? 0.0155 : 0.0115) + curbRollTarget * 1.35;
        const restoringFactor = Math.max(0.22, 1.0 - (absRoll / tippingAngle) * 0.72);
        const rollAccel = (rawLean - normRoll) * (this.rollStiffness * restoringFactor) - this.rollVel * 6.4;
        this.rollVel += rollAccel * clampedDt;
        this.rollAngle += this.rollVel * clampedDt;
      } else {
        if (!this.tumbling && !this.flipped && this.preFlipAutoMode === null) {
          this.preFlipAutoMode = this.autoTransmission;
        }
        this.tumbling = true;
        const sign = Math.sign(normRoll) || 1;
        const settleTarget = absRoll > 2.05 ? sign * Math.PI : sign * (Math.PI * 0.52);
        const gravPull = (settleTarget - normRoll) * 14.0;
        this.rollVel += gravPull * clampedDt;
        this.rollVel *= Math.exp((this.airborne ? -0.6 : -3.4) * clampedDt);
        this.rollAngle += this.rollVel * clampedDt;

        if (!this.airborne) {
          this.velX *= Math.exp(-2.2 * clampedDt);
          this.velZ *= Math.exp(-2.2 * clampedDt);
          this.speed = this.velX * nfx + this.velZ * nfz;

          if (Math.abs(this.rollVel) < 0.35 && absRoll > 1.1) {
            this.flipped = true;
          }
        }
      }
    }

    // Pitch spring-damper + Motorcycle Power Wheelie ("Caballito" with W+Space or full-throttle Sport launch!)
    let targetPitch = 0;
    this.wheelieActive = false;
    if (!this.flipped) {
      if (this.isMoto) {
        let wheelieBoost = 0;
        if (motoWheelieCmd && Math.abs(this.rollAngle) < 0.55) {
          // Intentional Space+W clutch-up Wheelie (~29 deg)!
          const speedFade = THREE.MathUtils.clamp(1.18 - this.speed / 65, 0.35, 1.0);
          wheelieBoost = 0.51 * input.throttle * speedFade;
        } else if (
          this.sportMode &&
          !this.airborne &&
          input.throttle > 0.78 &&
          (this.gearNum === 1 || this.gearNum === 2 || turboOn) &&
          Math.abs(this.rollAngle) < 0.35
        ) {
          // Natural torque front-wheel lift in 1st/2nd gear Sport acceleration!
          wheelieBoost = turboOn ? 0.26 : this.gearNum === 1 ? 0.22 : 0.12;
        }
        targetPitch = THREE.MathUtils.clamp(
          longAccel * 0.0052 + curbPitchTarget + wheelieBoost,
          -0.24,
          0.56
        );
        this.wheelieActive = this.pitchAngle > 0.16 && !this.airborne;
      } else {
        targetPitch = THREE.MathUtils.clamp(longAccel * 0.0038 + curbPitchTarget, -0.24, 0.24);
      }
    }
    const pitchStiff = this.isMoto ? 34 : 42;
    const pitchForce = (targetPitch - this.pitchAngle) * pitchStiff - this.pitchVel * 7.6;
    this.pitchVel += pitchForce * clampedDt;
    this.pitchAngle += this.pitchVel * clampedDt;

    // Realistic 850..8200 RPM calculation per engaged manual gear
    if (this.gearNum === -1) {
      this.gear = 'R';
      this.rpm = THREE.MathUtils.clamp(0.11 + (Math.abs(this.speed) / 16) * 0.85, 0.11, 0.98);
    } else if (this.gearNum === 0) {
      this.gear = 'N';
      const targetRpm = input.throttle > 0 ? 0.92 : 0.11;
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, clampedDt * 9));
    } else {
      this.gear = String(this.gearNum);
      const frac = Math.max(0, this.speed) / Math.max(1, currentGearMax);
      let baseRpm = 0.11 + frac * 0.89;
      if (this.isMoto && input.throttle > 0.05) {
        // Wet multi-plate motorcycle clutch slip on launch + free-rev surge during wheelies/jumps!
        const clutchSlipFloor = this.gearNum === 1 ? 0.11 + input.throttle * 0.28 : 0.11 + input.throttle * 0.14;
        const wheelieFreeRev = (this.wheelieActive || this.airborne) ? input.throttle * 0.18 : 0;
        baseRpm = Math.max(baseRpm, clutchSlipFloor) + wheelieFreeRev;
      }
      const targetRpm = this.shiftCutTimer > 0 ? Math.max(0.18, baseRpm * 0.84) : baseRpm;
      const rpmResponse = this.isMoto ? 26 : 18;
      this.rpm = THREE.MathUtils.lerp(
        this.rpm,
        THREE.MathUtils.clamp(targetRpm, 0.11, 1.0),
        Math.min(1, clampedDt * rpmResponse)
      );
    }
    this.rpmValue = this.isMoto
      ? Math.round(1300 + (this.rpm - 0.11) * (12200 / 0.89)) // 1,300 .. 13,500 RPM Supersport inline-4!
      : Math.round(850 + (this.rpm - 0.11) * (7350 / 0.89));

    // Flickering blue nitro exhaust flames during double-W turbo!
    for (const flame of this.nitroFlames) {
      flame.visible = turboOn;
      if (turboOn) {
        const flicker = 0.8 + Math.random() * 0.55;
        flame.scale.set(1, 1, flicker);
      }
    }

    // Fiery orange-yellow anti-lag / shift backfire flames + rear ground flash!
    if (this.limiterPopCooldown > 0) this.limiterPopCooldown -= clampedDt;
    if (this.backfireTimer > 0) {
      this.backfireTimer = Math.max(0, this.backfireTimer - clampedDt);
      const intensity = this.backfireTimer / 0.16;
      const flicker = 0.75 + Math.random() * 0.75;
      for (const bf of this.backfireFlames) {
        bf.visible = true;
        bf.scale.set(0.9 + Math.random() * 0.35, 0.9 + Math.random() * 0.35, flicker * Math.max(0.4, intensity));
      }
      this.backfireLight.intensity = 18 * intensity;
    } else {
      for (const bf of this.backfireFlames) bf.visible = false;
      this.backfireLight.intensity = 0;
    }

    this.brakeLightMat.emissiveIntensity =
      input.brake > 0.1 || input.handbrake ? 2.8 : this.headlightsOn ? 0.9 : 0.2;

    // Spin front wheels always; lock rear wheels visually when pulling handbrake!
    const wheelSpin = (this.speed * clampedDt) / this.wheelRadius;
    if (this.isMoto) {
      this.wheelMeshes[0].rotation.x -= wheelSpin;
      if (!effHandbrake) {
        this.wheelMeshes[2].rotation.x -= wheelSpin;
      }
      for (const p of this.frontWheelPivots) {
        p.rotation.y = this.steerAngle * 0.78;
      }
      if (this.motoHandlebarGroup) {
        this.motoHandlebarGroup.rotation.y = this.steerAngle * 0.72;
      }
      // Update live TFT RPM bar on the motorcycle triple clamp (visible in both 3rd & 1st person!)
      const rpmFrac = THREE.MathUtils.clamp((this.rpm - 0.11) / 0.89, 0.05, 1.0);
      this.cockpitRpmBar.scale.x = rpmFrac;
      if (this.turboActive) {
        this.cockpitRpmMat.color.set('#38bdf8');
      } else if (rpmFrac > 0.84) {
        this.cockpitRpmMat.color.set('#ef4444');
      } else if (rpmFrac > 0.62) {
        this.cockpitRpmMat.color.set('#f59e0b');
      } else {
        this.cockpitRpmMat.color.set('#22c55e');
      }
    } else {
      this.wheelMeshes[0].rotation.x -= wheelSpin;
      this.wheelMeshes[1].rotation.x -= wheelSpin;
      if (!effHandbrake) {
        this.wheelMeshes[2].rotation.x -= wheelSpin;
        this.wheelMeshes[3].rotation.x -= wheelSpin;
      }
      for (const p of this.frontWheelPivots) {
        p.rotation.y = this.steerAngle;
      }
      if (this.cockpitViewActive) {
        this.steeringWheelSpin.rotation.z = this.steerAngle * 2.8;
        const rpmFrac = THREE.MathUtils.clamp((this.rpm - 0.11) / 0.89, 0.05, 1.0);
        this.cockpitRpmBar.scale.x = rpmFrac;
        if (this.turboActive) {
          this.cockpitRpmMat.color.set('#38bdf8');
        } else if (rpmFrac > 0.84) {
          this.cockpitRpmMat.color.set('#ef4444');
        } else if (rpmFrac > 0.62) {
          this.cockpitRpmMat.color.set('#f59e0b');
        } else {
          this.cockpitRpmMat.color.set('#22c55e');
        }
      }
    }

    this.syncTransform(elevation, this.pitchAngle, this.rollAngle, clampedDt);
  }

  private syncTransform(
    elevation: ElevationService,
    pitch: number,
    roll: number,
    dt: number
  ) {
    this.root.position.copy(this.position);

    elevation.getNormal(this.position.x, this.position.z, this.tmpUp);
    this.tmpForward.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    this.tmpRight.crossVectors(this.tmpForward, this.tmpUp).normalize();
    this.tmpForward.crossVectors(this.tmpUp, this.tmpRight).normalize();

    this.tmpMat.makeBasis(
      this.tmpRight,
      this.tmpUp,
      this.tmpNormal.copy(this.tmpForward).negate()
    );
    this.targetQuat.setFromRotationMatrix(this.tmpMat);
    this.root.quaternion.slerp(this.targetQuat, Math.min(1, dt * 14));

    if (this.isMoto) {
      // Motorcycle leans cleanly around its rounded single-track tire crown; during a wheelie (pitch > 0)
      // it pivots around the REAR contact patch (z = +0.70) so the rear tire stays planted on the asphalt!
      const wipeoutLift = Math.abs(roll) > 1.0 ? (Math.abs(roll) - 1.0) * 0.36 : 0;
      const tireCrownLift = (1 - Math.cos(Math.min(1.0, Math.abs(roll)))) * 0.07;
      const wheelieY = pitch > 0.03 ? 0.70 * Math.sin(pitch) : 0;
      const wheelieZ = pitch > 0.03 ? 0.70 * (1 - Math.cos(pitch)) : 0;
      this.bodyTiltGroup.position.set(0, this.heaveOffset + tireCrownLift + wipeoutLift + wheelieY, wheelieZ);
      this.bodyTiltGroup.rotation.order = 'ZXY';
      this.bodyTiltGroup.rotation.x = pitch;
      this.bodyTiltGroup.rotation.z = roll;
    } else {
      // Lift body proportionally to |sin(roll)| so 4-wheel car pivots around outer tires / roof instead of clipping asphalt!
      const pivotLift = Math.abs(Math.sin(roll)) * 0.42 + (Math.cos(roll) < 0 ? (1 - Math.cos(roll)) * 0.28 : 0);
      this.bodyTiltGroup.position.y = this.heaveOffset + pivotLift;
      this.bodyTiltGroup.rotation.x = pitch;
      this.bodyTiltGroup.rotation.z = roll;
    }
  }
}
