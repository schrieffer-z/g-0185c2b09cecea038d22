'use strict';

async function openReview() {
  const element = id => document.getElementById(id);
  const { catalog, batch } = document.querySelector('main').dataset;
  const catalogURL = new URL(catalog, location.href);
  const response = await fetch(catalogURL, { cache: 'no-store' });
  if (!response.ok) throw new Error('Catalog unavailable');

  const { items } = await response.json();
  const rows = items.filter(row =>
    ['T1', 'T2'].includes(row.group) &&
    /^\d+$/.test(row.number) &&
    row.id === batch + '-' + row.group.toLowerCase() + '-' + row.number &&
    /^[0-9a-f]{64}$/.test(row.sha256) &&
    row.published_video === 'media/' + row.sha256 + '.mp4'
  ).sort((a, b) => a.group.localeCompare(b.group) || Number(a.number) - Number(b.number));

  if (!rows.length) {
    element('loading').textContent = '这批合成资产还没有已发布的成品。';
    return;
  }

  const prefix = 'ultra-animal-review:' + batch + ':';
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

  const saved = read('position');
  let index = Math.max(0, rows.findIndex(row => row.id === saved));
  const video = element('video');
  const note = element('note');
  const status = element('save-status');
  function noteKey(row) {
    return 'note:' + row.id + ':' + (row.candidate_sha256 || row.sha256);
  }

  function show() {
    const row = rows[index];
    write('position', row.id);
    element('pending').hidden = true;
    video.hidden = false;
    video.src = new URL(row.published_video, catalogURL).href;
    video.play().catch(() => {});
    element('name').textContent = [row.group + ' · ' + row.number, row.body].filter(Boolean).join('　');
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
