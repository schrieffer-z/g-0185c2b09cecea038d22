(() => {
  const additions = [{"name":"T2 · 牛科 · 063","variant":"待人工审核 · 完整原动作 · 制作结构验证通过","sources":[{"path":"/mnt/nas_beijing/users/zhangshuyi/ultra_3d_bench/assest/to_be_reviewed/fur-t2-five-families-20261209/bovidae/zsy-fur-t2-five-20261209-bovidae-063/result.blend","origin":"五科 T2 · 待审核","note":"zsy-fur-t2-five-20261209-bovidae-063 · beceite_ibex_low_pose_to_idle · 17 帧 · 30 fps。Harbor Docker 51，Blender Cycles CUDA。","video":"assets/fur-t2-five-20261209/41cedf727187c43e96eb3f3f6e8e44c6bfff99c74e76a28d5a6dcd75b2aa0ad9.mp4","image":"assets/fur-t2-five-20261209/8b63648b03274305f78443c95602a4bbd1d7ba227fb000c7485101acc706ad70.jpg","renderInfo":{"renderer":"Blender Cycles CUDA · 逐帧核验","mode":"motion","action":"beceite_ibex_low_pose_to_idle","frames":17}}]}];
  const paths = new Set(additions.map(a => a.sources[0].path));
  const previous = window.ULTRA_ASSETS.to_be_reviewed || [];
  window.ULTRA_ASSETS.to_be_reviewed = [...additions, ...previous.filter(a => !a.sources.some(s => paths.has(s.path)))];
})();
