// Applies the stored light/dark override before first paint (no flash of the wrong theme).
// Classic, render-blocking script on purpose; external file so the CSP stays `script-src 'self'`.
try {
  var scheme = localStorage.getItem('color-scheme');
  if (scheme === 'light' || scheme === 'dark') {
    document.querySelector('meta[name="color-scheme"]').content = scheme;
  }
} catch (e) {}
