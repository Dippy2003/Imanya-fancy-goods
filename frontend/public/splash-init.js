(function () {
  var root = document.documentElement;
  var path = window.location.pathname.replace(/\/+$/, '') || '/';
  // Lets the pre-rendered home content in index.html hide itself on other routes (see src/seo/prerender.ts).
  root.setAttribute('data-route', path);
  if (path !== '/') {
    window.__hideSplash = function () {};
    return;
  }
  root.classList.add('show-splash');
  var reduced = root.classList.contains('reduced-motion')
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var minVisibleMs = reduced ? 300 : 1500;
  var hidden = false;
  window.__hideSplash = function () {
    if (hidden) return;
    hidden = true;
    var wait = Math.max(0, minVisibleMs - performance.now());
    setTimeout(function () {
      var el = document.getElementById('app-splash');
      if (!el) return;
      root.classList.add('app-entering');
      el.classList.add('is-leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
        root.classList.remove('app-entering', 'show-splash');
      }, 700);
    }, wait);
  };
  setTimeout(window.__hideSplash, 8000);
})();
