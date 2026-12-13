import * as THREE from 'three';
import {
  CHARACTER_IDENTITIES,
  type CharacterHeldProp,
  type CharacterIdentityId,
  type CharacterIdentitySpec,
  type CharacterPose,
} from './scene3dSpec.ts';
import {
  createContactShadowMaterial,
  createEyeIrisTexture,
  createFabricWeaveTexture,
  createGiftWrapTexture,
} from './threeMaterialsAndTextures.ts';

export interface AnimatedCharacterHandle {
  group: THREE.Group;
  headGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  leftLegGroup?: THREE.Group;
  rightLegGroup?: THREE.Group;
  mouthGroup: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  mixer: THREE.AnimationMixer;
  idleAction: THREE.AnimationAction;
  speakAction: THREE.AnimationAction;
  clips: THREE.AnimationClip[];
  baseY: number;
  phaseOffset: number;
  pose: CharacterPose;
  species: 'human' | 'animal';
}

function buildHeldPropMesh(prop: CharacterHeldProp): THREE.Group | null {
  if (prop === 'none') return null;
  const propGroup = new THREE.Group();

  if (prop === 'gift_box') {
    const boxTex = createGiftWrapTexture();
    const boxMat = new THREE.MeshStandardMaterial({
      map: boxTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.25,
      metalness: 0.35,
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.42), boxMat);
    box.castShadow = true;
    propGroup.add(box);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), boxMat);
    lid.position.y = 0.17;
    lid.castShadow = true;
    propGroup.add(lid);

    const bowLeft = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.025, 10, 20),
      ribbonMat,
    );
    bowLeft.position.set(-0.07, 0.25, 0);
    bowLeft.rotation.y = Math.PI / 4;
    propGroup.add(bowLeft);

    const bowRight = bowLeft.clone();
    bowRight.position.x = 0.07;
    bowRight.rotation.y = -Math.PI / 4;
    propGroup.add(bowRight);

    return propGroup;
  }

  if (prop === 'magnifying_glass') {
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.45,
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
    });
    const handleMat = new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.6,
    });

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.026, 12, 24),
      rimMat,
    );
    rim.position.y = 0.18;
    propGroup.add(rim);

    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.125, 0.02, 20),
      lensMat,
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.y = 0.18;
    propGroup.add(lens);

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.032, 0.2, 12),
      handleMat,
    );
    handle.position.y = -0.02;
    propGroup.add(handle);
    return propGroup;
  }

  if (prop === 'storybook' || prop === 'fraction_tablet') {
    const coverColor = prop === 'fraction_tablet' ? '#6366f1' : '#10b981';
    const coverMat = new THREE.MeshStandardMaterial({
      color: coverColor,
      roughness: 0.5,
    });
    const pagesMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      roughness: 0.85,
    });
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.06),
      coverMat,
    );
    cover.castShadow = true;
    propGroup.add(cover);

    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.3, 0.065),
      pagesMat,
    );
    pages.position.x = 0.015;
    propGroup.add(pages);
    return propGroup;
  }

  return null;
}

function createExpressiveMouthGroup(withTeeth = true): THREE.Group {
  const mouthGroup = new THREE.Group();
  mouthGroup.name = 'mouthGroup';

  // Inner mouth cavity for lip-sync animation
  const cavity = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#4c0519', roughness: 0.65 }),
  );
  cavity.scale.set(1.36, 0.48, 0.34);
  mouthGroup.add(cavity);

  // Subtle warm tongue tucked low inside mouth
  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.55 }),
  );
  tongue.scale.set(1.2, 0.36, 0.4);
  tongue.position.set(0, -0.02, 0.01);
  mouthGroup.add(tongue);

  // Crisp Pixar-style curved upper teeth row
  if (withTeeth) {
    const teethMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.16,
      clearcoat: 0.65,
    });
    const teethArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.011, 8, 16, Math.PI * 0.72),
      teethMat,
    );
    teethArc.rotation.z = Math.PI * 1.14;
    teethArc.position.set(0, 0.022, 0.014);
    teethArc.scale.set(1.16, 0.72, 0.6);
    mouthGroup.add(teethArc);
  }

  // Warm friendly smile lip rim
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.009, 8, 18, Math.PI * 0.88),
    new THREE.MeshStandardMaterial({ color: '#9f1239', roughness: 0.42 }),
  );
  smile.rotation.z = Math.PI * 1.06;
  smile.position.z = 0.015;
  mouthGroup.add(smile);

  return mouthGroup;
}

