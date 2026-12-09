'use strict';

const form = document.getElementById('login');
const notice = document.getElementById('notice');
const password = form.elements.key;

if (new URLSearchParams(location.search).get('error') === 'password') {
  notice.hidden = false;
  history.replaceState(null, '', location.pathname);
}

async function prepareLogin() {
  try {
    const response = await fetch('/bear-fur-review/config.json', {
      cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('Cannot load the review gateway address');
    const { api } = await response.json();
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(api)) {
      throw new Error('Unexpected review gateway address');
    }
    form.action = api + '/experiments-access/login';
    password.disabled = false;
    form.querySelector('button').disabled = false;
    password.focus();
  } catch {
    notice.textContent = '暂时无法获取实验页地址，请刷新后重试。';
    notice.hidden = false;
  }
}

prepareLogin();
