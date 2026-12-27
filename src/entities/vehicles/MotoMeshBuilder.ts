import * as THREE from 'three';
import type { Vehicle } from '../Vehicle';

/**
 * Builds a 1:1 scale 1000cc Supersport Motorcycle with rounded slick tires, gold USD forks,
 * animated handlebars, live TFT RPM dash, Akrapovic exhaust + flames, kickstand & leaning rider!
 */
export function buildMotoMesh(this: Vehicle, customColor?: string) {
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
  this.reverseLightMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.08,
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

  // Split V-wing Superbike LED rear taillight blades protruding cleanly behind the MotoGP tail cowl
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.034, 0.055), this.brakeLightMat);
    wing.position.set(side * 0.064, 0.915, 0.855);
    wing.rotation.y = side * -0.28;
    wing.rotation.z = side * 0.24;
    this.bodyTiltGroup.add(wing);
  }
  const centerTail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.026, 0.055), this.brakeLightMat);
  centerTail.position.set(0, 0.905, 0.865);
  this.bodyTiltGroup.add(centerTail);

  const rearSpot = new THREE.SpotLight('#ff1e1e', 0, 14, Math.PI * 0.34, 0.75, 1.5);
  rearSpot.position.set(0, 0.90, 0.89);
  const rearTarget = new THREE.Object3D();
  rearTarget.position.set(0, 0.05, 7.5);
  this.bodyTiltGroup.add(rearTarget);
  rearSpot.target = rearTarget;
  this.bodyTiltGroup.add(rearSpot);
  this.tailLights.push(rearSpot);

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

