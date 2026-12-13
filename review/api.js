'use strict';

let backendAddress;
async function reviewHost() {
  if (!backendAddress) {
    const config = await fetch('/bear-fur-review/config.json', {cache: 'no-store', signal: AbortSignal.timeout(12000)});
    if (!config.ok) throw new Error('暂时无法连接审核后台');
    const {api} = await config.json();
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(api)) throw new Error('后台地址无效');
    backendAddress = api;
  }
  return backendAddress;
}
async function reviewAPI(op, token, fields = {}) {
  const host = await reviewHost();
  const rubric = op.startsWith('rubric_');
  const headers = {'Content-Type': 'application/json'};
  if (op === 'rubric_import' || op === 'rubric_csv_import') headers.Authorization = 'Bearer '+token;
  let response;
  try {
    response = await fetch(host + '/api/animal-review'+(rubric?'/rubric':''), {
      method: 'POST', headers,
      body: JSON.stringify({op, token, ...fields}), signal: AbortSignal.timeout(25000),
      credentials: 'omit', referrerPolicy: 'no-referrer'
    });
  } catch {
    backendAddress = undefined;
    throw new Error('后台未确认保存，请检查连接后重试');
  }
  if (!response.ok) {
    if (response.status >= 500) backendAddress = undefined;
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || '后台暂时不可用，请稍后重试');
  }
  return response.json();
}
