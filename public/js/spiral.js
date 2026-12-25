/*
 * Spiral of posters on the homepage.
 * Adapted from the "Gallery" component of ThreeUI (threeui.com),
 * Copyright (c) 2026 Meng To, MIT License: /vendor/THREEUI-LICENSE.txt
 * Changes: plain JavaScript, the site's own posters at 4:5, an endless spiral,
 * dragging, a pause button, and posters that open their project.
 *
 * Cost: one draw call per poster image however often it repeats, textures no
 * larger than they appear, a resolution that follows the measured frame time,
 * and no frames at all while it is off screen, hidden or paused.
 */
const section = document.getElementById('posters-3d');
const stage = document.getElementById('spiral-stage');
const pauseButton = document.getElementById('spiral-pause');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const RADIUS = 6;
const FOV = 35;
const HALF_VIEW = Math.tan((FOV / 2) * Math.PI / 180);
const COPIES = 18; // posters kept above and below, so the ends stay out of view
const BACK_TINT = [0.034, 0.037, 0.045]; // the dim inside of the ring, linear RGB

/** Every poster on the page, once index.js has the projects. */
function posters() {
  return new Promise((resolve) => {
    if (window.Site.posters) resolve(window.Site.posters);
    else document.addEventListener('posters:ready', () => resolve(window.Site.posters), { once: true });
  });
}

function projectUrl(entry) {
  return '/projects.html#' + encodeURIComponent(entry.project.slug || '');
}

/* Resolution ----------------------------------------------------------------- */

/**
 * Steps the resolution down when frames run late and back up when they do not.
 * The two thresholds sit far apart, and a step up that fails is not tried
 * again, so the picture never flickers between two qualities.
 */
