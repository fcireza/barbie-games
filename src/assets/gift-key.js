// The key of the gift page. Only its SHA-256 is published; capitals and spaces around the key do not matter.
export async function keyHash(text) {
  const bytes = new TextEncoder().encode(text.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// An empty hash (no key chosen yet) opens with nothing.
export const opens = async (text, hash) => (await keyHash(text)) === hash;

// What shows in its place while it is typed: an asterisk per character.
export const stars = (text) => '*'.repeat([...text].length);
