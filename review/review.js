'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const root = new URL('../', location.href);
  const assets = window.ULTRA_ASSETS;
  if (!assets || !Array.isArray(assets.clean) || !Array.isArray(assets.unclean) || !Array.isArray(assets.cotw)) {
    $('loading').textContent = '暂时无法读取资产清单，请稍后刷新。';
    return;
  }
  const rows = ['clean', 'unclean', 'cotw'].flatMap(group => assets[group].map(asset => ({group, ...asset})));
  if (!rows.length) { $('loading').textContent = '暂无资产。'; return; }
  // The source path and variant identify an entry even if new rows are inserted.
  const key = row => JSON.stringify([row.group, row.variant || '', row.sources?.[0]?.path || '', row.name]);
  const prefix = 'ultra-animal-review-v1:';
  let storage = true;
  function read(k) { try { return localStorage.getItem(prefix + k); } catch { storage = false; return null; } }
  function write(k, v) { try { localStorage.setItem(prefix + k, v); return true; } catch { storage = false; return false; } }
  const saved = read('position');
  let index = Math.max(0, rows.findIndex(row => key(row) === saved));
  const video = $('video'), image = $('image'), note = $('note');
  function show() {
    const row = rows[index], source = row.sources?.[0] || {};
    write('position', key(row));
    video.pause(); video.removeAttribute('src'); video.load();
    image.removeAttribute('src');
    video.hidden = !source.video; image.hidden = !!source.video || !source.image;
    $('pending').hidden = !!(source.video || source.image);
    if (source.image) { image.src = new URL(source.image, root).href; image.alt = `${row.name}的资产预览`; }
    if (source.video) { video.poster = source.image ? new URL(source.image, root).href : ''; video.src = new URL(source.video, root).href; video.play().catch(() => {}); }
    $('name').textContent = row.name;
    $('variant').textContent = row.variant || '';
    $('position').textContent = `${index + 1} / ${rows.length}`;
    $('percent').textContent = `${Math.round((index + 1) / rows.length * 100)}%`;
    $('progress').setAttribute('aria-valuemax', rows.length);
    $('progress').setAttribute('aria-valuenow', index + 1);
    $('progress-fill').style.width = `${(index + 1) / rows.length * 100}%`;
    $('previous').disabled = index === 0; $('next').disabled = index === rows.length - 1;
    note.value = read('note:' + key(row)) || '';
    $('save-status').classList.toggle('error', !storage);
    $('save-status').textContent = storage ? '问题自动保存在当前浏览器。' : '浏览器无法保存，请检查存储设置。';
  }
  note.addEventListener('input', () => {
    const ok = write('note:' + key(rows[index]), note.value);
    $('save-status').classList.toggle('error', !ok);
    $('save-status').textContent = ok ? '问题已保存在当前浏览器。' : '无法保存，请检查浏览器存储设置。';
  });
  $('previous').addEventListener('click', () => { if (index > 0) { index--; show(); } });
  $('next').addEventListener('click', () => { if (index < rows.length - 1) { index++; show(); } });
  $('loading').hidden = true; $('review').hidden = false; show();
})();
