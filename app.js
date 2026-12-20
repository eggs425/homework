/* ==========================================================================
   CUBE DEMO 01 — Three.js cube + drag & drop 3D viewer
   - Default scene: a procedurally built, PBR-shaded cube on a display platform.
   - Drop .fbx / .glb / .gltf / .obj files anywhere to replace the cube.
   - Everything is parsed locally in the browser; no files leave this page.
   ========================================================================== */
(() => {
  'use strict';

  /* ---------------------------------------------------------------------- */
  /* DOM                                                                    */
  /* ---------------------------------------------------------------------- */
  const byId = (id) => document.getElementById(id);
  const canvas = byId('gl');
  const els = {
    loader: byId('loader'),
    loadRing: byId('loadRing'),
    loadPct: byId('loadPct'),
    loadStage: byId('loadStage'),
    loadBar: byId('loadBar'),
    loaderTitle: byId('loaderTitle'),
    loaderFootL: byId('loaderFootL'),
    loaderFootR: byId('loaderFootR'),
    stat1: byId('stat1'),
    stat2: byId('stat2'),
    stat3: byId('stat3'),
    statLabel1: byId('statLabel1'),
    statLabel2: byId('statLabel2'),
    statLabel3: byId('statLabel3'),
    dropzone: byId('dropzone'),
    dropTitle: byId('dropTitle'),
    dropSub: byId('dropSub'),
    dropBrowse: byId('dropBrowse'),
    sidePanel: byId('sidePanel'),
    modelName: byId('modelName'),
    btnCube: byId('btnCube'),
    sourceChip: byId('sourceChip'),
    az: byId('az'),
    el: byId('el'),
    dist: byId('dist'),
    compassNeedle: byId('compassNeedle'),
    fps: byId('fps'),
    gesture: byId('gesture'),
    gestureText: byId('gestureText'),
    btnAuto: byId('btnAuto'),
    btnReset: byId('btnReset'),
    btnFull: byId('btnFull'),
    btnFullTop: byId('btnFullTop'),
    brandReset: byId('brandReset'),
    dropOverlay: byId('dropOverlay'),
    toast: byId('toast'),
    filePicker: byId('filePicker'),
    fatal: byId('fatal'),
    fatalMsg: byId('fatalMsg'),
    fatalDetail: byId('fatalDetail'),
    fatalReload: byId('fatalReload')
  };

  /* ---------------------------------------------------------------------- */
  /* Small utilities                                                        */
  /* ---------------------------------------------------------------------- */
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const params = new URLSearchParams(location.search);
  const qNum = (key, fallback) => {
    if (!params.has(key)) return fallback;
    const v = parseFloat(params.get(key));
    return Number.isFinite(v) ? v : fallback;
  };
  const prefersReduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const touchMode = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) || params.get('touch') === '1';
  const formatInt = (n) => Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const paint = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const extOf = (name) => {
    const s = String(name || '').toLowerCase();
    const i = s.lastIndexOf('.');
    return i >= 0 ? s.slice(i + 1) : '';
  };
  const stripExt = (name) => String(name || '').replace(/\.[^.\\/]+$/, '');
  const MODEL_EXTENSIONS = ['fbx', 'glb', 'gltf', 'obj'];

  const THREE = window.THREE || null;
  const initialAspect = window.innerWidth / Math.max(1, window.innerHeight);
  const targetDistRaw = params.has('dist') ? parseFloat(params.get('dist')) : NaN;

  /* ---------------------------------------------------------------------- */
  /* Configuration                                                          */
  /* ---------------------------------------------------------------------- */
  const CONFIG = {
    floorY: -2.2,
    cubeSide: 3.4,
    modelMaxDim: 4.6,
    baseFov: 32 * PI / 180,
    near: 0.1,
    far: 130,
    initialYaw: qNum('yaw', initialAspect < 0.95 ? 0.34 : 0.66),
    initialPitch: qNum('pitch', 0.30),
    minPitch: -0.08,
    maxPitch: 1.25,
    yawRange: 0.58,
    pitchRange: 0.19,
    autoSpeed: 0.026,
    autoDefault: params.get('auto') !== '0' && !prefersReduced,
    yawLambda: 7.0,
    pitchLambda: 8.0,
    zoomLambda: 6.0,
    targetLambda: 5.5,
    minDistAbs: 5.8,
    targetDistParam: Number.isFinite(targetDistRaw) ? targetDistRaw : null,
    dprParam: qNum('dpr', 0)
  };
  const CUBE_Y = CONFIG.floorY + 0.02 + CONFIG.cubeSide / 2;

  /* ---------------------------------------------------------------------- */
  /* State                                                                  */
  /* ---------------------------------------------------------------------- */
  const state = {
    mode: 'cube',
    ready: false,
    initialized: false,
    yaw: CONFIG.initialYaw,
    pitch: CONFIG.initialPitch,
    dist: 13,
    targetYaw: CONFIG.initialYaw,
    targetPitch: CONFIG.initialPitch,
    targetDist: 13,
    targetY: CUBE_Y,
    currentTargetY: CUBE_Y,
    fitDist: 13,
    minDist: CONFIG.minDistAbs,
    maxDist: 26,
    baseYaw: CONFIG.initialYaw,
    basePitch: CONFIG.initialPitch,
    autoYaw: 0,
    auto: CONFIG.autoDefault,
    pointerX: 0,
    pointerY: 0,
    targetPointerX: 0,
    targetPointerY: 0,
    dragging: false,
    dragPointerId: null,
    lastX: 0,
    lastY: 0,
    touches: new Map(),
    pinching: false,
    pinchSpan: 0,
    pinchDist: 0,
    userZoomed: CONFIG.targetDistParam !== null,
    interacted: false,
    width: 1,
    height: 1,
    aspect: 1,
    dpr: 1,
    fov: CONFIG.baseFov,
    shift: 0,
    time: 0,
    lastFrame: 0,
    lastHudAt: 0,
    frames: 0,
    fpsAt: 0,
    raf: 0,
    loadingUpload: false,
    modelRoot: null,
    modelName: '',
    modelRadius: 0,
    modelStats: null,
    mixer: null,
    currentAssetUrls: null
  };

  let renderer = null;
  let scene = null;
  let camera = null;
  let anisoLevel = 1;
  let world = {};
  let progress = 0;
  let progressCap = 0;
  let creepTimer = 0;
  let gestureTimer = 0;
  let toastTimer = 0;

  /* ---------------------------------------------------------------------- */
  /* Loader & notifications                                                 */
  /* ---------------------------------------------------------------------- */
  function paintProgress() {
    const p = clamp(progress, 0, 100);
    els.loadPct.textContent = String(Math.round(p));
    els.loadBar.style.width = p.toFixed(1) + '%';
    els.loadRing.style.strokeDashoffset = String(100 - p);
  }

  function setProgress(value, stage) {
    if (stage) els.loadStage.textContent = stage;
    progress = Math.max(progress, clamp(value, 0, 100));
    progressCap = Math.max(progressCap, progress);
    paintProgress();
  }

  function startCreep(cap, stage) {
    progressCap = Math.max(progressCap, cap);
    if (stage) els.loadStage.textContent = stage;
    if (creepTimer) clearInterval(creepTimer);
    creepTimer = setInterval(() => {
      if (progress < progressCap) {
        progress = Math.min(progressCap, progress + Math.max(0.08, (progressCap - progress) * 0.035));
        paintProgress();
      }
    }, 140);
  }

  function stopCreep() {
    if (creepTimer) clearInterval(creepTimer);
    creepTimer = 0;
  }

  function showLoader(title, stage, footL, footR, quick) {
    stopCreep();
    els.loaderTitle.textContent = title;
    els.loadStage.textContent = stage || '';
    if (els.loaderFootL) els.loaderFootL.textContent = footL || '';
    if (els.loaderFootR) els.loaderFootR.textContent = footR || '';
    progress = 0;
    progressCap = 0;
    paintProgress();
    els.loader.classList.toggle('is-upload', !!quick);
    els.loader.classList.remove('is-hidden');
  }

  function hideLoader() {
    els.loader.classList.add('is-hidden');
  }

  function toast(message, type, duration) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', type === 'error');
    els.toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), duration || 4200);
  }

  function showFatal(error) {
    stopCreep();
    console.error('[viewer]', error);
    const message = error && error.message ? error.message : String(error || '未知错误');
    els.fatalMsg.textContent = '三维场景未能启动：' + message;
    els.fatalDetail.textContent = error && error.stack ? String(error.stack) : '';
    els.fatal.hidden = false;
    els.loader.classList.add('is-hidden');
    document.body.classList.remove('is-loading');
  }

  /* ---------------------------------------------------------------------- */
  /* UI helpers                                                             */
  /* ---------------------------------------------------------------------- */
  function setGestureCopy() {
    if (!els.gestureText) return;
    const subject = state.mode === 'model' ? '模型' : '立方体';
    els.gestureText.textContent = (touchMode ? '拖动屏幕 · 环绕' : '移动鼠标 · 环绕') + subject;
  }

  function updateModeUi() {
    const hasModel = state.mode === 'model';
    els.sidePanel.classList.toggle('has-model', hasModel);
    els.btnCube.hidden = !hasModel;
    els.modelName.textContent = hasModel ? state.modelName : 'CUBE / DEMO';
    els.modelName.title = hasModel ? state.modelName : '默认立方体';
    if (els.sourceChip) els.sourceChip.textContent = hasModel ? 'SOURCE · ' + state.modelStats.format : 'DEFAULT · CUBE 01';
    els.dropSub.textContent = hasModel ? '松手即可替换当前模型' : '松手即可替换当前立方体';

    if (hasModel && state.modelStats) {
      els.stat1.textContent = formatInt(state.modelStats.triangles);
      els.stat1.title = formatInt(state.modelStats.triangles) + ' triangles';
      els.stat2.textContent = formatInt(state.modelStats.vertices);
      els.stat2.title = formatInt(state.modelStats.vertices) + ' vertices';
      els.stat3.textContent = state.modelStats.format;
      els.stat3.title = state.modelStats.format;
      els.statLabel1.textContent = '三角面';
      els.statLabel2.textContent = '顶点';
      els.statLabel3.textContent = '格式';
    } else {
      els.stat1.textContent = '6';
      els.stat2.textContent = '12';
      els.stat3.textContent = '8';
      els.stat1.title = '6 faces';
      els.stat2.title = '12 edges';
      els.stat3.title = '8 vertices';
      els.statLabel1.textContent = '面';
      els.statLabel2.textContent = '棱';
      els.statLabel3.textContent = '顶点';
    }
    setGestureCopy();
  }

  function syncAutoButton() {
    els.btnAuto.classList.toggle('is-on', state.auto);
    els.btnAuto.setAttribute('aria-pressed', String(state.auto));
  }

  function markInteracted() {
    if (state.interacted) return;
    state.interacted = true;
    document.body.classList.add('has-interacted');
    if (gestureTimer) clearTimeout(gestureTimer);
    els.gesture.classList.remove('is-visible');
  }

  function showGesture() {
    if (prefersReduced) return;
    els.gesture.classList.add('is-visible');
    if (gestureTimer) clearTimeout(gestureTimer);
    gestureTimer = setTimeout(() => els.gesture.classList.remove('is-visible'), 7000);
  }

  /* ---------------------------------------------------------------------- */
  /* Three.js setup                                                         */
  /* ---------------------------------------------------------------------- */
  function initRenderer() {
    if (!THREE || !THREE.WebGLRenderer) {
      throw new Error('Three.js 资源未加载，请确认 vendor/three 目录完整。');
    }
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        premultipliedAlpha: true
      });
    } catch (err) {
      throw new Error('无法初始化 WebGL 渲染器，请确认浏览器开启了硬件加速并支持 WebGL2。');
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(1);
    renderer.setSize(2, 2, false);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(CONFIG.baseFov * 180 / PI, initialAspect, CONFIG.near, CONFIG.far);
    camera.position.set(0, 2, 12);
    anisoLevel = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
    world = {
      envMap: null,
      cube: null,
      platform: null,
      stars: null,
      dust: null,
      pulseMats: [],
      lights: null
    };
  }

  function makeEnvCanvas() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const x = c.getContext('2d');
    if (!x) return c;

    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.00, '#040a13');
    g.addColorStop(0.36, '#0d1f2f');
    g.addColorStop(0.49, '#27495f');
    g.addColorStop(0.56, '#122431');
    g.addColorStop(0.72, '#060c12');
    g.addColorStop(1.00, '#020407');
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 512);

    const haze = x.createLinearGradient(0, 180, 0, 340);
    haze.addColorStop(0, 'rgba(88, 142, 180, 0)');
    haze.addColorStop(0.5, 'rgba(104, 166, 203, 0.32)');
    haze.addColorStop(1, 'rgba(88, 142, 180, 0)');
    x.fillStyle = haze;
    x.fillRect(0, 180, 1024, 160);

    const softBox = (cx, cy, rx, ry, color) => {
      x.save();
      x.translate(cx, cy);
      x.scale(1, ry / rx);
      const rg = x.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, color);
      rg.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.28)'));
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      x.fillStyle = rg;
      x.beginPath();
      x.arc(0, 0, rx, 0, Math.PI * 2);
      x.fill();
      x.restore();
    };
    softBox(212, 122, 172, 92, 'rgba(255, 238, 208, 0.98)');
    softBox(820, 150, 155, 80, 'rgba(112, 168, 255, 0.88)');
    softBox(872, 318, 132, 42, 'rgba(255, 148, 58, 0.86)');
    softBox(520, 42, 320, 48, 'rgba(170, 216, 255, 0.68)');
    softBox(540, 330, 290, 40, 'rgba(68, 166, 214, 0.34)');
    softBox(170, 360, 220, 34, 'rgba(255, 170, 90, 0.22)');

    return c;
  }

  function buildEnvironment() {
    const envCanvas = makeEnvCanvas();
    const envTex = new THREE.CanvasTexture(envCanvas);
    envTex.encoding = THREE.sRGBEncoding;
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    try {
      const rt = pmrem.fromEquirectangular(envTex);
      world.envMap = rt.texture;
      scene.environment = rt.texture;
    } finally {
      envTex.dispose();
      pmrem.dispose();
    }
  }

  function addLights() {
    const hemi = new THREE.HemisphereLight(0x93b9dc, 0x0a0d11, 0.55);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff0d8, 2.35);
    key.position.set(-5.4, 8.2, 6.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -7;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 4;
    scene.add(key);
    scene.add(key.target);
    key.target.position.set(0, -1.0, 0);

    const fill = new THREE.DirectionalLight(0x5c8cff, 0.95);
    fill.position.set(7.0, 4.4, 4.5);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xff9a3c, 1.45);
    rim.position.set(-3.0, 3.0, -8.0);
    scene.add(rim);

    const top = new THREE.DirectionalLight(0xb9e2ff, 0.45);
    top.position.set(0, 9, 0);
    scene.add(top);

    world.lights = { hemi, key, fill, rim, top };
  }

  function buildPlatform() {
    const group = new THREE.Group();
    const floorY = CONFIG.floorY;

    // A shadow-catching plane instead of a lit floor keeps the stage dark and
    // lets the starfield backdrop show through between the orbital rings.
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(5.8, 128),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.58, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -PI / 2;
    shadowPlane.position.y = floorY + 0.004;
    shadowPlane.receiveShadow = true;
    shadowPlane.renderOrder = 1;
    group.add(shadowPlane);

    const addRing = (inner, outer, color, opacity, additive) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 180, 1), mat);
      mesh.rotation.x = -PI / 2;
      mesh.position.y = floorY + 0.008;
      mesh.renderOrder = 4;
      group.add(mesh);
      return mesh;
    };

    const addArc = (radius, width, color, opacity, start, length, halo) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(radius - width / 2, radius + width / 2, 160, 1, start, length), mat);
      mesh.rotation.x = -PI / 2;
      mesh.position.y = floorY + 0.012;
      mesh.renderOrder = 5;
      group.add(mesh);
      world.pulseMats.push({ mat, base: opacity, phase: start * 2.1 + radius });
      if (halo > 0) {
        const hmat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: Math.min(0.2, opacity * 0.14),
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending
        });
        const haloMesh = new THREE.Mesh(new THREE.RingGeometry(radius - halo, radius + halo, 160, 1, start, length), hmat);
        haloMesh.rotation.x = -PI / 2;
        haloMesh.position.y = floorY + 0.010;
        haloMesh.renderOrder = 3;
        group.add(haloMesh);
      }
    };

    // fine instrument rings
    addRing(2.30, 2.318, 0x416a80, 0.55, false);
    addRing(3.95, 3.970, 0x456f86, 0.5, false);
    addRing(5.10, 5.122, 0x4c758b, 0.5, false);
    addRing(5.66, 5.690, 0x76a4bc, 0.5, false);

    // cyan outer arcs
    addArc(5.40, 0.036, 0x6fe7ff, 0.92, 0.28, 1.25, 0.17);
    addArc(5.40, 0.036, 0x6fe7ff, 0.92, 2.25, 0.82, 0.17);
    addArc(5.40, 0.036, 0x6fe7ff, 0.92, 4.20, 1.40, 0.17);

    // amber inner arcs
    addArc(4.55, 0.030, 0xffad55, 0.9, 0.95, 0.70, 0.16);
    addArc(4.55, 0.030, 0xffad55, 0.9, 3.05, 1.20, 0.16);
    addArc(4.55, 0.030, 0xffad55, 0.9, 5.10, 0.45, 0.16);

    // a restrained crosshair of radial panel seams
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + PI / 8;
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.002, 3.05),
        new THREE.MeshBasicMaterial({ color: 0x2f5a71, transparent: true, opacity: 0.26, depthWrite: false, toneMapped: false })
      );
      const mid = 3.42;
      seam.position.set(Math.cos(a) * mid, floorY + 0.006, Math.sin(a) * mid);
      seam.rotation.y = -a + PI / 2;
      seam.renderOrder = 2;
      group.add(seam);
    }

    scene.add(group);
    world.platform = group;
  }

  function addStars() {
    const makeCloud = (count, rMin, rMax, size, opacity, color, seed) => {
      let s = seed >>> 0;
      const rnd = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = rMin + Math.pow(rnd(), 0.55) * (rMax - rMin);
        const theta = rnd() * PI * 2;
        const phi = Math.acos(2 * rnd() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size,
        sizeAttenuation: true,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });
      const points = new THREE.Points(geo, mat);
      points.renderOrder = -2;
      return points;
    };

    const group = new THREE.Group();
    group.add(makeCloud(620, 20, 58, 0.070, 0.78, 0xc4e2ff, 1337));
    group.add(makeCloud(180, 14, 42, 0.115, 0.58, 0x9dc8ff, 7331));
    group.add(makeCloud(110, 16, 46, 0.085, 0.5, 0xffd3a0, 424242));
    scene.add(group);
    world.stars = group;
  }

  function addDust() {
    const makeCloud = (count, size, opacity, color, seed, rMin, rMax, yMin, yMax) => {
      let s = seed >>> 0;
      const rnd = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = rnd() * PI * 2;
        const r = rMin + Math.sqrt(rnd()) * (rMax - rMin);
        positions[i * 3] = Math.cos(a) * r;
        positions[i * 3 + 1] = yMin + rnd() * (yMax - yMin);
        positions[i * 3 + 2] = Math.sin(a) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size,
        sizeAttenuation: true,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      });
      const points = new THREE.Points(geo, mat);
      points.renderOrder = 8;
      return points;
    };

    const group = new THREE.Group();
    group.add(makeCloud(95, 0.040, 0.45, 0x7fe7ff, 9001, 1.2, 5.3, -1.9, 2.6));
    group.add(makeCloud(55, 0.034, 0.4, 0xffb35e, 2077, 1.4, 5.0, -1.8, 2.3));
    scene.add(group);
    world.dust = group;
  }

  function buildWorld() {
    addLights();
    buildPlatform();
    addStars();
    addDust();
  }

  function makeCubeTexture() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const x = c.getContext('2d');
    if (!x) return null;

    const bg = x.createLinearGradient(0, 0, size, size);
    bg.addColorStop(0.0, '#183040');
    bg.addColorStop(0.5, '#0d1c28');
    bg.addColorStop(1.0, '#07111a');
    x.fillStyle = bg;
    x.fillRect(0, 0, size, size);

    const glow = x.createRadialGradient(130, 100, 10, 130, 100, 430);
    glow.addColorStop(0, 'rgba(92, 190, 232, 0.28)');
    glow.addColorStop(0.5, 'rgba(48, 112, 148, 0.08)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, size, size);

    x.strokeStyle = 'rgba(127, 231, 255, 0.075)';
    x.lineWidth = 1;
    for (let i = 32; i < size; i += 64) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, size); x.stroke();
      x.beginPath(); x.moveTo(0, i); x.lineTo(size, i); x.stroke();
    }

    x.strokeStyle = 'rgba(196, 230, 245, 0.34)';
    x.lineWidth = 2;
    x.strokeRect(36, 36, size - 72, size - 72);
    x.strokeStyle = 'rgba(196, 230, 245, 0.12)';
    x.lineWidth = 1;
    x.strokeRect(48, 48, size - 96, size - 96);

    // amber corner brackets
    x.strokeStyle = 'rgba(255, 179, 94, 0.82)';
    x.lineWidth = 3;
    const a = 36;
    const l = 24;
    const corners = [
      [a, a, 1, 1],
      [size - a, a, -1, 1],
      [a, size - a, 1, -1],
      [size - a, size - a, -1, -1]
    ];
    for (const [cx, cy, sx, sy] of corners) {
      x.beginPath();
      x.moveTo(cx + sx * l, cy);
      x.lineTo(cx, cy);
      x.lineTo(cx, cy + sy * l);
      x.stroke();
    }

    // central geometric mark
    x.strokeStyle = 'rgba(127, 231, 255, 0.22)';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(256, 204);
    x.lineTo(308, 256);
    x.lineTo(256, 308);
    x.lineTo(204, 256);
    x.closePath();
    x.stroke();
    x.strokeStyle = 'rgba(127, 231, 255, 0.13)';
    x.beginPath();
    x.arc(256, 256, 74, 0, PI * 2);
    x.stroke();
    x.fillStyle = 'rgba(255, 179, 94, 0.88)';
    x.beginPath();
    x.arc(256, 256, 4, 0, PI * 2);
    x.fill();

    const texture = new THREE.CanvasTexture(c);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = anisoLevel;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  function buildCube() {
    const side = CONFIG.cubeSide;
    const group = new THREE.Group();

    const geometry = (typeof THREE.RoundedBoxGeometry === 'function')
      ? new THREE.RoundedBoxGeometry(side, side, side, 5, 0.15)
      : new THREE.BoxGeometry(side, side, side);

    const material = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: makeCubeTexture(),
      metalness: 0.72,
      roughness: 0.26,
      clearcoat: 0.62,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.15
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // bright frame edges (a little thicker than GL lines, so it reads at a distance)
    const edgeMat = new THREE.MeshBasicMaterial({
      color: 0x6bdcff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      toneMapped: false
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x2fb7e6,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending
    });
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const h = side / 2 + 0.012;
    const t = 0.018;
    const len = side + 0.05;
    const addRod = (axis, a, b) => {
      const add = (mat, thickness) => {
        const rod = new THREE.Mesh(unit, mat);
        if (axis === 'x') {
          rod.position.set(0, a, b);
          rod.scale.set(len, thickness, thickness);
        } else if (axis === 'y') {
          rod.position.set(a, 0, b);
          rod.scale.set(thickness, len, thickness);
        } else {
          rod.position.set(a, b, 0);
          rod.scale.set(thickness, thickness, len);
        }
        rod.renderOrder = 6;
        group.add(rod);
      };
      add(edgeMat, t);
      add(haloMat, t * 3.4);
    };
    for (const a of [-h, h]) {
      for (const b of [-h, h]) {
        addRod('x', a, b);
        addRod('y', a, b);
        addRod('z', a, b);
      }
    }

    group.position.set(0, CUBE_Y, 0);
    scene.add(group);
    world.cube = group;
  }

  /* ---------------------------------------------------------------------- */
  /* Camera metrics & positioning                                           */
  /* ---------------------------------------------------------------------- */
  function computeMetrics(w, h) {
    const aspect = w / h;
    let fov = CONFIG.baseFov;
    if (aspect < 1.15) {
      fov = 2 * Math.atan(Math.tan(CONFIG.baseFov / 2) * Math.min(1.9, 1.15 / Math.max(aspect, 0.35)));
      fov = Math.min(fov, 58 * PI / 180);
    }
    const tanV = Math.tan(fov / 2);
    const tanH = tanV * aspect;
    const blend = clamp((aspect - 0.45) / (1.15 - 0.45), 0, 1);
    const baseHalfW = 2.4 + (4.15 - 2.4) * blend;

    let halfH;
    let halfW;
    if (state.mode === 'cube') {
      halfH = 2.95;
      halfW = baseHalfW;
    } else {
      const r = state.modelRadius || 3;
      halfH = Math.max(2.95, r * 0.80);
      halfW = Math.max(baseHalfW, r * 0.65);
    }

    let fit = Math.max(halfH / tanV, halfW / tanH) * 1.3;
    const shortLandscape = aspect >= 1.0 && h <= 520;
    if (!shortLandscape && aspect >= 1.0) {
      if (w >= 601 && w <= 980) fit *= 1.08;
      else if (w > 980 && w < 1280) fit *= 1.06;
    }
    if (w < 480) fit *= 1.15;
    fit = clamp(fit, 7.5, 30.0);

    let shift = 0;
    if (aspect >= 1.0 && !shortLandscape) {
      if (w >= 1280) shift = 0.09;
      else if (w >= 901) shift = 0.19;
      else if (w >= 601) shift = 0.22;
    }
    return { aspect, fov, fit, shift };
  }

  function applyCameraProjection() {
    if (!camera) return;
    camera.aspect = state.width / state.height;
    camera.fov = state.fov * 180 / PI;
    camera.updateProjectionMatrix();
    // Same screen-space offset as shifting the scene right to leave room for the UI.
    camera.projectionMatrix.elements[8] = -state.shift;
    if (camera.projectionMatrixInverse && camera.projectionMatrixInverse.copy) {
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
  }

  function recomputeCameraMetrics() {
    if (!renderer) return;
    const m = computeMetrics(state.width, state.height);
    state.fov = m.fov;
    state.aspect = m.aspect;
    state.fitDist = m.fit;
    state.shift = m.shift;
    state.minDist = CONFIG.minDistAbs;
    state.maxDist = Math.min(38, Math.max(24, m.fit * 1.75));
    applyCameraProjection();
  }

  function orientToDefault(snap) {
    state.baseYaw = CONFIG.initialYaw;
    state.basePitch = CONFIG.initialPitch;
    state.autoYaw = 0;
    state.targetPointerX = 0;
    state.targetPointerY = 0;
    state.pointerX = 0;
    state.pointerY = 0;
    state.userZoomed = false;
    state.targetDist = clamp(state.fitDist, state.minDist, state.maxDist);
    if (snap) {
      state.yaw = state.baseYaw;
      state.pitch = state.basePitch;
      state.targetYaw = state.baseYaw;
      state.targetPitch = state.basePitch;
      state.dist = state.targetDist;
      state.currentTargetY = state.targetY;
    }
    cancelInteractions();
    markInteracted();
  }

  function cancelInteractions() {
    state.dragging = false;
    state.pinching = false;
    state.dragPointerId = null;
    state.touches.clear();
    canvas.classList.remove('is-dragging');
  }

  function resize(initial) {
    if (!renderer) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    state.width = w;
    state.height = h;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    dpr = Math.min(dpr, Math.sqrt(3700000 / Math.max(1, w * h)));
    dpr = clamp(dpr, 0.75, 2.5);
    if (CONFIG.dprParam > 0) dpr = clamp(CONFIG.dprParam, 0.5, 4);
    state.dpr = dpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);

    recomputeCameraMetrics();

    if (initial) {
      if (CONFIG.targetDistParam !== null) {
        state.userZoomed = true;
        state.targetDist = clamp(CONFIG.targetDistParam, state.minDist, state.maxDist);
        state.dist = state.targetDist;
      } else {
        state.userZoomed = false;
        state.targetDist = state.fitDist;
        state.dist = state.fitDist;
      }
    } else if (!state.userZoomed) {
      state.targetDist = state.fitDist;
      if (Math.abs(state.dist - state.fitDist) > state.fitDist * 0.5) state.dist = state.fitDist;
    }
    state.targetDist = clamp(state.targetDist, state.minDist, state.maxDist);
    state.dist = clamp(state.dist, state.minDist, state.maxDist);
  }

  function updateCamera() {
    if (!camera) return;
    const cp = Math.cos(state.pitch);
    const sp = Math.sin(state.pitch);
    const ty = state.currentTargetY;
    camera.position.set(
      Math.sin(state.yaw) * cp * state.dist,
      ty + sp * state.dist,
      Math.cos(state.yaw) * cp * state.dist
    );
    camera.lookAt(0, ty, 0);
  }

  /* ---------------------------------------------------------------------- */
  /* Uploaded model handling                                                */
  /* ---------------------------------------------------------------------- */
  function revokeUrls(urls) {
    if (!urls) return;
    for (const url of urls) {
      try { URL.revokeObjectURL(url); } catch (err) { /* fine */ }
    }
  }

  function readFileBuffer(file) {
    if (file && typeof file.arrayBuffer === 'function') return file.arrayBuffer();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
      reader.readAsArrayBuffer(file);
    });
  }

  function readFileText(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
      reader.readAsText(file);
    });
  }

  function pickPrimary(files) {
    return files.find((f) => MODEL_EXTENSIONS.indexOf(extOf(f.name)) !== -1) || null;
  }

  function createAssetContext(files) {
    const manager = new THREE.LoadingManager();
    const urls = [];
    const byPath = new Map();
    const byBase = new Map();

    for (const file of files) {
      let url;
      try { url = URL.createObjectURL(file); } catch (err) { continue; }
      urls.push(url);
      const rel = String(file.webkitRelativePath || file.name || '').replace(/\\/g, '/').toLowerCase();
      byPath.set(rel, url);
      const base = rel.split('/').pop();
      if (base && !byBase.has(base)) byBase.set(base, url);
    }

    manager.setURLModifier((url) => {
      if (typeof url !== 'string' || !url) return url;
      if (/^(data:|blob:|https?:|file:)/i.test(url)) return url;
      let clean = url.split('?')[0].split('#')[0].replace(/\\/g, '/');
      try { clean = decodeURIComponent(clean); } catch (err) { /* keep raw */ }
      clean = clean.replace(/^\.?\//, '').toLowerCase();
      if (byPath.has(clean)) return byPath.get(clean);
      const base = clean.split('/').pop();
      if (base && byBase.has(base)) return byBase.get(base);
      return url;
    });

    return { manager, urls };
  }

  function ensureLoader(ext) {
    if (ext === 'fbx' && typeof THREE.FBXLoader !== 'function') throw new Error('FBXLoader 未加载，请检查 vendor/three 目录。');
    if ((ext === 'glb' || ext === 'gltf') && typeof THREE.GLTFLoader !== 'function') throw new Error('GLTFLoader 未加载，请检查 vendor/three 目录。');
    if (ext === 'obj' && typeof THREE.OBJLoader !== 'function') throw new Error('OBJLoader 未加载，请检查 vendor/three 目录。');
  }

  async function loadModelFile(primary, files, ext, manager, onStage) {
    ensureLoader(ext);

    if (ext === 'fbx') {
      onStage('读取 ' + primary.name + '…');
      const buffer = await readFileBuffer(primary);
      onStage('解析 ' + primary.name + '…');
      await paint();
      const root = new THREE.FBXLoader(manager).parse(buffer, '');
      if (!root) throw new Error('FBX 文件中没有可显示的内容');
      return { root, animations: root.animations || null };
    }

    if (ext === 'glb' || ext === 'gltf') {
      onStage('读取 ' + primary.name + '…');
      const data = ext === 'glb' ? await readFileBuffer(primary) : await readFileText(primary);
      onStage('解析 ' + primary.name + '…');
      await paint();
      const gltf = await new Promise((resolve, reject) => {
        const loader = new THREE.GLTFLoader(manager);
        try {
          loader.parse(
            data,
            '',
            (result) => resolve(result),
            (err) => reject(err instanceof Error ? err : new Error('glTF 解析失败'))
          );
        } catch (err) {
          reject(err);
        }
      });
      const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!root) throw new Error('glTF 文件中没有场景');
      return { root, animations: gltf.animations || null };
    }

    if (ext === 'obj') {
      onStage('读取 ' + primary.name + '…');
      const objText = await readFileText(primary);

      let creator = null;
      const mtlFile = files.find((f) => extOf(f.name) === 'mtl' && stripExt(f.name).toLowerCase() === stripExt(primary.name).toLowerCase()) ||
        files.find((f) => extOf(f.name) === 'mtl');
      if (mtlFile && typeof THREE.MTLLoader === 'function') {
        try {
          onStage('解析材质 ' + mtlFile.name + '…');
          const mtlText = await readFileText(mtlFile);
          const mtlLoader = new THREE.MTLLoader(manager);
          creator = mtlLoader.parse(mtlText, '');
          if (creator && typeof creator.preload === 'function') creator.preload();
        } catch (err) {
          console.warn('[viewer] MTL 解析失败，将使用 OBJ 默认材质', err);
          creator = null;
        }
      }

      onStage('解析 ' + primary.name + '…');
      await paint();
      const objLoader = new THREE.OBJLoader(manager);
      if (creator) objLoader.setMaterials(creator);
      const root = objLoader.parse(objText);
      if (!root) throw new Error('OBJ 文件中没有可显示的内容');
      return { root, animations: null };
    }

    throw new Error('不支持的模型格式 .' + ext);
  }

  function prepareMaterial(mat) {
    const process = (m) => {
      if (!m) return;
      if (m.side !== undefined) m.side = THREE.DoubleSide;
      if ('envMapIntensity' in m) m.envMapIntensity = Math.max(m.envMapIntensity || 0, 0.9);
      for (const key in m) {
        const val = m[key];
        if (val && val.isTexture) {
          val.anisotropy = anisoLevel;
          if (key === 'map' || key === 'emissiveMap' || key === 'specularMap' || key === 'sheenColorMap') {
            val.encoding = THREE.sRGBEncoding;
          }
        }
      }
      m.needsUpdate = true;
    };
    if (Array.isArray(mat)) mat.forEach(process);
    else process(mat);
  }

  function disposeObject(root) {
    const mats = new Set();
    const textures = new Set();
    root.traverse((o) => {
      if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
      const list = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of list) {
        if (!m || mats.has(m)) continue;
        mats.add(m);
        for (const key in m) {
          const val = m[key];
          if (val && val.isTexture) textures.add(val);
        }
        if (typeof m.dispose === 'function') m.dispose();
      }
    });
    for (const tex of textures) {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
  }

  function prepareModelRoot(root) {
    try {
      root.updateMatrixWorld(true);

      // Imported lights and cameras can fight the demo lighting / frustum; keep only geometry.
      const unwanted = [];
      root.traverse((o) => {
        if (o.isLight || o.isCamera) unwanted.push(o);
      });
      for (const o of unwanted) if (o.parent) o.parent.remove(o);

      root.updateMatrixWorld(true);
      let box = new THREE.Box3().setFromObject(root);
      if (box.isEmpty()) throw new Error('文件中没有可显示的网格');

      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      if (!Number.isFinite(maxDim) || maxDim <= 1e-8) throw new Error('模型尺寸无效');

      const scale = CONFIG.modelMaxDim / maxDim;
      root.scale.multiplyScalar(scale);
      root.updateMatrixWorld(true);

      box.setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      root.position.x -= center.x;
      root.position.z -= center.z;
      root.position.y += (CONFIG.floorY + 0.02) - box.min.y;
      root.updateMatrixWorld(true);

      box.setFromObject(root);
      const finalCenter = box.getCenter(new THREE.Vector3());
      const sphere = box.getBoundingSphere(new THREE.Sphere());

      let triangles = 0;
      let vertices = 0;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.isSkinnedMesh) o.frustumCulled = false;
        prepareMaterial(o.material);
        const g = o.geometry;
        if (!g || !g.attributes || !g.attributes.position) return;
        const pos = g.attributes.position;
        vertices += pos.count;
        const index = g.index;
        const count = index ? index.count : pos.count;
        const instances = (o.isInstancedMesh && o.count) ? o.count : 1;
        triangles += (count / 3) * instances;
      });

      if (!Number.isFinite(triangles) || triangles <= 0) throw new Error('文件中没有可显示的三角面');
      return {
        center: finalCenter,
        radius: Number.isFinite(sphere.radius) ? sphere.radius : 3,
        triangles: Math.round(triangles),
        vertices
      };
    } catch (err) {
      disposeObject(root);
      throw err;
    }
  }

  function applyModel(root, animations, primary, ext, newUrls) {
    const info = prepareModelRoot(root);

    // The new model is valid — swap it in.
    const oldUrls = state.currentAssetUrls;
    if (state.modelRoot) {
      scene.remove(state.modelRoot);
      disposeObject(state.modelRoot);
      state.modelRoot = null;
    }
    if (state.mixer) {
      try { state.mixer.stopAllAction(); } catch (err) { /* fine */ }
      state.mixer = null;
    }

    world.cube.visible = false;
    scene.add(root);

    state.mode = 'model';
    state.modelRoot = root;
    state.modelName = primary.name;
    state.modelRadius = info.radius;
    state.targetY = info.center.y;
    state.modelStats = {
      triangles: info.triangles,
      vertices: info.vertices,
      format: ext.toUpperCase()
    };
    state.currentAssetUrls = newUrls;

    if (animations && animations.length) {
      try {
        const mixer = new THREE.AnimationMixer(root);
        mixer.clipAction(animations[0]).play();
        state.mixer = mixer;
      } catch (err) {
        console.warn('[viewer] 动画启动失败', err);
      }
    }

    recomputeCameraMetrics();
    orientToDefault(true);
    updateModeUi();
    updateHud(performance.now());
    revokeUrls(oldUrls);
  }

  function returnToCube() {
    if (state.mode !== 'model') return;
    if (state.modelRoot) {
      scene.remove(state.modelRoot);
      disposeObject(state.modelRoot);
      state.modelRoot = null;
    }
    if (state.mixer) {
      try { state.mixer.stopAllAction(); } catch (err) { /* fine */ }
      state.mixer = null;
    }
    const oldUrls = state.currentAssetUrls;
    state.currentAssetUrls = null;
    state.mode = 'cube';
    state.modelName = '';
    state.modelRadius = 0;
    state.modelStats = null;
    state.targetY = CUBE_Y;
    world.cube.visible = true;

    recomputeCameraMetrics();
    orientToDefault(false);
    updateModeUi();
    updateHud(performance.now());
    revokeUrls(oldUrls);
    toast('已恢复立方体演示');
  }

  function friendlyError(err) {
    const raw = String((err && (err.message || err.reason)) || err || '未知错误');
    if (/draco/i.test(raw)) return '该模型使用了 Draco 压缩，本 Demo 未内置 Draco 解码器。';
    if (/fetch|Failed to load|NetworkError|404|load of/i.test(raw) && !/parse/i.test(raw)) {
      return '缺少外部资源（如 .bin、.mtl 或贴图），请与主文件一起拖入。';
    }
    if (/Unexpected token|JSON|Invalid|parse|Unknown format|FBX version/i.test(raw)) {
      return '文件解析失败，可能不是受支持的模型格式或版本。';
    }
    return raw.length > 140 ? raw.slice(0, 137) + '…' : raw;
  }

  async function handleFiles(fileList) {
    if (!state.ready) return;
    if (state.loadingUpload) {
      toast('正在解析上一个模型，请稍候…');
      return;
    }
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const primary = pickPrimary(files);
    markInteracted();
    if (!primary) {
      toast('未找到支持的模型文件。请拖入 .fbx / .glb / .gltf / .obj，可同时附带 .bin、.mtl 与贴图。', 'error', 6200);
      return;
    }
    const ext = extOf(primary.name);

    state.loadingUpload = true;
    const context = createAssetContext(files);
    let installed = false;

    showLoader('正在解析模型', '读取 ' + primary.name + '…', 'LOCAL FILE · CLIENT-SIDE', ext.toUpperCase() + ' → WEBGL', true);
    startCreep(86, '读取 ' + primary.name + '…');
    await paint();
    await wait(80);

    try {
      const result = await loadModelFile(primary, files, ext, context.manager, (stage) => {
        setProgress(Math.max(progress, 22), stage);
      });
      applyModel(result.root, result.animations, primary, ext, context.urls);
      installed = true;
      stopCreep();
      setProgress(100, '模型已就绪');
      await paint();
      await wait(130);
      hideLoader();
      toast('已载入 ' + primary.name + ' · ' + formatInt(state.modelStats.triangles) + ' 个三角面');
    } catch (err) {
      console.error('[viewer] 模型解析失败', err);
      stopCreep();
      hideLoader();
      toast('载入失败：' + friendlyError(err), 'error', 6500);
    } finally {
      stopCreep();
      if (!installed) revokeUrls(context.urls);
      state.loadingUpload = false;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Interaction                                                            */
  /* ---------------------------------------------------------------------- */
  function pointerToNormalized(clientX, clientY) {
    return [
      clamp((clientX / state.width) * 2 - 1, -1, 1),
      clamp((clientY / state.height) * 2 - 1, -1, 1)
    ];
  }

  function touchSpan() {
    const pts = Array.from(state.touches.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function toggleAuto(force) {
    state.auto = typeof force === 'boolean' ? force : !state.auto;
    syncAutoButton();
    markInteracted();
  }

  function resetView() {
    orientToDefault(false);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        const p = document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => {});
      }
    } else if (document.exitFullscreen) {
      const p = document.exitFullscreen();
      if (p && p.catch) p.catch(() => {});
    }
  }

  function syncFullscreenUi() {
    const active = !!document.fullscreenElement;
    const label = active ? '退出全屏' : '进入全屏';
    if (els.btnFullTop) {
      els.btnFullTop.title = label + ' (F)';
      els.btnFullTop.setAttribute('aria-label', label);
    }
    if (els.btnFull) els.btnFull.title = (active ? '退出全屏' : '全屏沉浸') + ' (F)';
  }

  function onPointerDown(e) {
    if (!state.ready || state.loadingUpload) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    if (e.pointerType === 'touch') {
      state.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      if (state.touches.size >= 2) {
        if (!state.pinching) {
          state.pinching = true;
          state.pinchSpan = Math.max(1, touchSpan());
          state.pinchDist = state.targetDist;
          state.dragging = false;
          state.dragPointerId = null;
          canvas.classList.remove('is-dragging');
        }
        markInteracted();
        return;
      }
    }

    // Fold the current hover offset into the orbit base so pressing does not jump.
    state.baseYaw += state.targetPointerX * CONFIG.yawRange;
    state.basePitch = clamp(state.basePitch - state.targetPointerY * CONFIG.pitchRange, CONFIG.minPitch, CONFIG.maxPitch);
    state.targetPointerX = 0;
    state.targetPointerY = 0;

    state.dragging = true;
    state.dragPointerId = e.pointerId;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    canvas.classList.add('is-dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
    markInteracted();
  }

  function onPointerMove(e) {
    if (!state.ready) return;

    if (e.pointerType === 'touch' && state.touches.has(e.pointerId)) {
      const p = state.touches.get(e.pointerId);
      p.x = e.clientX;
      p.y = e.clientY;
      if (state.pinching) {
        const span = Math.max(1, touchSpan());
        state.targetDist = clamp(state.pinchDist * (state.pinchSpan / span), state.minDist, state.maxDist);
        state.userZoomed = true;
        markInteracted();
        return;
      }
    }

    if (state.dragging && e.pointerId === state.dragPointerId) {
      const dx = clamp(e.clientX - state.lastX, -160, 160);
      const dy = clamp(e.clientY - state.lastY, -160, 160);
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.baseYaw -= dx * 0.0042;
      state.basePitch = clamp(state.basePitch + dy * 0.0030, CONFIG.minPitch, CONFIG.maxPitch);
      markInteracted();
      return;
    }
    if (e.pointerType === 'touch' || state.loadingUpload) return;
    if (e.target !== canvas) return;
    const [nx, ny] = pointerToNormalized(e.clientX, e.clientY);
    state.targetPointerX = nx;
    state.targetPointerY = ny;
    markInteracted();
  }

  function endDrag(e) {
    const isTouch = e.pointerType === 'touch';
    if (isTouch) state.touches.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* fine */ }

    if (state.pinching) {
      if (state.touches.size >= 2) {
        state.pinchSpan = Math.max(1, touchSpan());
        state.pinchDist = state.targetDist;
      } else {
        state.pinching = false;
        const rest = state.touches.entries().next();
        if (!rest.done) {
          state.dragging = true;
          state.dragPointerId = rest.value[0];
          state.lastX = rest.value[1].x;
          state.lastY = rest.value[1].y;
          canvas.classList.add('is-dragging');
          try { canvas.setPointerCapture(rest.value[0]); } catch (err) { /* fine */ }
        } else {
          state.dragging = false;
          state.dragPointerId = null;
          canvas.classList.remove('is-dragging');
        }
      }
      return;
    }

    if (!state.dragging || e.pointerId !== state.dragPointerId) return;
    state.dragging = false;
    state.dragPointerId = null;
    canvas.classList.remove('is-dragging');

    if (!isTouch) {
      const [nx, ny] = pointerToNormalized(e.clientX, e.clientY);
      state.baseYaw -= nx * CONFIG.yawRange;
      state.basePitch = clamp(state.basePitch + ny * CONFIG.pitchRange, CONFIG.minPitch, CONFIG.maxPitch);
      state.targetPointerX = nx;
      state.targetPointerY = ny;
    } else {
      state.targetPointerX = 0;
      state.targetPointerY = 0;
    }
  }

  function onWheel(e) {
    if (!state.ready || state.loadingUpload) return;
    if (e.target !== canvas) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 18 : (e.deltaMode === 2 ? e.deltaY * 360 : e.deltaY);
    state.targetDist = clamp(state.targetDist * Math.exp(delta * 0.0011), state.minDist, state.maxDist);
    state.userZoomed = true;
    markInteracted();
  }

  function onKeyDown(e) {
    if (!state.ready || state.loadingUpload || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = e.target && e.target.tagName ? e.target.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = e.key;

    if (key === 'r' || key === 'R') {
      resetView();
    } else if (key === 'a' || key === 'A') {
      toggleAuto();
    } else if (key === 'f' || key === 'F') {
      toggleFullscreen();
    } else if (key === ' ' || key === 'Spacebar') {
      if (tag === 'BUTTON' || tag === 'A') return;
      e.preventDefault();
      toggleAuto();
    } else if (key === 'ArrowLeft') {
      e.preventDefault();
      state.baseYaw -= 0.085;
      markInteracted();
    } else if (key === 'ArrowRight') {
      e.preventDefault();
      state.baseYaw += 0.085;
      markInteracted();
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      state.basePitch = clamp(state.basePitch + 0.045, CONFIG.minPitch, CONFIG.maxPitch);
      markInteracted();
    } else if (key === 'ArrowDown') {
      e.preventDefault();
      state.basePitch = clamp(state.basePitch - 0.045, CONFIG.minPitch, CONFIG.maxPitch);
      markInteracted();
    } else if (key === '+' || key === '=') {
      state.targetDist = clamp(state.targetDist * 0.88, state.minDist, state.maxDist);
      state.userZoomed = true;
      markInteracted();
    } else if (key === '-' || key === '_') {
      state.targetDist = clamp(state.targetDist * 1.14, state.minDist, state.maxDist);
      state.userZoomed = true;
      markInteracted();
    }
  }

  function openFilePicker() {
    if (state.loadingUpload) {
      toast('正在解析上一个模型，请稍候…');
      return;
    }
    els.filePicker.click();
  }

  function bindUI() {
    els.btnAuto.addEventListener('click', () => toggleAuto());
    els.btnReset.addEventListener('click', resetView);
    els.btnCube.addEventListener('click', returnToCube);
    els.btnFull.addEventListener('click', () => { toggleFullscreen(); markInteracted(); });
    if (els.btnFullTop) els.btnFullTop.addEventListener('click', () => { toggleFullscreen(); markInteracted(); });
    els.brandReset.addEventListener('click', resetView);
    els.fatalReload.addEventListener('click', () => location.reload());

    // File picker (click fallback for drag & drop)
    els.dropzone.addEventListener('click', openFilePicker);
    els.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        openFilePicker();
      }
    });
    els.filePicker.addEventListener('change', () => {
      const picked = Array.from(els.filePicker.files || []);
      els.filePicker.value = '';
      handleFiles(picked);
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerleave', () => {
      if (!state.dragging) {
        state.targetPointerX = 0;
        state.targetPointerY = 0;
      }
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', (e) => { e.preventDefault(); resetView(); });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', () => {
      cancelInteractions();
      state.targetPointerX = 0;
      state.targetPointerY = 0;
      resetDragUi();
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', (e) => {
      if (state.ready && e.target !== canvas) e.preventDefault();
    }, { passive: false });
    document.addEventListener('fullscreenchange', syncFullscreenUi);

    let resizeScheduled = false;
    window.addEventListener('resize', () => {
      if (resizeScheduled) return;
      resizeScheduled = true;
      requestAnimationFrame(() => {
        resizeScheduled = false;
        if (!renderer) return;
        resize(false);
        if (state.ready) updateHud(performance.now());
      });
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) state.lastFrame = performance.now();
    });

    bindDragAndDrop();
  }

  let dragDepth = 0;
  function resetDragUi() {
    dragDepth = 0;
    document.body.classList.remove('is-file-dragging');
    els.dropOverlay.classList.remove('is-visible');
  }

  function hasFiles(e) {
    const dt = e.dataTransfer;
    if (!dt) return false;
    const types = dt.types ? Array.from(dt.types) : [];
    return types.indexOf('Files') !== -1;
  }

  function bindDragAndDrop() {
    window.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      document.body.classList.add('is-file-dragging');
      els.dropOverlay.classList.add('is-visible');
    });
    window.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('dragleave', (e) => {
      if (e.relatedTarget === null) {
        resetDragUi();
        return;
      }
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        document.body.classList.remove('is-file-dragging');
        els.dropOverlay.classList.remove('is-visible');
      }
    });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      resetDragUi();
      if (!state.ready) return;
      handleFiles(e.dataTransfer ? e.dataTransfer.files : null);
    });
    window.addEventListener('dragend', resetDragUi);
  }

  /* ---------------------------------------------------------------------- */
  /* Render loop                                                            */
  /* ---------------------------------------------------------------------- */
  function step(now) {
    const dt = clamp((now - state.lastFrame) / 1000, 0.001, 0.05);
    state.lastFrame = now;
    state.time += dt;

    if (state.auto && !state.dragging && !state.pinching) state.autoYaw += CONFIG.autoSpeed * dt;

    const tyaw = state.baseYaw + state.autoYaw + state.targetPointerX * CONFIG.yawRange;
    const tpitch = clamp(state.basePitch - state.targetPointerY * CONFIG.pitchRange, CONFIG.minPitch, CONFIG.maxPitch);
    state.targetYaw = tyaw;
    state.targetPitch = tpitch;

    const ky = 1 - Math.exp(-dt * CONFIG.yawLambda);
    const kp = 1 - Math.exp(-dt * CONFIG.pitchLambda);
    const kz = 1 - Math.exp(-dt * CONFIG.zoomLambda);
    const kt = 1 - Math.exp(-dt * CONFIG.targetLambda);
    state.yaw += (tyaw - state.yaw) * ky;
    state.pitch += (tpitch - state.pitch) * kp;
    state.dist += (state.targetDist - state.dist) * kz;
    state.pointerX += (state.targetPointerX - state.pointerX) * ky;
    state.pointerY += (state.targetPointerY - state.pointerY) * ky;
    state.currentTargetY += (state.targetY - state.currentTargetY) * kt;

    if (state.mixer) state.mixer.update(dt);

    if (world.stars) world.stars.rotation.y += dt * 0.002;
    if (world.dust) {
      world.dust.rotation.y += dt * 0.012;
      world.dust.position.y = Math.sin(state.time * 0.3) * 0.05;
    }
    for (const item of world.pulseMats) {
      item.mat.opacity = item.base * (0.78 + 0.22 * Math.sin(state.time * 0.75 + item.phase));
    }

    updateCamera();
    renderer.render(scene, camera);
    updateHud(now);

    state.frames++;
    if (now - state.fpsAt >= 650) {
      const fps = state.frames * 1000 / Math.max(1, now - state.fpsAt);
      state.frames = 0;
      state.fpsAt = now;
      if (els.fps) els.fps.textContent = String(Math.max(1, Math.min(240, Math.round(fps))));
    }
  }

  function startLoop() {
    state.lastFrame = performance.now();
    state.fpsAt = state.lastFrame;
    state.frames = 0;
    const loop = (now) => {
      state.raf = requestAnimationFrame(loop);
      state.lastFrame = Math.max(state.lastFrame, now - 50);
      step(now);
    };
    state.raf = requestAnimationFrame(loop);
  }

  function updateHud(now) {
    if (now - state.lastHudAt < 70) return;
    state.lastHudAt = now;
    const az = ((state.yaw * 180 / PI) % 360 + 360) % 360;
    els.az.textContent = az.toFixed(1).padStart(5, '0');
    els.el.textContent = (state.pitch * 180 / PI).toFixed(1);
    els.dist.textContent = state.dist.toFixed(2);
    els.compassNeedle.style.transform = 'rotate(' + az.toFixed(2) + 'deg)';
  }

  /* ---------------------------------------------------------------------- */
  /* Boot                                                                   */
  /* ---------------------------------------------------------------------- */
  async function boot() {
    bindUI();
    syncAutoButton();
    updateModeUi();

    try {
      setProgress(6, '初始化 WebGL 渲染器…');
      await paint();
      initRenderer();

      setProgress(24, '烘焙环境反射贴图…');
      await paint();
      buildEnvironment();

      setProgress(42, '构建星空与轨道展台…');
      await paint();
      buildWorld();

      setProgress(64, '生成 PBR 立方体…');
      await paint();
      buildCube();

      setProgress(80, '校准镜头与交互…');
      await paint();
      state.mode = 'cube';
      state.targetY = CUBE_Y;
      state.currentTargetY = CUBE_Y;
      state.lastFrame = performance.now();
      resize(true);
      updateCamera();

      setProgress(92, '编译材质与阴影…');
      await paint();
      renderer.render(scene, camera);
      await paint();

      setProgress(100, '就绪 · 欢迎进入');
      await paint();
      await wait(280);

      state.initialized = true;
      state.ready = true;
      state.lastFrame = performance.now();
      startLoop();
      document.documentElement.dataset.viewerReady = '1';
      hideLoader();
      document.body.classList.add('is-ready');
      document.body.classList.remove('is-loading');
      window.setTimeout(showGesture, 950);
    } catch (err) {
      showFatal(err);
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Small public test surface                                              */
  /* ---------------------------------------------------------------------- */
  window.__VIEWER__ = {
    state,
    config: CONFIG,
    get renderer() { return renderer; },
    get scene() { return scene; },
    get camera() { return camera; },
    get world() { return world; },
    setView(yaw, pitch, dist) {
      if (typeof yaw === 'number' && Number.isFinite(yaw)) {
        state.baseYaw = yaw; state.yaw = yaw; state.targetYaw = yaw; state.autoYaw = 0;
      }
      if (typeof pitch === 'number' && Number.isFinite(pitch)) {
        state.basePitch = clamp(pitch, CONFIG.minPitch, CONFIG.maxPitch);
        state.pitch = state.basePitch;
        state.targetPitch = state.basePitch;
      }
      if (typeof dist === 'number' && Number.isFinite(dist)) {
        state.targetDist = clamp(dist, state.minDist, state.maxDist);
        state.dist = state.targetDist;
        state.userZoomed = true;
      }
      state.targetPointerX = 0;
      state.targetPointerY = 0;
      state.pointerX = 0;
      state.pointerY = 0;
    },
    loadFiles(files) { return handleFiles(files); },
    resetView,
    returnToCube,
    toggleAuto
  };

  boot();
})();