function createCharacterAnimationClips(
  headGroup: THREE.Group,
  rightArmGroup: THREE.Group,
  leftArmGroup: THREE.Group,
  torsoObj: THREE.Object3D,
  pose: CharacterPose,
  species: 'human' | 'animal',
): {
  idleClip: THREE.AnimationClip;
  speakClip: THREE.AnimationClip;
} {
  // Ensure deterministic names for PropertyBinding inside AnimationMixer
  headGroup.name = headGroup.name || 'headGroup';
  rightArmGroup.name = rightArmGroup.name || 'rightArmGroup';
  leftArmGroup.name = leftArmGroup.name || 'leftArmGroup';
  torsoObj.name = torsoObj.name || 'torsoObj';

  const baseRightZ = rightArmGroup.rotation.z;
  const baseRightX = rightArmGroup.rotation.x;
  const baseLeftZ = leftArmGroup.rotation.z;

  const times = [0, 0.8, 1.6, 2.4, 3.2];

  // Idle breathing + expressive look-around + pose gesture
  const headZTrack = new THREE.NumberKeyframeTrack(
    `${headGroup.name}.rotation[z]`,
    times,
    [0, 0.045, 0, -0.045, 0],
  );
  const headYTrack = new THREE.NumberKeyframeTrack(
    `${headGroup.name}.rotation[y]`,
    times,
    [0, 0.08, 0.01, -0.08, 0],
  );
  const torsoBreathTrack = new THREE.VectorKeyframeTrack(
    `${torsoObj.name}.scale`,
    times,
    [
      1.06, 1.0, 0.88,
      1.08, 1.015, 0.90,
      1.06, 1.0, 0.88,
      1.075, 1.01, 0.895,
      1.06, 1.0, 0.88,
    ],
  );

  const isDeskRestPose = pose === 'desk_clasp' || pose === 'seated';
  const rightArmDeltaZ = isDeskRestPose
    ? 0.03
    : species === 'human' && (pose === 'wave' || pose === 'receive_happy' || pose === 'cheer')
      ? 0.2
      : species === 'animal'
        ? 0.24
        : 0.09;
  const rightArmDeltaX = isDeskRestPose
    ? 0.03
    : pose === 'present' || pose === 'explore'
      ? 0.12
      : 0.05;

  const rightArmZTrack = new THREE.NumberKeyframeTrack(
    `${rightArmGroup.name}.rotation[z]`,
    times,
    [
      baseRightZ,
      baseRightZ + rightArmDeltaZ,
      baseRightZ,
      baseRightZ - rightArmDeltaZ * 0.7,
      baseRightZ,
    ],
  );
  const rightArmXTrack = new THREE.NumberKeyframeTrack(
    `${rightArmGroup.name}.rotation[x]`,
    times,
    [
      baseRightX,
      baseRightX - rightArmDeltaX,
      baseRightX,
      baseRightX + rightArmDeltaX * 0.5,
      baseRightX,
    ],
  );
  const leftArmZTrack = new THREE.NumberKeyframeTrack(
    `${leftArmGroup.name}.rotation[z]`,
    times,
    [
      baseLeftZ,
      baseLeftZ - (isDeskRestPose ? 0.03 : species === 'animal' ? 0.24 : 0.08),
      baseLeftZ,
      baseLeftZ + (isDeskRestPose ? 0.03 : species === 'animal' ? 0.18 : 0.06),
      baseLeftZ,
    ],
  );

  const idleTracks: THREE.KeyframeTrack[] = [headZTrack, headYTrack, rightArmZTrack, rightArmXTrack, leftArmZTrack];
  if (species === 'human') {
    idleTracks.push(torsoBreathTrack);
  }
  const idleClip = new THREE.AnimationClip('idleBreathing', 3.2, idleTracks);

  // Speaking / explaining clip: lively conversational head nod + welcoming hand emphasis
  const speakTimes = [0, 0.45, 0.9, 1.35, 1.8];
  const speakHeadX = new THREE.NumberKeyframeTrack(
    `${headGroup.name}.rotation[x]`,
    speakTimes,
    [0, -0.07, 0.04, -0.06, 0],
  );
  const speakRightArmZ = new THREE.NumberKeyframeTrack(
    `${rightArmGroup.name}.rotation[z]`,
    speakTimes,
    [
      baseRightZ,
      baseRightZ + (isDeskRestPose ? 0.04 : 0.26),
      baseRightZ - (isDeskRestPose ? 0.02 : 0.06),
      baseRightZ + (isDeskRestPose ? 0.04 : 0.22),
      baseRightZ,
    ],
  );
  const speakClip = new THREE.AnimationClip('speakingGesture', 1.8, [
    speakHeadX,
    speakRightArmZ,
  ]);

  return { idleClip, speakClip };
}

