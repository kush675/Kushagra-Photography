(() => {
  'use strict';
  const origin = 'https://kushagra-photographic-studies.gangwarkushagra2007.chatgpt.site';
  const snapshotUrl = new URL('gallery-snapshot.json?v=20261205-2', document.baseURI).href;
  const sourcePhotoId = /^(?:portrait|train|wildlife|study|architecture|studio)-[a-z0-9-]+$/;

  function absolute(value, base) {
    return typeof value === 'string' && value ? new URL(value, base).href : value;
  }

  function normalizePhoto(source, previewBase, originalBase) {
    const hosted = {...source, src: absolute(source.src, previewBase)};
    if (source.srcset) {
      hosted.srcset = source.srcset.split(',').map(candidate => {
        const [url, ...descriptor] = candidate.trim().split(/\s+/);
        return [absolute(url, previewBase), ...descriptor].join(' ');
      }).join(', ');
    }
    if (typeof source.full === 'string') hosted.full = absolute(source.full, originalBase);
    else if (source.full?.parts) {
      hosted.full = {...source.full, parts: source.full.parts.map(part => absolute(part, originalBase))};
    }
    if (source.quality) {
      hosted.quality = {
        ...source.quality,
        base: absolute(source.quality.base, originalBase),
        levels: source.quality.levels.map(level => ({...level, overview: absolute(level.overview, originalBase)}))
      };
    }
    return hosted;
  }

  function photo(source) {
    return normalizePhoto(source, origin + '/', origin + '/');
  }

  async function readCatalog(url, timeout) {
    const response = await fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeout)
    });
    if (!response.ok) throw new Error('The photo catalog is unavailable.');
    const data = await response.json();
    if (!Array.isArray(data.photos)) throw new Error('The photo catalog is invalid.');
    return {data, base: new URL(response.url || url).origin + '/'};
  }

  async function loadPhotos() {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const {data, base} = await readCatalog(origin + '/api/photos', 4000);
        return data.photos.map(source => normalizePhoto(source, base, base));
      } catch {
        // A second request can recover a transient network or photo-service failure.
      }
    }
    const {data} = await readCatalog(snapshotUrl, 4000);
    if (data.version !== 1 || data.photos.some(source => !sourcePhotoId.test(source.id))) {
      throw new Error('The saved gallery is invalid.');
    }
    return data.photos.map(source => normalizePhoto(source, document.baseURI, origin + '/'));
  }

  window.PortfolioHosting = Object.freeze({origin, photo, loadPhotos});
})();
