import { test, expect } from "@playwright/test";

/**
 * 経営事項審査（経審）インテイクフォームの実ブラウザ経由での疎通確認（E2E・golden path。#293）。
 * e2e/minpaku-intake-form.spec.js と同じ位置づけ（要件の分岐網羅はユニットテストが担い、
 * ここでは入力→送信→結果画面、下書き保存→続きから入力の一連の操作が壊れていないかに限る）。
 * E2E のサーバーには既存クライアントが登録されていない前提のため、結果は
 * 「建設業許可が無い＝前提条件が未充足」になる（判定の中身はユニットテストで確かめる）。
 */

test("経審インテイクフォーム: 申請者情報を入力して送信すると、結果画面が表示される", async ({ page }) => {
  await page.goto("/keiei-jiko-shinsa");
  await expect(page.locator("h1")).toHaveText("経営事項審査（経審） 申請者情報インテイク");

  await page.locator("#applicantName").fill("E2Eテスト建設株式会社");
  await page.locator("#isKessanHenkoTodokeSubmitted").check();
  await page.locator("#targetGyoshu").fill("とび・土工工事業");
  await page.locator("#completedWork1").fill("120000000");
  await page.locator("#completedWork2").fill("135000000");
  await page.locator("#latestNetAssets").fill("50000000");
  await page.locator("#yBunsekiStatus").selectOption("結果受領済み");
  await page.locator(".staff-qualification").first().fill("1級土木施工管理技士");
  await page.locator(".staff-count").first().fill("2");
  await page.locator("#isSocialInsuranceEnrolled").selectOption("true");

  await page.getByRole("button", { name: "準備状況の確認＋書類サマリーを生成する" }).click();

  await expect(page.locator("h1")).toContainText("要件判定結果 — E2Eテスト建設株式会社");
  await expect(page.locator('a[href*="/download/"]').first()).toBeVisible();
  await expect(page.getByRole("link", { name: "← 新しい申請者情報を入力する" })).toHaveAttribute("href", "/keiei-jiko-shinsa");
});

test("建設業許可インテイクフォームから経審インテイクフォームへ遷移できる", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "→ 経営事項審査（経審）のインテイクフォームへ" }).click();
  await expect(page.locator("h1")).toHaveText("経営事項審査（経審） 申請者情報インテイク");
});

test("経審インテイクフォーム: 下書きとして保存→一覧→続きから入力で、入力値が復元される", async ({ page }) => {
  // 手元ではサーバーと .e2e-tmp/drafts.json が使い回されるため、回ごとに別の名前にして行の取り違えを防ぐ。
  const draftName = `下書きE2E経審-${Date.now()}`;
  await page.goto("/keiei-jiko-shinsa");
  await page.locator("#applicantName").fill(draftName);
  await page.locator("#yBunsekiStatus").selectOption("申請中");
  await page.locator("#isKessanHenkoTodokeSubmitted").check();
  await page.locator("#completedWork1").fill("100");

  await page.getByRole("button", { name: "下書きとして保存" }).click();
  await expect(page.locator(".saved-notice")).toBeVisible();

  await page.goto("/drafts");
  const draftRow = page.locator("tr", { hasText: draftName });
  await expect(draftRow).toContainText("経営事項審査（経審）");

  await draftRow.getByRole("link", { name: "続きから入力" }).click();
  await expect(page.locator("h1")).toHaveText("経営事項審査（経審） 申請者情報インテイク");
  await expect(page.locator("#applicantName")).toHaveValue(draftName);
  await expect(page.locator("#yBunsekiStatus")).toHaveValue("申請中");
  await expect(page.locator("#isKessanHenkoTodokeSubmitted")).toBeChecked();
  await expect(page.locator("#completedWork1")).toHaveValue("100");
});
