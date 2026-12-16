// Client-side filters for the game list.
const $ = (id) => document.getElementById(id);
const games = [...document.querySelectorAll('.game')];
const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function apply() {
  const q = normalize($('q').value);
  const platform = $('platform').value;
  const decade = $('decade').value;
  const playableOnly = $('playable').checked;
  let shown = 0;
  for (const li of games) {
    const visible =
      (!q || li.dataset.title.includes(q)) &&
      (!platform || li.dataset.platforms.split('|').includes(platform)) &&
      (!decade || li.dataset.decade === decade) &&
      (!playableOnly || li.dataset.playable === 'true');
    li.hidden = !visible;
    if (visible) shown++;
  }
  $('count').textContent = `${shown} of ${games.length} games`;
}

for (const id of ['q', 'platform', 'decade', 'playable']) $(id).addEventListener('input', apply);
document.querySelector('.filters').addEventListener('submit', (e) => e.preventDefault());
apply();
