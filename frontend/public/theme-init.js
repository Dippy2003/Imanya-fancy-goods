(function () {
  var preference = 'system';
  try {
    preference = localStorage.getItem('imanya-theme') || 'system';
  } catch (_) {}
  var dark = preference === 'dark'
    || (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  document.documentElement.dataset.density =
    localStorage.getItem('imanya-density') === 'compact' ? 'compact' : 'comfortable';
  var fontSize = localStorage.getItem('imanya-font-size');
  document.documentElement.dataset.fontSize =
    fontSize === 'small' || fontSize === 'large' ? fontSize : 'medium';
  document.documentElement.classList.toggle(
    'high-contrast',
    localStorage.getItem('imanya-high-contrast') === 'true'
  );
  document.documentElement.classList.toggle(
    'reduced-motion',
    localStorage.getItem('imanya-reduced-motion') === 'true'
  );
  var themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute('content', dark ? '#111111' : '#2C6291');
})();
