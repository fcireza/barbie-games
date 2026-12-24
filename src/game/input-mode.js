// Which input the player is using right now, so a game can show "Tap" instead of "Press Enter" on a phone.
// A string table may hold a touch variant next to the plain text: `select` and `selectTouch`.
// Browser and Node safe: nothing runs at import time.

// The text for `key`: its `<key>Touch` variant when touch is on and it exists, else the plain text, else ''.
export function hintFor(strings, key, touch) {
  const plain = strings?.[key];
  const tapped = strings?.[`${key}Touch`];
  return (touch && tapped) || plain || '';
}

// The string table with the texts of `keys` for the way the player is playing now.
export const shownStrings = (strings, input, keys) => ({ ...strings, ...Object.fromEntries(keys.map((k) => [k, input.hint(strings, k)])) });

// Starts from the device (a coarse pointer means touch), then follows what the player does: a touch or pen press
// switches to touch, a key press or a mouse press switches to keyboard. `doc` is the page's document.
export function createInputMode(doc) {
  const view = doc?.defaultView;
  let touch = !!view?.matchMedia?.('(pointer: coarse)')?.matches;
  const onPointer = (e) => { touch = e.pointerType === 'touch' || e.pointerType === 'pen'; };
  const onKey = () => { touch = false; };
  doc?.addEventListener?.('pointerdown', onPointer, true);
  doc?.addEventListener?.('keydown', onKey, true);
  return {
    touch: () => touch,
    hint: (strings, key) => hintFor(strings, key, touch),
    dispose() {
      doc?.removeEventListener?.('pointerdown', onPointer, true);
      doc?.removeEventListener?.('keydown', onKey, true);
    },
  };
}
