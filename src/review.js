// The hand review of the catalog. The Internet Archive takes uploads from anyone and this is a site for children, so an
// item is published only when a person approved its identifier in data/review.json ({ approved, hidden }).
const items = (games) => games.flatMap((game) => game.play.map((item) => ({ title: game.title, identifier: item.identifier })));

// The games with only their approved playable items.
export function publishable(games, { approved }) {
  const allowed = new Set(approved);
  return games.map((game) => ({ ...game, play: game.play.filter((item) => allowed.has(item.identifier)) }));
}

// The playable items nobody has decided about yet: [{ title, identifier }].
export function awaitingReview(games, { approved, hidden }) {
  const decided = new Set([...approved, ...hidden]);
  return items(games).filter((item) => !decided.has(item.identifier));
}
