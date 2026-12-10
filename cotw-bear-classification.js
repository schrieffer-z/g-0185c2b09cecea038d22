/* Internally produced bear-groom projects are not Unclean or VFX source assets. */
(() => {
  const isBearProject = path => (path || '').split('/').includes('cotw-bear-groom-40');
  const excludeBearProjects = assets => assets.flatMap(asset => {
    const sources = asset.sources.filter(source => !isBearProject(source.path));
    if (sources.length === asset.sources.length) return [asset];
    return sources.length ? [{...asset, sources}] : [];
  });
  const catalog = window.ULTRA_ASSETS;
  if (Array.isArray(catalog?.unclean)) catalog.unclean = excludeBearProjects(catalog.unclean);
  if (Array.isArray(window.VFX_GRACE_ASSETS)) {
    window.VFX_GRACE_ASSETS = excludeBearProjects(window.VFX_GRACE_ASSETS);
  }
})();