function buildHumanCharacter(
  spec: CharacterIdentitySpec,
  pose: CharacterPose,
  heldProp: CharacterHeldProp,
): AnimatedCharacterHandle {
  const group = new THREE.Group();
  group.name = `char-${spec.id}`;

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: spec.skinColor,
    roughness: 0.56,
    metalness: 0.02,
    clearcoat: 0.08,
    sheen: 0.25,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: spec.cheekColor,
    roughness: 0.72,
    transparent: true,
    opacity: 0.65,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: spec.hairColor,
    roughness: 0.62,
    metalness: 0.05,
  });
  const shirtTex = createFabricWeaveTexture(spec.shirtColor, spec.outfitAccentColor);
  const shirtMat = new THREE.MeshPhysicalMaterial({
    map: shirtTex,
    roughness: 0.78,
    sheen: 0.4,
  });
  const bottomsMat = new THREE.MeshStandardMaterial({
    color: spec.bottomsColor,
    roughness: 0.75,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: spec.shoeColor,
    roughness: 0.45,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.outfitAccentColor,
    roughness: 0.5,
  });

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 24),
    createContactShadowMaterial(),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  const buildLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.name = side === -1 ? 'leftLegGroup' : 'rightLegGroup';
    legGroup.position.set(side * 0.14, 0.42, 0);

    const pantLeg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.22, 8, 12),
      bottomsMat,
    );
    pantLeg.position.y = -0.1;
    pantLeg.castShadow = true;
    legGroup.add(pantLeg);

    const shoe = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.095, 0.12, 8, 12),
      shoeMat,
    );
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.34, 0.05);
    shoe.castShadow = true;
    legGroup.add(shoe);

    const sole = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.28),
      whiteMat,
    );
    sole.position.set(0, -0.39, 0.05);
    legGroup.add(sole);

    return legGroup;
  };
  const leftLegGroup = buildLeg(-1);
  const rightLegGroup = buildLeg(1);
  group.add(leftLegGroup, rightLegGroup);

  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.34, 12, 18),
    shirtMat,
  );
  torso.name = 'torsoObj';
  torso.position.y = 0.72;
  torso.scale.set(1.06, 1.0, 0.88);
  torso.castShadow = true;
  group.add(torso);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.255, 0.14, 18),
    bottomsMat,
  );
  belt.position.y = 0.52;
  belt.scale.set(1.04, 1.0, 0.88);
  belt.castShadow = true;
  group.add(belt);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.042, 10, 20),
    spec.outfitStyle ? whiteMat : accentMat,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.96;
  group.add(collar);

  if (spec.outfitStyle === 'uniform_vest' || spec.outfitStyle === 'uniform_tie') {
    // Crisp folded shirt collar flaps + red knotted tie positioned cleanly ahead of torso
    const tieMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.42 });
    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.074, 0.06), tieMat);
    tieKnot.position.set(0, 0.905, 0.242);
    tieKnot.rotation.z = Math.PI / 4;
    const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.24, 4), tieMat);
    tieBlade.position.set(0, 0.765, 0.245);
    tieBlade.rotation.z = Math.PI;
    tieBlade.rotation.y = Math.PI / 4;
    tieBlade.scale.set(1.0, 1.0, 0.48);
    group.add(tieKnot, tieBlade);

    for (const side of [-1, 1] as const) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.068, 0.045), whiteMat);
      flap.position.set(side * 0.078, 0.945, 0.215);
      flap.rotation.z = side * -0.45;
      flap.rotation.y = side * 0.26;
      group.add(flap);
    }

    if (spec.outfitStyle === 'uniform_vest') {
      // Navy waistcoat vest flanking open white V-front & burgundy suspender straps cleanly on top
      const vestMat = new THREE.MeshPhysicalMaterial({
        color: '#1e3a5f',
        roughness: 0.68,
        sheen: 0.35,
      });
      const suspenderMat = new THREE.MeshStandardMaterial({
        color: '#7f1d1d',
        roughness: 0.62,
      });
      for (const side of [-1, 1] as const) {
        const vestSide = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.35, 0.42), vestMat);
        vestSide.position.set(side * 0.142, 0.68, 0.015);
        vestSide.rotation.z = side * 0.08;
        vestSide.castShadow = true;
        group.add(vestSide);

        const strap = new THREE.Mesh(
          new THREE.BoxGeometry(0.052, 0.44, 0.465),
          suspenderMat,
        );
        strap.position.set(side * 0.172, 0.74, 0.015);
        strap.castShadow = true;
        group.add(strap);
      }
    }
  }

  const buildArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.name = side === -1 ? 'leftArmGroup' : 'rightArmGroup';
    armGroup.position.set(side * 0.29, 0.88, 0);

    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.24, 8, 12),
      shirtMat,
    );
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 14), skinMat);
    hand.position.y = -0.32;
    hand.castShadow = true;
    armGroup.add(hand);

    return armGroup;
  };
  const leftArmGroup = buildArm(-1);
  const rightArmGroup = buildArm(1);

  if (pose === 'desk_clasp') {
    // Forearms resting cleanly forward onto foreground desk with clasped hands visible
    leftArmGroup.rotation.x = -1.08;
    leftArmGroup.rotation.z = 0.48;
    rightArmGroup.rotation.x = -1.08;
    rightArmGroup.rotation.z = -0.48;
    const claspedHands = new THREE.Mesh(new THREE.SphereGeometry(0.078, 16, 14), skinMat);
    claspedHands.scale.set(1.25, 0.85, 0.95);
    claspedHands.position.set(0, 0.62, 0.38);
    claspedHands.castShadow = true;
    group.add(claspedHands);
  } else if (pose === 'seated') {
    leftArmGroup.rotation.x = -0.95;
    leftArmGroup.rotation.z = 0.25;
    rightArmGroup.rotation.x = -0.95;
    rightArmGroup.rotation.z = -0.25;
  } else if (pose === 'wave' || pose === 'receive_happy' || pose === 'cheer') {
    rightArmGroup.rotation.z = 2.35;
    rightArmGroup.rotation.x = -0.35;
    leftArmGroup.rotation.z = -0.25;
  } else if (pose === 'carry_gift') {
    leftArmGroup.rotation.x = -1.15;
    leftArmGroup.rotation.z = 0.35;
    rightArmGroup.rotation.x = -1.15;
    rightArmGroup.rotation.z = -0.35;
  } else if (pose === 'explore' || pose === 'present') {
    rightArmGroup.rotation.x = -1.0;
    rightArmGroup.rotation.z = -0.22;
    leftArmGroup.rotation.z = -0.18;
  } else {
    leftArmGroup.rotation.z = -0.2;
    rightArmGroup.rotation.z = 0.2;
  }

  group.add(leftArmGroup, rightArmGroup);

  const propMesh = buildHeldPropMesh(heldProp);
  if (propMesh) {
    if (heldProp === 'gift_box') {
      propMesh.position.set(0, 0.78, 0.44);
      group.add(propMesh);
    } else {
      propMesh.position.set(0, -0.34, 0.14);
      rightArmGroup.add(propMesh);
    }
  }

  const headGroup = new THREE.Group();
  headGroup.name = 'headGroup';
  headGroup.position.set(0, 1.24, 0);
  headGroup.scale.setScalar(spec.headScale);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 28, 24), skinMat);
  head.scale.set(1.03, 0.98, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  const earGeo = new THREE.SphereGeometry(0.075, 14, 14);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.31, -0.02, -0.02);
  leftEar.scale.set(0.65, 1.0, 0.8);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.31;
  headGroup.add(leftEar, rightEar);

  const eyeTex = createEyeIrisTexture(spec.eyeColor);
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTex,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const eyeGeo = new THREE.SphereGeometry(0.094, 22, 20);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.115, 0.028, 0.262);
  leftEye.rotation.y = -Math.PI / 2;

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.115, 0.028, 0.262);
  rightEye.rotation.y = -Math.PI / 2;
  headGroup.add(leftEye, rightEye);

  // Curved upper eyelid lash arches for expressive Pixar warmth
  const lashMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.45 });
  for (const side of [-1, 1] as const) {
    const lash = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.011, 8, 16, Math.PI * 0.68),
      lashMat,
    );
    lash.position.set(side * 0.115, 0.042, 0.276);
    lash.rotation.z = Math.PI * 0.16;
    lash.rotation.x = -0.18;
    headGroup.add(lash);
  }

  const browGeo = new THREE.CapsuleGeometry(0.014, 0.068, 6, 10);
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.rotation.z = Math.PI / 2 + 0.14;
  leftBrow.position.set(-0.115, 0.148, 0.278);
  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.rotation.z = Math.PI / 2 - 0.14;
  rightBrow.position.set(0.115, 0.148, 0.278);
  headGroup.add(leftBrow, rightBrow);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 14), skinMat);
  nose.position.set(0, -0.025, 0.315);
  nose.scale.set(1.1, 0.9, 0.9);
  headGroup.add(nose);

  const cheekGeo = new THREE.SphereGeometry(0.052, 12, 12);
  const leftCheek = new THREE.Mesh(cheekGeo, cheekMat);
  leftCheek.position.set(-0.185, -0.065, 0.245);
  leftCheek.scale.set(1.2, 0.7, 0.4);
  const rightCheek = leftCheek.clone();
  rightCheek.position.x = 0.185;
  headGroup.add(leftCheek, rightCheek);

  const mouthGroup = createExpressiveMouthGroup(true);
  mouthGroup.position.set(0, -0.105, 0.285);
  headGroup.add(mouthGroup);

  // Optional Pixar-style rounded dark glasses frames with clear lenses
  if (spec.glasses) {
    const isHeroGlasses = spec.outfitStyle === 'uniform_vest';
    const frameRadius = isHeroGlasses ? 0.116 : 0.098;
    const frameTube = isHeroGlasses ? 0.017 : 0.011;
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e1b18',
      roughness: 0.3,
      metalness: 0.15,
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      roughness: 0.08,
      transparent: true,
      opacity: 0.14,
      clearcoat: 1.0,
    });
    for (const side of [-1, 1] as const) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(frameRadius, frameTube, 10, 26),
        frameMat,
      );
      ring.position.set(side * 0.122, 0.032, 0.338);
      headGroup.add(ring);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(frameRadius - 0.01, 20), lensMat);
      lens.position.set(side * 0.122, 0.032, 0.336);
      headGroup.add(lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.24), frameMat);
      temple.position.set(side * (0.122 + frameRadius), 0.04, 0.21);
      temple.rotation.y = side * -0.12;
      headGroup.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.048, frameTube * 1.25, 0.02), frameMat);
    bridge.position.set(0, 0.046, 0.342);
    headGroup.add(bridge);
  }

  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.335, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCrown.position.set(0, 0.032, -0.045);
  hairCrown.rotation.x = -0.35;
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  if (spec.accessory === 'wavy_pompadour') {
    // Lush sculpted swept-up wavy chestnut-brown pompadour locks
    const locks: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rot: [number, number, number];
      r: number;
    }> = [
      { pos: [0, 0.35, 0.04], scale: [1.45, 0.92, 1.05], rot: [-0.25, 0, 0], r: 0.18 },
      { pos: [-0.14, 0.33, 0.08], scale: [1.1, 0.95, 0.95], rot: [-0.18, 0.2, 0.28], r: 0.15 },
      { pos: [0.14, 0.34, 0.07], scale: [1.15, 0.98, 0.95], rot: [-0.18, -0.2, -0.25], r: 0.155 },
      { pos: [0.02, 0.42, 0.0], scale: [1.3, 0.8, 0.95], rot: [-0.35, 0.12, -0.1], r: 0.14 },
      { pos: [-0.24, 0.23, 0.05], scale: [0.85, 1.15, 0.9], rot: [0.1, 0.2, 0.35], r: 0.125 },
      { pos: [0.24, 0.24, 0.05], scale: [0.85, 1.15, 0.9], rot: [0.1, -0.2, -0.35], r: 0.125 },
      { pos: [-0.28, 0.11, -0.04], scale: [0.6, 1.1, 0.9], rot: [0, 0, 0.15], r: 0.11 },
      { pos: [0.28, 0.11, -0.04], scale: [0.6, 1.1, 0.9], rot: [0, 0, -0.15], r: 0.11 },
    ];
    for (const lock of locks) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(lock.r, 16, 14), hairMat);
      m.position.set(...lock.pos);
      m.scale.set(...lock.scale);
      m.rotation.set(...lock.rot);
      m.castShadow = true;
      headGroup.add(m);
    }
  } else {
    // Smooth side-swept sculpted bangs that clear the eyebrows cleanly
    const bangL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 14), hairMat);
    bangL.position.set(-0.14, 0.235, 0.14);
    bangL.scale.set(1.35, 0.52, 0.88);
    bangL.rotation.set(0.28, 0.15, 0.32);
    const bangR = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), hairMat);
    bangR.position.set(0.125, 0.24, 0.145);
    bangR.scale.set(1.3, 0.5, 0.85);
    bangR.rotation.set(0.28, -0.15, -0.28);
    const topSweep = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), hairMat);
    topSweep.position.set(0, 0.285, 0.08);
    topSweep.scale.set(1.4, 0.55, 0.9);
    headGroup.add(bangL, bangR, topSweep);

    if (spec.accessory === 'bob_hair') {
      for (const side of [-1, 1] as const) {
        const sideDrop = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 8, 12), hairMat);
        sideDrop.position.set(side * 0.29, 0.04, -0.02);
        sideDrop.rotation.z = side * 0.12;
        headGroup.add(sideDrop);
      }
    }
  }

  if (spec.accessory === 'ribbon_buns') {
    for (const side of [-1, 1] as const) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 16), hairMat);
      bun.position.set(side * 0.28, 0.24, -0.08);
      bun.castShadow = true;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.026, 10, 18),
        accentMat,
      );
      band.position.set(side * 0.24, 0.2, -0.05);
      band.rotation.y = side * 0.7;
      headGroup.add(bun, band);
    }
  } else if (spec.accessory === 'explorer_cap') {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.345, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
      accentMat,
    );
    capDome.position.set(0, 0.06, -0.01);
    capDome.rotation.x = -0.15;
    capDome.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.31, 0.03, 18, 1, false, -0.9, 1.8),
      accentMat,
    );
    visor.position.set(0, 0.17, 0.16);
    visor.rotation.x = 0.15;
    headGroup.add(capDome, visor);
  }

  group.add(headGroup);

  const mixer = new THREE.AnimationMixer(group);
  const { idleClip, speakClip } = createCharacterAnimationClips(
    headGroup,
    rightArmGroup,
    leftArmGroup,
    torso,
    pose,
    'human',
  );
  const idleAction = mixer.clipAction(idleClip);
  idleAction.setLoop(THREE.LoopRepeat, Infinity);
  idleAction.play();

  const speakAction = mixer.clipAction(speakClip);
  speakAction.setLoop(THREE.LoopRepeat, Infinity);
  speakAction.setEffectiveWeight(0);
  speakAction.play();

  return {
    group,
    headGroup,
    rightArmGroup,
    leftArmGroup,
    leftLegGroup,
    rightLegGroup,
    mouthGroup,
    eyeMeshes: [leftEye, rightEye],
    mixer,
    idleAction,
    speakAction,
    clips: [idleClip, speakClip],
    baseY: 0,
    phaseOffset: spec.id === 'kiki' ? 0 : 1.7,
    pose,
    species: 'human',
  };
}

