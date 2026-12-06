(() => {
  const link = document.querySelector('a[href^="gear.html"]');
  if (!link) return;
  let started = false;
  function warmCamera() {
    if (started) return;
    started = true;
    for (const [rel, href, as] of [
      ['modulepreload', 'gear-render.bundle.js?v=8', 'script'],
      ['prefetch', 'gear.html?v=8', 'document'],
      ['prefetch', 'gear-sensor-film.png', 'image']
    ]) {
      const hint = document.createElement('link');
      hint.rel = rel;
      hint.href = new URL(href, document.baseURI).href;
      hint.as = as;
      hint.fetchPriority = 'low';
      document.head.append(hint);
    }
    for (const name of ['sony-a7v-startup.glb?v=8','gear-measurements.json?v=8','gear-underside-surface.json?v=8','sony-a7v-tripo.glb?v=8']) {
      fetch(new URL(name,document.baseURI),{cache:'force-cache',priority:'low'})
        .then(response=>response.ok?response.arrayBuffer():undefined).catch(()=>{});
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
