"use strict";

const byId = id => document.getElementById(id);
const { clean, unclean, cotw } = window.ULTRA_ASSETS;
const groups = { benchmark: [...clean, ...unclean], clean, unclean, cotw };
const pageSize = 30;
const number = new Intl.NumberFormat("zh-CN");
const normalize = text => text.normalize("NFKC").toLowerCase().replace(/[_-]/g, " ");
const searchText = new Map([...groups.benchmark, ...cotw].map(asset => [
  asset,
  normalize([asset.name, asset.variant, ...asset.sources.flatMap(source => [source.name, source.path, source.member])].join(" ")),
]));

const search = byId("search");
const grid = byId("grid");
const cardTemplate = byId("asset-card");
const filters = document.querySelectorAll("[data-group]");
const previous = byId("previous");
const next = byId("next");
const preview = byId("preview");
const previewSelector = byId("preview-source");
const previewImage = byId("preview-image");
const previewPath = byId("preview-path");
const copyStatus = byId("copy-status");
const copyTimers = new WeakMap();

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

function showPreviewSource() {
  const source = previewAsset.sources[Number(previewSelector.value)];
  const name = source.name || previewAsset.name;
  byId("preview-title").textContent = name;
  previewImage.alt = `${name}渲染图`;
  previewImage.src = source.image;
  previewPath.textContent = source.path;
  const member = byId("preview-member");
  member.textContent = source.member || "";
  member.hidden = !source.member;
}

function openPreview(asset) {
  previewAsset = asset;
  const variant = byId("preview-variant");
  variant.textContent = asset.variant || "";
  variant.hidden = !asset.variant;
  previewSelector.replaceChildren(...asset.sources.map((source, i) => (
    new Option(source.path, i)
  )));
  previewSelector.hidden = asset.sources.length === 1;
  showPreviewSource();
  preview.showModal();
}

function makeCard(asset, index) {
  const card = cardTemplate.content.cloneNode(true);
  const source = asset.sources[0];
  const picture = card.querySelector(".picture");
  const img = picture.querySelector("img");
  img.loading = index < 6 ? "eager" : "lazy";
  img.decoding = "async";
  img.src = source.image;
  const title = [asset.name, asset.variant].filter(Boolean).join(" · ");
  picture.setAttribute("aria-label", `查看 ${title} 的渲染图`);
  picture.addEventListener("click", () => openPreview(asset));
  card.querySelector(".asset-name").textContent = asset.name;
  const variant = card.querySelector(".variant");
  if (asset.variant) {
    variant.textContent = asset.variant;
    variant.hidden = false;
  }
  card.querySelector(".nas-path").textContent = source.path;
  if (source.member) {
    const member = card.querySelector(".archive-member");
    member.textContent = source.member;
    member.hidden = false;
  }
  const copy = card.querySelector(".copy");
  copy.setAttribute("aria-label", `复制 ${title} 的 NAS 路径`);
  copy.addEventListener("click", () => copyPath(source.path, copy));
  const otherSources = card.querySelector(".other-sources");
  if (asset.sources.length > 1) {
    otherSources.textContent = `另 ${asset.sources.length - 1} 个 NAS 位置`;
    otherSources.hidden = false;
    otherSources.addEventListener("click", () => openPreview(asset));
  }
  return card;
}

function render() {
  const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const assets = groups[group].filter(asset => words.every(word => searchText.get(asset).includes(word)));
  const pages = Math.ceil(assets.length / pageSize);
  grid.replaceChildren(...assets.slice(page * pageSize, (page + 1) * pageSize).map(makeCard));
  byId("count").textContent = `${number.format(assets.length)} 个资产`;
  byId("empty").hidden = assets.length > 0;
  byId("pagination").hidden = pages < 2;
  byId("page-number").textContent = `${page + 1} / ${pages}`;
  previous.disabled = page === 0;
  next.disabled = page + 1 >= pages;
}

function changePage(direction) {
  page += direction;
  render();
  byId("gallery").scrollIntoView({ block: "start" });
  grid.querySelector(".picture").focus({ preventScroll: true });
}

for (const filter of filters) {
  filter.addEventListener("click", () => {
    group = filter.dataset.group;
    page = 0;
    for (const option of filters) option.setAttribute("aria-pressed", String(option === filter));
    render();
  });
}
search.addEventListener("input", () => {
  page = 0;
  render();
});
previous.addEventListener("click", () => changePage(-1));
next.addEventListener("click", () => changePage(1));
previewSelector.addEventListener("change", showPreviewSource);
byId("copy-preview").addEventListener("click", event => copyPath(previewPath.textContent, event.currentTarget));
preview.addEventListener("click", event => {
  if (event.target === preview) preview.close();
});
render();
