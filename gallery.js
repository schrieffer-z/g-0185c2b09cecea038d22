"use strict";

const byId = id => document.getElementById(id);
const { clean, unclean: registeredUnclean, to_be_reviewed: pending = [], cotw: cotwCatalog } = window.ULTRA_ASSETS;
const sourceLabels = new Map([
  ["cotw", "minghao-cotw"], ["2:cotw", "minghao-cotw"],
  ["1:hejia", "hejia"], ["2:minghao", "minghao"], ["3:minglan", "minglan"]
]);
for (const asset of [...clean, ...registeredUnclean, ...pending, ...(window.VFX_GRACE_ASSETS || [])]) {
  for (const source of asset.sources) {
    if (sourceLabels.has(source.origin)) source.origin = sourceLabels.get(source.origin);
  }
}
const sourceKey = source => JSON.stringify([source.path, source.member || "", source.number || null]);
const labels = new Map((window.UNCLEAN_TAGS || []).map(row => [JSON.stringify(row.slice(0, 3)), row[3]]));
const numberedLabels = new Map((window.UNCLEAN_TAGS || []).filter(row => row[2]).map(row => [row[2], row[3]]));
for (const asset of registeredUnclean) {
  for (const source of asset.sources) {
    const linked = numberedLabels.get(source.sameProjectAs);
    source.tags = labels.get(sourceKey(source)) || (linked?.sha256 && linked.sha256 === source.sourceSha256 ? linked : undefined);
  }
}
const cotwRoot = "/mnt/nas_beijing/users/zhangshuyi/ultra_3d_bench/assest/unclean/cotw/";
function cotwLocation(path) {
  return path.replace(/^\/(?:nas|mnt\/nas_beijing\/users)\/minghao\/cotw\/animals\//, cotwRoot);
}
const registeredCoats = new Map();
for (const asset of registeredUnclean) {
  for (const source of asset.sources) {
    const coat = source.renderInfo?.coatVariant;
    if (coat) registeredCoats.set(JSON.stringify([coat, cotwLocation(source.path)]), asset);
  }
}
const cotw = cotwCatalog.map(asset => {
  const sources = asset.sources.map(source => ({...source, path:cotwLocation(source.path), origin:"minghao-cotw"}));
  const existing = sources.map(source => registeredCoats.get(JSON.stringify([asset.variant, source.path]))).find(Boolean);
  if (!existing) return {...asset, sources};
  existing.variant ||= asset.variant;
  const paths = new Set(existing.sources.map(source => cotwLocation(source.path)));
  existing.sources.push(...sources.filter(source => !paths.has(source.path)));
  return existing;
});
const unclean = [...new Set([...registeredUnclean, ...cotw])];
function hairName(count) {
  return count >= 10 ? "高质量毛发" : count > 0 ? "有毛发" : "无毛发系统";
}
function tagText(source) {
  const t = source.tags;
  return t ? t.category + " · " + (Number.isInteger(t.count) ? hairName(t.count) + "（" + t.count + " 套）" : "毛发统计中") : "";
}
const categoryFilter = byId("animal-category");
const hairFilter = byId("hair-level");
for (const category of [...new Set([...labels.values()].map(t => t.category))].sort((a,b) => a.localeCompare(b, "zh-CN"))) {
  categoryFilter.add(new Option(category, category));
}
function matchesUncleanFilter(source) {
  const t = source.tags;
  if (!t) return !categoryFilter.value && !hairFilter.value;
  return (!categoryFilter.value || categoryFilter.value === t.category) &&
    (!hairFilter.value || Number.isInteger(t.count) && (hairFilter.value === "any" ? t.count > 0 : hairFilter.value === "high" ? t.count >= 10 : t.count === 0));
}
const benchmark = [...clean, ...unclean, ...pending];
const byPath = new Map(benchmark.flatMap(asset => asset.sources.map(source => [source.path, {asset, source}])));
const vfxGrace = window.VFX_GRACE_ASSETS || [];
const vfxFiles = window.VFX_BLEND_FILES || [];
const archiveProducts = window.ARCHIVE_PRODUCTS || [];
const catalogAliases = new Map();
const additions = [];
for (const asset of vfxGrace) {
  const existing = asset.post && byPath.get(asset.sources[0].path);
  if (existing) {
    asset.sources = [{...existing.source, ...asset.sources[0]}];
    catalogAliases.set(existing.asset, [asset.name, asset.variant].join(" "));
  } else {
    additions.push(asset);
  }
}
const groups = {
  "vfx-grace": vfxGrace,
  "archive-products": archiveProducts,
  benchmark: [...benchmark, ...additions],
  clean, unclean, to_be_reviewed: pending.filter(asset => !window.FUR_T2_SECTIONS?.has(asset))
};
const pageSize = 32;
const number = new Intl.NumberFormat("zh-CN");
const normalize = text => text.normalize("NFKC").toLowerCase().replace(/[_-]/g, " ");
const searchText = new Map([...groups.benchmark, ...vfxGrace, ...vfxFiles, ...archiveProducts].map(asset => [
  asset,
  normalize([asset.name, asset.variant, ...(asset.names || []), asset.digest, catalogAliases.get(asset), ...(asset.offers || []).flat(), ...asset.sources.flatMap(source => [source.name, source.path, source.member, source.origin, source.number, source.projectSubject, tagText(source), source.tags?.latin, source.tags?.count > 0 ? "有毛发" : ""])].join(" ")),
]));

const search = byId("search");
const grid = byId("grid");
const cardTemplate = byId("asset-card");
const filters = document.querySelectorAll("[data-group]");
const previous = byId("previous");
const next = byId("next");
const targetPage = byId("target-page");
const vfxView = byId("vfx-view");
const vfxKind = byId("vfx-kind");
const preview = byId("preview");
const previewSelector = byId("preview-source");
const previewImage = byId("preview-image");
const previewPath = byId("preview-path");
const copyStatus = byId("copy-status");
const copyTimers = new WeakMap();
const previewVideo = byId("preview-video");
const visibleCards = new Set();
const loadingCards = new Set();

function playVisibleCards() {
  if (preview.open) return;
  for (const video of visibleCards) {
    if (video.error || loadingCards.has(video)) continue;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      if (loadingCards.size >= 4) continue;
      loadingCards.add(video);
      if (!video.hasAttribute("src")) video.src = video.dataset.src;
    }
    if (video.paused) video.play().catch(() => {});
  }
}

