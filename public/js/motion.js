/* Homepage motion: Lenis smooth scrolling and one-time GSAP entrances.
   Everything is added on top of a finished page, so nothing is hidden if a
   library fails to load or the visitor prefers reduced motion. Nothing here
   asks for frames while the page is still. */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (window.Lenis && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var lenis = new Lenis({
      anchors: true, // honours the scroll-padding set for the sticky header
      // While a dialog is open the page behind it must not move
      prevent: function () {
        return document.body.style.overflow === 'hidden';
      }
    });

    var running = false;
    var awakeUntil = 0;
    var frame = function (now) {
      lenis.raf(now);
      if (lenis.isScrolling || now < awakeUntil) requestAnimationFrame(frame);
      else running = false;
    };
    var wake = function () {
      awakeUntil = performance.now() + 200;
      if (running) return;
      running = true;
      lenis.time = 0; // the pause does not count as elapsed time
      requestAnimationFrame(frame);
    };
    window.addEventListener('wheel', wake, { passive: true, capture: true });
    window.addEventListener('click', wake, true); // links to a section
  }

  if (!window.gsap || !window.IntersectionObserver) return;

  // The opening film brings the hero in itself
  if (!document.documentElement.classList.contains('intro-on')) {
    gsap.from('.hero-role', { opacity: 0, y: 12, duration: 0.6, ease: 'power3.out' });
    gsap.from('.hero-work', { opacity: 0, y: 24, duration: 0.9, delay: 0.15, ease: 'power3.out' });
  }

  var panels = gsap.utils.toArray('.panel');
  gsap.set(panels, { opacity: 0, y: 28 });
  var entrances = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entrances.unobserve(entry.target);
      gsap.to(entry.target, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        delay: (panels.indexOf(entry.target) % 3) * 0.08,
        ease: 'power3.out',
        clearProps: 'opacity,transform'
      });
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  panels.forEach(function (panel) { entrances.observe(panel); });
})();
