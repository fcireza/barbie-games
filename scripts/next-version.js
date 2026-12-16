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

export function computeNext(cwd) {
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const hasTag = git("tag", "--list", "--merged", "HEAD", "v[0-9]*") !== "";
  const lastTag = hasTag ? git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*") : "";
  const last = lastTag ? lastTag.slice(1) : "0.0.0";
  const log = git("log", lastTag ? `${lastTag}..HEAD` : "HEAD", "--format=%B%x00");
  const messages = log.split("\0").map((m) => m.trim()).filter(Boolean);
  return nextVersion(last, bumpFor(messages));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = computeNext(process.cwd());
  if (version) console.log(version);
}