function createQuality(onChange) {
  const top = Math.min(window.devicePixelRatio || 1, 1.75);
  const steps = [top, top * 0.75, top * 0.55].filter((ratio, i) => !i || ratio >= 0.6);
  const weak = (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2;
  let level = weak ? Math.min(1, steps.length - 1) : 0;
  let best = 0; // the highest quality still worth trying
  let climbed = false;
  let total = 0;
  let count = 0;
  let calm = 0;

  function change(next) {
    level = next;
    calm = 0;
    onChange();
  }

  return {
    get ratio() { return steps[level]; },
    get level() { return level; },
    reset() { total = count = 0; },
    frame(ms) {
      if (ms > 250) return; // a stall elsewhere, not the cost of drawing
      total += ms;
      count += 1;
      if (count < 45) return;
      const average = total / count;
      total = count = 0;
      if (average > 24 && level < steps.length - 1) {
        if (climbed) best = level + 1; // it was tried and did not hold
        climbed = false;
        change(level + 1);
      } else if (average < 18) {
        calm += 1;
        if (calm >= 6 && level > best) {
          climbed = true;
          change(level - 1);
        }
      } else {
        calm = 0;
      }
    }
  };
}

/* Scene ---------------------------------------------------------------------- */

async function mount(onLost) {
  const [THREE, all] = await Promise.all([import('/vendor/three-gallery-0.170.0-r2.js'), posters()]);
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

  const gone = new AbortController(); // ends every listener and request at once
  const { signal } = gone;
  const geometry = new THREE.CylinderGeometry(RADIUS, RADIUS, HEIGHT, 24, 1, true, -ARC / 2, ARC);
  const meshes = [];
  let dirty = true;

  const quality = createQuality(() => resize());

  /* Each image is one instanced mesh; the copies differ only in their matrix */
  function addPoster(index, texture) {
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= vec3(${BACK_TINT.join(', ')});`
      );
    };
    const slots = [];
    for (let i = -items.length - COPIES; i <= COPIES; i += 1) {
      if (((i % items.length) + items.length) % items.length === index) slots.push(i);
    }
    const mesh = new THREE.InstancedMesh(geometry, material, slots.length);
    const matrix = new THREE.Matrix4();
    slots.forEach((slot, i) => {
      mesh.setMatrixAt(i, matrix.makeRotationY(slot * STEP).setPosition(0, slot * RISE, 0));
    });
    mesh.frustumCulled = false; // its copies always reach across the view
    mesh.userData.index = index;
    meshes.push(mesh);
    return mesh;
  }

  /** The smallest stored copy that is still sharp on the nearest poster. */
  function imageWidth() {
    const near = camera.position.z - RADIUS;
    const width = (HEIGHT / (2 * HALF_VIEW * near)) * stage.clientHeight * 0.8 * quality.ratio;
    return [480, 800, 1200].find((size) => size >= width * 0.95) || 1200;
  }

  async function loadPoster(index, width) {
    const url = String(items[index].media.file_path).replace(/^\/uploads\//, `/img/${width}/`);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Poster missing: ' + url);
    // Decoded away from the main thread
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
    if (signal.aborted) return bitmap.close();
    const texture = new THREE.Texture(bitmap);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    await new Promise(requestAnimationFrame); // one upload per frame
    if (signal.aborted) return bitmap.close();
    renderer.initTexture(texture);
    bitmap.close(); // the graphics card has its own copy now
    const mesh = addPoster(index, texture);
    if (meshes.length === 1) await renderer.compileAsync(mesh, camera, scene);
    if (signal.aborted) return undefined;
    spiral.add(mesh);
    stage.classList.add('is-ready');
    dirty = true;
    start();
    return undefined;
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
  let hover = null;

  function draw() {
    angle = ((angle % PERIOD) + PERIOD) % PERIOD;
    spiral.rotation.y = angle;
    spiral.position.y = (angle / STEP) * RISE;
    renderer.render(scene, camera);
    dirty = false;
  }

  function tick(now) {
    const elapsed = last ? now - last : 0;
    const delta = Math.min(elapsed / 1000, 0.05);
    last = now;
    if (elapsed) quality.frame(elapsed);
    if (!drag) {
      velocity += ((paused ? 0 : CRUISE) - velocity) * Math.min(1, delta * 2.4);
      angle += velocity * delta;
    }
    draw();
    if (hover) {
      canvas.style.cursor = posterAt(hover) ? 'pointer' : '';
      hover = null;
    }
    const moving = drag || !paused || Math.abs(velocity) > 0.002;
    if (onScreen && !document.hidden && (moving || dirty)) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      last = 0;
      quality.reset();
    }
  }

  function start() {
    if (!frame && onScreen && !document.hidden && !signal.aborted) frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Narrow screens step back until the whole ring fits
    const distance = Math.max(18.5, (RADIUS * 2.3) / (HALF_VIEW * 2 * camera.aspect) + 2);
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
    const hit = raycaster.intersectObjects(meshes, false)[0];
    // Anything past the axis is the inside of the far wall, seen through a gap
    return hit && hit.distance < camera.position.z ? items[hit.object.userData.index] : null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    drag = { x: event.clientX, from: event.clientX, time: event.timeStamp };
    canvas.setPointerCapture(event.pointerId);
    stage.classList.add('is-dragging');
    velocity = 0;
    start();
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) {
      if (event.pointerType === 'mouse') {
        hover = event;
        dirty = true;
        start();
      }
      return;
    }
    const turn = (event.clientX - drag.x) * 0.0062;
    const elapsed = Math.max(1, event.timeStamp - drag.time) / 1000;
    angle += turn;
    velocity = Math.max(-5, Math.min(5, turn / elapsed));
    drag.x = event.clientX;
    drag.time = event.timeStamp;
  }, { signal });
  function release(event) {
    if (!drag) return;
    const clicked = event.type === 'pointerup' && Math.abs(event.clientX - drag.from) < 6;
    drag = null;
    stage.classList.remove('is-dragging');
    const entry = clicked && posterAt(event);
    if (entry) window.location.href = projectUrl(entry);
  }
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });

  if (!reduced) {
    pauseButton.hidden = false;
    pauseButton.textContent = 'Pause';
    pauseButton.addEventListener('click', () => {
      paused = !paused;
      pauseButton.textContent = paused ? 'Play' : 'Pause';
      start();
    }, { signal });
  }

  const sizeWatch = new ResizeObserver(resize);
  sizeWatch.observe(stage);
  const viewWatch = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    start();
  });
  viewWatch.observe(stage);
  document.addEventListener('visibilitychange', start, { signal });

  function dispose() {
    gone.abort();
    cancelAnimationFrame(frame);
    sizeWatch.disconnect();
    viewWatch.disconnect();
    meshes.forEach((mesh) => {
      mesh.material.map.dispose();
      mesh.material.dispose();
      mesh.dispose();
    });
    geometry.dispose();
    renderer.dispose();
    canvas.remove();
    pauseButton.hidden = true;
    stage.classList.remove('is-ready', 'is-dragging');
  }
  canvas.addEventListener('webglcontextlost', () => { dispose(); onLost(); }, { signal });

  resize();
  const width = imageWidth();
  const results = await Promise.allSettled(items.map((item, index) => loadPoster(index, width)));
  if (!signal.aborted && results.every((result) => result.status === 'rejected')) {
    dispose();
    throw results[0].reason;
  }
}

/* Without WebGL: the same posters in a row, scrolled by hand -------------------- */
async function showFlat() {
  const items = (await posters()).slice(0, 18);
  if (!items.length) {
    section.hidden = true;
    return;
  }
  const esc = window.Site.escapeHtml;
  section.classList.add('spiral--flat');
  section.querySelector('.spiral-copy p').textContent = 'Select a poster to open its project.';
  stage.innerHTML = '<ul class="spiral-row" tabindex="0" aria-label="Posters, scroll sideways">' + items.map((entry) =>
    `<li><a href="${esc(projectUrl(entry))}"><img src="${esc(window.Site.sizedSrc(entry.media.file_path, 480))}" ` +
    `alt="${esc(entry.media.alt_text || entry.project.title)}" loading="lazy" decoding="async"></a></li>`).join('') + '</ul>';
}

let attempts = 0;
function open() {
  attempts += 1;
  // A lost graphics context gets two fresh starts before the flat row takes over
  mount(() => { attempts < 3 ? setTimeout(open, 1000) : showFlat(); }).catch(showFlat);
}

if (section) {
  // Nothing is downloaded until the visitor scrolls near it
  const nearby = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    nearby.disconnect();
    open();
  }, { rootMargin: '500px' });
  nearby.observe(section);
}
