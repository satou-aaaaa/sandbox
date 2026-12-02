// 依存の脆弱性の自動修正（scripts/lib/auditFix.mjs）の検査。
// 2026-12-01、overrides にある minimatch・glob の新しい脆弱性を Dependabot も npm audit fix も直せず、
// main の Test・Nightly が赤のままになった（#352・#353）。overrides の下限を自動で上げる計算をここで確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareVersions, parseCaret, planOverrideBumps, vulnerableNames } from "../scripts/lib/auditFix.mjs";

test("parseCaret: ^x.y.z だけを読む。それ以外の書き方・文字列でないものは null", () => {
  assert.deepEqual(parseCaret("^11.0.4"), { major: 11, version: "11.0.4" });
  assert.deepEqual(parseCaret(" ^6.16.1 "), { major: 6, version: "6.16.1" });
  for (const s of ["11.0.4", "~11.0.4", ">=11", "^11", "^11.0.4-beta.1", 11, undefined, { ".": "^1.0.0" }]) {
    assert.equal(parseCaret(s), null, String(s));
  }
});

test("compareVersions: 数として比べる（11.0.10 は 11.0.9 より新しい）", () => {
  assert.ok(compareVersions("11.0.10", "11.0.9") > 0);
  assert.ok(compareVersions("11.0.4", "11.1.0") < 0);
  assert.ok(compareVersions("12.0.0", "11.9.9") > 0);
  assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
  assert.equal(compareVersions("1.2", "1.2.0"), 0);
});

test("planOverrideBumps: overrides にある名前だけ、同じメジャーの最新版を下限にする", () => {
  /** @type {Array<[string, number]>} */
  const asked = [];
  const latest = (/** @type {string} */ name, /** @type {number} */ major) => {
    asked.push([name, major]);
    return { minimatch: "11.0.10", glob: "14.0.7" }[name] ?? null;
  };
  const r = planOverrideBumps(["minimatch", "glob", "cross-spawn", "minimatch"], { minimatch: "^11.0.1", glob: "^14.0.2", qs: "^6.16.1" }, latest);
  assert.deepEqual(r.bumps, [
    { name: "minimatch", from: "^11.0.1", to: "^11.0.10" },
    { name: "glob", from: "^14.0.2", to: "^14.0.7" },
  ]);
  assert.deepEqual(r.manual, []);
  assert.deepEqual(asked, [["minimatch", 11], ["glob", 14]], "overrides に無い cross-spawn は npm view しない・同じ名前は1回");
});

test("planOverrideBumps: ^ 以外・新しい版が無い・最新が今の下限と同じものは人に回す（メジャーは上げない）", () => {
  const latest = (/** @type {string} */ name) => ({ a: "2.0.0", c: "3.1.0" })[name] ?? null;
  const r = planOverrideBumps(["a", "b", "c", "d"], { a: "2.0.0", b: "^1.0.0", c: "^3.1.0", d: "~4.0.0" }, latest);
  assert.deepEqual(r.bumps, []);
  assert.deepEqual(r.manual, ["a", "b", "c", "d"]);
});

test("planOverrideBumps: overrides が無くても落ちない", () => {
  assert.deepEqual(planOverrideBumps(["x"], /** @type {any} */ (undefined), () => "1.0.0"), { bumps: [], manual: [] });
});

test("vulnerableNames: npm audit --json の vulnerabilities から名前を出す。形が違えば投げる（黙って通さない）", () => {
  assert.deepEqual(vulnerableNames({ vulnerabilities: { glob: { name: "glob" }, c8: {} } }), ["glob", "c8"]);
  assert.deepEqual(vulnerableNames({ vulnerabilities: {} }), []);
  assert.throws(() => vulnerableNames({ error: { code: "ENOLOCK" } }), /vulnerabilities/);
  assert.throws(() => vulnerableNames(null), /vulnerabilities/);
});
