import * as THREE from './vendor/three.module.min.js';
import {
  MAX_CURL_ANGLE,
  RESTING_SHEET_BASE_Z,
  restingSheetArchOffset,
  clamp,
  computeObliqueCurlAngle,
  dampCurlAngle,
  computeCurlProfile,
  deformCurlBuffers,
  decideDragRelease,
  computeCornerPeek
} from './book-curl-geometry.js?v=apple-curl-3';
import { classifyBookPointerTap } from './book-renderer-state.js?v=apple-curl-3';
import { paintBookPage, createCrispPage, preloadBookImages } from './book-page-art.js?v=apple-curl-3';
import { pageMatrix } from './book-projection.mjs';
import { dragBookView, bookGesture } from './book-view-state.mjs?v=3';
import { adjacentPage } from './portfolio-book-state.mjs?v=2';

const CURL_COLS = 44;
const CURL_ROWS = 32;
const DEFAULT_AUTO_THETA = -0.32; // ~ -18.3 deg natural lower-corner hand lift

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(resolve, ms))
  ]);
}

// Real geometry, lighting, oblique developable cylindrical curl, and two independently typeset paper faces.
export async function createBookScene(
  host,
  chapters,
  { initialPage = 0, onPage, readChapter, mobileReading = false, onLoss }
) {
  const W = 2.65, H = 3.65, count = chapters.length * 2 + 2;
  await withTimeout(document.fonts?.load?.('40px "Songti SC"')?.catch?.(() => {}), 1500);

  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let renderer = null;
  let observer = null;
  let crisp = null;
  let tools = null;
  let canvas = null;
  let grain = null;
  let bindingMap = null;
  let raf = 0;
  let peekRaf = 0;
  let resizeRaf = 0;
  let lastWidth = 0;
  let lastHeight = 0;
  let disposed = false;
  const textures = new Map();
  const scene = new THREE.Scene();

  function cleanupWindowListeners() {
    window.removeEventListener('blur', onWindowBlur);
  }

  let onWindowBlur = () => {};

  function dispose() {
    if (disposed) return;
    disposed = true;
    cleanupWindowListeners();
    observer?.disconnect();
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (peekRaf) {
      cancelAnimationFrame(peekRaf);
      peekRaf = 0;
    }
    if (resizeRaf) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    textures.forEach((t) => t.dispose());
    textures.clear();
    grain?.dispose();
    bindingMap?.dispose();
    crisp?.remove();
    tools?.remove();
    const geometries = new Set(), materials = new Set();
    scene.traverse((m) => {
      if (m.geometry) geometries.add(m.geometry);
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mat) => materials.add(mat));
        else materials.add(m.material);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    renderer?.dispose();
    canvas?.remove();
  }

  try {
    host.tabIndex = 0;
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', '锻造之书，方向键翻页');

    renderer = new THREE.WebGLRenderer({
      antialias: !mobileReading,
      alpha: true,
      powerPreference: mobileReading ? 'low-power' : 'high-performance'
    });
    renderer.setPixelRatio(
      mobileReading
        ? Math.min(devicePixelRatio, 1.5)
        : Math.min(Math.max(devicePixelRatio, 1.5), 2)
    );
    renderer.shadowMap.enabled = !mobileReading;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;

    canvas = renderer.domElement;
    canvas.className = 'epic-webgl';
    canvas.setAttribute('aria-label', '立体作品册，捏住页角或左右拖动书页自由翻阅');
    canvas.setAttribute('role', 'img');
    // Keep hidden until startup textures settle so an early loadingGuard never shows two half-ready layers.
    canvas.hidden = true;
    host.append(canvas);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    const book = new THREE.Group();
    const pivot = new THREE.Group();
    pivot.add(book);
    scene.add(pivot, new THREE.HemisphereLight(0xfff8ec, 0x2c261e, 1.48));

    const lamp = new THREE.DirectionalLight(0xfff5e4, 2.35);
    lamp.position.set(-2.8, 1.35, 7.2);
    lamp.castShadow = !mobileReading;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.camera.left = -4.2;
    lamp.shadow.camera.right = 4.2;
    lamp.shadow.camera.top = 4.2;
    lamp.shadow.camera.bottom = -4.2;
    lamp.shadow.normalBias = 0.018;
    lamp.shadow.bias = -0.00035;
    lamp.shadow.radius = 4.5;
    scene.add(lamp);

    const fill = new THREE.DirectionalLight(0xfff2de, 0.72);
    fill.position.set(4.2, -1.8, 4.4);
    scene.add(fill);

    const grainCanvas = document.createElement('canvas');
    grainCanvas.width = grainCanvas.height = 256;
    const grainContext = grainCanvas.getContext('2d');
    const grainData = grainContext.createImageData(256, 256);
    let seed = 173;
    for (let i = 0; i < grainData.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const value = 100 + (seed >>> 27) * 2;
      grainData.data.set([value, value, value, 255], i);
    }
    grainContext.putImageData(grainData, 0, 0);
    grain = new THREE.CanvasTexture(grainCanvas);
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.repeat.set(5, 5);

    const leather = new THREE.MeshStandardMaterial({
      color: 0x221d17,
      roughness: 0.8,
      metalness: 0.08,
      bumpMap: grain,
      bumpScale: 0.013
    });
    const brass = new THREE.MeshStandardMaterial({
      color: 0x9b8153,
      roughness: 0.46,
      metalness: 0.72
    });
    const paperBlockMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfba,
      roughness: 0.96,
      bumpMap: grain,
      bumpScale: 0.005
    });

    function box(w, h, d, x, z, mat) {
      let geometry;
      if (mat === leather && w > 1) {
        const r = 0.065, s = new THREE.Shape();
        s.moveTo(-w / 2 + r, -h / 2);
        s.lineTo(w / 2 - r, -h / 2);
        s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
        s.lineTo(w / 2, h / 2 - r);
        s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
        s.lineTo(-w / 2 + r, h / 2);
        s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
        s.lineTo(-w / 2, -h / 2 + r);
        s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
        geometry = new THREE.ExtrudeGeometry(s, {
          depth: d - 0.024,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.012,
          bevelSegments: 3,
          steps: 1
        });
        geometry.translate(0, 0, -d / 2 + 0.012);
      } else {
        geometry = new THREE.BoxGeometry(w, h, d);
      }
      const m = new THREE.Mesh(geometry, mat);
      m.position.set(x, 0, z);
      m.castShadow = true;
      m.receiveShadow = true;
      book.add(m);
      return m;
    }

    const leftBase = box(W + 0.12, H + 0.14, 0.078, -W / 2, -0.34, leather);
    const rightBase = box(W + 0.12, H + 0.14, 0.078, W / 2, -0.34, leather);
    // Paper blocks meet flush at x = 0 so no dark leather spine ever leaks between open pages.
    const leftStack = box(W - 0.028, H - 0.032, 0.275, -W / 2 + 0.014, -0.15, paperBlockMat);
    const rightStack = box(W - 0.028, H - 0.032, 0.275, W / 2 - 0.014, -0.15, paperBlockMat);
    const spine = box(0.15, H + 0.11, 0.31, 0, -0.22, leather);

    const frontBoard = box(W + 0.12, H + 0.14, 0.072, W / 2, 0.34, leather);
    frontBoard.visible = false;

    const bindingMaterial = new THREE.MeshStandardMaterial({
      color: 0x2c2219,
      roughness: 0.85,
      bumpMap: grain,
      bumpScale: 0.015
    });
    const backBindings = [-1, 1].map((side) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), bindingMaterial);
      m.position.set((side * W) / 2, 0, -0.386);
      m.rotation.y = Math.PI;
      book.add(m);
      return m;
    });

    const coverCorners = new THREE.Group();
    book.add(coverCorners);
    for (const x of [0.03, W - 0.03]) {
      for (const y of [-H / 2, H / 2]) {
        for (const [w, h] of [
          [0.24, 0.055],
          [0.055, 0.24]
        ]) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.026), brass);
          m.position.set(
            x + (w > 0.1 ? (x < W / 2 ? 0.09 : -0.09) : 0),
            y + (h > 0.1 ? (y < 0 ? 0.09 : -0.09) : 0),
            0.396
          );
          m.castShadow = true;
          coverCorners.add(m);
        }
      }
    }
    for (const y of [-1.2, -0.65, 0.65, 1.2]) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, H * 0.036, 12), leather);
      rib.rotation.z = Math.PI / 2;
      rib.position.set(0.02, y, 0.34);
      coverCorners.add(rib);
    }

    // Multi-layered physical page block edges (head, tail, and fore-edge) + brass clasps.
    const edges = new THREE.Group();
    book.add(edges);
    const edgeLightMat = new THREE.MeshStandardMaterial({ color: 0xe2d6bc, roughness: 0.96 });
    const edgeDarkMat = new THREE.MeshStandardMaterial({ color: 0xb4a689, roughness: 0.98 });
    const edgeGiltMat = new THREE.MeshStandardMaterial({ color: 0xc8b282, roughness: 0.72, metalness: 0.18 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 18; i++) {
        const stratumMat = i % 5 === 0 ? edgeGiltMat : i % 2 ? edgeDarkMat : edgeLightMat;
        const zPos = -0.282 + i * 0.0156;
        const tailEdge = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.008, 0.003), stratumMat);
        tailEdge.position.set((side * W) / 2, -H / 2 - 0.002, zPos);
        tailEdge.userData.side = side;
        edges.add(tailEdge);

        const headEdge = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.007, 0.003), stratumMat);
        headEdge.position.set((side * W) / 2, H / 2 - 0.014, zPos);
        headEdge.userData.side = side;
        edges.add(headEdge);

        const foreEdge = new THREE.Mesh(new THREE.BoxGeometry(0.005, H - 0.032, 0.003), stratumMat);
        foreEdge.position.set(side * (W - 0.013), 0, zPos);
        foreEdge.userData.side = side;
        edges.add(foreEdge);
      }
      for (const y of [-1, 1]) {
        const metal = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.018), brass);
        metal.position.set(side * (W - 0.06), y * (H / 2 - 0.03), -0.29);
        metal.userData.side = side;
        edges.add(metal);
      }
    }

    const deskShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 20),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.58 })
    );
    deskShadow.position.z = -0.408;
    deskShadow.receiveShadow = true;
    scene.add(deskShadow);

    // Shared real-time oblique curl shadow & unpeeled-region occlusion uniforms for resting sheets.
    const curlShadowUniforms = {
      uCurlActive: { value: 0 },
      uCurlVisible: { value: 0 },
      uCurlMirror: { value: 1 },
      uCreaseDir: { value: new THREE.Vector2(1, 0) },
      uCreasePos: { value: W },
      uCurlRadius: { value: 0.25 },
      uCurlProgress: { value: 0 }
    };

    function resetShadowUniforms() {
      curlShadowUniforms.uCurlActive.value = 0;
      curlShadowUniforms.uCurlVisible.value = 0;
    }

    function updateShadowUniforms(profile, meshReverse, intensity = 1, maskUnpeeled = true) {
      const fade = Math.pow(Math.sin(Math.PI * clamp(profile.q, 0, 1)), 0.38);
      curlShadowUniforms.uCurlActive.value = fade * intensity;
      curlShadowUniforms.uCurlVisible.value = maskUnpeeled && curlMesh.visible ? 1 : 0;
      curlShadowUniforms.uCurlMirror.value = meshReverse ? -1 : 1;
      curlShadowUniforms.uCreaseDir.value.set(profile.cosT, profile.sinT);
      curlShadowUniforms.uCreasePos.value = profile.crease;
      curlShadowUniforms.uCurlRadius.value = Math.max(0.05, profile.radius);
      curlShadowUniforms.uCurlProgress.value = profile.q;
    }

    const mats = [0, 1].map((slot) => {
      const offsetX = slot === 0 ? -W / 2 + 0.001 : W / 2 - 0.001;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.96,
        bumpMap: grain,
        bumpScale: 0.004,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uPageOffsetX = { value: offsetX };
        shader.uniforms.uCurlActive = curlShadowUniforms.uCurlActive;
        shader.uniforms.uCurlVisible = curlShadowUniforms.uCurlVisible;
        shader.uniforms.uCurlMirror = curlShadowUniforms.uCurlMirror;
        shader.uniforms.uCreaseDir = curlShadowUniforms.uCreaseDir;
        shader.uniforms.uCreasePos = curlShadowUniforms.uCreasePos;
        shader.uniforms.uCurlRadius = curlShadowUniforms.uCurlRadius;
        shader.uniforms.uCurlProgress = curlShadowUniforms.uCurlProgress;

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uPageOffsetX;\nvarying vec2 vBookXY;'
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvBookXY = vec2(transformed.x + uPageOffsetX, transformed.y);'
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uCurlActive;
            uniform float uCurlVisible;
            uniform float uCurlMirror;
            uniform vec2 uCreaseDir;
            uniform float uCreasePos;
            uniform float uCurlRadius;
            uniform float uCurlProgress;
            varying vec2 vBookXY;`
          )
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            if (uCurlVisible > 0.5) {
              float mxMask = vBookXY.x * uCurlMirror;
              float myMask = vBookXY.y;
              float distMask = mxMask * uCreaseDir.x + myMask * uCreaseDir.y - uCreasePos;
              if (
                mxMask > 0.025 &&
                mxMask < ${(W - 0.025).toFixed(3)} &&
                abs(myMask) < ${(H * 0.5 - 0.025).toFixed(3)} &&
                distMask < -0.028
              ) {
                discard;
              }
            }
            if (uCurlActive > 0.001) {
              float mx = vBookXY.x * uCurlMirror;
              float my = vBookXY.y;
              float s = mx * uCreaseDir.x + my * uCreaseDir.y;
              float dist = s - uCreasePos;
              float originShadow = 0.0;
              float destShadow = 0.0;
              if (mx >= -0.02) {
                float rollSpan = max(0.18, uCurlRadius * 3.1);
                float underRoll = smoothstep(-0.025, 0.035, dist) * (1.0 - smoothstep(0.02, rollSpan, dist));
                float contact = exp(-max(0.0, dist) / max(0.05, uCurlRadius * 0.48)) * smoothstep(-0.02, 0.02, dist);
                originShadow = 0.22 * underRoll + 0.14 * contact;
              }
              if (mx <= 0.04) {
                float sEdge = ${W.toFixed(3)} * uCreaseDir.x + my * uCreaseDir.y;
                float hasFlap = smoothstep(0.0, 0.18, sEdge - (uCreasePos + 3.14159265 * uCurlRadius));
                float sTip = 2.0 * uCreasePos + 3.14159265 * uCurlRadius - sEdge;
                float underFlap = smoothstep(sTip - 0.28, sTip + 0.12, s) * (1.0 - smoothstep(-0.04, 0.04, mx));
                destShadow = 0.21 * hasFlap * underFlap * sin(3.14159265 * uCurlProgress);
              }
              diffuseColor.rgb *= 1.0 - uCurlActive * clamp(originShadow + destShadow, 0.0, 0.35);
            }`
          );
      };
      mat.customProgramCacheKey = () => `epic-resting-paper-${slot}-v2`;
      return mat;
    });

    function restingPaper(meshOffsetX) {
      const g = new THREE.PlaneGeometry(W, H, 44, 16);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        // Exact book-space X -> canonical restingSheetArchOffset(uSpine), strictly isomorphic with curlMesh!
        const bookX = meshOffsetX + p.getX(i);
        const uSpine = clamp(Math.abs(bookX) / W, 0, 1);
        p.setZ(i, restingSheetArchOffset(uSpine));
      }
      g.computeVertexNormals();
      return g;
    }

    const leftOffsetX = -W / 2 + 0.001;
    const rightOffsetX = W / 2 - 0.001;

    const left = new THREE.Mesh(restingPaper(leftOffsetX), mats[0]);
    left.position.set(leftOffsetX, 0, RESTING_SHEET_BASE_Z);
    left.renderOrder = 1;
    left.receiveShadow = true;
    book.add(left);

    const right = new THREE.Mesh(restingPaper(rightOffsetX), mats[1]);
    right.position.set(rightOffsetX, 0, RESTING_SHEET_BASE_Z);
    right.renderOrder = 1;
    right.receiveShadow = true;
    book.add(right);

    const leftWing = new THREE.Group();
    book.add(leftWing);
    [
      leftBase,
      leftStack,
      left,
      backBindings[0],
      ...edges.children.filter((m) => m.userData.side === -1)
    ].forEach((m) => leftWing.add(m));
    const leftGuards = coverCorners.clone();
    leftGuards.rotation.y = Math.PI;
    leftWing.add(leftGuards);
    const coverOutside = new THREE.MeshStandardMaterial({
      roughness: 0.84,
      bumpMap: grain,
      bumpScale: 0.015
    });
    backBindings[0].material = coverOutside;

    // Single high-precision DoubleSide curling sheet: zero Z-fighting, exact front/back ink registration.
    const curlGeom = new THREE.PlaneGeometry(W, H, CURL_COLS, CURL_ROWS);
    curlGeom.translate(W / 2, 0, 0);
    const shadeArray = new Float32Array((CURL_COLS + 1) * (CURL_ROWS + 1) * 2);
    for (let i = 0; i < shadeArray.length; i += 2) {
      shadeArray[i] = 1;
      shadeArray[i + 1] = 0;
    }
    const shadeAttr = new THREE.BufferAttribute(shadeArray, 2);
    shadeAttr.setUsage(THREE.DynamicDrawUsage);
    curlGeom.setAttribute('aCurlShade', shadeAttr);
    curlGeom.attributes.position.setUsage(THREE.DynamicDrawUsage);
    curlGeom.attributes.normal.setUsage(THREE.DynamicDrawUsage);

    const curlUniforms = {
      uBackMap: { value: null }
    };
    const curlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      roughness: 0.93,
      metalness: 0.0,
      bumpMap: grain,
      bumpScale: 0.004
    });
    curlMat.onBeforeCompile = (shader) => {
      shader.uniforms.uBackMap = curlUniforms.uBackMap;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec2 aCurlShade;\nvarying vec2 vCurlShade;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvCurlShade = aCurlShade;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uBackMap;\nvarying vec2 vCurlShade;'
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
            vec2 curlUv = gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y);
            vec4 sampledDiffuseColor = gl_FrontFacing ? texture2D(map, curlUv) : texture2D(uBackMap, curlUv);
            diffuseColor *= sampledDiffuseColor;
          #endif
          diffuseColor.rgb = diffuseColor.rgb * vCurlShade.x + vec3(1.0, 0.968, 0.895) * vCurlShade.y;`
        );
    };
    curlMat.customProgramCacheKey = () => 'epic-oblique-curl-sheet-v1';

    const curlMesh = new THREE.Mesh(curlGeom, curlMat);
    curlMesh.renderOrder = 3;
    curlMesh.castShadow = !mobileReading;
    curlMesh.receiveShadow = false;
    curlMesh.visible = false;
    curlMesh.frustumCulled = false;
    book.add(curlMesh);

    let current = initialPage;
    let committed = initialPage;
    let animation = null;
    let portrait = false;
    let drag = null;
    let view = { yaw: 0, pitch: 0, x: 0, y: 0 };
    let viewMode = 'read';

    const peekState = { active: false, reverse: false, progress: 0, theta: 0 };
    let peekTarget = { active: false, reverse: false, progress: 0, theta: 0 };

    crisp = document.createElement('div');
    crisp.className = 'epic-crisp-layer';
    crisp.dataset.mode = viewMode;
    crisp.hidden = true;
    host.append(crisp);
    const crispSlots = [null, null];

    tools = document.createElement('div');
    tools.className = 'epic-model-tools';
    tools.hidden = true;
    tools.innerHTML =
      '<span class="epic-model-hint">捏住页角自由斜向翻页 · 轻点页面看完整介绍</span><div><button type="button" data-view="read" aria-pressed="true">翻页</button><button type="button" data-view="rotate" aria-pressed="false">旋转</button><button type="button" data-view="pan" aria-pressed="false">移动</button><button type="button" data-view="cover">合书</button><button type="button" data-view="reset">复位</button></div>';
    host.before(tools);

    function draw() {
      if (!disposed) {
        renderer.render(scene, camera);
        positionCrispPages();
      }
    }

    function positionCrispPages() {
      const busy = Boolean(
        animation ||
          drag?.active ||
          curlMesh.visible ||
          peekState.active ||
          peekState.progress > 0 ||
          peekTarget.active
      );
      crisp.hidden = busy;
      if (busy) return;
      if (!mobileReading && (current === 0 || current === count - 1)) {
        crisp.hidden = true;
        return;
      }
      book.updateMatrixWorld(true);
      for (const [slot, mesh] of [left, right].entries()) {
        const index = mesh.material.map?.userData.pageIndex;
        const normal = new THREE.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
        const towardCamera = camera.position
          .clone()
          .sub(mesh.getWorldPosition(new THREE.Vector3()))
          .normalize();
        if (!mesh.visible || index === undefined || normal.dot(towardCamera) < 0.08) {
          if (crispSlots[slot]) crispSlots[slot].hidden = true;
          continue;
        }
        let el = crispSlots[slot];
        if (!el || el.dataset.page !== String(index)) {
          const nextEl = createCrispPage(index, count, chapters);
          nextEl.classList.add(mobileReading ? 'is-reading-surface' : 'is-hit-surface');
          nextEl.dataset.page = String(index);
          if (el) el.replaceWith(nextEl);
          else crisp.append(nextEl);
          el = crispSlots[slot] = nextEl;
        }
        el.hidden = false;
        el.querySelectorAll('.crisp-page-edge').forEach((edge) => {
          edge.hidden =
            !portrait && (slot === 0 ? edge.classList.contains('next') : edge.classList.contains('prev'));
        });
        const points = [
          [-W / 2, H / 2],
          [W / 2, H / 2],
          [W / 2, -H / 2],
          [-W / 2, -H / 2]
        ].map(([x, y]) => {
          const p = new THREE.Vector3(x, y, 0.04);
          mesh.localToWorld(p);
          p.project(camera);
          return {
            x: ((p.x + 1) * canvas.clientWidth) / 2,
            y: ((1 - p.y) * canvas.clientHeight) / 2
          };
        });
        el.style.transform = 'matrix3d(' + pageMatrix(points).join(',') + ')';
      }
    }

    crisp.addEventListener('click', (e) => {
      const action = e.target.closest('[data-surface-action]')?.dataset.surfaceAction;
      if (action === 'next') next(true);
      if (action === 'prev') prev(true);
      if (action === 'open') turn(1, true);
      if (action === 'read') readChapter(Math.max(0, Math.floor((current - 1) / 2)), e.target);
    });

    function requestDraw() {
      if (!raf && !disposed) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          draw();
        });
      }
    }

    const images = new Map();
    function loadImage(src) {
      if (!src) return null;
      if (images.has(src)) {
        const cached = images.get(src);
        return cached.complete && cached.naturalWidth ? cached : null;
      }
      const img = new Image();
      images.set(src, img);
      let retried = false;
      img.onerror = () => {
        if (disposed || retried) return;
        retried = true;
        img.src = src + (src.includes('?') ? '&' : '?') + 'book-retry=1';
      };
      img.onload = () => {
        if (disposed) return;
        if (src.includes('leather-binding')) {
          bindingMap?.dispose();
          bindingMap = new THREE.Texture(img);
          bindingMap.colorSpace = THREE.SRGBColorSpace;
          bindingMap.needsUpdate = true;
          bindingMaterial.map = bindingMap;
          bindingMaterial.color.set(0xffffff);
          bindingMaterial.needsUpdate = true;
        }
        for (const [index, texture] of textures) {
          try {
            paintBookPage(texture.image.getContext('2d'), index, count, chapters, loadImage);
            texture.needsUpdate = true;
          } catch (err) {
            console.warn('[portfolio book] texture repaint skipped:', index, err);
          }
        }
        requestDraw();
      };
      img.src = src;
      return null;
    }

    function makeTexture(index) {
      const safeIndex = Math.max(0, Math.min(count - 1, Math.trunc(Number(index) || 0)));
      if (textures.has(safeIndex)) return textures.get(safeIndex);
      const texCanvas = document.createElement('canvas');
      texCanvas.width = mobileReading ? 768 : 1024;
      texCanvas.height = mobileReading ? 1056 : 1408;
      try {
        paintBookPage(texCanvas.getContext('2d'), safeIndex, count, chapters, loadImage);
      } catch (err) {
        console.warn('[portfolio book] page paint fallback:', safeIndex, err);
      }
      const texture = new THREE.CanvasTexture(texCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      texture.userData.pageIndex = safeIndex;
      textures.set(safeIndex, texture);
      return texture;
    }

    function staticPages(page = current) {
      const closed = page === 0 || page === count - 1;
      const coverBtn = tools.querySelector('[data-view="cover"]');
      if (coverBtn) coverBtn.textContent = closed ? '打开' : '合书';
      const start = page === 0 ? 0 : page % 2 === 0 ? page - 1 : page;

      left.visible = leftBase.visible = leftStack.visible = !portrait && !closed;
      right.visible = true;
      rightBase.visible = rightStack.visible = true;
      edges.visible = !closed;
      spine.visible = true;
      spine.scale.z = closed ? 0.79 / 0.31 : 1;
      spine.position.set(closed ? -0.04 : 0, 0, closed ? 0 : -0.22);
      frontBoard.visible = coverCorners.visible = closed;
      right.position.x = closed || portrait ? W / 2 : rightOffsetX;
      right.position.z = closed ? 0.386 : RESTING_SHEET_BASE_Z;
      leftWing.visible = !portrait && !closed;
      leftWing.rotation.y = 0;
      rightStack.position.x = closed || portrait ? W / 2 : W / 2 - 0.014;
      rightStack.scale.z = closed ? 2 : 1;
      rightStack.position.z = closed ? 0 : -0.15;

      coverOutside.map = makeTexture(page === count - 1 ? count - 1 : 0);
      coverOutside.needsUpdate = true;
      backBindings[0].visible = !portrait && !closed;

      mats[1].bumpMap = grain;
      mats[1].bumpScale = closed ? 0.024 : 0.004;
      mats[1].roughness = closed ? 0.8 : 0.96;

      const center = portrait || closed ? W / 2 : 0;
      book.position.x = -center;
      pivot.position.set(center + view.x, view.y, 0);
      edges.children.forEach((m) => {
        m.visible = !portrait || m.userData.side === 1;
      });

      if (!closed) {
        mats[0].map = makeTexture(start);
        mats[0].needsUpdate = true;
      }
      mats[1].map = makeTexture(closed ? page : portrait ? page : Math.min(count - 1, start + 1));
      mats[1].needsUpdate = true;

      const held = new Set([
        0,
        count - 1,
        start,
        start + 1,
        page,
        page - 1,
        page + 1,
        page - 2,
        page + 2,
        animation?.frontIndex,
        animation?.backIndex
      ]);
      for (const [i, t] of textures) {
        if (textures.size > (mobileReading ? 6 : 14) && !held.has(i)) {
          t.dispose();
          textures.delete(i);
        }
      }
    }

    const idle =
      window.requestIdleCallback || ((cb) => setTimeout(() => cb({ timeRemaining: () => 0 }), 1));
    function prefetchNeighbors(page) {
      if (disposed || mobileReading) return;
      for (const i of [page - 1, page + 1, page - 2, page + 2, page + 3]) {
        if (i >= 0 && i < count && !textures.has(i)) {
          idle(() => {
            if (!disposed) makeTexture(i);
          });
        }
      }
    }

    function applyObliqueCurl(q, theta, meshReverse, shadowIntensity = 1, maskUnpeeled = true) {
      const profile = computeCurlProfile(q, theta, W, H);
      deformCurlBuffers(
        curlGeom.attributes.position.array,
        curlGeom.attributes.normal.array,
        curlGeom.attributes.aCurlShade.array,
        CURL_COLS,
        CURL_ROWS,
        W,
        H,
        profile,
        meshReverse
      );
      curlGeom.attributes.position.needsUpdate = true;
      curlGeom.attributes.normal.needsUpdate = true;
      curlGeom.attributes.aCurlShade.needsUpdate = true;
      updateShadowUniforms(profile, meshReverse, shadowIntensity, maskUnpeeled);
    }

    function coverPose(p) {
      leftWing.visible = true;
      leftWing.rotation.y = Math.PI * p;
      left.visible = leftBase.visible = leftStack.visible = backBindings[0].visible = true;
      frontBoard.visible = coverCorners.visible = false;
      const compressed = THREE.MathUtils.smoothstep(p, 0.84, 1);
      spine.visible = true;
      spine.scale.z = (0.31 + 0.48 * compressed) / 0.31;
      spine.position.set(-0.04 * compressed, 0, -0.22 * (1 - compressed));
      rightStack.scale.z = 1 + compressed;
      rightStack.position.z = -0.15 * (1 - compressed);
      const denom = animation.final - animation.initial || 1;
      const q = clamp((p - animation.initial) / denom, 0, 1);
      view = Object.fromEntries(
        Object.entries(animation.startView).map(([k, v]) => [k, v * (1 - q)])
      );
      const center = portrait ? W / 2 : (p * W) / 2;
      book.position.x = -center;
      pivot.position.set(center + view.x, view.y, 0);
      pivot.rotation.set(view.pitch, view.yaw, 0);
      frameCamera(p);
    }

    function animationPose(p) {
      if (!animation) return;
      if (animation.kind === 'cover') {
        coverPose(p);
      } else {
        const curlQ = animation.portraitUnroll ? 1 - p : p;
        applyObliqueCurl(curlQ, animation.theta, animation.meshReverse, 1, !animation.portraitUnroll);
      }
    }

    function cancelPeek(redraw = false) {
      if (peekRaf) {
        cancelAnimationFrame(peekRaf);
        peekRaf = 0;
      }
      const wasActive = peekState.progress > 0.0005 || peekState.active;
      peekState.active = false;
      peekState.progress = 0;
      peekTarget = { active: false, reverse: false, progress: 0, theta: 0 };
      if (wasActive && !animation) {
        curlMesh.visible = false;
        resetShadowUniforms();
        staticPages(current);
        if (redraw) draw();
      }
    }

    function prepareSheetTextures(fromPage, toPage) {
      const reverse = toPage < fromPage;
      const fromStart = fromPage % 2 === 0 ? fromPage - 1 : fromPage;
      const toStart = toPage % 2 === 0 ? toPage - 1 : toPage;

      let frontIndex, backIndex, meshReverse = false, portraitUnroll = false;
      if (portrait) {
        meshReverse = false;
        portraitUnroll = reverse;
        frontIndex = reverse ? toPage : fromPage;
        backIndex = reverse ? fromPage : toPage;
        mats[1].map = makeTexture(reverse ? fromPage : toPage);
        mats[1].needsUpdate = true;
      } else if (reverse) {
        // Mirror peel from outer-left corner (-W) across left page onto right page (+W).
        meshReverse = true;
        portraitUnroll = false;
        backIndex = fromStart; // Visible on left side [-W, 0] at q = 0
        frontIndex = Math.min(count - 1, toStart + 1); // Visible on right side [0, +W] at q = 1
        mats[0].map = makeTexture(toStart); // Newly uncovered left page underneath
        mats[0].needsUpdate = true;
        mats[1].map = makeTexture(Math.min(count - 1, fromStart + 1));
        mats[1].needsUpdate = true;
      } else {
        // Standard peel from outer-right corner (+W) across right page onto left page (-W).
        meshReverse = false;
        portraitUnroll = false;
        frontIndex = Math.min(count - 1, fromStart + 1); // Visible on right side [0, +W] at q = 0
        backIndex = toStart; // Visible on left side [-W, 0] at q = 1
        mats[0].map = makeTexture(fromStart);
        mats[0].needsUpdate = true;
        mats[1].map = makeTexture(Math.min(count - 1, toStart + 1)); // Newly uncovered right page underneath
        mats[1].needsUpdate = true;
      }

      const frontTex = makeTexture(frontIndex);
      const backTex = makeTexture(backIndex);
      curlMat.map = frontTex;
      curlUniforms.uBackMap.value = backTex;
      curlMat.needsUpdate = true;

      return { frontIndex, backIndex, meshReverse, portraitUnroll, reverse };
    }

    function stepPeek() {
      peekRaf = 0;
      if (disposed || animation || drag) return;
      peekState.progress += (peekTarget.progress - peekState.progress) * 0.24;
      peekState.theta = dampCurlAngle(peekState.theta, peekTarget.theta, 0.26);

      if (!peekTarget.active && peekState.progress < 0.0008) {
        peekState.active = false;
        peekState.progress = 0;
        curlMesh.visible = false;
        resetShadowUniforms();
        staticPages(current);
        draw();
        return;
      }

      const adj = adjacentPage(current, count, portrait, peekState.reverse ? -1 : 1);
      const adjClosed = adj === 0 || adj === count - 1;
      if (adj === current || adjClosed) {
        cancelPeek(true);
        return;
      }

      if (!peekState.active || peekState.boundReverse !== peekState.reverse) {
        prepareSheetTextures(current, adj);
        peekState.active = true;
        peekState.boundReverse = peekState.reverse;
      }
      curlMesh.visible = true;
      const isPortraitUnroll = Boolean(portrait && peekState.reverse);
      const curlQ = isPortraitUnroll ? 1 - peekState.progress : peekState.progress;
      applyObliqueCurl(curlQ, peekState.theta, !portrait && peekState.reverse, 0.85, !isPortraitUnroll);
      draw();

      if (
        Math.abs(peekState.progress - peekTarget.progress) > 0.0004 ||
        Math.abs(peekState.theta - peekTarget.theta) > 0.002
      ) {
        peekRaf = requestAnimationFrame(stepPeek);
      }
    }

    function finish() {
      if (!animation) return;
      current = committed = animation.target;
      animation = null;
      curlMesh.visible = false;
      resetShadowUniforms();
      frameCamera();
      staticPages(current);
      onPage?.(current);
      draw();
      prefetchNeighbors(current);
    }

    function frame(time) {
      raf = 0;
      if (disposed || !animation) return;
      if (animation.dragging) {
        draw();
        return;
      }
      const duration = Math.max(120, animation.duration || 800);
      const t = clamp((time - animation.started) / duration, 0, 1);
      // Ease-out cubic after finger release for natural momentum; smooth ease-in-out for button clicks.
      const e = animation.releasedFromDrag
        ? 1 - Math.pow(1 - t, 3)
        : t < 0.5
          ? 4 * t * t * t
          : 1 - Math.pow(-2 * t + 2, 3) / 2;
      animation.progress = animation.from + (animation.to - animation.from) * e;
      animationPose(animation.progress);
      draw();
      if (t >= 1) finish();
      else raf = requestAnimationFrame(frame);
    }

    function turn(target, animate = true, options = {}) {
      target = Math.max(0, Math.min(count - 1, Math.trunc(Number(target) || 0)));
      const isInteractiveDragStart = Boolean(options.interactive);

      // If a previous turn is mid-flight and a new programmatic command arrives, settle immediately & chain cleanly!
      if (animation) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        if (!animation.dragging) {
          current = committed = animation.target;
        }
        animation = null;
        drag = null;
        curlMesh.visible = false;
        resetShadowUniforms();
        staticPages(current);
      }

      if (target === current) {
        committed = current;
        onPage?.(current);
        return;
      }

      const startProgress = clamp(options.startProgress || 0, 0, 0.35);
      const initialTheta = Number.isFinite(options.theta) ? options.theta : DEFAULT_AUTO_THETA;
      cancelPeek(false);

      const focused = document.activeElement;
      if (crisp.contains(focused) && focused.matches(':focus-visible')) {
        host.focus({ preventScroll: true });
      }

      if (!animate || reduced.matches) {
        current = committed = target;
        frameCamera();
        staticPages(current);
        onPage?.(current);
        draw();
        prefetchNeighbors(current);
        return;
      }

      try {
        const sourceClosed = current === 0 || current === count - 1;
        const targetClosed = target === 0 || target === count - 1;

        if (sourceClosed && targetClosed) {
          current = committed = target;
          frameCamera();
          staticPages(current);
          onPage?.(current);
          draw();
          return;
        }

        if (!isInteractiveDragStart) {
          committed = target;
          onPage?.(committed);
        }

        if (sourceClosed || targetClosed) {
          const closingToBack = target === count - 1 || current === count - 1;
          if (sourceClosed) staticPages(target);
          else staticPages(current);
          coverOutside.map = makeTexture(closingToBack ? count - 1 : 0);
          coverOutside.needsUpdate = true;

          const initial = sourceClosed ? 1 : 0;
          const final = targetClosed ? 1 : 0;
          animation = {
            kind: 'cover',
            target,
            initial,
            final,
            from: initial,
            to: final,
            progress: initial,
            dragging: isInteractiveDragStart,
            startView: { ...view },
            started: performance.now(),
            duration: 960
          };
          coverPose(initial);
          draw();
          if (!isInteractiveDragStart) raf = requestAnimationFrame(frame);
          return;
        }

        // Prepare all textures BEFORE activating animation lock so an exception can never deadlock!
        const sheet = prepareSheetTextures(current, target);
        animation = {
          kind: 'paper',
          target,
          reverse: sheet.reverse,
          meshReverse: sheet.meshReverse,
          portraitUnroll: sheet.portraitUnroll,
          frontIndex: sheet.frontIndex,
          backIndex: sheet.backIndex,
          theta: clamp(initialTheta, -MAX_CURL_ANGLE, MAX_CURL_ANGLE),
          from: startProgress,
          to: 1,
          progress: startProgress,
          dragging: isInteractiveDragStart,
          started: performance.now(),
          duration: 740
        };
        curlMesh.visible = true;
        animationPose(startProgress);
        draw();
        if (!isInteractiveDragStart) raf = requestAnimationFrame(frame);
      } catch (err) {
        console.warn('[portfolio book] animated turn fallback:', err);
        animation = null;
        curlMesh.visible = false;
        resetShadowUniforms();
        current = committed = target;
        frameCamera();
        staticPages(current);
        onPage?.(current);
        draw();
      }
    }

    function basePageForStep() {
      return animation && !animation.dragging ? animation.target : current;
    }

    function next(animate = true, options = {}) {
      turn(adjacentPage(basePageForStep(), count, portrait, 1), animate, options);
    }
    function prev(animate = true, options = {}) {
      turn(adjacentPage(basePageForStep(), count, portrait, -1), animate, options);
    }

    function frameCamera(closedness = null) {
      const closed = closedness ?? (current === 0 || current === count - 1 ? 1 : 0);
      const center = portrait ? W / 2 : (closed * W) / 2;
      camera.fov = 15;
      const halfAngle = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max(
        (portrait ? 3.05 : 5.82 - closed * 2.75) / (2 * halfAngle * camera.aspect),
        4.72 / (2 * halfAngle)
      );
      const xOffset = portrait ? 0 : 0.1;
      camera.position.set(center + xOffset, -distance * 0.29, distance);
      camera.lookAt(center, 0.18, 0.25);
      camera.updateProjectionMatrix();
    }

    function resize() {
      if (disposed) return;
      const width = host.clientWidth;
      if (width < 1) return;
      portrait = width < 620;
      const portraitHeight = Math.min(Math.round(innerHeight * 0.78), Math.round(width * 1.62));
      const height = portrait
        ? Math.max(480, portraitHeight)
        : Math.max(490, Math.min(740, Math.round(width * 0.82)));
      if (width !== lastWidth || height !== lastHeight) {
        lastWidth = width;
        lastHeight = height;
        renderer.setSize(width, height, false);
      }
      camera.aspect = width / height;
      frameCamera();
      book.rotation.set(0, -0.08, portrait ? -0.015 : -0.045);
      if (!animation && (peekState.active || peekState.progress > 0)) {
        cancelPeek(false);
      }
      staticPages(current);
      if (animation) {
        if (animation.kind === 'paper') curlMesh.visible = true;
        animationPose(animation.progress ?? animation.from);
      }
      draw();
    }

    observer = new ResizeObserver(() => {
      if (!disposed && !resizeRaf) {
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          resize();
        });
      }
    });
    observer.observe(host);

    function applyView() {
      pivot.rotation.set(view.pitch, view.yaw, 0);
      const center = portrait || current === 0 || current === count - 1 ? W / 2 : 0;
      pivot.position.set(center + view.x, view.y, 0);
      host.dataset.bookYaw = view.yaw.toFixed(3);
      host.dataset.bookPitch = view.pitch.toFixed(3);
      requestDraw();
    }

    tools.addEventListener('click', (e) => {
      const mode = e.target.closest('[data-view]')?.dataset.view;
      if (!mode) return;
      if (mode === 'reset' || mode === 'cover') {
        if (mode === 'cover') turn(current === 0 || current === count - 1 ? 1 : 0, true);
        else {
          view = { yaw: 0, pitch: 0, x: 0, y: 0 };
          applyView();
        }
      } else {
        cancelPeek(true);
        viewMode = mode;
        crisp.dataset.mode = mode;
        tools.querySelectorAll('[aria-pressed]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.view === mode));
        });
        tools.querySelector('.epic-model-hint').textContent =
          mode === 'read'
            ? '捏住页角自由斜向翻页 · 轻点页面看完整介绍'
            : mode === 'pan'
              ? '拖动移动整本书'
              : '拖动旋转整本书';
        canvas.style.touchAction = mode === 'read' ? 'pan-y' : 'none';
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const worldPlane = new THREE.Plane();
    const planeNormal = new THREE.Vector3();
    const planeOrigin = new THREE.Vector3();
    const worldHit = new THREE.Vector3();

    function projectPointerToBook(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return { bx: 0, by: 0, onBook: false };
      pointerNdc.set(
        ((clientX - r.left) / r.width) * 2 - 1,
        1 - ((clientY - r.top) / r.height) * 2
      );
      book.updateMatrixWorld(true);
      raycaster.setFromCamera(pointerNdc, camera);
      const onBook = raycaster.intersectObject(book, true).some((hit) => {
        for (let m = hit.object; m; m = m.parent) if (!m.visible) return false;
        return true;
      });
      planeNormal.set(0, 0, 1).transformDirection(book.matrixWorld).normalize();
      planeOrigin.set(0, 0, 0.015).applyMatrix4(book.matrixWorld);
      worldPlane.setFromNormalAndCoplanarPoint(planeNormal, planeOrigin);
      if (raycaster.ray.intersectPlane(worldPlane, worldHit)) {
        book.worldToLocal(worldHit);
        const closed = current === 0 || current === count - 1;
        const minX = portrait || closed ? -W * 0.12 : -W * 1.12;
        const maxX = W * 1.12;
        const nearSheet =
          worldHit.x >= minX &&
          worldHit.x <= maxX &&
          Math.abs(worldHit.y) <= (H / 2) * 1.12;
        return { bx: worldHit.x, by: worldHit.y, onBook: onBook || nearSheet };
      }
      return { bx: 0, by: 0, onBook };
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      // Watchdog: never allow an expired or finished animation to block input.
      if (animation) {
        if (!animation.dragging) {
          const elapsed = performance.now() - (animation.started || 0);
          if (elapsed > (animation.duration || 1000) + 450) {
            finish();
          } else {
            // Settle in-flight automated turn immediately so the user can grab the next sheet right away!
            if (raf) {
              cancelAnimationFrame(raf);
              raf = 0;
            }
            finish();
          }
        } else {
          return;
        }
      }

      const { bx, by, onBook } = projectPointerToBook(e.clientX, e.clientY);
      const mode = bookGesture(onBook, current === 0 || current === count - 1, viewMode);
      if (mode === 'none') return;

      const grabV = clamp((by + H / 2) / H, 0, 1);
      drag = {
        pointerId: e.pointerId,
        pointerType: e.pointerType || 'mouse',
        x: e.clientX,
        y: e.clientY,
        dx: 0,
        dy: 0,
        grabBX: bx,
        grabBY: by,
        grabV,
        curV: grabV,
        peekProgress: peekState.active ? peekState.progress : 0,
        peekReverse: peekState.reverse,
        peekTheta: peekState.theta,
        start: { ...view },
        mode,
        active: false,
        fraction: 0,
        lastFraction: 0,
        velocity: 0,
        lastTime: performance.now()
      };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or detached pointer events may omit active pointerId registration.
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (drag) {
        if (drag.pointerId !== undefined && e.pointerId !== undefined && e.pointerId !== drag.pointerId) {
          return;
        }
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        drag.dx = dx;
        drag.dy = dy;

        if (drag.mode === 'page') {
          if (reduced.matches) return;
          const dist = Math.hypot(dx, dy);
          const touchScrollGuard = drag.pointerType === 'touch' ? Math.abs(dx) > Math.abs(dy) * 0.55 : Math.abs(dx) >= 2;
          const { bx, by } = projectPointerToBook(e.clientX, e.clientY);
          const curV = clamp((by + H / 2) / H, -0.3, 1.3);
          drag.curV = curV;

          if (!drag.active && dist >= 6 && touchScrollGuard) {
            const wantReverse = dx > 0;
            const startProg =
              drag.peekProgress > 0.002 && drag.peekReverse === wantReverse ? drag.peekProgress : 0;
            const initTheta = computeObliqueCurlAngle({ grabV: drag.grabV, currentV: curV });

            if (dx < 0) next(true, { interactive: true, startProgress: startProg, theta: initTheta });
            else prev(true, { interactive: true, startProgress: startProg, theta: initTheta });

            if (animation) {
              drag.active = true;
              drag.direction = Math.sign(dx) || -1;
              drag.startProgress = startProg;
              drag.from = animation.from;
              drag.to = animation.to;
              drag.lastFraction = startProg;
              drag.lastTime = performance.now();
            }
          }

          if (drag.active && animation) {
            const now = performance.now();
            const dt = Math.max(1, now - drag.lastTime);

            if (animation.kind === 'paper') {
              const bookSpan = portrait ? W * 0.96 : W * 1.24;
              const bookDelta = animation.reverse ? bx - drag.grabBX : drag.grabBX - bx;
              const pixelFallback =
                (dx * drag.direction) / (Math.max(1, canvas.clientWidth) * (portrait ? 0.68 : 0.46));
              const rawFrac = Number.isFinite(bookDelta) && Math.abs(bookDelta) > 1e-5 ? bookDelta / bookSpan : pixelFallback;
              drag.fraction = clamp(
                drag.startProgress + Math.max(0, rawFrac) * (1 - drag.startProgress),
                0,
                0.996
              );
              const targetTheta = computeObliqueCurlAngle({ grabV: drag.grabV, currentV: curV });
              animation.theta = dampCurlAngle(animation.theta, targetTheta, 0.34);
              animation.progress = drag.fraction;
            } else {
              drag.fraction = clamp(
                (dx * drag.direction) / (Math.max(1, canvas.clientWidth) * (portrait ? 0.68 : 0.45)),
                0,
                1
              );
              animation.progress = drag.from + (drag.to - drag.from) * drag.fraction;
            }

            const instVel = (drag.fraction - drag.lastFraction) / dt;
            drag.velocity = drag.velocity * 0.58 + instVel * 0.42;
            drag.lastFraction = drag.fraction;
            drag.lastTime = now;

            animationPose(animation.progress);
            requestDraw();
          }
        } else {
          view = dragBookView(drag.start, dx, dy, canvas.clientWidth, canvas.clientHeight, drag.mode);
          applyView();
        }
        return;
      }

      // Hover Interactive Corner Peek (mouse/pen only, open spread in read mode).
      if (
        !animation &&
        viewMode === 'read' &&
        !reduced.matches &&
        e.pointerType !== 'touch' &&
        current > 0 &&
        current < count - 1
      ) {
        const { bx, by, onBook } = projectPointerToBook(e.clientX, e.clientY);
        if (!onBook) {
          if (peekTarget.active || peekState.progress > 0.001) {
            peekTarget = { active: false, reverse: peekState.reverse, progress: 0, theta: peekState.theta };
            if (!peekRaf) peekRaf = requestAnimationFrame(stepPeek);
          }
          return;
        }
        const canNextPage = adjacentPage(current, count, portrait, 1) < count - 1;
        const canPrevPage = adjacentPage(current, count, portrait, -1) > 0;
        const peek = computeCornerPeek({
          bx,
          by,
          width: W,
          height: H,
          canNext: canNextPage,
          canPrev: canPrevPage,
          portrait
        });
        peekTarget = peek.active
          ? peek
          : { active: false, reverse: peekState.reverse, progress: 0, theta: peekState.theta };
        canvas.style.cursor = peek.active ? 'grab' : 'pointer';
        if (!peekRaf && (peek.active || peekState.progress > 0.001)) {
          peekRaf = requestAnimationFrame(stepPeek);
        }
      }
    });

    canvas.addEventListener('pointerleave', () => {
      if (!drag && (peekTarget.active || peekState.progress > 0.001)) {
        peekTarget = { active: false, reverse: peekState.reverse, progress: 0, theta: peekState.theta };
        if (!peekRaf) peekRaf = requestAnimationFrame(stepPeek);
      }
      canvas.style.cursor = '';
    });

    function releaseDrag(cancel = false) {
      if (!drag) return;
      const finishedDrag = drag;
      drag = null;

      if (finishedDrag.active && animation) {
        const idleMs = performance.now() - finishedDrag.lastTime;
        const effectiveVel = idleMs > 90 ? finishedDrag.velocity * 0.15 : finishedDrag.velocity;
        const { commit, duration } = decideDragRelease({
          fraction: finishedDrag.fraction,
          velocity: effectiveVel,
          cancel
        });

        animation.from = animation.progress;
        if (animation.kind === 'paper') {
          animation.to = commit ? 1 : 0;
        } else {
          animation.to = commit ? finishedDrag.to : finishedDrag.from;
        }
        if (!commit) {
          animation.target = current;
          committed = current;
        } else {
          committed = animation.target;
          onPage?.(committed);
        }
        animation.dragging = false;
        animation.releasedFromDrag = true;
        animation.started = performance.now();
        animation.duration = duration;
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
        return;
      }

      if (cancel) return;

      if (
        finishedDrag.mode === 'page' &&
        reduced.matches &&
        Math.abs(finishedDrag.dx || 0) > 35 &&
        Math.abs(finishedDrag.dx) > Math.abs(finishedDrag.dy || 0) * 0.6
      ) {
        finishedDrag.dx < 0 ? next(false) : prev(false);
        return;
      }

      if (finishedDrag.mode === 'page' && viewMode === 'read') {
        const tap = classifyBookPointerTap({
          dx: finishedDrag.dx,
          dy: finishedDrag.dy,
          bx: finishedDrag.grabBX,
          by: finishedDrag.grabBY,
          width: W,
          height: H,
          page: current,
          totalPages: count,
          chapterCount: chapters.length,
          portrait
        });
        if (tap.kind === 'open-cover') {
          turn(tap.targetPage, true, { theta: tap.theta });
        } else if (tap.kind === 'turn-next') {
          next(true, { theta: tap.theta });
        } else if (tap.kind === 'turn-prev') {
          prev(true, { theta: tap.theta });
        } else if (tap.kind === 'read-chapter') {
          cancelPeek(true);
          readChapter?.(tap.chapterIndex, host);
        }
      }
    }

    canvas.addEventListener('pointerup', () => releaseDrag(false));
    canvas.addEventListener('pointercancel', () => releaseDrag(true));
    canvas.addEventListener('lostpointercapture', () => releaseDrag(false));
    onWindowBlur = () => releaseDrag(true);
    window.addEventListener('blur', onWindowBlur);

    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault?.();
        dispose();
        onLoss?.();
      },
      { once: true }
    );

    if (!mobileReading) preloadBookImages(chapters, loadImage);
    resize();

    await withTimeout(
      Promise.all([...images.values()].map((img) => img.decode?.().catch?.(() => {}))),
      4000
    );
    if (disposed) throw new Error('Book graphics context was lost during startup');

    for (const [index, texture] of textures) {
      paintBookPage(texture.image.getContext('2d'), index, count, chapters, loadImage);
      texture.needsUpdate = true;
    }

    // Reveal 3D stage only now that startup succeeded cleanly.
    canvas.hidden = false;
    tools.hidden = false;
    draw();
    prefetchNeighbors(current);

    return {
      getCurrentPageIndex: () => committed,
      getOrientation: () => (portrait ? 'portrait' : 'landscape'),
      turnToPage: (p) => turn(p, false),
      flip: (p, _corner, theta) => turn(p, true, Number.isFinite(theta) ? { theta } : {}),
      flipNext: () => next(true),
      flipPrev: () => prev(true),
      turnToNextPage: () => next(false),
      turnToPrevPage: () => prev(false),
      update: resize,
      dispose
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
