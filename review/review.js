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
  const assignment = new URLSearchParams(location.hash.slice(1)).get('assignment');
  const prefix = 'ultra-animal-review:';
  let storageAvailable = true;
  function read(key) {
    try { return localStorage.getItem(prefix + key); }
    catch { storageAvailable = false; return null; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, value);
    } catch { storageAvailable = false; }
  }

  let token = assignment || read('solo-token');
  if (!token) {
    token = 'solo.' + Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
    write('solo-token', token);
  }
  let session;
  let offline = false;
  try { session = await reviewAPI('open', token); }
  catch (error) {
    if (assignment) throw error;
    offline = true;
    session = {answers: {}};
  }
  let rows = session.rows;
  if (!assignment) {
    const response = await fetch('catalogs.json', {cache:'no-store'});
    if (!response.ok) throw new Error('暂时无法读取资产清单');
    const sources = await response.json();
    rows = (await Promise.all(sources.map(loadProducts))).flat();
    for (const row of rows) row.key = [row.batch, row.id, row.candidate_sha256 || row.sha256].join('/');
  }
  if (!rows.length) { element('loading').textContent = '暂无已发布的审核任务。'; return; }
  const answers = session.answers;
  const lastBatch = read('current-batch') || rows[0].batch;
  const saved = read(lastBatch + ':position');
  let index = assignment ? rows.findIndex(row => !answers[row.key]) : rows.findIndex(row => row.batch === lastBatch && row.id === saved);
  if (index < 0) index = assignment ? rows.length - 1 : 0;
  let busy = false;
  const video = element('video');
  const note = element('note');
  const normal = element('normal');
  const status = element('save-status');
  function noteKey(row) {
    const base = row.batch + ':note:' + row.id + ':' + (row.candidate_sha256 || row.sha256);
    return assignment ? 'assignment:' + token + ':' + base : base;
  }
  function controls() {
    const previous = element('previous'), next = element('next');
    const last = index === rows.length - 1;
    const submitted = answers[rows[index].key];
    previous.disabled = busy || index === 0;
    note.disabled = busy;
    normal.disabled = busy || (last && submitted?.note === '' && !note.value);
    next.disabled = busy || (last && submitted && note.value === submitted.note);
    next.textContent = busy ? '正在提交…' : !last ? '下一条 →' : next.disabled ? '已完成' : '完成审核 ✓';
  }
  function show() {
    const row = rows[index];
    if (!assignment) {
      write(row.batch + ':position', row.id);
      write('current-batch', row.batch);
    }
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
    const draft = read(noteKey(row));
    const submitted = answers[row.key];
    note.value = draft ?? submitted?.note ?? '';
    status.classList.toggle('error', offline);
    const hint = offline ? '后台暂未连接，点击下一条时重试。' :
      submitted && submitted.note === note.value
        ? (submitted.note.trim() ? '已提交问题。' : '已提交：一切正常。')
        : '有问题可填写后点下一条提交，也可点“一切正常”直接提交。';
    status.textContent = (assignment ? session.name + ' · ' : '') + hint;
    controls();
  }

  video.addEventListener('error', () => {
    if (!video.error) return;
    video.hidden = true;
    element('pending').hidden = false;
  });
  note.addEventListener('input', () => {
    write(noteKey(rows[index]), note.value);
    status.classList.toggle('error', !storageAvailable);
    status.textContent = storageAvailable ? '草稿已保存在此设备，翻到下一条时提交。' : '草稿仅保留在此页，翻到下一条时提交。';
    controls();
  });
  element('previous').addEventListener('click', () => {
    if (!busy && index > 0) { index--; show(); }
  });
  async function submit(noteToSave) {
    if (busy) return;
    const row = rows[index];
    busy = true;
    controls();
    try {
      const result = await reviewAPI('submit', token, {key: row.key, note: noteToSave, rev: answers[row.key]?.rev || 0});
      answers[row.key] = result;
      offline = false;
      write(noteKey(row), null);
      if (index < rows.length - 1) index++;
      show();
    } catch (error) {
      status.classList.add('error');
      status.textContent = error.message;
    } finally { busy = false; controls(); }
  }
  element('next').addEventListener('click', () => submit(note.value));
  normal.addEventListener('click', () => {
    if (busy) return;
    const previousNote = answers[rows[index].key]?.note;
    if ((note.value.trim() || previousNote?.trim()) &&
        !window.confirm('此条已有问题记录。确定清除问题并提交为“一切正常”吗？')) return;
    submit('');
  });
  show();
  element('loading').hidden = true;
  element('review').hidden = false;
}

openReview().catch(error => {
  document.getElementById('loading').textContent = error.message + '。请稍后刷新。';
});
