import * as THREE from 'three';
import type { Scene3dSpec } from './scene3dSpec.ts';
import {
  type AnimatedCharacterHandle,
  animateCharacterFrame,
  buildStylizedCharacter,
  disposeCharacterHandle,
} from './threeCharacterBuilder.ts';
import {
  createGiftWrapTexture,
  createGrassGroundTexture,
  createNotebookSheetTexture,
  createPlanetTexture,
  createSignboardTexture,
  createWindowGlowTexture,
  createWoodDeskTexture,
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

function buildNarratorAudioPod(accentHex: string): {
  group: THREE.Group;
  update: (t: number, isSpeaking: boolean) => void;
} {
  const pod = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.35,
    metalness: 0.4,
  });
  const orbMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    clearcoat: 1.0,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.55,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 24), baseMat);
  base.position.y = 0.04;
  base.castShadow = true;
  pod.add(base);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 18), orbMat);
  orb.position.y = 0.26;
  orb.castShadow = true;
  pod.add(orb);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 10, 28), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.24;
  pod.add(ring);

  const bars: THREE.Mesh[] = [];
  const barMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f59e0b',
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.1, 6, 8), barMat);
    bar.position.set(i * 0.08, 0.14, 0.24);
    pod.add(bar);
    bars.push(bar);
  }

  return {
    group: pod,
    update: (t: number, isSpeaking: boolean) => {
      orb.position.y = 0.26 + Math.sin(t * (isSpeaking ? 6.5 : 1.8)) * (isSpeaking ? 0.035 : 0.012);
      orbMat.emissiveIntensity = isSpeaking ? 0.95 + Math.sin(t * 9) * 0.35 : 0.35;
      const ringScale = isSpeaking ? 1.0 + Math.abs(Math.sin(t * 7.5)) * 0.36 : 1.0 + Math.sin(t * 1.6) * 0.06;
      ring.scale.set(ringScale, ringScale, 1);
      ringMat.opacity = isSpeaking ? 0.82 : 0.32;
      bars.forEach((bar, idx) => {
        const amp = isSpeaking
          ? 0.8 + Math.abs(Math.sin(t * 11.5 + idx * 1.1)) * 1.45
          : 0.45 + Math.sin(t * 2 + idx) * 0.12;
        bar.scale.set(1, amp, 1);
      });
    },
  };
}

