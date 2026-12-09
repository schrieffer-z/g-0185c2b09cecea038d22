/* COTW bear deliveries belong to Unclean, not the VFX Grace collection. */
(() => {
  const catalog = window.ULTRA_ASSETS;
  const assets = window.VFX_GRACE_ASSETS;
  if (!catalog || !Array.isArray(catalog.unclean) || !Array.isArray(assets)) return;
  const prefix = '/cotw-bear-groom-40/production/delivery/blends/';
  const isBear = asset => asset.post && /^cotw-bear-groom-\d{2}$/.test(asset.name || '') &&
    Array.isArray(asset.sources) && asset.sources.length &&
    asset.sources.every(source => (source.path || '').includes(prefix));
  const existing = new Set(catalog.unclean.flatMap(asset => (asset.sources || []).map(source => source.path)));
  for (const asset of assets.filter(isBear)) {
    for (const source of asset.sources) {
      if (!existing.has(source.path)) {
        catalog.unclean.push({name: asset.name, variant: 'COTW 熊毛发交付',
          sources: [{...source, origin: '2:cotw'}]});
        existing.add(source.path);
      }
    }
  }
  window.VFX_GRACE_ASSETS = assets.filter(asset => !isBear(asset));
})();
