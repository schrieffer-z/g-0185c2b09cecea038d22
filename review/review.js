'use strict';

async function loadProducts({ batch, catalog }) {
  const catalogURL = new URL(catalog, location.href);
  const response = await fetch(catalogURL, { cache: 'no-store' });
  if (!response.ok) throw new Error('Catalog unavailable');
  const { items } = await response.json();

  // Each registered catalog identifies its synthetic products, regardless of species or task ID format.
  return items.filter(row =>
    typeof row.id === 'string' && row.id &&
    /^[0-9a-f]{64}$/.test(row.sha256) &&
    row.published_video === 'media/' + row.sha256 + '.mp4'
  ).sort((a, b) =>
    String(a.group || '').localeCompare(String(b.group || '')) || Number(a.number) - Number(b.number)
  ).map(row => ({ ...row, batch, videoURL: new URL(row.published_video, catalogURL).href }));
}

async function openReview() {
  const element = id => document.getElementById(id);
  const response = await fetch('catalogs.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Batch list unavailable');
  const sources = await response.json();
  const rows = (await Promise.all(sources.map(loadProducts))).flat();

  if (!rows.length) {
    element('loading').textContent = '这批合成资产还没有已发布的成品。';
    return;
  }

  const prefix = 'ultra-animal-review:';
  let storageAvailable = true;
  function read(key) {
    try {
      return localStorage.getItem(prefix + key);
    } catch {
      storageAvailable = false;
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(prefix + key, value);
      return true;
    } catch {
      storageAvailable = false;
      return false;
    }
  }

  const lastBatch = read('current-batch') || sources[0].batch;
  const saved = read(lastBatch + ':position');
  let index = Math.max(0, rows.findIndex(row => row.batch === lastBatch && row.id === saved));
  const video = element('video');
  const note = element('note');
  const status = element('save-status');
  function noteKey(row) {
    return row.batch + ':note:' + row.id + ':' + (row.candidate_sha256 || row.sha256);
  }

  function show() {
    const row = rows[index];
    write(row.batch + ':position', row.id);
    write('current-batch', row.batch);
    element('pending').hidden = true;
    video.hidden = false;
    video.src = row.videoURL;
    video.play().catch(() => {});
    element('name').textContent = [[row.group, row.number].filter(Boolean).join(' · '), row.body || row.name].filter(Boolean).join('　') || row.id;
    element('variant').textContent = [row.coat, row.groom, row.action].filter(Boolean).join(' · ');
    const percent = (index + 1) / rows.length * 100;
    element('position').textContent = (index + 1) + ' / ' + rows.length;
    element('percent').textContent = Math.round(percent) + '%';
    element('progress').setAttribute('aria-valuemax', rows.length);
    element('progress').setAttribute('aria-valuenow', index + 1);
    element('progress-fill').style.width = percent + '%';
    element('previous').disabled = index === 0;
    element('next').disabled = index === rows.length - 1;
    note.value = read(noteKey(row)) || '';
    status.classList.toggle('error', !storageAvailable);
    status.textContent = storageAvailable ? '问题自动保存在当前浏览器。' : '浏览器无法保存，请检查存储设置。';
  }

  video.addEventListener('error', () => {
    if (!video.error) return;
    video.hidden = true;
    element('pending').hidden = false;
  });
  note.addEventListener('input', () => {
    const ok = write(noteKey(rows[index]), note.value);
    status.classList.toggle('error', !ok);
    status.textContent = ok ? '问题已保存在当前浏览器。' : '无法保存，请检查浏览器存储设置。';
  });
  element('previous').addEventListener('click', () => {
    if (index > 0) { index--; show(); }
  });
  element('next').addEventListener('click', () => {
    if (index < rows.length - 1) { index++; show(); }
  });
  show();
  element('loading').hidden = true;
  element('review').hidden = false;
}

openReview().catch(() => {
  document.getElementById('loading').textContent = '暂时无法读取成品清单，请稍后刷新。';
});