function pauseCard(video) {
  if (loadingCards.delete(video) && video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    release(video);
  } else {
    video.pause();
  }
}

const autoplay = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (isIntersecting && target.isConnected) visibleCards.add(target);
    else {
      visibleCards.delete(target);
      pauseCard(target);
    }
  }
  playVisibleCards();
});
function release(video) {
  video.pause();
  video.removeAttribute("src");
  video.load();
}
preview.addEventListener("close", () => {
  if (!preview.open) {
    release(previewVideo);
    requestAnimationFrame(playVisibleCards);
  }
});

let group = "benchmark";
let page = 0;
let previewAsset;

async function copyPath(path, button) {
  let copied = false;
  try {
    await navigator.clipboard.writeText(path);
    copied = true;
  } catch {
    const field = document.createElement("textarea");
    field.value = path;
    field.className = "sr-only";
    field.readOnly = true;
    (preview.open ? preview : document.body).append(field);
    field.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    } finally {
      field.remove();
      button.focus();
    }
  }
  const feedback = copied ? "已复制" : "请选中路径复制";
  button.textContent = feedback;
  button.dataset.copied = String(copied);
  copyStatus.textContent = feedback;
  clearTimeout(copyTimers.get(button));
  copyTimers.set(button, setTimeout(() => {
    button.textContent = "复制 NAS";
    delete button.dataset.copied;
    if (copyStatus.textContent === feedback) copyStatus.textContent = "";
  }, 1500));
}

function collectionLabel(name) {
  return ({"Golden Retriever":"金毛（Golden Retriever）", "Great Dane":"大丹（Great Dane）"})[name] || name;
}

