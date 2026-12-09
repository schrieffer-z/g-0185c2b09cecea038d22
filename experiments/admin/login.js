'use strict';

if (new URLSearchParams(location.search).get('error') === 'password') {
  document.getElementById('notice').hidden = false;
  history.replaceState(null, '', location.pathname);
}
