import * as THREE from 'three';
import type { Scene3dSpec } from './scene3dSpec.ts';
import {
  type AnimatedCharacterHandle,
  animateCharacterFrame,
  buildStylizedCharacter,
  disposeCharacterHandle,
} from './threeCharacterBuilder.ts';
import {
  createGrassGroundTexture,
  createPlanetTexture,
  createSignboardTexture,
} from './threeMaterialsAndTextures.ts';

export interface Scene3dRuntimeHandle {
  root: THREE.Group;
  characters: AnimatedCharacterHandle[];
  updateAnimation: (elapsedSec: number, deltaSec?: number, isSpeaking?: boolean) => void;
  dispose: () => void;
}

function buildStylizedTree(
  scale = 1,
  canopyColor = '#22c55e',
  withFlowers = false,
): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, 1.05 * scale, 12),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 }),
  );
  trunk.position.y = 0.52 * scale;
  trunk.castShadow = true;
  tree.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({
    color: canopyColor,
    roughness: 0.72,
  });

  const puffs: Array<[number, number, number, number]> = [
    [0, 1.35, 0, 0.62],
    [-0.38, 1.12, 0.16, 0.45],
    [0.36, 1.14, -0.14, 0.46],
    [0.05, 1.68, 0.08, 0.44],
  ];
  for (const [x, y, z, r] of puffs) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r * scale, 16, 14), leafMat);
    mesh.position.set(x * scale, y * scale, z * scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tree.add(mesh);
  }

  if (withFlowers) {
    const blossomMat = new THREE.MeshStandardMaterial({
      color: '#fda4af',
      roughness: 0.45,
    });
    for (const [bx, by, bz] of [
      [-0.36, 1.38, 0.42],
      [0.35, 1.44, 0.36],
      [0.0, 1.75, 0.38],
    ]) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.1 * scale, 10, 10),
        blossomMat,
      );
      b.position.set(bx * scale, by * scale, bz * scale);
      tree.add(b);
    }
  }

  return tree;
}

function buildFluffyCloud(scale = 1, tint = '#ffffff'): THREE.Group {
  const cloud = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.85,
  });
  for (const [x, y, z, r] of [
    [0, 0, 0, 0.58],
    [-0.48, -0.08, 0.05, 0.42],
    [0.5, -0.06, -0.04, 0.45],
    [0.14, 0.28, 0.05, 0.38],
  ]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r * scale, 16, 14), mat);
    puff.position.set(x * scale, y * scale, z * scale);
    cloud.add(puff);
  }
  return cloud;
}

function buildSignboard(
  headline: string,
  subline: string,
  accentHex: string,
): THREE.Group {
  const sign = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#78350f',
    roughness: 0.82,
  });

  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.35, 10), woodMat);
  postL.position.set(-0.85, 0.68, 0);
  postL.castShadow = true;
  const postR = postL.clone();
  postR.position.x = 0.85;
  sign.add(postL, postR);

  const boardTex = createSignboardTexture(headline, subline, accentHex);
  const faceMat = new THREE.MeshStandardMaterial({
    map: boardTex,
    roughness: 0.55,
  });
  const backMat = woodMat;
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.12, 0.1), [
    backMat,
    backMat,
    backMat,
    backMat,
    faceMat,
    backMat,
  ]);
  board.position.set(0, 1.48, 0);
  board.castShadow = true;
  sign.add(board);

  return sign;
}

