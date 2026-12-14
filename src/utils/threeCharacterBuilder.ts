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
  species: 'animal';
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
  species: 'animal',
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

  const rightArmDeltaZ = 0.24;
  const rightArmDeltaX =
    pose === 'present' || pose === 'explore' ? 0.12 : 0.05;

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
      baseLeftZ - 0.24,
      baseLeftZ,
      baseLeftZ + 0.18,
      baseLeftZ,
    ],
  );

  const idleTracks: THREE.KeyframeTrack[] = [headZTrack, headYTrack, rightArmZTrack, rightArmXTrack, leftArmZTrack];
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
      baseRightZ + 0.26,
      baseRightZ - 0.06,
      baseRightZ + 0.22,
      baseRightZ,
    ],
  );
  const speakClip = new THREE.AnimationClip('speakingGesture', 1.8, [
    speakHeadX,
    speakRightArmZ,
  ]);

  return { idleClip, speakClip };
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

    const earLen = 0.14;
    const earGeo = new THREE.CapsuleGeometry(0.055, earLen, 8, 12);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, bodyMat);
      ear.position.set(side * 0.11, 0.28, -0.02);
      ear.rotation.z = side * -0.18;
      ear.castShadow = true;
      headGroup.add(ear);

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
  _heldProp: CharacterHeldProp,
): AnimatedCharacterHandle {
  const spec = CHARACTER_IDENTITIES[identityId];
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

  handle.group.position.y =
    handle.baseY + Math.abs(Math.sin(phase * 2.4)) * 0.024;

  // Reactive talking lip-sync when Gemini Neural TTS is playing
  const baseMouthScale = 0.75;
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
