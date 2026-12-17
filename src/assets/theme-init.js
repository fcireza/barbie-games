// Applies the stored theme to <html data-theme> before the first paint (loaded in <head>, before the stylesheet).
// Classic script on purpose. Same key and ids as theme.js; with no valid choice the CSS follows the system.
(function () {
  try {
    var theme = window.localStorage.getItem('barbie-games-theme');
    if (theme === 'light' || theme === 'dark' || theme === 'reading') document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    // blocked storage: no stored choice
  }
})();