function showPreviewSource() {
  const source = previewAsset.sources[Number(previewSelector.value)];
  const name = source.name || previewAsset.name;
  byId("preview-title").textContent = name;
  const image = source.image || previewAsset.reference;
  previewImage.alt = previewAsset.referenceLabel || `${name}渲染图`;
  release(previewVideo);
  previewVideo.hidden = !source.video;
  previewImage.hidden = Boolean(source.video) || !image;
  byId("preview-pending").hidden = Boolean(image || source.video);
  if (image) previewImage.src = image;
  else previewImage.removeAttribute("src");
  if (source.video) {
    previewVideo.poster = source.image || "";
    previewVideo.src = source.video;
    previewVideo.play().catch(() => {});
  }
  const previewTags = byId("preview-tags");
  previewTags.textContent = tagText(source);
  if (Number.isInteger(source.tags?.count)) previewTags.textContent += " · 粒子毛发系统 " + source.tags.particle + " 套，原生毛发曲线 " + source.tags.curves + " 组";
  previewTags.hidden = !source.tags;
  previewPath.textContent = source.path;
  byId("copy-preview").hidden = !source.path;
  document.querySelector(".preview-location span").textContent = source.path ? "NAS 位置" : "NAS 待定位";
  const member = byId("preview-member");
  member.textContent = source.member || "";
  member.hidden = !source.member;
  const origin = byId("preview-origin");
  origin.textContent = source.origin || "";
  origin.hidden = !source.origin;
  const note = byId("preview-note");
  note.textContent = [source.note, (!source.image && !source.video) ? previewAsset.referenceLabel : ""].filter(Boolean).join(" · ");
  note.hidden = !note.textContent;
  const frontLink = byId("preview-front-image");
  frontLink.hidden = !source.frontImage;
  frontLink.textContent = source.renderInfo?.mode === "still" ? "查看附件静帧 ↗" : "查看正面图 ↗";
  if (source.frontImage) frontLink.href = source.frontImage;
  else frontLink.removeAttribute("href");
  const renderInfo = byId("preview-render-info");
  const info = source.renderInfo;
  const original = !info && source.number && (source.image || source.video);
  renderInfo.hidden = !info && !original;
  if (original) renderInfo.textContent = source.reviewFrame
    ? "前侧校对帧 · " + source.reviewFrame.action + " · 第 " + source.reviewFrame.frame + " 帧"
    : (source.video ? "来源视频 · 等待新渲染" : "来源图片 · 等待新渲染");
  if (info) {
    const label = info.mode === "still" ? "静帧" : (info.action || "原工程时间线");
    const frames = info.mode === "still" ? "第 " + info.range[0] + " 帧" : info.frames + " 帧";
    const detail = info.detail ? " · 子毛比例 " + Math.round(info.detail.child_fraction * 100) + "%" : "";
    const sample = info.collection ? " · 包内预览 " + collectionLabel(info.collection) : "";
    const reason = info.stillReason ? " · " + info.stillReason : "";
    const visibility = info.renderEnabledMeshes?.length ? " · 预览启用了原工程视口中可见的 " + info.renderEnabledMeshes.length + " 个动物网格" : "";
    const matte = info.holdoutCollection ? " · 预览已关闭动物集合的遮罩，显示原材质和毛发" : "";
    const instance = info.rigInstance ? " · 骨架所在集合 " + info.instanceCollection : "";
    const playback = info.rigPosePlayback ? " · 骨架 " + info.rigPosePlayback.rig + " 已从静置姿态切换到原动作" : "";
    renderInfo.textContent = (info.renderer || "Cycles CUDA") + " · " + label + " · " + frames + detail + sample + visibility + matte + instance + playback + reason;
  }
  const deps = byId("preview-dependencies");
  const missing = source.missingImages || [];
  const notes = [];
  if (missing.length) notes.push("源工程缺少的图像 · " + missing.join("、"));
  if (source.materialDefaults?.length) notes.push("预览采用材质默认值的输入 · " + source.materialDefaults.join("、"));
  if (info?.restoredImages?.length) notes.push("已从原包接回贴图 · " + info.restoredImages.join("、"));
  deps.textContent = notes.join("。");
  deps.hidden = !deps.textContent;
}

function openPreview(asset) {
  const choices = asset.sources.flatMap(source => {
    if (!source.otherPreviews?.length) return [source];
    const primary = {...source, choiceLabel:collectionLabel(source.renderInfo.collection)};
    return [primary, ...source.otherPreviews.map(view => ({
      ...source, choiceLabel:collectionLabel(view.renderInfo.collection), image:view.image, video:null,
      renderInfo:view.renderInfo, missingImages:[], materialDefaults:view.materialDefaults || [],
    }))];
  });
  previewAsset = {...asset, sources:choices};
  const variant = byId("preview-variant");
  variant.textContent = asset.variant || "";
  variant.hidden = !asset.variant;
  previewSelector.replaceChildren(...choices.map((source, i) => (
    new Option(source.choiceLabel || source.path, i)
  )));
  previewSelector.setAttribute("aria-label",choices.some(s => s.choiceLabel) ? "选择资产预览" : "选择 NAS 位置");
  previewSelector.hidden = choices.length === 1;
  const offers = byId("preview-offers");
  offers.replaceChildren(...(asset.offers || []).map(([title, url]) => {
    const link = document.createElement("a");
    link.textContent = title + " ↗";
    link.href = url;
    link.target = "_blank";
    link.rel = "noreferrer";
    const line = document.createElement("p");
    line.append(link);
    return line;
  }));
  offers.hidden = !offers.childElementCount;
  preview.showModal();
  for (const video of visibleCards) pauseCard(video);
  showPreviewSource();
}

