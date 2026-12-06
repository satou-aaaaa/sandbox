import { test, expect } from "@playwright/test";

/**
 * 在留資格「技術・人文知識・国際業務」インテイクフォームの実ブラウザ経由での疎通確認（E2E・golden path。#294）。
 * e2e/keiei-jiko-shinsa-intake-form.spec.js と同じ位置づけ（要件の分岐網羅はユニットテストが担い、
 * ここでは入力→送信→結果画面、下書き保存→続きから入力の一連の操作が壊れていないかに限る）。
 */

test("技人国インテイクフォーム: 申請者情報を入力して送信すると、結果画面が表示される", async ({ page }) => {
  await page.goto("/gijinkoku");
  await expect(page.locator("h1")).toHaveText("在留資格「技術・人文知識・国際業務」 申請者情報インテイク");
  await expect(page.locator(".strong-notice")).toContainText("一次スクリーニングに過ぎません");

  await page.locator("#applicantName").fill("E2E Applicant");
  await page.locator("#companyName").fill("E2Eテスト株式会社");
  await page.locator("#companyCategory").selectOption("2");
  await page.locator("#educationLevel").selectOption("大学卒業以上");
  await page.locator("#majorOrExperienceField").fill("情報工学");
  await page.locator("#jobDescription").fill("ソフトウェア設計");
  await page.locator("#offeredSalaryAnnual").fill("4500000");
  await page.locator("#comparableJapaneseSalaryAnnual").fill("4000000");

  await page.getByRole("button", { name: "要件判定＋書類サマリーを生成する" }).click();

  await expect(page.locator("h1")).toContainText("要件判定結果 — E2E Applicant");
  await expect(page.locator("pre")).toContainText("一次スクリーニングに過ぎません");
  await expect(page.locator('a[href*="nintei-shinseisho.docx"]')).toBeVisible();
  await expect(page.getByRole("link", { name: "← 新しい申請者情報を入力する" })).toHaveAttribute("href", "/gijinkoku");
});

test("建設業許可インテイクフォームから技人国インテイクフォームへ遷移できる", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "→ 在留資格「技術・人文知識・国際業務」のインテイクフォームへ" }).click();
  await expect(page.locator("h1")).toHaveText("在留資格「技術・人文知識・国際業務」 申請者情報インテイク");
});

test("技人国インテイクフォーム: 下書きとして保存→一覧→続きから入力で、入力値が復元される", async ({ page }) => {
  // 手元ではサーバーと .e2e-tmp/drafts.json が使い回されるため、回ごとに別の名前にして行の取り違えを防ぐ。
  const draftName = `下書きE2E技人国-${Date.now()}`;
  await page.goto("/gijinkoku");
  await page.locator("#applicantName").fill(draftName);
  await page.locator("#applicationType").selectOption("henko");
  await page.locator("#currentStatusOfResidence").fill("留学");
  await page.locator("#isInternationalServiceCategory").check();
  await page.locator("#offeredSalaryAnnual").fill("100");

  await page.getByRole("button", { name: "下書きとして保存" }).click();
  await expect(page.locator(".saved-notice")).toBeVisible();

  await page.goto("/drafts");
  const draftRow = page.locator("tr", { hasText: draftName });
  await expect(draftRow).toContainText("在留資格「技術・人文知識・国際業務」");

  await draftRow.getByRole("link", { name: "続きから入力" }).click();
  await expect(page.locator("h1")).toHaveText("在留資格「技術・人文知識・国際業務」 申請者情報インテイク");
  await expect(page.locator("#applicantName")).toHaveValue(draftName);
  await expect(page.locator("#applicationType")).toHaveValue("henko");
  await expect(page.locator("#currentStatusOfResidence")).toHaveValue("留学");
  await expect(page.locator("#isInternationalServiceCategory")).toBeChecked();
  await expect(page.locator("#offeredSalaryAnnual")).toHaveValue("100");
});
