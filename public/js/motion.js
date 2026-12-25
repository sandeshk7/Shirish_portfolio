/* Homepage motion: Lenis smooth scrolling, GSAP entrances only.
   Everything is added on top of a finished page, so nothing is hidden if a
   library fails to load or the visitor prefers reduced motion. */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  if (window.Lenis && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var lenis = new Lenis({
      autoRaf: true,
      anchors: true, // honours the scroll-padding set for the sticky header
      // While a dialog is open the page behind it must not move
      prevent: function () {
        return document.body.style.overflow === 'hidden';
      }
    });
    lenis.on('scroll', ScrollTrigger.update);
  }

  // The opening film brings the hero in itself
  if (!document.documentElement.classList.contains('intro-on')) {
    gsap.from('.hero-role', { opacity: 0, y: 12, duration: 0.6, ease: 'power3.out' });
    gsap.from('.hero-work', { opacity: 0, y: 24, duration: 0.9, delay: 0.15, ease: 'power3.out' });
  }

  gsap.utils.toArray('.panel').forEach(function (panel, i) {
    gsap.from(panel, {
      opacity: 0,
      y: 28,
      duration: 0.8,
      delay: (i % 3) * 0.08,
      ease: 'power3.out',
      scrollTrigger: { trigger: panel, start: 'top 92%', once: true }
    });
  });

  // Sections grow once the admin content arrives
  if (window.ResizeObserver) {
    var timer;
    new ResizeObserver(function () {
      clearTimeout(timer);
      timer = setTimeout(function () { ScrollTrigger.refresh(); }, 200);
    }).observe(document.getElementById('main-content'));
  }
})();