function makeCard(asset, index) {
  const card = cardTemplate.content.cloneNode(true);
  const source = asset.sources[0];
  const picture = card.querySelector(".picture");
  const img = picture.querySelector("img");
  img.loading = index < 6 ? "eager" : "lazy";
  img.decoding = "async";
  const image = source.image || asset.reference;
  if (image) img.src = image;
  else img.hidden = true;
  picture.querySelector(".picture-empty").hidden = Boolean(image || source.video);
  if (asset.referenceLabel) img.alt = asset.referenceLabel;
  if (source.video) {
    const video = document.createElement("video");
    video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true;
    video.preload = "none"; video.poster = source.image || ""; video.dataset.src = source.video;
    const loaded = () => {
      if (loadingCards.delete(video)) playVisibleCards();
    };
    video.addEventListener("loadeddata", loaded);
    video.addEventListener("error", loaded);
    picture.insertBefore(video, picture.querySelector(".zoom"));
    autoplay.observe(video);
  }
  const title = [asset.name, asset.variant].filter(Boolean).join(" · ");
  picture.setAttribute("aria-label", `查看 ${title} 的预览`);
  picture.addEventListener("click", () => openPreview(asset));
  card.querySelector(".asset-name").textContent = asset.name;
  const variant = card.querySelector(".variant");
  const subtitle = [asset.archiveMatch || (asset.fileKind && (asset.fileKind === "post" ? "后处理" : "原始工程")), asset.archiveOnly && "压缩包内", asset.variant, source.projectSubject && "包内工程 · " + source.projectSubject].filter(Boolean).join(" · ");
  if (subtitle) {
    variant.textContent = subtitle;
    variant.hidden = false;
  }
  const tags = card.querySelector(".asset-tags");
  tags.textContent = tagText(source);
  tags.hidden = !source.tags;
  card.querySelector(".nas-path").textContent = source.path;
  const origin = card.querySelector(".origin");
  origin.textContent = [source.origin, (!source.image && !source.video) ? asset.referenceLabel : ""].filter(Boolean).join(" · ");
  origin.hidden = !origin.textContent;
  if (source.member) {
    const member = card.querySelector(".archive-member");
    member.textContent = source.member;
    member.hidden = false;
  }
  const copy = card.querySelector(".copy");
  copy.hidden = !source.path;
  copy.setAttribute("aria-label", `复制 ${title} 的 NAS 路径`);
  copy.addEventListener("click", () => copyPath(source.path, copy));
  const otherSources = card.querySelector(".other-sources");
  if (asset.sources.length > 1 || source.otherPreviews?.length) {
    otherSources.textContent = asset.sources.length > 1 ? `另 ${asset.sources.length - 1} 个 NAS 位置` : `${source.otherPreviews.length + 1} 个包内预览`;
    otherSources.hidden = false;
    otherSources.addEventListener("click", () => openPreview(asset));
  }
  return card;
}

function render() {
  const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const filteringTags = group === "unclean" && (categoryFilter.value || hairFilter.value);
  const fileView = group === "vfx-grace" && vfxView.value === "files";
  byId("unclean-filters").hidden = group !== "unclean";
  byId("vfx-controls").hidden = group !== "vfx-grace";
  byId("vfx-kind-label").hidden = !fileView;
  byId("vfx-export").hidden = !fileView;
  const pool = fileView ? vfxFiles : groups[group];
  const assets = pool.filter(asset => (!fileView || vfxKind.value === "all" ||
      (vfxKind.value === "archive" ? asset.archiveOnly : asset.fileKind === vfxKind.value)) &&
    (!filteringTags || asset.sources.some(matchesUncleanFilter)) && words.every(word =>
    /^#\d+$/.test(word)
      ? asset.sources.some(source => source.number === Number(word.slice(1)))
      : searchText.get(asset).includes(word)
  ));
  const pages = Math.ceil(assets.length / pageSize);
  for (const video of grid.querySelectorAll("video")) {
    autoplay.unobserve(video);
    visibleCards.delete(video);
    loadingCards.delete(video);
    release(video);
  }
  grid.replaceChildren(...assets.slice(page * pageSize, (page + 1) * pageSize).map(makeCard));
  byId("count").textContent = `${number.format(assets.length)} ${fileView ? "个 Blend 工程" : "个资产"}`;
  byId("empty").hidden = assets.length > 0;
  const sections = window.FUR_T2_SECTIONS;
  if (sections) {
    const synthetic = group === "to_be_reviewed";
    sections.other.hidden = !synthetic || !assets.length;
    if (synthetic) {
      const records = sections.count(search.value);
      byId("count").textContent = number.format(records) + " 条 T2 记录 · " + number.format(assets.length) + " 个其他资产";
      byId("empty").hidden = true;
    }
  }
  byId("pagination").hidden = pages < 2;
  targetPage.max = String(pages);
  targetPage.value = String(page + 1);
  byId("page-number").textContent = `/ ${pages} 页`;
  previous.disabled = page === 0;
  next.disabled = page + 1 >= pages;
}