function buildAnimalCharacter(
  spec: CharacterIdentitySpec,
  pose: CharacterPose,
): AnimatedCharacterHandle {
  const group = new THREE.Group();
  group.name = `char-${spec.id}`;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.skinColor,
    roughness: 0.62,
    sheen: 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.outfitAccentColor,
    roughness: 0.55,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: spec.cheekColor,
    roughness: 0.75,
    transparent: true,
    opacity: 0.7,
  });
  const eyeTex = createEyeIrisTexture(spec.eyeColor);
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTex,
    roughness: 0.12,
    clearcoat: 0.9,
  });

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 20),
    createContactShadowMaterial(),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  const headGroup = new THREE.Group();
  headGroup.name = 'headGroup';
  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'rightArmGroup';
  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'leftArmGroup';
  const mouthGroup = createExpressiveMouthGroup();
  const eyeMeshes: THREE.Mesh[] = [];
  let torsoObj: THREE.Object3D = headGroup;

  if (spec.id === 'burung') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 18), bodyMat);
    body.name = 'torsoObj';
    body.scale.set(0.95, 1.0, 1.25);
    body.position.y = 0.25;
    body.castShadow = true;
    group.add(body);
    torsoObj = body;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), accentMat);
    belly.position.set(0, 0.22, 0.1);
    group.add(belly);

    headGroup.position.set(0, 0.44, 0.12);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), bodyMat);
    head.castShadow = true;
    headGroup.add(head);

    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 }),
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.01, 0.18);
    headGroup.add(beak);

    mouthGroup.scale.setScalar(0.65);
    mouthGroup.position.set(0, -0.04, 0.15);
    headGroup.add(mouthGroup);

    const eyeGeo = new THREE.SphereGeometry(0.048, 14, 14);
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.08, 0.04, 0.11);
      eye.rotation.y = -Math.PI / 2;
      headGroup.add(eye);
      eyeMeshes.push(eye);

      const wing = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 14, 12),
        new THREE.MeshStandardMaterial({ color: spec.hairColor, roughness: 0.6 }),
      );
      wing.scale.set(0.35, 0.85, 1.2);
      wing.position.set(side * 0.2, 0.28, -0.02);
      if (side === 1) {
        rightArmGroup.add(wing);
        group.add(rightArmGroup);
      } else {
        leftArmGroup.add(wing);
        group.add(leftArmGroup);
      }
    }
    group.add(headGroup);
  } else if (spec.id === 'penyu') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.52 }),
    );
    shell.name = 'torsoObj';
    shell.position.y = 0.14;
    shell.scale.set(1.0, 0.9, 1.18);
    shell.castShadow = true;
    group.add(shell);
    torsoObj = shell;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.045, 10, 24), accentMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.16;
    rim.scale.set(1.0, 1.18, 1.0);
    group.add(rim);

    headGroup.position.set(0, 0.3, 0.36);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), bodyMat);
    head.castShadow = true;
    headGroup.add(head);

    mouthGroup.scale.setScalar(0.7);
    mouthGroup.position.set(0, -0.055, 0.135);
    headGroup.add(mouthGroup);

    const eyeGeo = new THREE.SphereGeometry(0.05, 14, 14);
    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.075, 0.04, 0.12);
      eye.rotation.y = -Math.PI / 2;
      headGroup.add(eye);
      eyeMeshes.push(eye);
    }
    group.add(headGroup, rightArmGroup, leftArmGroup);
  } else {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.24, 10, 16), bodyMat);
    torso.name = 'torsoObj';
    torso.position.y = 0.35;
    torso.castShadow = true;
    group.add(torso);
    torsoObj = torso;

    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.21, 0.2, 16), accentMat);
    vest.position.y = 0.34;
    group.add(vest);

    headGroup.position.set(0, 0.72, 0.04);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), bodyMat);
    head.castShadow = true;
    headGroup.add(head);

    const earLen = spec.id === 'kelinci' ? 0.32 : 0.14;
    const earGeo = new THREE.CapsuleGeometry(0.055, earLen, 8, 12);
    const innerEarMat = new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.65 });
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, bodyMat);
      ear.position.set(side * 0.11, 0.28 + (spec.id === 'kelinci' ? 0.07 : 0), -0.02);
      ear.rotation.z = side * -0.18;
      ear.castShadow = true;
      headGroup.add(ear);

      if (spec.id === 'kelinci') {
        const innerEar = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.03, earLen * 0.78, 6, 10),
          innerEarMat,
        );
        innerEar.position.set(side * 0.11, 0.34, 0.018);
        innerEar.rotation.z = side * -0.18;
        headGroup.add(innerEar);
      }

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 16), eyeMat);
      eye.position.set(side * 0.095, 0.032, 0.192);
      eye.rotation.y = -Math.PI / 2;
      headGroup.add(eye);
      eyeMeshes.push(eye);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), cheekMat);
      cheek.position.set(side * 0.14, -0.04, 0.18);
      headGroup.add(cheek);
    }

    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.45 }),
    );
    nose.position.set(0, -0.02, 0.24);
    headGroup.add(nose);

    mouthGroup.scale.setScalar(0.8);
    mouthGroup.position.set(0, -0.08, 0.21);
    headGroup.add(mouthGroup);

    if (spec.id === 'kelinci') {
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), bodyMat);
      tail.position.set(0, 0.24, -0.2);
      group.add(tail);
    }
    group.add(headGroup, rightArmGroup, leftArmGroup);
  }

  const mixer = new THREE.AnimationMixer(group);
  const { idleClip, speakClip } = createCharacterAnimationClips(
    headGroup,
    rightArmGroup,
    leftArmGroup,
    torsoObj,
    pose,
    'animal',
  );
  const idleAction = mixer.clipAction(idleClip);
  idleAction.setLoop(THREE.LoopRepeat, Infinity);
  idleAction.play();

  const speakAction = mixer.clipAction(speakClip);
  speakAction.setLoop(THREE.LoopRepeat, Infinity);
  speakAction.setEffectiveWeight(0);
  speakAction.play();

  return {
    group,
    headGroup,
    rightArmGroup,
    leftArmGroup,
    mouthGroup,
    eyeMeshes,
    mixer,
    idleAction,
    speakAction,
    clips: [idleClip, speakClip],
    baseY: 0,
    phaseOffset: spec.id.length * 0.9,
    pose,
    species: 'animal',
  };
}