export function buildScene3dWorld(spec: Scene3dSpec): Scene3dRuntimeHandle {
  const root = new THREE.Group();
  const animHooks: Array<(t: number) => void> = [];

  // 1. Ground stage island + lush skirt
  const isSpace = spec.preset === 'solar_system';
  const groundTex = isSpace
    ? null
    : createGrassGroundTexture(spec.groundColor, '#16a34a');
  const groundMat = new THREE.MeshStandardMaterial({
    color: isSpace ? '#1e293b' : '#ffffff',
    map: groundTex,
    roughness: isSpace ? 0.72 : 0.88,
    metalness: isSpace ? 0.25 : 0.02,
  });
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 0.55, 40), groundMat);
  baseDisc.position.y = -0.275;
  baseDisc.receiveShadow = true;
  root.add(baseDisc);

  const earthSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 6.4, 0.65, 36),
    new THREE.MeshStandardMaterial({
      color: isSpace ? '#0f172a' : '#78350f',
      roughness: 0.9,
    }),
  );
  earthSkirt.position.y = -0.85;
  root.add(earthSkirt);

  // 2. Decorative 3D Educational Signboard
  const signboard = buildSignboard(
    spec.signboardHeadline,
    spec.signboardSubline,
    spec.accentColor,
  );
  if (spec.preset === 'water_cycle') {
    signboard.position.set(1.45, 0, -2.05);
    signboard.rotation.y = -0.25;
  } else if (spec.preset === 'solar_system') {
    signboard.position.set(0, 0, -3.5);
  } else {
    signboard.position.set(0, 0, -2.35);
  }
  root.add(signboard);

  // 3. Preset-Specific 3D Diorama Content
  if (spec.preset === 'water_cycle') {
    const ocean = new THREE.Mesh(
      new THREE.CylinderGeometry(2.7, 2.7, 0.14, 28),
      new THREE.MeshPhysicalMaterial({
        color: '#0284c7',
        roughness: 0.18,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.92,
      }),
    );
    ocean.position.set(2.3, 0.02, 0.65);
    ocean.receiveShadow = true;
    root.add(ocean);

    const mtnMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const mtnConfigs: Array<[number, number, number, number, number]> = [
      [-1.7, 1.5, -2.0, 1.9, 3.0],
      [-0.2, 1.25, -2.5, 1.5, 2.5],
      [-2.8, 1.05, -1.2, 1.35, 2.1],
    ];
    for (const [mx, my, mz, r, h] of mtnConfigs) {
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), mtnMat);
      mtn.position.set(mx, my, mz);
      mtn.castShadow = true;
      mtn.receiveShadow = true;
      root.add(mtn);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.36, 14), snowMat);
      cap.position.set(mx, my + h * 0.34, mz);
      root.add(cap);
    }

    const riverMat = new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.15,
      clearcoat: 0.9,
    });
    const riverSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.09, 2.8), riverMat);
    riverSeg1.position.set(0.35, 0.04, -0.35);
    riverSeg1.rotation.y = -0.65;
    root.add(riverSeg1);

    const sunGroup = new THREE.Group();
    sunGroup.position.set(3.2, 3.85, -1.6);
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 24, 20),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: spec.stageIndex === 0 ? 1.15 : 0.65,
        roughness: 0.3,
      }),
    );
    sunGroup.add(sunOrb);
    root.add(sunGroup);

    const cloudA = buildFluffyCloud(1.15, spec.stageIndex === 2 ? '#cbd5e1' : '#ffffff');
    cloudA.position.set(0.2, 3.65, -1.2);
    const cloudB = buildFluffyCloud(0.95, spec.stageIndex === 2 ? '#94a3b8' : '#f8fafc');
    cloudB.position.set(-1.35, 3.85, -1.5);
    root.add(cloudA, cloudB);

    const vaporOrbs: THREE.Mesh[] = [];
    const vaporMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: spec.stageIndex === 0 ? 0.5 : 0.2,
      transparent: true,
      opacity: spec.stageIndex === 0 ? 0.85 : 0.48,
      roughness: 0.3,
    });
    for (let i = 0; i < 6; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 2) * 0.04, 12, 12), vaporMat);
      orb.position.set(1.6 + (i % 3) * 0.55, 0.5 + i * 0.45, 0.4 + ((i % 2) - 0.5) * 0.5);
      root.add(orb);
      vaporOrbs.push(orb);
    }

    const rainDrops: THREE.Mesh[] = [];
    const rainMat = new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: spec.stageIndex === 2 ? 0.6 : 0.25,
      transparent: true,
      opacity: spec.stageIndex === 2 ? 0.92 : 0.45,
    });
    for (let i = 0; i < 8; i++) {
      const drop = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 8), rainMat);
      drop.rotation.x = Math.PI;
      drop.position.set(-1.35 + (i % 4) * 0.52, 1.4 + (i % 3) * 0.65, -1.3 + ((i % 2) - 0.5) * 0.4);
      root.add(drop);
      rainDrops.push(drop);
    }

    const t1 = buildStylizedTree(0.95, '#16a34a');
    t1.position.set(-3.6, 0, 1.1);
    const t2 = buildStylizedTree(0.85, '#22c55e');
    t2.position.set(3.8, 0, -1.6);
    root.add(t1, t2);

    animHooks.push((t) => {
      sunGroup.rotation.y = t * 0.35;
      ocean.position.y = 0.02 + Math.sin(t * 2.2) * 0.015;
      t1.rotation.z = Math.sin(t * 1.1) * 0.03;
      t2.rotation.z = Math.cos(t * 1.0) * 0.025;
      cloudA.position.x = 0.2 + Math.sin(t * 0.7) * 0.22;
      cloudB.position.x = -1.35 + Math.cos(t * 0.6) * 0.18;
      vaporOrbs.forEach((orb, idx) => {
        const cycle = (t * 0.7 + idx * 0.23) % 1;
        orb.position.y = 0.35 + cycle * 2.8;
      });
      rainDrops.forEach((drop, idx) => {
        const cycle = (t * 1.3 + idx * 0.19) % 1;
        drop.position.y = 3.2 - cycle * 2.0;
      });
    });
  } else if (spec.preset === 'idiom') {
    const pathMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.85 });
    const stonePath = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 1.4), pathMat);
    stonePath.position.set(0, 0.03, 0.75);
    stonePath.receiveShadow = true;
    root.add(stonePath);

    const sparkleGroup = new THREE.Group();
    sparkleGroup.position.set(-0.2, 1.45, 0.75);
    const sparkleMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    for (let i = 0; i < 4; i++) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), sparkleMat);
      star.position.set(
        Math.cos((i * Math.PI) / 2) * 0.35,
        (i % 2) * 0.22,
        Math.sin((i * Math.PI) / 2) * 0.22,
      );
      sparkleGroup.add(star);
    }
    root.add(sparkleGroup);

    const benchWood = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.45), benchWood);
    seat.position.set(2.8, 0.45, -0.75);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.08), benchWood);
    back.position.set(2.8, 0.72, -0.94);
    back.castShadow = true;
    root.add(seat, back);

    const treeL = buildStylizedTree(1.2, '#22c55e', true);
    treeL.position.set(-3.3, 0, -0.9);
    const treeR = buildStylizedTree(1.1, '#16a34a', true);
    treeR.position.set(3.4, 0, -1.4);
    root.add(treeL, treeR);

    animHooks.push((t) => {
      sparkleGroup.rotation.y = t * 1.3;
      sparkleGroup.position.y = 1.42 + Math.sin(t * 2.5) * 0.08;
      treeL.rotation.z = Math.sin(t * 1.15) * 0.025;
      treeR.rotation.z = Math.cos(t * 1.05) * 0.025;
    });
  } else if (spec.preset === 'solar_system') {
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 28, 22),
      new THREE.MeshStandardMaterial({
        map: createPlanetTexture('sun'),
        emissive: '#f97316',
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
    );
    sunOrb.position.set(0, 2.0, -0.6);
    root.add(sunOrb);

    const orbitMat = new THREE.MeshBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.35,
    });
    for (const radius of [1.7, 2.55, 3.45]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 8, 56), orbitMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 2.0, -0.6);
      root.add(ring);
    }

    const earthGroup = new THREE.Group();
    earthGroup.position.set(-1.7, 2.0, -0.6);
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 22, 18),
      new THREE.MeshStandardMaterial({ map: createPlanetTexture('earth'), roughness: 0.45 }),
    );
    earthGroup.add(earth);
    root.add(earthGroup);

    const mars = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 16),
      new THREE.MeshStandardMaterial({ map: createPlanetTexture('mars'), roughness: 0.65 }),
    );
    mars.position.set(2.35, 2.05, 0.1);
    root.add(mars);

    const saturnGroup = new THREE.Group();
    saturnGroup.position.set(1.15, 2.3, -2.55);
    const saturn = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 20, 16),
      new THREE.MeshStandardMaterial({ map: createPlanetTexture('saturn'), roughness: 0.5 }),
    );
    const saturnRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.06, 8, 32),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.45 }),
    );
    saturnRing.rotation.x = 1.2;
    saturnGroup.add(saturn, saturnRing);
    root.add(saturnGroup);

    const starMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 0.9,
    });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), starMat);
      star.position.set(Math.cos(ang) * 4.9, 1.1 + (i % 3) * 0.9, Math.sin(ang) * 3.8 - 1.0);
      root.add(star);
    }

    animHooks.push((t) => {
      sunOrb.rotation.y = t * 0.4;
      earth.rotation.y = t * 1.1;
      earthGroup.position.set(
        Math.cos(t * 0.55) * 1.7,
        2.0,
        -0.6 + Math.sin(t * 0.55) * 1.7,
      );
      mars.position.set(
        Math.cos(t * 0.35 + 2.1) * 2.55,
        2.05,
        -0.6 + Math.sin(t * 0.35 + 2.1) * 2.55,
      );
      saturnGroup.rotation.y = t * 0.6;
    });
  } else if (spec.preset === 'fractions_math') {
    const tableMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.68 });
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 28), tableMat);
    tableTop.position.set(0, 0.72, 0.3);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.72, 18), tableMat);
    pedestal.position.set(0, 0.36, 0.3);
    pedestal.castShadow = true;
    root.add(tableTop, pedestal);

    const activeSliceMat = new THREE.MeshStandardMaterial({
      color: '#6366f1',
      roughness: 0.32,
      metalness: 0.1,
    });
    const highlightSliceMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      roughness: 0.32,
      emissive: '#f59e0b',
      emissiveIntensity: 0.2,
    });

    const pieGroup = new THREE.Group();
    pieGroup.position.set(0, 0.92, 0.3);
    const quarterLen = Math.PI / 2 - 0.06;
    let highlightWedge: THREE.Mesh | null = null;
    for (let i = 0; i < 4; i++) {
      const startAngle = i * (Math.PI / 2);
      const isFourth = i === 3;
      const wedge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.22, 18, 1, false, startAngle, quarterLen),
        isFourth ? highlightSliceMat : activeSliceMat,
      );
      if (isFourth) {
        wedge.position.set(0.14, 0.12, -0.14);
        highlightWedge = wedge;
      }
      wedge.castShadow = true;
      pieGroup.add(wedge);
    }
    root.add(pieGroup);

    animHooks.push((t) => {
      pieGroup.rotation.y = Math.sin(t * 0.65) * 0.35;
      if (highlightWedge) {
        highlightWedge.position.y = 0.12 + Math.sin(t * 2.2) * 0.04;
      }
    });
  } else {
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 0.08, 24),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.12,
        clearcoat: 0.95,
      }),
    );
    pond.position.set(0, 0.02, -0.65);
    root.add(pond);

    const t1 = buildStylizedTree(1.2, '#16a34a', true);
    t1.position.set(-3.4, 0, -1.1);
    const t2 = buildStylizedTree(1.0, '#22c55e', false);
    t2.position.set(3.5, 0, -1.2);
    const t3 = buildStylizedTree(0.85, '#15803d', false);
    t3.position.set(2.8, 0, -2.6);
    root.add(t1, t2, t3);

    if (spec.preset === 'science_lab') {
      const benchGroup = new THREE.Group();
      benchGroup.position.set(0, 0, 0.12);
      const woodMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
      const topMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.52 });

      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 0.72), woodMat);
      tableTop.position.y = 0.62;
      tableTop.castShadow = true;
      tableTop.receiveShadow = true;
      benchGroup.add(tableTop);

      const tableMat = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.02, 0.6), topMat);
      tableMat.position.y = 0.675;
      benchGroup.add(tableMat);

      for (const [lx, lz] of [
        [-0.6, -0.25],
        [0.6, -0.25],
        [-0.6, 0.25],
        [0.6, 0.25],
      ]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.6, 10), woodMat);
        leg.position.set(lx, 0.3, lz);
        leg.castShadow = true;
        benchGroup.add(leg);
      }

      const flask = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.17, 0.32, 16),
        new THREE.MeshPhysicalMaterial({
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 0.32,
          roughness: 0.12,
          clearcoat: 0.9,
          transparent: true,
          opacity: 0.86,
        }),
      );
      flask.position.set(-0.22, 0.84, 0.02);
      benchGroup.add(flask);

      const beaker = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.22, 14),
        new THREE.MeshPhysicalMaterial({
          color: '#38bdf8',
          emissive: '#0284c7',
          emissiveIntensity: 0.24,
          roughness: 0.15,
          clearcoat: 0.9,
          transparent: true,
          opacity: 0.82,
        }),
      );
      beaker.position.set(0.24, 0.79, 0.08);
      benchGroup.add(beaker);

      root.add(benchGroup);
    }

    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 18, 16),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#facc15',
        emissiveIntensity: 0.8,
      }),
    );
    sunOrb.position.set(3.1, 3.6, -2.0);
    root.add(sunOrb);

    const rockMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 });
    for (const [rx, rz, rs] of [
      [-1.9, -0.5, 0.28],
      [1.8, -0.7, 0.24],
      [-2.9, 1.9, 0.2],
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), rockMat);
      rock.position.set(rx, rs * 0.55, rz);
      rock.castShadow = true;
      root.add(rock);
    }

    animHooks.push((t) => {
      sunOrb.position.y = 3.6 + Math.sin(t * 1.1) * 0.08;
      pond.position.y = 0.02 + Math.sin(t * 1.8) * 0.01;
      t1.rotation.z = Math.sin(t * 1.0) * 0.025;
      t2.rotation.z = Math.cos(t * 0.9) * 0.025;
    });
  }

  // 4. Build Consistent 3D Characters from Canonical Identities
  const characters: AnimatedCharacterHandle[] = spec.characters.map((placement) => {
    const handle = buildStylizedCharacter(
      placement.identityId,
      placement.pose,
      placement.heldProp,
    );
    handle.group.position.set(...placement.position);
    handle.group.rotation.y = placement.rotationY;
    handle.baseY = placement.position[1];
    if (placement.scale) {
      handle.group.scale.setScalar(placement.scale);
    }
    root.add(handle.group);
    return handle;
  });

  return {
    root,
    characters,
    updateAnimation: (elapsedSec: number, deltaSec = 0.016, isSpeaking = false) => {
      for (const charHandle of characters) {
        animateCharacterFrame(charHandle, elapsedSec, deltaSec, isSpeaking);
      }
      for (const hook of animHooks) {
        hook(elapsedSec);
      }
    },
    dispose: () => {
      for (const charHandle of characters) {
        disposeCharacterHandle(charHandle);
      }
    },
  };
}