function goToPage(index) {
  page = index;
  render();
  byId("gallery").scrollIntoView({ block: "start" });
  grid.querySelector(".picture").focus({ preventScroll: true });
}

function showGroupFromUrl() {
  if (location.hash === "#cotw") history.replaceState(history.state, "", "#unclean");
  const requested = location.hash.slice(1);
  group = Object.hasOwn(groups, requested) ? requested : "benchmark";
  page = 0;
  for (const filter of filters) filter.setAttribute("aria-pressed", String(filter.dataset.group === group));
  render();
}

for (const filter of filters) {
  filter.addEventListener("click", () => {
    const hash = "#" + filter.dataset.group;
    if (location.hash === hash) showGroupFromUrl();
    else location.hash = hash;
  });
}
window.addEventListener("hashchange", showGroupFromUrl);
search.addEventListener("input", () => {
  page = 0;
  render();
});
for (const select of [categoryFilter, hairFilter, vfxView, vfxKind]) select.addEventListener("change", () => { page = 0; render(); });
byId("vfx-export").addEventListener("click", () => {
  const rows = vfxFiles.filter(asset => vfxKind.value === "all" ||
    (vfxKind.value === "archive" ? asset.archiveOnly : asset.fileKind === vfxKind.value));
  const escape = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
  const lines = [['动物或商品', 'Blend 文件', '工程类型', 'SHA-256', '主 NAS 位置', '包内文件', '其他位置']];
  for (const asset of rows) {
    const [source, ...others] = asset.sources;
    lines.push([asset.names.join(' / '), asset.variant, asset.fileKind === 'post' ? '后处理' : '原始', asset.digest,
      source.path, source.member || '', others.map(s => s.path + (s.member ? ' → ' + s.member : '')).join('\n')]);
  }
  const csv = '\ufeff' + lines.map(row => row.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');link.href = url;link.download = 'vfx-blend-files.csv';link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
previous.addEventListener("click", () => goToPage(page - 1));
next.addEventListener("click", () => goToPage(page + 1));
byId("page-jump").addEventListener("submit", event => {
  event.preventDefault();
  goToPage(targetPage.valueAsNumber - 1);
});
previewSelector.addEventListener("change", showPreviewSource);
byId("copy-preview").addEventListener("click", event => copyPath(previewPath.textContent, event.currentTarget));
preview.addEventListener("click", event => {
  if (event.target === preview) preview.close();
});
showGroupFromUrl();

// Registered projects keep their Blender version when a new camera render is selected.
async function refreshPendingPreviews() {
  const sources = pending.flatMap(asset => asset.sources).filter(source => source.review);
  const catalogs = [...new Set(sources.map(source => source.review.catalog))];
  for (const path of catalogs) {
    const url = new URL(path, location.href);
    const response = await fetch(url, {cache: 'no-store'});
    if (!response.ok) throw new Error('暂时无法读取审核预览清单');
    const catalog = await response.json();
    const rows = new Map(catalog.items.map(row => [row.id, row]));
    let changed = false;
    for (const source of sources.filter(s => s.review.catalog === path)) {
      const row = rows.get(source.review.id);
      const movie = row && row.candidate_sha256 === source.review.candidate_sha256
        && /^[0-9a-f]{64}$/.test(row.sha256) && row.published_video === 'media/' + row.sha256 + '.mp4'
        ? new URL(row.published_video, url).pathname : undefined;
      if (source.video === movie) continue;
      source.video = movie;
      delete source.image;
      changed = true;
    }
    if (changed && (group === 'to_be_reviewed' || group === 'benchmark')) {
      render();
      if (preview.open && previewAsset.sources.some(source => source.review)) showPreviewSource();
    }
  }
}
if (location.protocol !== 'file:') refreshPendingPreviews().catch(error => console.warn(error.message));
