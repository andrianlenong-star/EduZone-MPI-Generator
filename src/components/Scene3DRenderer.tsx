import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CHARACTER_IDENTITIES, type Scene3dSpec } from '../utils/scene3dSpec.ts';
import { disposeObject3D } from '../utils/threeMaterialsAndTextures.ts';
import { buildScene3dWorld } from '../utils/threeEnvironmentBuilder.ts';

export interface Scene3DRendererProps {
  spec: Scene3dSpec;
  conceptId: string;
  isSpeaking?: boolean;
  onPosterReady?: (conceptId: string, dataUrl: string) => void;
  onWebglUnavailable?: () => void;
}

function probeWebglRenderer(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl');
    if (!gl) {
      return { supported: false, isSoftwareGl: false };
    }
    const webglCtx = gl as WebGLRenderingContext;
    const dbg = webglCtx.getExtension('WEBGL_debug_renderer_info');
    const unmasked = dbg
      ? String(webglCtx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Microsoft Basic Render/i.test(
      unmasked,
    );
    webglCtx.getExtension('WEBGL_lose_context')?.loseContext();
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

export default function Scene3DRenderer({
  spec,
  conceptId,
  isSpeaking = false,
  onPosterReady,
  onWebglUnavailable,
}: Scene3DRendererProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activeCamId, setActiveCamId] = useState<'hero' | 'characters' | 'overview'>(
    'hero',
  );
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [renderMode, setRenderMode] = useState<'webgl-gpu' | 'software-gl'>(
    'webgl-gpu',
  );
  const [renderError, setRenderError] = useState<string | null>(null);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const autoRotateRef = useRef<boolean>(autoRotate);
  autoRotateRef.current = autoRotate;
  const isSpeakingRef = useRef<boolean>(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const onPosterReadyRef = useRef(onPosterReady);
  onPosterReadyRef.current = onPosterReady;

  const characterBadges = useMemo(
    () =>
      spec.characters.map((c) => CHARACTER_IDENTITIES[c.identityId]?.displayName || c.identityId),
    [spec.characters],
  );

  useEffect(() => {
    setActiveCamId('hero');
  }, [spec.preset, conceptId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const probe = probeWebglRenderer();
    if (!probe.supported) {
      setRenderError('WebGL tidak tersedia di browser ini.');
      onWebglUnavailable?.();
      return;
    }

    const isSoftwareGl = probe.isSoftwareGl;
    setRenderMode(isSoftwareGl ? 'software-gl' : 'webgl-gpu');

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setRenderError('Gagal menginisialisasi WebGLRenderer.');
      onWebglUnavailable?.();
      return;
    }

    const isMobile =
      typeof window !== 'undefined' && window.innerWidth < 768;
    const dpr = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', `Ilustrasi 3D: ${spec.title}`);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(spec.skyBottomColor);
    scene.fog = new THREE.FogExp2(spec.fogColor, spec.preset === 'solar_system' ? 0.012 : 0.015);
    sceneRef.current = scene;

    // Local Procedural HDRI Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Warm Key + Cool Sky Fill + Gentle Rim Lighting
    const hemiLight = new THREE.HemisphereLight(
      spec.skyTopColor,
      spec.groundColor,
      0.62,
    );
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fffbeb', 1.45);
    sunLight.position.set(5.5, 8.5, 5.2);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 26;
      sunLight.shadow.camera.left = -7.5;
      sunLight.shadow.camera.right = 7.5;
      sunLight.shadow.camera.top = 7.5;
      sunLight.shadow.camera.bottom = -7.5;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.58);
    rimLight.position.set(-5, 4, -6);
    scene.add(rimLight);

    if (spec.preset === 'classroom') {
      const warmDeskFill = new THREE.PointLight('#fed7aa', 2.4, 10, 1.5);
      warmDeskFill.position.set(0, 1.85, 2.8);
      scene.add(warmDeskFill);
    }

    // Camera + OrbitControls
    const initialW = Math.max(300, container.clientWidth || 640);
    const initialH = Math.max(220, container.clientHeight || 360);
    renderer.setSize(initialW, initialH, false);

    const heroCam = spec.cameras[0];
    const camera = new THREE.PerspectiveCamera(42, initialW / initialH, 0.1, 60);
    camera.position.set(...heroCam.position);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...heroCam.target);
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 13.5;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.55;
    controls.update();
    controlsRef.current = controls;

    // Build 3D World & Consistent Characters
    const worldHandle = buildScene3dWorld(spec);
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
    worldHandle.root.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const m of mats) {
        const tex = (m as unknown as Record<string, unknown>).map;
        if (tex instanceof THREE.Texture) {
          tex.anisotropy = maxAnisotropy;
          tex.needsUpdate = true;
        }
      }
    });
    scene.add(worldHandle.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // First synchronous render + export poster capture
    worldHandle.updateAnimation(0.2, 0.016, isSpeakingRef.current);
    renderer.render(scene, camera);
    try {
      const posterDataUrl = renderer.domElement.toDataURL('image/png');
      if (posterDataUrl.startsWith('data:image/png')) {
        onPosterReadyRef.current?.(conceptId, posterDataUrl);
      }
    } catch {
      // Ignore poster capture error if restricted
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.round(entry.contentRect.width));
        const h = Math.max(220, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    let disposed = false;
    let rafId = 0;
    let swTimer: ReturnType<typeof setTimeout> | null = null;
    const startMs = performance.now();
    let prevMs = startMs;
    const rawGl = renderer.getContext();

    function afterDraw(next: () => void) {
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(next);
        return;
      }
      const gl2 = rawGl as WebGL2RenderingContext;
      const sync =
        typeof gl2.fenceSync === 'function' && gl2.SYNC_GPU_COMMANDS_COMPLETE
          ? gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0)
          : null;
      if (!sync) {
        swTimer = setTimeout(next, 80);
        return;
      }
      const waitFence = () => {
        if (disposed) {
          gl2.deleteSync(sync);
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED) {
          swTimer = setTimeout(waitFence, 8);
          return;
        }
        gl2.deleteSync(sync);
        swTimer = setTimeout(next, 80);
      };
      gl2.flush();
      waitFence();
    }

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const deltaSec = (nowMs - prevMs) / 1000;
      prevMs = nowMs;

      if (document.hidden) {
        if (isSoftwareGl) {
          swTimer = setTimeout(tick, 400);
        } else {
          rafId = requestAnimationFrame(tick);
        }
        return;
      }

      const elapsedSec = (nowMs - startMs) / 1000;
      worldHandle.updateAnimation(elapsedSec, deltaSec, isSpeakingRef.current);
      controls.autoRotate = autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);

      afterDraw(tick);
    };

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (swTimer) clearTimeout(swTimer);
      resizeObserver.disconnect();
      controls.dispose();
      worldHandle.dispose();
      disposeObject3D(worldHandle.root);
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      cameraRef.current = null;
      controlsRef.current = null;
      rendererRef.current = null;
      sceneRef.current = null;
    };
  }, [spec, conceptId, onWebglUnavailable]);

  const handleCameraSwitch = (camId: 'hero' | 'characters' | 'overview') => {
    setActiveCamId(camId);
    const camPreset = spec.cameras.find((c) => c.id === camId) || spec.cameras[0];
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(...camPreset.position);
      controlsRef.current.target.set(...camPreset.target);
      controlsRef.current.update();
      if (rendererRef.current && sceneRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    }
  };

  const handleDownloadPng = () => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;
    rendererRef.current.render(sceneRef.current, cameraRef.current);
    const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${spec.preset}-${conceptId}.png`;
    a.click();
  };

  if (renderError) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        {renderError} Menggunakan mode ilustrasi vektor SVG lokal sebagai cadangan.
      </div>
    );
  }

  return (
    <div
      className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
      data-testid="scene-3d-container"
    >
      {/* Clean Header Strip (Never overlaying WebGL canvas) */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-indigo-950 via-slate-900 to-sky-950 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wide text-amber-300 flex items-center gap-1.5">
            <i className="fa-solid fa-cubes" aria-hidden="true"></i>
            EduZone 3D Animated Illustration Engine • {spec.presetLabel}
          </div>
          <div className="text-xs font-semibold text-white truncate">
            {spec.title}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
            Three.js PBR • 0 Biaya API
          </span>
          <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200">
            {characterBadges.length > 0
              ? `Figur: ${characterBadges.join(', ')}`
              : 'Narator: Studio AI TTS'}
          </span>
          {isSpeaking && (
            <span
              data-testid="scene-3d-lipsync-badge"
              className="px-2 py-0.5 rounded bg-amber-500/25 border border-amber-300/60 text-amber-100"
            >
              Narasi Suara Aktif
            </span>
          )}
        </div>
      </div>

      {/* Dedicated Empty WebGL Mount Target */}
      <div
        ref={mountRef}
        data-testid="scene-3d-canvas"
        data-preset={spec.preset}
        data-render-mode={renderMode}
        className="w-full h-[290px] sm:h-[360px] bg-sky-100 select-none touch-none"
      />

      {/* Compact Control Bar Below Canvas */}
      <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {spec.cameras.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => handleCameraSwitch(cam.id)}
              className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer transition-colors ${
                activeCamId === cam.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer transition-colors ${
              autoRotate
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {autoRotate ? 'Rotasi Otomatis: Aktif' : 'Rotasi Otomatis: Jeda'}
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold cursor-pointer flex items-center gap-1"
          >
            <i className="fa-solid fa-camera text-indigo-600" aria-hidden="true"></i>
            Simpan Poster PNG
          </button>
        </div>
      </div>
    </div>
  );
}
