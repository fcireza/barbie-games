// The lock of the site: every page but the gift loads gift-gate.js, which sends whoever has not opened the gift to it.

// SHA-256 of the key of the gift in lower case, never the key itself. While empty, no key opens the gift.
export const GIFT_KEY_HASH = 'f6148f1169cc726ca2d6bd9989038537e92bfe744ce8411b790eb87b2ffa468b';

// Goes first in the scripts of the head; `root` is the site root seen from the page.
export const giftGate = (root) => `<script src="${root}gift-gate.js" data-hash="${GIFT_KEY_HASH}" data-gift="${root}regalo/"></script>\n`;
