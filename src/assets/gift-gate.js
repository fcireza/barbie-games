// Every page but the gift loads this: without the session cookie that gift.js leaves when the gift opens, the visitor goes to the gift
// page before the first paint. Classic script on purpose, like theme-init.js. The cookie holds the hash, so another key asks everyone again.
(function () {
  var data = document.currentScript.dataset;
  if (document.cookie.split('; ').indexOf('patitas-pixel-gift=' + data.hash) !== -1) return;
  document.documentElement.hidden = true;
  window.location.replace(data.gift);
})();
