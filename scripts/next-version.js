// Computes the next semver from Conventional Commit subjects since the last tag.
// Usage: node scripts/next-version.js   (prints "<version>" or nothing when no release is due)
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function bumpFor(messages) {
  let bump = null;
  for (const msg of messages) {
    const [subject, ...rest] = msg.split("\n");
    if (/^\w+(\([^)]*\))?!:/.test(subject) || /^BREAKING[ -]CHANGE:/m.test(rest.join("\n"))) return "major";
    if (/^feat(\([^)]*\))?:/.test(subject)) bump = "minor";
    else if (!bump && /^(fix|perf|revert)(\([^)]*\))?:/.test(subject)) bump = "patch";
  }
  return bump;
}

export function nextVersion(last, bump) {
  if (!bump) return null;
  if (!/^\d+\.\d+\.\d+$/.test(last)) throw new Error(`last tag v${last} is not MAJOR.MINOR.PATCH`);
  const [maj, min, pat] = last.split(".").map(Number);
  if (bump === "major") return `${maj + 1}.0.0`;
  if (bump === "minor") return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let lastTag = "";
  try {
    lastTag = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*");
  } catch {}
  const last = lastTag ? lastTag.slice(1) : "0.0.0";
  const range = lastTag ? `${lastTag}..HEAD` : "HEAD";
  const log = git("log", range, "--format=%B%x00");
  const messages = log.split("\0").map((m) => m.trim()).filter(Boolean);
  const version = nextVersion(last, bumpFor(messages));
  if (version) console.log(version);
}
