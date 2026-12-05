(() => {
  const link = document.querySelector('a[href="gear.html"]');
  if (!link) return;
  let started = false;
  function warmCamera() {
    if (started) return;
    started = true;
    for (const [rel, href, as] of [
      ['modulepreload', 'gear-render.bundle.js?v=3', 'script'],
      ['prefetch', 'gear.html', 'document'],
      ['prefetch', 'gear-leather-relief.png', 'image'],
      ['prefetch', 'gear-leather-roughness.png', 'image'],
      ['prefetch', 'gear-leather-albedo.png', 'image'],
      ['prefetch', 'gear-sensor-film.png', 'image'],
      ['prefetch', 'gear-sony-wordmark.png', 'image'],
      ['prefetch', 'gear-alpha-mark.png', 'image'],
      ['prefetch', 'gear-seven-mark.png', 'image']
    ]) {
      const hint = document.createElement('link');
      hint.rel = rel;
      hint.href = new URL(href, document.baseURI).href;
      hint.as = as;
      hint.fetchPriority = 'low';
      document.head.append(hint);
    }
  }
  link.addEventListener('pointerenter', warmCamera, { once: true });
  link.addEventListener('focus', warmCamera, { once: true });
  link.addEventListener('pointerdown', warmCamera, { once: true, passive: true });
  const connection = navigator.connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
  const idle = () => 'requestIdleCallback' in window
    ? requestIdleCallback(warmCamera, { timeout: 2500 })
    : setTimeout(warmCamera, 700);
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
})();
