/*
 * Spiral of posters on the homepage.
 * Adapted from the "Gallery" component of ThreeUI (threeui.com),
 * Copyright (c) 2026 Meng To, MIT License.
 * Changes: plain JavaScript, the site's own posters at 4:5, an endless spiral,
 * dragging, a pause button, and posters that open their project.
 */
const section = document.getElementById('posters-3d');
const stage = document.getElementById('spiral-stage');
const pauseButton = document.getElementById('spiral-pause');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const RADIUS = 6;
const FOV = 35;

/** Every poster on the page, once index.js has the projects. */
function posters() {
  return new Promise((resolve) => {
    if (window.Site.posters) resolve(window.Site.posters);
    else document.addEventListener('posters:ready', () => resolve(window.Site.posters), { once: true });
  });
}

async function mount() {
  const [THREE, all] = await Promise.all([import('/vendor/three-gallery-0.170.0.js'), posters()]);
  const items = all.slice(0, 18);
  if (!items.length) throw new Error('No posters to show');

  // One turn never holds a whole set, so a poster is never stacked on itself
  const perTurn = items.length % 8 ? 8 : 9;
  const STEP = (Math.PI * 2) / perTurn;
  const ARC = STEP * 0.93;
  const HEIGHT = (ARC * RADIUS) / 0.8; // 4:5
  const RISE = (HEIGHT * 1.07) / perTurn; // how far each poster sits above the last

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0d0e10, 14, 26);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  const tilt = new THREE.Group();
  tilt.rotation.set(0.1, 0, -0.13);
  const spiral = new THREE.Group();
  tilt.add(spiral);
  scene.add(tilt);

  const geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, HEIGHT, 24, 1, true, -ARC / 2, ARC);
  const loader = new THREE.TextureLoader();
  let dirty = true;

  const materials = items.map(({ media }) => {
    const front = new THREE.MeshBasicMaterial({ side: THREE.FrontSide, visible: false });
    const back = new THREE.MeshBasicMaterial({ side: THREE.BackSide, visible: false, color: 0x34363c });
    const url = String(media.file_path).replace(/^\/uploads\//, '/img/800/');
    loader.load(url, (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      [front, back].forEach((material) => {
        material.map = map;
        material.visible = true;
        material.needsUpdate = true;
      });
      dirty = true;
      start();
    });
    return { front, back };
  });

  // Enough posters above and below that the ends never come into view
  const fronts = [];
  for (let i = -items.length - 18; i <= 18; i += 1) {
    const index = ((i % items.length) + items.length) % items.length;
    ['front', 'back'].forEach((side) => {
      const mesh = new THREE.Mesh(geometry, materials[index][side]);
      mesh.rotation.y = i * STEP;
      mesh.position.y = i * RISE;
      spiral.add(mesh);
      if (side === 'front') {
        mesh.userData.index = index;
        fronts.push(mesh);
      }
    });
  }

  /* Motion ------------------------------------------------------------------ */
  const PERIOD = items.length * STEP; // after this the spiral lands on itself
  const CRUISE = reduced ? 0 : 0.2;
  let angle = 0.35;
  let velocity = CRUISE;
  let paused = reduced;
  let onScreen = true;
  let frame = 0;
  let last = 0;
  let drag = null;

  function draw() {
    angle = ((angle % PERIOD) + PERIOD) % PERIOD;
    spiral.rotation.y = angle;
    spiral.position.y = (angle / STEP) * RISE;
    renderer.render(scene, camera);
    dirty = false;
  }

  function tick(now) {
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    if (!drag) {
      velocity += ((paused ? 0 : CRUISE) - velocity) * Math.min(1, delta * 2.4);
      angle += velocity * delta;
    }
    draw();
    const moving = drag || !paused || Math.abs(velocity) > 0.002;
    if (onScreen && !document.hidden && (moving || dirty)) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      last = 0;
    }
  }

  function start() {
    if (!frame && onScreen && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Narrow screens step back until the whole ring fits
    const distance = Math.max(18.5, (RADIUS * 2.3) / (Math.tan((FOV / 2) * Math.PI / 180) * 2 * camera.aspect) + 2);
    camera.position.z = distance;
    scene.fog.near = distance - 4.5;
    scene.fog.far = distance + 8;
    camera.updateProjectionMatrix();
    draw();
  }

  /* Pointer: drag to spin, click to open ------------------------------------- */
  const raycaster = new THREE.Raycaster();
  function posterAt(event) {
    const box = canvas.getBoundingClientRect();
    const point = new THREE.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2
    );
    raycaster.setFromCamera(point, camera);
    const hit = raycaster.intersectObjects(fronts, false)[0];
    return hit ? items[hit.object.userData.index] : null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    drag = { x: event.clientX, from: event.clientX, time: event.timeStamp };
    canvas.setPointerCapture(event.pointerId);
    stage.classList.add('is-dragging');
    velocity = 0;
    start();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) {
      if (event.pointerType === 'mouse') canvas.style.cursor = posterAt(event) ? 'pointer' : '';
      return;
    }
    const turn = (event.clientX - drag.x) * 0.0062;
    const elapsed = Math.max(1, event.timeStamp - drag.time) / 1000;
    angle += turn;
    velocity = Math.max(-5, Math.min(5, turn / elapsed));
    drag.x = event.clientX;
    drag.time = event.timeStamp;
  });
  function release(event) {
    if (!drag) return;
    const clicked = event.type === 'pointerup' && Math.abs(event.clientX - drag.from) < 6;
    drag = null;
    stage.classList.remove('is-dragging');
    const entry = clicked && posterAt(event);
    if (entry) window.location.href = '/projects.html#' + encodeURIComponent(entry.project.slug || '');
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  if (!reduced) {
    pauseButton.hidden = false;
    pauseButton.addEventListener('click', () => {
      paused = !paused;
      pauseButton.textContent = paused ? 'Play' : 'Pause';
      start();
    });
  }

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    start();
  }).observe(stage);
  document.addEventListener('visibilitychange', start);
  canvas.addEventListener('webglcontextlost', () => { section.hidden = true; });
  resize();
  start();
}

if (section) {
  // Nothing is downloaded until the visitor scrolls near it
  const nearby = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    nearby.disconnect();
    mount().catch(() => { section.hidden = true; }); // no WebGL: the panel steps aside
  }, { rootMargin: '300px' });
  nearby.observe(section);
}
