import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateEligibility } from "../src/licenses/construction/eligibility/engine.js";
import { getPrefectureRules } from "../src/licenses/construction/eligibility/prefectureRules.js";
import { checkSaitamaProcedure } from "../src/licenses/construction/eligibility/prefectures/saitama.js";
import { buildSampleApplicantProfile } from "../scripts/sampleProfile.js";

test("埼玉県の都道府県固有ルールは、engine を読み込んだ時点で登録されている", () => {
  assert.equal(getPrefectureRules("埼玉県"), checkSaitamaProcedure);
});

test("埼玉県: 共通5要件に確認事項が1件加わり、合否は変わらない", () => {
  const profile = buildSampleApplicantProfile();
  profile.prefecture = "埼玉県";
  const result = evaluateEligibility(profile);
  assert.equal(result.checks.length, 6);
  assert.equal(result.eligible, true);
  const saitama = result.checks.find((c) => c.key === "saitamaProcedure");
  assert.ok(saitama);
  assert.equal(saitama.passed, true);
  assert.match(saitama.reasons[0], /建設管理課/);
  assert.ok(saitama.warnings.some((w) => w.includes("収入証紙は使えない")));
  assert.ok(saitama.warnings.some((w) => w.includes("決算後4か月以内")));
});

test("埼玉県以外は確認事項を加えない", () => {
  const profile = buildSampleApplicantProfile();
  profile.prefecture = "東京都";
  assert.equal(evaluateEligibility(profile).checks.length, 5);
});
