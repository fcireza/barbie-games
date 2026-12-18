// Computes the next semver from Conventional Commit subjects since the last tag.
// Usage: node scripts/next-version.js           prints "<version>", or nothing when no release is due
//        node scripts/next-version.js --notes   prints Markdown release notes for those commits
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// "major" | "minor" | "patch" | null for one commit message.
function kindOf(message) {
  const [subject, ...rest] = message.split("\n");
  if (/^\w+(\([^)]*\))?!:/.test(subject) || /^BREAKING[ -]CHANGE:/m.test(rest.join("\n"))) return "major";
  if (/^feat(\([^)]*\))?:/.test(subject)) return "minor";
  if (/^(fix|perf|revert)(\([^)]*\))?:/.test(subject)) return "patch";
  return null;
}

export function bumpFor(messages) {
  const kinds = new Set(messages.map(kindOf));
  return ["major", "minor", "patch"].find((k) => kinds.has(k)) ?? null;
}

const SECTIONS = [
  ["major", "Breaking changes"],
  ["minor", "Features"],
  ["patch", "Fixes"],
];

// Markdown notes from [{ hash, message }]: one section per kind, docs/ci/chore left out.
export function releaseNotes(commits) {
  return SECTIONS.map(([kind, title]) => {
    const lines = commits
      .filter((c) => kindOf(c.message) === kind)
      .map((c) => `- ${c.message.split("\n")[0]} (${c.hash})`);
    return lines.length ? `### ${title}\n\n${lines.join("\n")}` : "";
  })
    .filter(Boolean)
    .join("\n\n");
}

export function nextVersion(last, bump) {
  if (!bump) return null;
  if (!/^\d+\.\d+\.\d+$/.test(last)) throw new Error(`last tag v${last} is not MAJOR.MINOR.PATCH`);
  const [maj, min, pat] = last.split(".").map(Number);
  if (bump === "major") return `${maj + 1}.0.0`;
  if (bump === "minor") return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

// The last vX.Y.Z tag merged into HEAD and the commits after it, newest first.
function readHistory(cwd) {
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const hasTag = git("tag", "--list", "--merged", "HEAD", "v[0-9]*") !== "";
  const lastTag = hasTag ? git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*") : "";
  const log = git("log", lastTag ? `${lastTag}..HEAD` : "HEAD", "--format=%h%x1f%B%x00");
  const commits = log
    .split("\0")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [hash, message] = entry.split("\x1f");
      return { hash, message: message.trim() };
    });
  return { last: lastTag ? lastTag.slice(1) : "0.0.0", commits };
}

export function computeNext(cwd) {
  const { last, commits } = readHistory(cwd);
  return nextVersion(last, bumpFor(commits.map((c) => c.message)));
}

export function computeNotes(cwd) {
  return releaseNotes(readHistory(cwd).commits);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--notes")) console.log(computeNotes(process.cwd()));
  else {
    const version = computeNext(process.cwd());
    if (version) console.log(version);
  }
}