export function buildScene3dWorld(spec: Scene3dSpec): Scene3dRuntimeHandle {
  const root = new THREE.Group();
  const animHooks: Array<(t: number, isSpeaking: boolean) => void> = [];

  // 1. Ground stage island + lush skirt
  const isSpace = spec.preset === 'solar_system';
  const isClassroom = spec.preset === 'classroom';
  const groundTex = isSpace
    ? null
    : isClassroom
      ? createWoodDeskTexture('#8f5429', '#5e3214')
      : createGrassGroundTexture(spec.groundColor, '#16a34a');
  const groundMat = new THREE.MeshStandardMaterial({
    color: isSpace ? '#1e293b' : '#ffffff',
    map: groundTex,
    roughness: isSpace ? 0.72 : isClassroom ? 0.65 : 0.88,
    metalness: isSpace ? 0.25 : 0.02,
  });
  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 0.55, 40), groundMat);
  baseDisc.position.y = -0.275;
  baseDisc.receiveShadow = true;
  root.add(baseDisc);

  const earthSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 6.4, 0.65, 36),
    new THREE.MeshStandardMaterial({
      color: isSpace ? '#0f172a' : isClassroom ? '#4a2810' : '#78350f',
      roughness: 0.9,
    }),
  );
  earthSkirt.position.y = -0.85;
  root.add(earthSkirt);

  // 2. Decorative 3D Educational Signboard
  if (!isClassroom) {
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
  }

  // 3. Preset-Specific 3D Diorama Content
  if (spec.preset === 'classroom') {
    const deskTex = createWoodDeskTexture('#cf8a49', '#945624');
    const woodDeskMat = new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.58,
      metalness: 0.04,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: '#5a3114',
      roughness: 0.75,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#2c3849',
      roughness: 0.88,
    });

    // Cozy back & side classroom wall backdrop
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.6, 0.25), wallMat);
    backWall.position.set(0, 2.25, -3.65);
    backWall.receiveShadow = true;
    root.add(backWall);

    // Tall sunlit frosted background windows with mullions
    const windowGlowMat = new THREE.MeshBasicMaterial({
      map: createWindowGlowTexture(),
    });
    const frameDarkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });
    for (const wx of [-2.4, 0, 2.4]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.6), windowGlowMat);
      pane.position.set(wx, 2.05, -3.5);
      root.add(pane);

      const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.65, 0.06), frameDarkMat);
      mullionV.position.set(wx, 2.05, -3.47);
      const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.06), frameDarkMat);
      mullionH.position.set(wx, 2.15, -3.47);
      root.add(mullionV, mullionH);
    }

    // Wall-mounted EduZone topic plaque neatly centered above middle window sill
    const boardTex = createSignboardTexture(
      spec.signboardHeadline,
      spec.signboardSubline,
      spec.accentColor,
    );
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.82, 0.06),
      [
        darkWoodMat,
        darkWoodMat,
        darkWoodMat,
        darkWoodMat,
        new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.45 }),
        darkWoodMat,
      ],
    );
    plaque.position.set(0, 2.9, -3.36);
    root.add(plaque);

    // Diagonal golden additive sunbeams from sunlit windows
    const sunbeamMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const [bx, rotZ] of [
      [-0.85, -0.22],
      [0.15, -0.14],
      [1.25, -0.2],
    ] as const) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.2, 16, 1, true), sunbeamMat);
      beam.position.set(bx, 2.1, -0.95);
      beam.rotation.z = rotZ;
      beam.rotation.x = 0.35;
      root.add(beam);
    }

    // Foreground hero oak wooden desk (z = 1.48, top surface y = 0.54)
    const heroDesk = new THREE.Group();
    heroDesk.position.set(0, 0, 1.48);
    const heroTop = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.09, 0.84), woodDeskMat);
    heroTop.position.y = 0.5;
    heroTop.castShadow = true;
    heroTop.receiveShadow = true;
    const heroTrim = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.045, 0.88), darkWoodMat);
    heroTrim.position.y = 0.455;
    const heroModesty = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.44, 0.08), darkWoodMat);
    heroModesty.position.set(0, 0.22, -0.26);
    heroDesk.add(heroTop, heroTrim, heroModesty);

    // Desk worksheets & colorful notebooks matching reference image
    const yellowPaperMat = new THREE.MeshStandardMaterial({
      map: createNotebookSheetTexture('#fef08a'),
      roughness: 0.72,
    });
    const whitePaperMat = new THREE.MeshStandardMaterial({
      map: createNotebookSheetTexture('#ffffff'),
      roughness: 0.75,
    });
    const redCoverMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.48,
    });
    const yellowPad = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.014, 0.5), yellowPaperMat);
    yellowPad.position.set(-0.08, 0.553, 0.02);
    yellowPad.rotation.y = 0.04;

    const leftSheet = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.014, 0.54), whitePaperMat);
    leftSheet.position.set(-1.35, 0.553, 0.04);
    leftSheet.rotation.y = -0.08;

    const redNotebook = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.028, 0.48), redCoverMat);
    redNotebook.position.set(1.02, 0.56, 0.03);
    redNotebook.rotation.y = -0.14;
    redNotebook.castShadow = true;

    const subWhitePad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.014, 0.48), whitePaperMat);
    subWhitePad.position.set(0.95, 0.549, 0.05);
    subWhitePad.rotation.y = 0.06;

    heroDesk.add(yellowPad, leftSheet, redNotebook, subWhitePad);
    root.add(heroDesk);

    // Classmate oak wooden desks in depth
    const studentDeskConfigs: Array<{ pos: [number, number, number]; bookColor: string }> = [
      { pos: [-1.48, 0, 0.04], bookColor: '#ef4444' },
      { pos: [1.52, 0, 0.01], bookColor: '#facc15' },
      { pos: [-2.35, 0, -1.26], bookColor: '#38bdf8' },
      { pos: [2.35, 0, -1.26], bookColor: '#34d399' },
    ];
    for (const cfg of studentDeskConfigs) {
      const sDesk = new THREE.Group();
      sDesk.position.set(...cfg.pos);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.56), woodDeskMat);
      top.position.y = 0.48;
      top.castShadow = true;
      top.receiveShadow = true;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 0.42), darkWoodMat);
      frame.position.y = 0.22;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.03, 0.26),
        new THREE.MeshStandardMaterial({ color: cfg.bookColor, roughness: 0.55 }),
      );
      book.position.set(0.08, 0.53, 0.02);
      book.rotation.y = 0.12;
      sDesk.add(top, frame, book);
      root.add(sDesk);
    }

    // Colorful softly glowing ceiling bokeh lanterns floating across upper classroom depth
    const lanternColors = [
      '#f97316',
      '#facc15',
      '#34d399',
      '#fb7185',
      '#fb923c',
      '#38bdf8',
      '#f472b6',
      '#fde047',
    ];
    const lanterns: Array<{ mesh: THREE.Group; baseY: number; speed: number; phase: number }> = [];
    for (let i = 0; i < 14; i++) {
      const color = lanternColors[i % lanternColors.length];
      const lanternGroup = new THREE.Group();
      const lx = -3.6 + (i * 0.56);
      const ly = 1.85 + ((i * 37) % 8) * 0.15;
      const lz = -1.75 - (i % 3) * 0.55;
      lanternGroup.position.set(lx, ly, lz);

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.11 + (i % 3) * 0.045, 14, 12),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 1.15,
          roughness: 0.25,
        }),
      );
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.2 + (i % 3) * 0.075, 12, 10),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      lanternGroup.add(core, halo);
      root.add(lanternGroup);
      lanterns.push({
        mesh: lanternGroup,
        baseY: ly,
        speed: 0.9 + (i % 4) * 0.25,
        phase: i * 0.85,
      });
    }

    animHooks.push((t) => {
      for (const item of lanterns) {
        item.mesh.position.y =
          item.baseY + Math.sin(t * item.speed + item.phase) * 0.06;
      }
    });
  } else if (spec.preset === 'water_cycle') {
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

    const giftGroup = new THREE.Group();
    giftGroup.position.set(0, 0.32, 0.75);
    const giftTex = createGiftWrapTexture();
    const giftMat = new THREE.MeshStandardMaterial({ map: giftTex, roughness: 0.38 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.3 });
    const giftBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.68), giftMat);
    giftBox.castShadow = true;
    const giftLid = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.12, 0.73), giftMat);
    giftLid.position.y = 0.28;
    giftLid.castShadow = true;
    const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 10, 20), ribbonMat);
    bowL.position.set(-0.1, 0.4, 0);
    bowL.rotation.y = Math.PI / 4;
    const bowR = bowL.clone();
    bowR.position.x = 0.1;
    bowR.rotation.y = -Math.PI / 4;
    giftGroup.add(giftBox, giftLid, bowL, bowR);
    root.add(giftGroup);

    const sparkleGroup = new THREE.Group();
    sparkleGroup.position.set(0, 1.25, 0.75);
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

  // 4. Studio AI Narrator Audio Pod (replaces mascot characters with pure narrator soundwave visualizer)
  const narratorPod = buildNarratorAudioPod(spec.accentColor);
  if (spec.preset === 'classroom') {
    narratorPod.group.position.set(0, 0.55, 1.34);
  } else if (spec.preset === 'fractions_math') {
    narratorPod.group.position.set(0, 0.05, 1.78);
  } else if (spec.preset === 'idiom') {
    narratorPod.group.position.set(1.55, 0.05, 1.25);
  } else {
    narratorPod.group.position.set(0, 0.05, 1.85);
  }
  root.add(narratorPod.group);
  animHooks.push((t, speaking) => {
    narratorPod.update(t, speaking);
  });

  // 5. Build Optional Wildlife Props only when explicitly present in spec.characters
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
        hook(elapsedSec, isSpeaking);
      }
    },
    dispose: () => {
      for (const charHandle of characters) {
        disposeCharacterHandle(charHandle);
      }
    },
  };
}
