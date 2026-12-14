import * as THREE from 'three';

function createCanvas2d(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  return { canvas, ctx };
}

export function createEyeIrisTexture(irisHex: string): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 256);

  // Clean bright animated-film sclera
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle sclera rim shading far from iris
  const rimGrad = ctx.createRadialGradient(128, 128, 92, 128, 128, 128);
  rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(1, 'rgba(203,213,225,0.34)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Outer iris (warm, large animated-film proportion)
  ctx.beginPath();
  ctx.arc(128, 128, 54, 0, Math.PI * 2);
  ctx.fillStyle = irisHex;
  ctx.fill();

  // Inner luminous iris depth
  const irisGrad = ctx.createRadialGradient(128, 142, 8, 128, 128, 54);
  irisGrad.addColorStop(0, '#ffffff');
  irisGrad.addColorStop(0.42, irisHex);
  irisGrad.addColorStop(1, '#090d16');
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(128, 128, 54, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Deep crisp pupil
  ctx.beginPath();
  ctx.arc(128, 128, 28, 0, Math.PI * 2);
  ctx.fillStyle = '#070b14';
  ctx.fill();

  // Primary animated-film catchlight
  ctx.beginPath();
  ctx.arc(110, 108, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Secondary micro catchlight
  ctx.beginPath();
  ctx.arc(146, 146, 6.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createFabricWeaveTexture(
  baseHex: string,
  stripeHex: string,
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(128, 128);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = stripeHex;
  ctx.globalAlpha = 0.14;
  for (let y = 0; y < 128; y += 8) {
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 8) {
    ctx.fillRect(x, 0, 2, 128);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.needsUpdate = true;
  return texture;
}

export function createGrassGroundTexture(
  baseHex: string,
  accentHex = '#22c55e',
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft sunlit lush meadow patches (strictly natural greens)
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 42; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const r = 12 + (i % 4) * 7;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle organic grass blades
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 28; i++) {
    const gx = (i * 37 + 13) % 256;
    const gy = (i * 61 + 7) % 256;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3, gy - 8);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 3, gy - 7);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#fef9c3';
  for (let i = 0; i < 14; i++) {
    const x = (i * 71 + 19) % 256;
    const y = (i * 41 + 11) % 256;
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.needsUpdate = true;
  return texture;
}

export function createGiftWrapTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 256);
  ctx.fillStyle = '#fb7185';
  ctx.fillRect(0, 0, 256, 256);

  // Cheerful polka dots
  ctx.fillStyle = '#fef08a';
  for (let y = 20; y < 256; y += 44) {
    for (let x = 20; x < 256; x += 44) {
      ctx.beginPath();
      ctx.arc(x + ((y / 44) % 2) * 18, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Golden ribbon cross
  ctx.fillStyle = '#facc15';
  ctx.fillRect(108, 0, 40, 256);
  ctx.fillRect(0, 108, 256, 40);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createSignboardTexture(
  headline: string,
  subline: string,
  accentHex: string,
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(512, 256);

  // Warm cream chalkboard background with wooden frame
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(16, 16, 480, 224);

  // Top accent ribbon
  ctx.fillStyle = accentHex;
  ctx.fillRect(16, 16, 480, 44);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EDUZONE 3D STUDIO', 256, 38);

  // Headline — auto-fit up to 2 lines cleanly inside 444px
  ctx.fillStyle = '#1e293b';
  const cleanHead = headline.trim() || 'EduZone 3D';
  const fitTextLines = (raw: string, maxW: number, maxSize: number, minSize: number, weight = 'bold') => {
    let size = maxSize;
    while (size >= minSize) {
      ctx.font = `${weight} ${size}px system-ui, -apple-system, sans-serif`;
      if (ctx.measureText(raw).width <= maxW) {
        return { lines: [raw], size };
      }
      size -= 2;
    }
    const words = raw.split(/\s+/);
    if (words.length >= 2) {
      const mid = Math.ceil(words.length / 2);
      const line1 = words.slice(0, mid).join(' ');
      const line2 = words.slice(mid).join(' ');
      let wSize = maxSize - 6;
      while (wSize >= minSize) {
        ctx.font = `${weight} ${wSize}px system-ui, -apple-system, sans-serif`;
        if (ctx.measureText(line1).width <= maxW && ctx.measureText(line2).width <= maxW) {
          return { lines: [line1, line2], size: wSize };
        }
        wSize -= 2;
      }
      ctx.font = `${weight} ${minSize}px system-ui, -apple-system, sans-serif`;
      return { lines: [line1, line2], size: minSize };
    }
    ctx.font = `${weight} ${minSize}px system-ui, -apple-system, sans-serif`;
    return { lines: [raw], size: minSize };
  };

  const headLayout = fitTextLines(cleanHead, 444, 38, 22, 'bold');
  ctx.font = `bold ${headLayout.size}px system-ui, -apple-system, sans-serif`;
  if (headLayout.lines.length === 1) {
    ctx.fillText(headLayout.lines[0], 256, 122, 444);
  } else {
    ctx.fillText(headLayout.lines[0], 256, 102, 444);
    ctx.fillText(headLayout.lines[1], 256, 138, 444);
  }

  // Subline — auto-fit cleanly inside 444px
  ctx.fillStyle = '#475569';
  const cleanSub = subline.trim() || 'Pembelajaran Interaktif 3D';
  const subLayout = fitTextLines(cleanSub, 444, 21, 14, '600');
  ctx.font = `600 ${subLayout.size}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(subLayout.lines[0], 256, 194, 444);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createPlanetTexture(
  kind: 'sun' | 'earth' | 'mars' | 'saturn',
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 128);
  if (kind === 'sun') {
    const grad = ctx.createLinearGradient(0, 0, 256, 128);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.5, '#f97316');
    grad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
  } else if (kind === 'earth') {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(68, 56, 32, 22, 0.3, 0, Math.PI * 2);
    ctx.ellipse(174, 62, 38, 28, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.ellipse(115, 30, 36, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(190, 96, 32, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'mars') {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#9a3412';
    ctx.beginPath();
    ctx.arc(84, 60, 18, 0, Math.PI * 2);
    ctx.arc(178, 76, 14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(0, 0, 256, 128);
    const bandColors = ['#f59e0b', '#fcd34d', '#d97706', '#fef3c7'];
    bandColors.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, idx * 32, 256, 16);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowMaterial(): THREE.MeshBasicMaterial {
  const { canvas, ctx } = createCanvas2d(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.35)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
}

export function createWoodDeskTexture(
  baseHex = '#c68346',
  grainHex = '#8d5324',
): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal oak planks & organic wood grain lines
  ctx.strokeStyle = grainHex;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 2;
  for (let y = 12; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 32; x <= 256; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 2.5);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#fef3c7';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(0, i * 44 + 4, 256, 5);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.needsUpdate = true;
  return texture;
}

export function createNotebookSheetTexture(accentHex = '#fef08a'): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 192);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 256, 192);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 2;
  for (let y = 26; y < 176; y += 20) {
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(238, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.beginPath();
  ctx.moveTo(36, 12);
  ctx.lineTo(36, 180);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createWindowGlowTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas2d(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#93c5fd');
  grad.addColorStop(0.55, '#dbeafe');
  grad.addColorStop(1, '#fef3c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft sunlit exterior haze
  const sunGlow = ctx.createRadialGradient(128, 110, 12, 128, 110, 125);
  sunGlow.addColorStop(0, 'rgba(255, 251, 235, 0.92)');
  sunGlow.addColorStop(0.6, 'rgba(254, 240, 138, 0.45)');
  sunGlow.addColorStop(1, 'rgba(147, 197, 253, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const mat of mats) {
      if (!mat || disposedMaterials.has(mat)) continue;
      disposedMaterials.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const key of [
        'map',
        'normalMap',
        'roughnessMap',
        'metalnessMap',
        'aoMap',
        'emissiveMap',
      ]) {
        const tex = record[key];
        if (tex instanceof THREE.Texture && !disposedTextures.has(tex)) {
          disposedTextures.add(tex);
          tex.dispose();
        }
      }
      mat.dispose();
    }
  });
}
