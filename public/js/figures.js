/*
 * Hairline figures (github.com/lucasmarkes/hairline, MIT).
 * <div data-figure="terrain"></div> mounts a line illustration that answers the
 * cursor. Figures mount only when they come near the viewport.
 */
const loaded = import('/vendor/hairline-0.5.1.js');
const els = document.querySelectorAll('[data-figure]');

function mount(el) {
  loaded.then((lib) => {
    const make = lib[el.dataset.figure];
    if (make && el.isConnected) make(el, { intensity: 0.7, theme: 'auto', label: el.dataset.label });
  }).catch(() => { el.hidden = true; });
}

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      mount(entry.target);
    });
  }, { rootMargin: '300px' });
  els.forEach((el) => io.observe(el));
} else {
  els.forEach(mount);
}
