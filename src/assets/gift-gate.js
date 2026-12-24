// The gift is the way in: a visitor who has not opened it in this browser goes from the home page to the gift page, before the first
// paint. Classic script on purpose, like theme-init.js. gift.js stores the hash, so another key in the gift asks everyone again.
(function () {
  var data = document.currentScript.dataset;
  try {
    if (window.localStorage.getItem('patitas-pixel-gift') === data.hash) return;
  } catch (e) {
    return; // blocked storage: the open gift could not be remembered, so the home page stays open
  }
  document.documentElement.hidden = true;
  window.location.replace(data.gift);
})();
