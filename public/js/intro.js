/* Five-second opening for the homepage.
   One GSAP timeline ("intro") runs over the real page, which finishes loading
   underneath and is handed over in the last half second. */
(function () {
  'use strict';

  var root = document.documentElement;
  var intro = document.getElementById('intro');
  if (!intro) return;
  if (!root.classList.contains('intro-on') || !window.gsap) {
    release();
    return;
  }

  var DURATION = 5;
  var MAX_WAIT = 5000; // since the screen went black: a slow connection gets the page, not a long black screen
  var skipButton = intro.querySelector('.intro-skip');
  var page = ['.skip-link', '#site-header', '#main-content', '#site-footer']
    .map(function (q) { return document.querySelector(q); }).filter(Boolean);
  var timeline = null;
  var metal = null; // liquid metal on the logo, see intro-metal.js
  var done = false;

  function $(q) { return intro.querySelector(q); }
  function $$(q) { return Array.prototype.slice.call(intro.querySelectorAll(q)); }

  function release() {
    clearTimeout(window.introFailsafe);
    root.classList.remove('intro-on');
    root.style.removeProperty('--scrollbar');
    history.scrollRestoration = 'auto';
    if (intro) intro.remove();
  }

  /* Page elements the last half second brings in */
  var HERO = '.site-header, .hero-role, #hero-headline, #hero-description, .hero-actions, .hero-work';

  function finish() {
    if (done) return;
    done = true;
    document.removeEventListener('keydown', onKey);
    skipButton.removeEventListener('click', skip);
    if (timeline) timeline.kill();
    if (metal) metal.destroy();
    gsap.killTweensOf(intro.querySelectorAll('*'));
    gsap.set(HERO, { clearProps: 'opacity,visibility,transform,clipPath' });
    page.forEach(function (el) { el.inert = false; });
    var hadFocus = intro.contains(document.activeElement);
    release();
    if (hadFocus) {
      var main = document.getElementById('main-content');
      main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
      main.addEventListener('blur', function () { main.removeAttribute('tabindex'); }, { once: true });
    }
  }

  function skip() {
    if (done || intro.classList.contains('is-leaving')) return;
    intro.classList.add('is-leaving');
    if (timeline) timeline.pause();
    gsap.set(HERO, { clearProps: 'opacity,visibility,transform,clipPath' });
    gsap.to(intro, { opacity: 0, duration: 0.25, ease: 'power1.out', onComplete: finish });
  }

  function onKey(event) {
    if (event.key === 'Escape') skip();
  }

  /* --- Real readiness: fonts, page data and the hero posters ----------------- */
  function until(test) {
    return new Promise(function (resolve) {
      (function check() {
        if (done || test()) resolve();
        else setTimeout(check, 50);
      })();
    });
  }

  function pageReady() {
    var fonts = Promise.all(['400 40px "Bebas Neue"', '500 16px Inter', '400 16px "JetBrains Mono"']
      .map(function (font) { return document.fonts.load(font).catch(function () {}); }));
    var loaded = until(function () { return document.readyState === 'complete'; });
    var hero = until(function () {
      return document.querySelector('.site-header') &&
        document.querySelector('#hero-headline.is-split') &&
        document.querySelector('#hero-work img');
    }).then(function () {
      return Promise.all(Array.prototype.map.call(document.querySelectorAll('#hero-work img'), function (img) {
        return img.decode().catch(function () {});
      }));
    });
    // The logo's metal is worth a short wait, not a long one
    var giveUp = Date.now() + 1500;
    var shader = until(function () { return !metal || metal.ready() || Date.now() > giveUp; });
    return Promise.all([fonts, loaded, hero, shader, drawCity()]);
  }

  /* --- Artwork, drawn once and then only moved -------------------------------- */
  function random(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  }

  function makeCanvas(width, height, className) {
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    canvas.className = className || '';
    return canvas;
  }

  /** Soft layered noise, small on purpose: scaling it up is what makes it smoke. */
  function smoke(className, seed, tone, density, fadeBottom) {
    var w = 320, h = 160;
    var canvas = makeCanvas(w, h, className);
    var ctx = canvas.getContext('2d');
    var image = ctx.createImageData(w, h);
    var rnd = random(seed);
    var grid = [];
    for (var i = 0; i < 4096; i += 1) grid.push(rnd());
    function cell(x, y) { return grid[((y & 63) * 64 + (x & 63))]; }
    function noise(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      xf = xf * xf * (3 - 2 * xf);
      yf = yf * yf * (3 - 2 * yf);
      var top = cell(xi, yi) + (cell(xi + 1, yi) - cell(xi, yi)) * xf;
      var low = cell(xi, yi + 1) + (cell(xi + 1, yi + 1) - cell(xi, yi + 1)) * xf;
      return top + (low - top) * yf;
    }
    for (var y = 0; y < h; y += 1) {
      for (var x = 0; x < w; x += 1) {
        var u = x / 52, v = y / 34;
        var n = noise(u, v) * 0.5 + noise(u * 2.1, v * 2.1) * 0.27 + noise(u * 4.3, v * 4.3) * 0.15 + noise(u * 8.7, v * 8.7) * 0.08;
        var t = y / h;
        var edge = fadeBottom ? 1 - Math.pow(t, 2.2) : Math.sin(Math.min(1, t * 1.15) * Math.PI);
        var p = (y * w + x) * 4;
        image.data[p] = tone[0];
        image.data[p + 1] = tone[1];
        image.data[p + 2] = tone[2];
        image.data[p + 3] = Math.max(0, Math.min(1, (n - 0.36) * 2.6)) * edge * density * 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  /** A row of Gothic towers: setbacks, pinnacles, needle spires, a few lit windows. */
  function skyline(options) {
    var ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = window.innerWidth * 1.2, h = window.innerHeight;
    var canvas = makeCanvas(w * ratio, h * ratio, options.className);
    var ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    var rnd = random(options.seed);
    var unit = Math.max(Math.min(w, h * 1.7), 520) / 100;

    function box(x, y, bw, bh) { ctx.fillRect(x, y, bw, bh); }
    function spike(x, y, bw, ph) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + bw * 0.44, y - ph * 0.72);
      ctx.lineTo(x + bw / 2, y - ph);
      ctx.lineTo(x + bw * 0.56, y - ph * 0.72);
      ctx.lineTo(x + bw, y);
      ctx.fill();
    }

    function tower(x, bw, bh, style) {
      var top = h - bh;
      var body = Math.min(bh, h * 0.5);
      var paint = ctx.createLinearGradient(0, top - body * 0.4, 0, h);
      paint.addColorStop(0, options.color[0]);
      paint.addColorStop(1, options.color[1]);
      ctx.fillStyle = paint;
      box(x, top, bw, bh + 2);
      box(x - bw * 0.03, top, bw * 1.06, Math.max(2, unit * 0.22)); // cornice

      var tx = x, ty = top, tw = bw;
      var edges = [[x, top, bh]];
      var tiers = style === 'flat' ? 0 : style === 'spire' ? 3 : 1 + Math.floor(rnd() * 2);
      for (var t = 0; t < tiers; t += 1) {
        var th = body * (0.09 + rnd() * 0.09);
        spike(tx, ty + 1, tw * 0.1, th * 0.9);
        spike(tx + tw * 0.9, ty + 1, tw * 0.1, th * 0.9);
        tx += tw * 0.14;
        tw *= 0.72;
        ty -= th;
        box(tx, ty, tw, th + 1);
        edges.push([tx, ty, th]);
      }
      if (style === 'spire') {
        spike(tx, ty + 1, tw * 0.14, body * 0.09);
        spike(tx + tw * 0.86, ty + 1, tw * 0.14, body * 0.09);
        spike(tx + tw * 0.14, ty + 1, tw * 0.72, Math.max(tw * 2.6, body * 0.3));
      } else if (style === 'crown') {
        for (var c = 0; c < 4; c += 1) spike(tx + tw * 0.267 * c, ty + 1, tw * 0.2, body * 0.07);
        spike(tx + tw * 0.44, ty + 1, tw * 0.12, body * 0.26);
      } else {
        for (var m = 0; m < 6; m += 1) box(x + bw * (0.02 + m * 0.172), top - unit * 0.5, bw * 0.1, unit * 0.5 + 1); // parapet
        spike(x + bw * 0.72, top + 1, unit * 0.4, body * 0.2);
      }

      // Light from the open sky catches the left edges
      ctx.fillStyle = options.rim;
      edges.forEach(function (edge) { box(edge[0], edge[1], 1, edge[2]); });

      // Narrow windows in vertical bays, lit in short runs
      var step = unit * options.window;
      for (var wx = x + step; wx < x + bw - step; wx += step * 1.5) {
        for (var wy = top + step * 2; wy < h; wy += step * 2.1) {
          var lit = rnd();
          if (lit > options.lights) continue;
          ctx.fillStyle = lit < options.lights * 0.45 ? 'rgba(245,197,24,' + options.glow + ')' : 'rgba(200,205,213,' + options.glow * 0.45 + ')';
          box(wx, wy, step * 0.34, step * 1.05);
        }
      }
    }

    var lamp = options.lamp ? w * options.lamp : -1;
    for (var x = -unit * 4; x < w; ) {
      var bw = unit * (options.width[0] + rnd() * options.width[1]);
      var bh = h * (options.height[0] + Math.pow(rnd(), 1.7) * options.height[1]);
      var kind = rnd();
      // Leave room for the rooftop that carries the lamp
      if (!(lamp > 0 && x + bw > lamp - unit * 6 && x < lamp + unit * 6)) {
        tower(x, bw, bh, kind > 0.62 ? 'spire' : kind > 0.28 ? 'crown' : 'flat');
      }
      x += bw * (0.82 + rnd() * options.gap);
    }
    if (lamp > 0) tower(lamp - unit * 5, unit * 10, h * 0.265, 'flat');
    return canvas;
  }

  function rainTile() {
    var size = 300;
    var canvas = makeCanvas(size, size);
    var ctx = canvas.getContext('2d');
    var rnd = random(77);
    for (var i = 0; i < 46; i += 1) {
      var x = rnd() * size, y = rnd() * size, length = 16 + rnd() * 34;
      ctx.strokeStyle = 'rgba(200,205,213,' + (0.12 + rnd() * 0.4) + ')';
      ctx.lineWidth = 0.6 + rnd() * 0.6;
      // Drawn on both sides of the seam so the tile repeats cleanly
      [0, -size].forEach(function (offset) {
        ctx.beginPath();
        ctx.moveTo(x, y + offset);
        ctx.lineTo(x - length * 0.12, y + offset + length);
        ctx.stroke();
      });
    }
    return canvas.toDataURL();
  }

  /** Draws the city one layer at a time, leaving the browser free in between. */
  function drawCity() {
    var city = $('.intro-city');
    var lamp = $('.intro-lamp');
    var rain = $('.intro-rain');
    function before(next, make) {
      return function () { city.insertBefore(make(), next()); };
    }
    var atLamp = function () { return lamp; };
    var layers = [
      before(function () { return city.firstChild; }, function () { return smoke('intro-clouds', 1301, [96, 104, 122], 0.7, true); }),
      before(atLamp, function () { return skyline({ className: 'intro-far', seed: 4211, width: [2.4, 3.2], height: [0.26, 0.3], color: ['#262b35', '#454d5c'], rim: 'rgba(200,205,213,0.1)', window: 0.42, lights: 0.05, glow: 0.35, gap: 0.35 }); }),
      before(atLamp, function () { return skyline({ className: 'intro-mid', seed: 90817, width: [4, 4.5], height: [0.18, 0.32], color: ['#101217', '#1c2028'], rim: 'rgba(200,205,213,0.22)', window: 0.5, lights: 0.17, glow: 0.75, gap: 0.6 }); }),
      before(atLamp, function () { return smoke('intro-fog', 8123, [120, 128, 146], 0.42, false); }),
      before(function () { return rain; }, function () { return skyline({ className: 'intro-near', seed: 5519, width: [7, 7], height: [0.07, 0.17], color: ['#08090d', '#050609'], rim: 'rgba(200,205,213,0.26)', window: 0.7, lights: 0.09, glow: 0.8, gap: 0.5, lamp: 0.72 }); }),
      function () { rain.style.backgroundImage = 'url(' + rainTile() + ')'; }
    ];
    return layers.reduce(function (previous, layer) {
      return previous.then(function () {
        return new Promise(function (resolve, reject) {
          setTimeout(function () {
            if (done) return;
            try { layer(); resolve(); } catch (error) { reject(error); }
          }, 0);
        });
      });
    }, Promise.resolve());
  }

  /* --- Words ----------------------------------------------------------------- */
  function letters(host, text) {
    host.innerHTML = '';
    String(text).trim().split(/\s+/).forEach(function (word) {
      var box = document.createElement('span');
      box.className = 'word';
      Array.from(word).forEach(function (letter) {
        var char = document.createElement('span');
        char.className = 'char';
        char.textContent = letter;
        box.appendChild(char);
      });
      host.appendChild(box);
    });
  }

  function prepare() {
    // Name and initials come from the header, so the admin stays in charge of them
    var wordmark = document.querySelector('.site-header .wordmark');
    var name = (wordmark && wordmark.querySelector('b') || {}).textContent || 'Shirish Adhikari';
    var initials = wordmark && wordmark.querySelector('.monogram text');
    if (initials) $$('.intro-logo text').forEach(function (el) { el.textContent = initials.textContent; });
    $('.intro-signature').textContent = name;
    letters($('.intro-name'), name);
    // Without WebGL the drawn silver plate underneath simply stays
    if (metal && !(metal.ready() && metal.start())) {
      metal.destroy();
      metal = null;
    }
    if (!metal) $('.intro-metal').remove();
  }

  /* --- The film ---------------------------------------------------------------- */
  function build() {
    var CREATORS = $$('.intro-creators .char');
    var rise = 'expo.out';
    var tl = gsap.timeline({ id: 'intro', paused: true, defaults: { ease: 'power3.out' }, onComplete: finish });

    gsap.set($$('.intro-scene, .intro-flash, .intro-streak, .intro-shade'), { autoAlpha: 0 });

    // All but invisible rather than hidden: the big layers reach the GPU before their cue
    gsap.set($('.intro-city'), { opacity: 0.001 });

    // The beam ends on the signal, whatever the shape of the window
    var beamAngle = (function () {
      var w = window.innerWidth, h = window.innerHeight;
      var signal = $('.intro-signal');
      var lampX = w * (1.2 * (0.72 - 0.036) - 0.1); // where the front row comes to rest
      return Math.atan2(w * 0.34 - lampX, h * 0.74 - signal.offsetTop - signal.offsetHeight / 2) * 180 / Math.PI;
    })();

    /* 0.0 – 1.0  SA logo */
    tl.set('.intro-scene--logo', { autoAlpha: 1 }, 0)
      .fromTo('.intro-ray', { xPercent: -100 }, { x: '100vw', xPercent: 0, duration: 0.75, ease: 'power2.inOut' }, 0)
      .fromTo('.intro-mark', { clipPath: 'inset(-10% 110% -10% -10%)' }, { clipPath: 'inset(-10% -10% -10% -10%)', duration: 0.42, ease: 'power2.out' }, 0.28)
      .fromTo('.intro-logo', { opacity: 0, scale: 1.12 }, { scale: 1, duration: 0.75 }, 0.25)
      .to('.intro-logo', { opacity: 1, duration: 0.2, ease: 'none' }, 0.25)
      .fromTo('.intro-mirror', { opacity: 0 }, { opacity: 0.3, duration: 0.3 }, 0.48)
      .fromTo('.intro-signature', { opacity: 0, letterSpacing: '0.5em' }, { opacity: 1, letterSpacing: '0.3em', duration: 0.42 }, 0.42)
      .fromTo('.intro-gloss', { x: -34 }, { x: 62, duration: 0.45, ease: 'power1.inOut' }, 0.5)
      .to('.intro-scene--logo', { scale: 1.35, autoAlpha: 0, duration: 0.22, ease: 'power2.in' }, 0.95);

    if (metal) {
      var flow = { time: 0, ring: 0 };
      tl.to(flow, { time: 5.5, duration: 0.95, ease: 'power1.out', onUpdate: function () { metal.draw(flow.time, flow.ring); } }, 0.25)
        .to(flow, { ring: 1.6, duration: 0.6, ease: 'power1.out' }, 0.55);
    }

    /* 1.0 – 2.2  Name */
    tl.set('.intro-scene--name', { autoAlpha: 1 }, 1.02)
      .fromTo('.intro-name .char', { yPercent: 115, filter: 'blur(14px)' },
        { yPercent: 0, filter: 'blur(0px)', duration: 0.55, ease: rise, stagger: { amount: 0.36 } }, 1.02)
      .fromTo('.intro-name', { scale: 1.07 }, { scale: 1, duration: 0.8, ease: 'power2.in' }, 1.02)
      .fromTo('.intro-label', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.2 }, 1.8)
      .fromTo('.intro-flash', { autoAlpha: 0.75, scale: 0.7 }, { autoAlpha: 0, scale: 1.3, duration: 0.4, immediateRender: false }, 1.82)
      .fromTo('.intro-scene--name', { y: 7 }, { y: 0, duration: 0.3, ease: 'elastic.out(1, 0.35)', immediateRender: false }, 1.82)
      .to('.intro-scene--name', { autoAlpha: 0, scale: 1.12, duration: 0.24, ease: 'power2.in' }, 2.16);

    /* 2.2 – 3.6  Gotham awakening. The drift runs on to the end so nothing freezes. */
    tl.to('.intro-city', { opacity: 1, duration: 0.4, ease: 'power1.out' }, 2.2)
      .fromTo('.intro-city', { scale: 1.16 }, { scale: 1, duration: 2.7, ease: 'power2.out' }, 2.2)
      .fromTo('.intro-clouds', { xPercent: 3 }, { xPercent: -3, duration: 2.8, ease: 'none' }, 2.2)
      .fromTo('.intro-far', { yPercent: 5 }, { yPercent: 0, xPercent: -0.8, duration: 2.7, ease: 'power2.out' }, 2.2)
      .fromTo('.intro-mid', { yPercent: 11 }, { yPercent: 0, xPercent: -1.8, duration: 2.7, ease: 'power2.out' }, 2.2)
      .fromTo('.intro-near, .intro-lamp', { yPercent: 20 }, { yPercent: 0, xPercent: -3.6, duration: 2.7, ease: 'power2.out' }, 2.2)
      .fromTo('.intro-fog', { xPercent: -5 }, { xPercent: 5, duration: 2.8, ease: 'none' }, 2.2)
      .fromTo('.intro-rain', { y: 0 }, { y: 300, duration: 0.28, repeat: 9, ease: 'none' }, 2.2)
      .fromTo('.intro-beam', { rotation: 52, opacity: 0 }, { opacity: 1, duration: 0.22 }, 2.36)
      .to('.intro-beam', { rotation: beamAngle, duration: 0.82, ease: 'power2.inOut' }, 2.38)
      .fromTo('.intro-signal', { opacity: 0, scale: 0.82 }, { opacity: 0.92, scale: 1, duration: 0.34 }, 3.02)
      .to('.intro-signal, .intro-beam', { opacity: 0.45, duration: 0.3 }, 3.56);

    /* 3.6 – 4.5  The city needs creators */
    tl.to('.intro-shade', { autoAlpha: 1, duration: 0.26, ease: 'power1.inOut' }, 3.5)
      .set('.intro-scene--signature', { autoAlpha: 1 }, 3.6)
      .fromTo('.intro-line .char', { yPercent: 115 }, { yPercent: 0, duration: 0.34, ease: rise, stagger: { amount: 0.14 } }, 3.6)
      .fromTo(CREATORS, { opacity: 0, scale: 1.9, yPercent: 14, filter: 'blur(16px)' },
        { opacity: 1, scale: 1, yPercent: 0, filter: 'blur(0px)', duration: 0.3, ease: 'power4.in', stagger: { amount: 0.13 } }, 3.68)
      .fromTo('.intro-flash', { autoAlpha: 1, scale: 0.8 }, { autoAlpha: 0, scale: 1.5, duration: 0.4, immediateRender: false }, 4.09)
      .fromTo('.intro-headline', { scale: 1.035 }, { scale: 1, duration: 0.3, ease: 'expo.out', immediateRender: false }, 4.09)
      .set('.intro-streak', { autoAlpha: 1 }, 4.1)
      .fromTo('.intro-streak', { xPercent: -100 }, { x: '100vw', xPercent: 0, duration: 0.36, ease: 'power1.inOut' }, 4.1)
      .fromTo('.intro-shine', { backgroundPosition: '130% 0' }, { backgroundPosition: '-30% 0', duration: 0.36, ease: 'power1.inOut' }, 4.1);

    /* 4.5 – 5.0  The headline travels to the real one while the page comes up */
    function toHero(prop) {
      return function () {
        var from = $('.intro-headline').getBoundingClientRect();
        var to = document.getElementById('hero-headline').getBoundingClientRect();
        var scale = Math.min(to.width / from.width, to.height / from.height);
        return prop === 'scale' ? scale : prop === 'x' ? to.left - from.left : to.top - from.top;
      };
    }
    tl.to('.intro-headline', { x: toHero('x'), y: toHero('y'), scale: toHero('scale'), duration: 0.4, ease: 'power3.inOut' }, 4.5)
      .to('.intro-headline', { opacity: 0, duration: 0.12, ease: 'none' }, 4.7)
      .to('.intro-black, .intro-city, .intro-shade', { opacity: 0, duration: 0.4, ease: 'power2.inOut' }, 4.5)
      .to(skipButton, { autoAlpha: 0, duration: 0.2 }, 4.5)
      .fromTo('.site-header', { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.36, immediateRender: false }, 4.58)
      .fromTo('.hero-work', { opacity: 0, x: 48, clipPath: 'inset(0% 0% 0% 26%)' },
        { opacity: 1, x: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.44, immediateRender: false }, 4.54)
      .fromTo('.hero-role', { opacity: 0 }, { opacity: 1, duration: 0.24, immediateRender: false }, 4.7)
      .fromTo('#hero-headline', { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'none', immediateRender: false }, 4.8)
      .fromTo('#hero-description, .hero-actions', { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.24, stagger: 0.04, immediateRender: false }, 4.7)
      // The page is out of sight until now, then each part waits for its cue
      .set('.site-header, .hero-work, .hero-role, #hero-headline, #hero-description, .hero-actions', { opacity: 0 }, 4.49)
      .set({}, {}, DURATION);

    return tl;
  }

  /** Slow frames during the logo mean the city would stutter: drop its costliest layers. */
  function watchFrames() {
    var last = 0, total = 0, count = 0;
    requestAnimationFrame(function sample(now) {
      if (done || !timeline || timeline.time() > 1) {
        if (count && total / count > 26) intro.classList.add('is-light');
        return;
      }
      if (last && now - last < 250) { total += now - last; count += 1; }
      last = now;
      requestAnimationFrame(sample);
    });
  }

  function scrollbarWidth() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;top:-99px;width:50px;height:50px;overflow:scroll';
    document.body.appendChild(probe);
    var width = probe.offsetWidth - probe.clientWidth;
    probe.remove();
    return width;
  }

  /* --- Start --------------------------------------------------------------------- */
  clearTimeout(window.introFailsafe);
  root.style.setProperty('--scrollbar', scrollbarWidth() + 'px');
  page.forEach(function (el) { el.inert = true; });
  document.addEventListener('keydown', onKey);
  skipButton.addEventListener('click', skip);

  var slow = setTimeout(skip, Math.max(500, MAX_WAIT - (performance.now() - window.introStart)));
  metal = window.IntroMetal ? window.IntroMetal($('.intro-metal')) : null;
  pageReady().then(function () {
    clearTimeout(slow);
    if (done || intro.classList.contains('is-leaving')) return;
    try {
      prepare();
      timeline = build();
    } catch (error) {
      finish(); // never let the film stand between a visitor and the page
      throw error;
    }
    intro.classList.add('is-playing');
    // A few frames so the drawn layers are painted before the clock starts
    var warmup = 6;
    requestAnimationFrame(function warm() {
      if (done || intro.classList.contains('is-leaving')) return;
      if (warmup > 0) {
        warmup -= 1;
        requestAnimationFrame(warm);
      } else {
        timeline.play(0);
        watchFrames();
      }
    });
  }).catch(function (error) {
    finish();
    throw error;
  });
})();
