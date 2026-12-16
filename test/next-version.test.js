import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bumpFor, computeNext, nextVersion } from "../scripts/next-version.js";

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
