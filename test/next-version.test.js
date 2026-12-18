import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { bumpFor, computeNext, computeNotes, nextVersion, releaseNotes } from "../scripts/next-version.js";

const SCRIPT = fileURLToPath(new URL("../scripts/next-version.js", import.meta.url));

test("feat bumps minor, fix bumps patch, feat wins over fix", () => {
  assert.equal(bumpFor(["fix: a"]), "patch");
  assert.equal(bumpFor(["fix: a", "feat(site): b"]), "minor");
});

test("breaking changes bump major (bang or footer)", () => {
  assert.equal(bumpFor(["feat!: a"]), "major");
  assert.equal(bumpFor(["fix: a\n\nBREAKING CHANGE: b"]), "major");
});

test("docs, ci and chore alone do not release", () => {
  assert.equal(bumpFor(["docs: a", "ci: b", "chore: c"]), null);
  assert.equal(nextVersion("1.2.3", null), null);
});

test("nextVersion applies the bump", () => {
  assert.equal(nextVersion("1.2.3", "patch"), "1.2.4");
  assert.equal(nextVersion("1.2.3", "minor"), "1.3.0");
  assert.equal(nextVersion("1.2.3", "major"), "2.0.0");
  assert.equal(nextVersion("0.0.0", "minor"), "0.1.0");
});

test("nextVersion fails loudly on a tag that is not MAJOR.MINOR.PATCH", () => {
  assert.throws(() => nextVersion("1.2.3-rc", "patch"), /not MAJOR\.MINOR\.PATCH/);
  assert.throws(() => nextVersion("1.2", "minor"), /not MAJOR\.MINOR\.PATCH/);
});

test("computeNext reads tags and commits from a git repository", () => {
  const dir = mkdtempSync(join(tmpdir(), "next-version-"));
  try {
    const git = (...args) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd: dir, stdio: "pipe" });
    git("init", "-q");
    git("commit", "-q", "--allow-empty", "-m", "feat: first game");
    assert.equal(computeNext(dir), "0.1.0");
    git("tag", "v0.1.0");
    git("commit", "-q", "--allow-empty", "-m", "docs: notes");
    assert.equal(computeNext(dir), null);
    git("commit", "-q", "--allow-empty", "-m", "fix: typo");
    assert.equal(computeNext(dir), "0.1.1");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("computeNext fails loudly outside a git repository", () => {
  const dir = mkdtempSync(join(tmpdir(), "next-version-"));
  try {
    assert.throws(() => computeNext(dir), /git/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("releaseNotes groups breaking changes, features and fixes with short hashes", () => {
  const notes = releaseNotes([
    { hash: "a1", message: "feat(game): add Milo" },
    { hash: "b2", message: "docs: notes" },
    { hash: "c3", message: "fix: typo in title" },
    { hash: "d4", message: "feat!: drop old pages" },
    { hash: "e5", message: "refactor: tidy\n\nBREAKING CHANGE: new data format" },
    { hash: "f6", message: "perf: faster build" },
    { hash: "g7", message: "ci: cache pnpm" },
  ]);
  assert.equal(
    notes,
    [
      "### Breaking changes",
      "",
      "- feat!: drop old pages (d4)",
      "- refactor: tidy (e5)",
      "",
      "### Features",
      "",
      "- feat(game): add Milo (a1)",
      "",
      "### Fixes",
      "",
      "- fix: typo in title (c3)",
      "- perf: faster build (f6)",
    ].join("\n"),
  );
});

test("releaseNotes is empty when only docs, ci or chore commits exist", () => {
  assert.equal(releaseNotes([{ hash: "a1", message: "docs: x" }, { hash: "b2", message: "chore: y" }]), "");
});

test("computeNotes and the --notes flag list only the commits since the last tag", () => {
  const dir = mkdtempSync(join(tmpdir(), "next-version-"));
  try {
    const git = (...args) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: "pipe" });
    git("init", "-q");
    git("commit", "-q", "--allow-empty", "-m", "feat: first game");
    git("tag", "v0.1.0");
    git("commit", "-q", "--allow-empty", "-m", "feat: second game");
    git("commit", "-q", "--allow-empty", "-m", "docs: readme");
    git("commit", "-q", "--allow-empty", "-m", "fix: crash");
    const [fix, , feat] = git("log", "--format=%h", "-3").trim().split("\n");
    const expected = `### Features\n\n- feat: second game (${feat})\n\n### Fixes\n\n- fix: crash (${fix})`;
    assert.equal(computeNotes(dir), expected);
    const cli = execFileSync(process.execPath, [SCRIPT, "--notes"], { cwd: dir, encoding: "utf8", stdio: "pipe" });
    assert.equal(cli, `${expected}\n`);
    const version = execFileSync(process.execPath, [SCRIPT], { cwd: dir, encoding: "utf8", stdio: "pipe" });
    assert.equal(version, "0.2.0\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