export function buildStylizedCharacter(
  identityId: CharacterIdentityId,
  pose: CharacterPose,
  heldProp: CharacterHeldProp,
): AnimatedCharacterHandle {
  const spec = CHARACTER_IDENTITIES[identityId];
  if (spec.species === 'human') {
    return buildHumanCharacter(spec, pose, heldProp);
  }
  return buildAnimalCharacter(spec, pose);
}

export function animateCharacterFrame(
  handle: AnimatedCharacterHandle,
  t: number,
  deltaSec = 0.016,
  isSpeaking = false,
): void {
  const phase = t + handle.phaseOffset;

  // Advance keyframe AnimationMixer clips (breathing, nodding, expressive arm sway)
  const clampedDelta = Math.max(0.001, Math.min(deltaSec, 0.08));
  handle.speakAction.setEffectiveWeight(isSpeaking ? 0.72 : 0);
  handle.mixer.update(clampedDelta);

  // Living vertical bounce & gentle stepping walk (disabled when seated at a classroom desk)
  const isDeskRestPose = handle.pose === 'desk_clasp' || handle.pose === 'seated';
  handle.group.position.y =
    handle.baseY +
    (isDeskRestPose ? 0 : Math.abs(Math.sin(phase * 2.4)) * 0.024);
  if (
    handle.species === 'human' &&
    handle.leftLegGroup &&
    handle.rightLegGroup
  ) {
    const strideAmp = isDeskRestPose
      ? 0
      : handle.pose === 'carry_gift' || handle.pose === 'explore'
        ? 0.14
        : 0.04;
    handle.leftLegGroup.rotation.x = Math.sin(phase * 3.1) * strideAmp;
    handle.rightLegGroup.rotation.x = -Math.sin(phase * 3.1) * strideAmp;
  }

  // Reactive talking lip-sync when Gemini Neural TTS is playing
  const baseMouthScale = handle.species === 'animal' ? 0.75 : 1.0;
  if (isSpeaking) {
    const openAmt =
      1.0 +
      Math.max(0, Math.sin(t * 14.5 + handle.phaseOffset) * 0.75 + Math.sin(t * 9.2) * 0.45);
    handle.mouthGroup.scale.set(
      baseMouthScale * 1.05,
      baseMouthScale * openAmt,
      baseMouthScale,
    );
  } else {
    handle.mouthGroup.scale.set(baseMouthScale, baseMouthScale, baseMouthScale);
  }

  // Periodic natural blink (~every 4 seconds)
  const blinkWindow = phase % 4.1;
  const blinkScaleY =
    blinkWindow > 3.92 && blinkWindow < 4.08 ? 0.14 : 1.0;
  for (const eye of handle.eyeMeshes) {
    eye.scale.y = blinkScaleY;
  }
}

export function disposeCharacterHandle(handle: AnimatedCharacterHandle): void {
  handle.mixer.stopAllAction();
  handle.mixer.uncacheRoot(handle.group);
}
