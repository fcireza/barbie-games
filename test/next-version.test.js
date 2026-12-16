import test from "node:test";
import assert from "node:assert/strict";
import { bumpFor, nextVersion } from "../scripts/next-version.js";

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
