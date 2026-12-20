import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import http from "node:http";
import zlib from "node:zlib";

import { createServer, startServer } from "../src/web/server.js";
import { buildSampleApplicantProfile } from "../scripts/sampleProfile.js";
import { buildSampleKobutsuProfile } from "../scripts/sampleKobutsuProfile.js";
import { buildSampleNouchiTenyoProfile } from "../scripts/sampleNouchiTenyoProfile.js";
import { buildSampleInshokutenEigyoProfile } from "../scripts/sampleInshokutenEigyoProfile.js";
import { buildSampleSanpaiProfile } from "../scripts/sampleSanpaiProfile.js";
import { buildSampleMinpakuProfile } from "../scripts/sampleMinpakuProfile.js";
import { buildSampleKeieiJikoShinsaProfile, buildSampleClientWithConstruction } from "../scripts/sampleKeieiJikoShinsaProfile.js";
import { buildSampleGijinkokuProfile } from "../scripts/sampleGijinkokuProfile.js";
import { buildSampleTokuteiGinouProfile } from "../scripts/sampleTokuteiGinouProfile.js";
import { TOKUTEI_GINOU_SCREENING_NOTICE } from "../src/licenses/tokutei-ginou/eligibility/disclaimer.js";
import { GIJINKOKU_SCREENING_NOTICE } from "../src/licenses/gijinkoku/eligibility/disclaimer.js";
import { saveClients } from "../src/core/reminders/clientStore.js";
import { upsertDraft, loadDrafts } from "../src/web/draftStore.js";

/** テスト用にランダムポートでサーバーを起動し、baseURLを返す。 */
async function startTestServer() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kensetsu-kyoka-toolkit-web-test-"));
  const outDir = path.join(tmpDir, "out");
  const clientsPath = path.join(tmpDir, "clients.json");
  const draftsPath = path.join(tmpDir, "drafts.json");
  const server = createServer({ outDir, clientsPath, draftsPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    outDir,
    clientsPath,
    draftsPath,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(tmpDir, { recursive: true, force: true });
    },
  };
}

test("GET / はインテイクフォームのHTMLを返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /申請者情報インテイク/);
    assert.match(html, /id="applicantForm"/);
  } finally {
    await ctx.close();
  }
});

test("POST /submit は判定結果と書類ダウンロードリンクを含む結果画面を返す", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleApplicantProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /5要件すべて充足/); // サンプルデータは全要件を満たすように作られている
    assert.match(html, /\/download\/[^"]+\/youshiki1\.docx/);

    // 実際に9ファイル（7様式＋様式第二号の罫線版＋申請先・手数料の案内）のdocxがディスクに生成されていることを確認する。
    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 9); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
    assert.ok(files.includes("youshiki2-form.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /submit の判定結果は評価エンジン・書類生成モジュールと一致する（不合格ケース）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleApplicantProfile();
    profile.kekkaku.isBoryokudanMemberOrWithin5Years = true; // 欠格要件に該当させる
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const html = await res.text();
    assert.match(html, /未充足の要件があります/);
  } finally {
    await ctx.close();
  }
});

test("GET /kobutsu は古物商許可インテイクフォームのHTMLを返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/kobutsu`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /古物商許可 申請者情報インテイク/);
    assert.match(html, /id="kobutsuForm"/);
  } finally {
    await ctx.close();
  }
});

test("POST /kobutsu/submit は判定結果と書類ダウンロードリンクを含む結果画面を返す（建設業許可とは異なる判定文言を使う）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleKobutsuProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/kobutsu/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 要件を充足/); // 建設業許可の「5要件すべて充足」ではなく古物商許可専用の文言
    assert.match(html, /\/download\/[^"]+\/shinseisho\.docx/);
    assert.match(html, /href="\/kobutsu"/); // 「新しい申請者情報を入力する」リンクは/kobutsuへ戻る

    // 実際に3様式分のdocxがディスクに生成されていることを確認する。
    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 4); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /kobutsu/submit の判定結果は評価エンジンと一致する（不合格ケース）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleKobutsuProfile();
    profile.kekkaku.isAddressUnknown = true; // 欠格事由に該当させる
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/kobutsu/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const html = await res.text();
    assert.match(html, /未充足の要件があります/);
  } finally {
    await ctx.close();
  }
});

test("POST /kobutsu/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/kobutsu/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("GET /nouchi-tenyo は農地転用許可インテイクフォームのHTMLを返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/nouchi-tenyo`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /農地転用許可 申請者情報インテイク/);
    assert.match(html, /id="nouchiTenyoForm"/);
  } finally {
    await ctx.close();
  }
});

test("POST /nouchi-tenyo/submit は判定結果と書類ダウンロードリンクを含む結果画面を返す", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleNouchiTenyoProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/nouchi-tenyo/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 要件を充足/);
    assert.match(html, /\/download\/[^"]+\/shinseisho\.docx/);
    assert.match(html, /href="\/nouchi-tenyo"/); // 「新しい申請者情報を入力する」リンクは/nouchi-tenyoへ戻る

    // 実際に2様式分のdocxがディスクに生成されていることを確認する。
    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 3); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /nouchi-tenyo/submit の判定結果は評価エンジンと一致する（不合格ケース）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleNouchiTenyoProfile();
    profile.ricchiKijun = { nouchiKubun: "農用地区域内農地" }; // 立地基準を不合格にする
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/nouchi-tenyo/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const html = await res.text();
    assert.match(html, /未充足の要件があります/);
  } finally {
    await ctx.close();
  }
});

test("POST /nouchi-tenyo/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/nouchi-tenyo/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("GET /inshokuten-eigyo は飲食店営業許可インテイクフォームのHTMLを返す（#290）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/inshokuten-eigyo`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /飲食店営業許可 申請者情報インテイク/);
    assert.match(html, /id="inshokutenEigyoForm"/);
    assert.match(html, /name="licenseCategory" value="inshokuten-eigyo"/);
    // HACCPは許可要件ではないため入力欄を置かない（eligibility/types.js冒頭の注記）。
    assert.doesNotMatch(html, /HACCP/);
    // 資格欄は触らずに送っても資格ありにならないよう「未定」が初期値（先頭）。
    assert.match(html, /<select id="qualificationType">\s*<option value="未定">/);
    assert.match(html, /id="storeAddress" required/);
    assert.match(html, /id="municipalityName" value="川越市" required/);
    assert.match(html, /id="sinkCount" min="0" step="1" required/);
  } finally {
    await ctx.close();
  }
});

test("POST /inshokuten-eigyo/submit は判定結果・人手確認の文言・書類ダウンロードリンクを含む結果画面を返す（#290）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleInshokutenEigyoProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/inshokuten-eigyo/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 要件を充足/);
    assert.match(html, /登録行政書士/);
    assert.match(html, /\/download\/[^"]+\/shinseisho-summary\.docx/);
    assert.match(html, /\/download\/[^"]+\/tenpu-checklist\.docx/);
    assert.match(html, /href="\/inshokuten-eigyo"/); // 「新しい申請者情報を入力する」リンクは/inshokuten-eigyoへ戻る

    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 3); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /inshokuten-eigyo/submit の判定結果は評価エンジンと一致する（不合格ケース）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleInshokutenEigyoProfile();
    profile.shisetsu.hasNonTouchHandwashing = false; // 施設基準を不合格にする
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/inshokuten-eigyo/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const html = await res.text();
    assert.match(html, /未充足の要件があります/);
  } finally {
    await ctx.close();
  }
});

test("POST /inshokuten-eigyo/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/inshokuten-eigyo/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("GET /sanpai は産業廃棄物収集運搬業許可インテイクフォームのHTMLを返す（#291）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/sanpai`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /産業廃棄物収集運搬業許可 申請者情報インテイク/);
    assert.match(html, /id="sanpaiForm"/);
    assert.match(html, /name="licenseCategory" value="sanpai"/);
    assert.match(html, /id="completionDateIso" required/);
    assert.match(html, /id="plannedApplicationDateIso" required/);
    assert.match(html, /id="latestNetAssets" step="1" required/);
  } finally {
    await ctx.close();
  }
});

test("POST /sanpai/submit は判定結果・人手確認の文言・書類ダウンロードリンクを含む結果画面を返す（#291）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleSanpaiProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/sanpai/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 要件を充足/);
    assert.match(html, /登録行政書士/);
    assert.match(html, /\/download\/[^"]+\/shinseisho\.docx/);
    assert.match(html, /\/download\/[^"]+\/jigyokeikakusho\.docx/);
    assert.match(html, /href="\/sanpai"/);

    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 3); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /sanpai/submit の判定結果は評価エンジンと一致する（不合格ケース）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleSanpaiProfile();
    profile.kekkaku.isBoryokudanRelated = true; // 欠格事由に該当させる
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const res = await fetch(`${ctx.baseUrl}/sanpai/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const html = await res.text();
    assert.match(html, /未充足の要件があります/);
  } finally {
    await ctx.close();
  }
});

test("POST /sanpai/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/sanpai/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

async function postMinpaku(ctx, profile) {
  const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
  return fetch(`${ctx.baseUrl}/minpaku/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

test("GET /minpaku は住宅宿泊事業（民泊）届出インテイクフォームのHTMLを返す（#292）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/minpaku`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /住宅宿泊事業（民泊）届出 届出者情報インテイク/);
    assert.match(html, /id="minpakuForm"/);
    assert.match(html, /name="licenseCategory" value="minpaku"/);
    assert.match(html, /登録行政書士/);
  } finally {
    await ctx.close();
  }
});

test("POST /minpaku/submit は準備状況・人手確認の文言・書類ダウンロードリンクを含む結果画面を返す（#292）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await postMinpaku(ctx, buildSampleMinpakuProfile());
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 準備が整っています/);
    assert.match(html, /登録行政書士/);
    assert.match(html, /\/download\/[^"]+\/todokedesho\.docx/);
    assert.match(html, /\/download\/[^"]+\/seiyakusho\.docx/);
    assert.match(html, /\/download\/[^"]+\/checklist\.docx/);
    assert.match(html, /href="\/minpaku"/);

    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 4); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /minpaku/submit の結果は評価エンジンと一致する（欠格事由・未取得の書類）", async () => {
  const ctx = await startTestServer();
  try {
    const kekkakuProfile = buildSampleMinpakuProfile();
    kekkakuProfile.kekkaku.isBoryokudanRelated = true;
    assert.match(await (await postMinpaku(ctx, kekkakuProfile)).text(), /未充足の項目があります/);

    const docProfile = buildSampleMinpakuProfile();
    docProfile.requiredDocuments[2].obtained = false;
    const html = await (await postMinpaku(ctx, docProfile)).text();
    assert.match(html, /未充足の項目があります/);
    assert.match(html, /消防法令適合通知書が未取得です/);
  } finally {
    await ctx.close();
  }
});

test("POST /minpaku/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/minpaku/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

async function postKeieiJikoShinsa(ctx, profile) {
  const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
  return fetch(`${ctx.baseUrl}/keiei-jiko-shinsa/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

test("GET /keiei-jiko-shinsa は経審インテイクフォームを返し、建設業許可を持つクライアントだけを申請者の選択肢に出す（#293）", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [
        buildSampleClientWithConstruction(),
        { clientName: "サンプル古物商", licenses: [{ licenseId: "古物-1", licenseCategory: "kobutsu", grantDateIso: "2025-01-01" }] },
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/keiei-jiko-shinsa`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /経営事項審査（経審） 申請者情報インテイク/);
    assert.match(html, /id="keieiJikoShinsaForm"/);
    assert.match(html, /name="licenseCategory" value="keiei-jiko-shinsa"/);
    assert.match(html, /登録行政書士/);
    assert.match(html, /<option value="サンプル建設株式会社"><\/option>/);
    assert.doesNotMatch(html, /<option value="サンプル古物商">/);
  } finally {
    await ctx.close();
  }
});

test("POST /keiei-jiko-shinsa/submit は既存クライアントの建設業許可を見て、準備状況・書類ダウンロードリンクを含む結果画面を返す（#293）", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients([buildSampleClientWithConstruction()], ctx.clientsPath);
    const res = await postKeieiJikoShinsa(ctx, buildSampleKeieiJikoShinsaProfile());
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 準備が整っています/);
    assert.match(html, /登録行政書士/);
    assert.match(html, /評点（X1〜W・総合評定値P）は本ツールでは計算していません/);
    assert.match(html, /\/download\/[^"]+\/keieikibo-hyouka\.docx/);
    assert.match(html, /\/download\/[^"]+\/keieijoukyou-bunseki\.docx/);
    assert.match(html, /\/download\/[^"]+\/checklist\.docx/);
    assert.match(html, /href="\/keiei-jiko-shinsa"/);

    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const files = await fs.readdir(path.join(ctx.outDir, sessions[0]));
    assert.equal(files.length, 4); // 様式＋申請先・手数料の案内（ADR-0022）
    assert.ok(files.includes("jurisdiction-guide.docx"));
  } finally {
    await ctx.close();
  }
});

test("POST /keiei-jiko-shinsa/submit: 申請者が未登録のクライアントなら、建設業許可が無いとして未充足になる（#293）", async () => {
  const ctx = await startTestServer();
  try {
    const html = await (await postKeieiJikoShinsa(ctx, buildSampleKeieiJikoShinsaProfile())).text();
    assert.match(html, /未充足の項目があります/);
    assert.match(html, /建設業許可（licenseCategory: &quot;construction&quot;）を保有していません|建設業許可（licenseCategory: "construction"）を保有していません/);
  } finally {
    await ctx.close();
  }
});

test("POST /keiei-jiko-shinsa/submit の結果は評価エンジンと一致する（Y未受領・入力の不足）", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients([buildSampleClientWithConstruction()], ctx.clientsPath);
    const yProfile = buildSampleKeieiJikoShinsaProfile();
    yProfile.yBunsekiStatus = "申請中";
    assert.match(await (await postKeieiJikoShinsa(ctx, yProfile)).text(), /未充足の項目があります/);

    const x2Profile = buildSampleKeieiJikoShinsaProfile();
    delete (/** @type {any} */ (x2Profile.x2)).latestNetAssets;
    const html = await (await postKeieiJikoShinsa(ctx, x2Profile)).text();
    assert.match(html, /未充足の項目があります/);
    assert.match(html, /直近期の自己資本額が未入力です/);
  } finally {
    await ctx.close();
  }
});

test("POST /keiei-jiko-shinsa/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/keiei-jiko-shinsa/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

/**
 * docx（zip）から word/document.xml の本文を取り出す（テスト用の最小限のzip読み取り。
 * セントラルディレクトリから位置と圧縮サイズを読み、deflate なら展開する）。
 * @param {Buffer} buf
 * @returns {string}
 */
function readDocxDocumentXml(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const compressedSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    if (name === "word/document.xml") {
      const start = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
      const data = buf.subarray(start, start + compressedSize);
      return (method === 8 ? zlib.inflateRawSync(data) : data).toString("utf8");
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error("word/document.xml が見つかりません");
}

async function postGijinkoku(ctx, profile) {
  const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
  return fetch(`${ctx.baseUrl}/gijinkoku/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

test("GET /gijinkoku は技人国インテイクフォームを返し、強調文言を表示する（#294）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/gijinkoku`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /在留資格「技術・人文知識・国際業務」 申請者情報インテイク/);
    assert.match(html, /id="gijinkokuForm"/);
    assert.match(html, /name="licenseCategory" value="gijinkoku"/);
    assert.match(html, /登録行政書士/);
    assert.ok(html.includes(GIJINKOKU_SCREENING_NOTICE));
  } finally {
    await ctx.close();
  }
});

test("POST /gijinkoku/submit は判定結果と書類リンクを返し、結果画面と生成docxのすべてに強調文言が入る（新規招へい。#294）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await postGijinkoku(ctx, buildSampleGijinkokuProfile());
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 要件を充足/);
    assert.match(html, /登録行政書士/);
    assert.ok(html.includes(GIJINKOKU_SCREENING_NOTICE));
    assert.match(html, /\/download\/[^"]+\/nintei-shinseisho\.docx/);
    assert.doesNotMatch(html, /henko-shinseisho\.docx/);
    assert.match(html, /\/download\/[^"]+\/checklist\.docx/);
    assert.match(html, /href="\/gijinkoku"/);

    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const dir = path.join(ctx.outDir, sessions[0]);
    for (const name of ["nintei-shinseisho.docx", "checklist.docx"]) {
      const xml = readDocxDocumentXml(await fs.readFile(path.join(dir, name)));
      assert.ok(xml.includes(GIJINKOKU_SCREENING_NOTICE), `${name} に強調文言が無い`);
    }
  } finally {
    await ctx.close();
  }
});

test("POST /gijinkoku/submit: 現に有する在留資格があれば在留資格変更許可申請書を出す（入管法20条・#294）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleGijinkokuProfile();
    profile.currentStatusOfResidence = "留学";
    const html = await (await postGijinkoku(ctx, profile)).text();
    assert.match(html, /\/download\/[^"]+\/henko-shinseisho\.docx/);
    assert.doesNotMatch(html, /nintei-shinseisho\.docx/);
    const sessions = await fs.readdir(ctx.outDir);
    const xml = readDocxDocumentXml(await fs.readFile(path.join(ctx.outDir, sessions[0], "henko-shinseisho.docx")));
    assert.ok(xml.includes(GIJINKOKU_SCREENING_NOTICE));
  } finally {
    await ctx.close();
  }
});

test("POST /gijinkoku/submit の結果は評価エンジンと一致する（報酬が比較水準を下回る）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleGijinkokuProfile();
    profile.hoshu.offeredSalaryAnnual = 3_000_000;
    const html = await (await postGijinkoku(ctx, profile)).text();
    assert.match(html, /× 未充足の要件があります/);
    assert.match(html, /提示年収が比較水準を下回っています/);
  } finally {
    await ctx.close();
  }
});

test("POST /gijinkoku/submit: 報酬が未入力なら判定せず400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const profile = /** @type {any} */ (buildSampleGijinkokuProfile());
    delete profile.hoshu.offeredSalaryAnnual;
    const res = await postGijinkoku(ctx, profile);
    assert.equal(res.status, 400);
    assert.match(await res.text(), /報酬（提示する年収・日本人の年収水準）が未入力です/);
  } finally {
    await ctx.close();
  }
});

test("POST /gijinkoku/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/gijinkoku/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=gijinkokuで保存すると技人国として記録され、続きから入力すると技人国フォームが開く（#294）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleGijinkokuProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile), licenseCategory: "gijinkoku", draftId: "" });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "gijinkoku");

    const listHtml = await (await fetch(`${ctx.baseUrl}/drafts`)).text();
    assert.match(listHtml, /在留資格「技術・人文知識・国際業務」/);

    const reopenHtml = await (await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`)).text();
    assert.match(reopenHtml, /在留資格「技術・人文知識・国際業務」 申請者情報インテイク/);
    assert.match(reopenHtml, new RegExp(`"applicantName":"${profile.applicantName}"`));
  } finally {
    await ctx.close();
  }
});

async function postTokuteiGinou(ctx, profile) {
  const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
  return fetch(`${ctx.baseUrl}/tokutei-ginou/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

test("GET /tokutei-ginou は特定技能インテイクフォームを返し、強調文言を表示する（#295）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/tokutei-ginou`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /在留資格「特定技能」（1号） 申請者情報インテイク/);
    assert.match(html, /id="tokuteiGinouForm"/);
    assert.match(html, /name="licenseCategory" value="tokutei-ginou"/);
    assert.match(html, /登録行政書士/);
    assert.ok(html.includes(TOKUTEI_GINOU_SCREENING_NOTICE));
  } finally {
    await ctx.close();
  }
});

test("POST /tokutei-ginou/submit は判定結果と書類リンクを返し、入力・結果・生成docxのすべてに強調文言が入る（#295）", async () => {
  const ctx = await startTestServer();
  try {
    const res = await postTokuteiGinou(ctx, buildSampleTokuteiGinouProfile());
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /要件判定結果/);
    assert.match(html, /○ 要件を充足/);
    assert.ok(html.includes(TOKUTEI_GINOU_SCREENING_NOTICE));
    assert.match(html, /\/download\/[^"]+\/nintei-shinseisho\.docx/);
    assert.doesNotMatch(html, /henko-shinseisho\.docx/);
    assert.match(html, /\/download\/[^"]+\/shien-keikakusho\.docx/);
    assert.match(html, /\/download\/[^"]+\/checklist\.docx/);
    assert.match(html, /href="\/tokutei-ginou"/);

    const sessions = await fs.readdir(ctx.outDir);
    assert.equal(sessions.length, 1);
    const dir = path.join(ctx.outDir, sessions[0]);
    for (const name of ["nintei-shinseisho.docx", "shien-keikakusho.docx", "checklist.docx"]) {
      const xml = readDocxDocumentXml(await fs.readFile(path.join(dir, name)));
      assert.ok(xml.includes(TOKUTEI_GINOU_SCREENING_NOTICE), `${name} に強調文言が無い`);
    }
  } finally {
    await ctx.close();
  }
});

test("POST /tokutei-ginou/submit: 現に有する在留資格があれば在留資格変更許可申請書を出す（入管法20条・#295）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleTokuteiGinouProfile();
    profile.currentStatusOfResidence = "技能実習";
    const html = await (await postTokuteiGinou(ctx, profile)).text();
    assert.match(html, /henko-shinseisho\.docx/);
    assert.doesNotMatch(html, /nintei-shinseisho\.docx/);
  } finally {
    await ctx.close();
  }
});

test("POST /tokutei-ginou/submit の結果は評価エンジンと一致する（技能試験に不合格）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleTokuteiGinouProfile();
    profile.ginouShiken.hasPassedSkillTest = false;
    const html = await (await postTokuteiGinou(ctx, profile)).text();
    assert.match(html, /× 未充足の要件があります/);
  } finally {
    await ctx.close();
  }
});

test("POST /tokutei-ginou/submit: 報酬が未入力なら判定せず400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const profile = /** @type {any} */ (buildSampleTokuteiGinouProfile());
    delete profile.shozokuKikanKijun.offeredSalaryAnnual;
    const res = await postTokuteiGinou(ctx, profile);
    assert.equal(res.status, 400);
    assert.match(await res.text(), /報酬/);
  } finally {
    await ctx.close();
  }
});

test("POST /tokutei-ginou/submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/tokutei-ginou/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=tokutei-ginouで保存すると特定技能として記録され、続きから入力すると特定技能フォームが開く（#295）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleTokuteiGinouProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile), licenseCategory: "tokutei-ginou", draftId: "" });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "tokutei-ginou");

    const listHtml = await (await fetch(`${ctx.baseUrl}/drafts`)).text();
    assert.match(listHtml, /在留資格「特定技能」（1号）/);

    const reopenHtml = await (await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`)).text();
    assert.match(reopenHtml, /在留資格「特定技能」（1号） 申請者情報インテイク/);
    assert.match(reopenHtml, new RegExp(`"applicantName":"${profile.applicantName}"`));
  } finally {
    await ctx.close();
  }
});

test("生成されたdocxをダウンロードでき、有効なzip（docx）である", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleApplicantProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile) });
    const submitRes = await fetch(`${ctx.baseUrl}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const html = await submitRes.text();
    const match = html.match(/href="(\/download\/[^"]+\/youshiki1\.docx)"/);
    assert.ok(match, "youshiki1.docx へのダウンロードリンクが見つかりません");

    const downloadRes = await fetch(`${ctx.baseUrl}${match[1]}`);
    assert.equal(downloadRes.status, 200);
    const buffer = Buffer.from(await downloadRes.arrayBuffer());
    assert.equal(buffer[0], 0x50); // "P"
    assert.equal(buffer[1], 0x4b); // "K"
  } finally {
    await ctx.close();
  }
});

test("/download はディレクトリトラバーサルを拒否する", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/download/${encodeURIComponent("../../etc/passwd")}`);
    assert.equal(res.status, 403);
  } finally {
    await ctx.close();
  }
});

test("/download は存在しないファイルなら404を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/download/no-such-session/youshiki1.docx`);
    assert.equal(res.status, 404);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("POST /submit で profileJson が無ければ400を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "",
    });
    assert.equal(res.status, 400);
  } finally {
    await ctx.close();
  }
});

test("POST /submit で profileJson が不正なJSONなら400を返す（サーバーが落ちない）", async () => {
  const ctx = await startTestServer();
  try {
    const body = new URLSearchParams({ profileJson: "{this is not json" });
    const res = await fetch(`${ctx.baseUrl}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 400);

    // サーバーが引き続き正常応答できることを確認する。
    const followUp = await fetch(`${ctx.baseUrl}/`);
    assert.equal(followUp.status, 200);
  } finally {
    await ctx.close();
  }
});

test("POST /submit はリクエストボディが上限サイズ(5MB)を超えると接続を切断する（DoS対策）", async () => {
  const ctx = await startTestServer();
  try {
    // MAX_BODY_BYTES（5MB）を超える巨大なボディを送る。
    const hugeBody = "profileJson=" + "a".repeat(6 * 1024 * 1024);
    await assert.rejects(() =>
      fetch(`${ctx.baseUrl}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: hugeBody,
      })
    );

    // 切断後もサーバー自体は正常に動作し続けることを確認する。
    const followUp = await fetch(`${ctx.baseUrl}/`);
    assert.equal(followUp.status, 200);
  } finally {
    await ctx.close();
  }
});

test("存在しないパスは404を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/no-such-path`);
    assert.equal(res.status, 404);
  } finally {
    await ctx.close();
  }
});

test("startServer: ランダムポート（0指定）でリッスンし、実際にリクエストへ応答できる", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kensetsu-kyoka-toolkit-startserver-test-"));
  const server = startServer({
    port: 0,
    outDir: path.join(tmpDir, "out"),
    clientsPath: path.join(tmpDir, "clients.json"),
    draftsPath: path.join(tmpDir, "drafts.json"),
  });
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("`node src/web/server.js` として直接実行するとPORT環境変数のポートで実際に起動する（エントリポイント分岐の網羅）", async () => {
  // createServer/startServerを単体でimportして呼ぶ既存のテストとは異なり、
  // `npm run web` が実際に使うエントリポイント（ファイル末尾の自己実行ガード）
  // 自体を、子プロセスとして本当に起動することで検証する。
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "kensetsu-kyoka-toolkit-direct-exec-test-"));
  const port = 39812;
  const serverPath = path.resolve("src/web/server.js");
  const child = spawn(process.execPath, [serverPath], {
    cwd: tmpDir, // 既定のdata/・out/相対パスが実プロジェクトを汚さないよう隔離する
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  try {
    await new Promise((resolve, reject) => {
      let output = "";
      const timer = setTimeout(() => reject(new Error("タイムアウト: 起動メッセージが出力されませんでした")), 10000);
      const onData = (chunk) => {
        output += chunk.toString();
        if (output.includes("起動しました")) {
          clearTimeout(timer);
          child.stdout.off("data", onData);
          resolve();
        }
      };
      child.stdout.on("data", onData);
      child.once("error", reject);
      child.once("exit", (code) => reject(new Error(`サーバープロセスが起動前に終了しました（code: ${code}）`)));
    });
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /申請者情報インテイク/);
  } finally {
    // Windowsではプロセスがcwdとして掴んでいるディレクトリを、終了前に
    // 削除しようとするとEBUSYになるため、終了を待ってから削除する。
    await new Promise((resolve) => {
      child.once("exit", resolve);
      child.kill();
    });
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("GET /reminders: クライアント未登録の場合はその旨を表示する", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/reminders`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /登録クライアント数: 0件/);
    assert.match(html, /対象のリマインドはありません/);
  } finally {
    await ctx.close();
  }
});

test("GET /reminders: data/clients.json相当のファイルに登録済みのクライアントを表示する", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [{ clientName: "テスト建設", licenses: [{ licenseId: "既定", grantDateIso: "2020-04-01" }] }],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders`);
    const html = await res.text();
    assert.match(html, /登録クライアント数: 1件/);
    assert.match(html, /テスト建設/);
    assert.match(html, /期限超過（至急確認してください）/); // 2020年許可なので期限超過のはず
  } finally {
    await ctx.close();
  }
});

test("GET /reminders: 連絡先メールアドレス登録済みのクライアントはメール下書きリンクが表示される", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [
        {
          clientName: "テスト建設",
          contactEmail: "info@example.com",
          licenses: [{ licenseId: "既定", grantDateIso: "2020-04-01" }],
        },
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders`);
    const html = await res.text();
    assert.match(html, /連絡が必要な件（メール下書きを開く）/);
    assert.match(html, /href="mailto:info@example\.com\?subject=/);
  } finally {
    await ctx.close();
  }
});

test("GET /reminders: 連絡先メールアドレス未登録の場合はメール下書きセクションを表示しない", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [{ clientName: "テスト建設", licenses: [{ licenseId: "既定", grantDateIso: "2020-04-01" }] }],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders`);
    const html = await res.text();
    assert.doesNotMatch(html, /連絡が必要な件（メール下書きを開く）/);
  } finally {
    await ctx.close();
  }
});

test("GET /reminders: 複数許可を持つクライアントのメール下書きリンクには許可IDを表示する（M7）", async () => {
  const ctx = await startTestServer();
  try {
    // 同じクライアントが2つの許可を持ち、どちらも期限超過（licenseIdが異なる
    // 以外は表示内容が同じ）になるようにする。リンク文言だけで区別できることを確認する。
    await saveClients(
      [
        {
          clientName: "テスト建設",
          contactEmail: "info@example.com",
          licenses: [
            { licenseId: "般-建築工事業", grantDateIso: "2015-04-01" },
            { licenseId: "般-電気工事業", grantDateIso: "2015-04-01" },
          ],
        },
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders`);
    const html = await res.text();
    assert.match(html, /テスト建設（許可: 般-建築工事業）/);
    assert.match(html, /テスト建設（許可: 般-電気工事業）/);
  } finally {
    await ctx.close();
  }
});

test("GET /reminders: クエリパラメータなしの場合は従来どおり全件を表示する（M7でも変更なし）", async () => {
  const ctx = await startTestServer();
  try {
    // 満了間近（30日以内）のクライアントと、まだ十分先（6ヶ月超）のクライアントを混在させる。
    await saveClients(
      [
        { clientName: "まもなく建設", licenses: [{ licenseId: "既定", grantDateIso: "2021-08-01" }] }, // 満了2026-07-31付近 → 期限超過寄り
        { clientName: "余裕建設", licenses: [{ licenseId: "既定", grantDateIso: "2030-01-01" }] }, // 満了はずっと先
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /登録クライアント数: 2件/);
    assert.match(html, /まもなく建設/);
    assert.match(html, /余裕建設/); // フィルタなしなので両方表示される
    assert.match(html, /<strong>すべて<\/strong>/); // 「すべて」がアクティブ表示
  } finally {
    await ctx.close();
  }
});

test("GET /reminders?range=overdue: 期限超過のクライアントのみ表示する", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [
        { clientName: "期限切れ建設", licenses: [{ licenseId: "既定", grantDateIso: "2015-04-01" }] }, // 満了はとっくに過ぎている
        { clientName: "余裕建設", licenses: [{ licenseId: "既定", grantDateIso: "2030-01-01" }] }, // 満了はずっと先
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders?range=overdue`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /期限切れ建設/);
    assert.doesNotMatch(html, /余裕建設/); // 期限超過ではないクライアントは表示されない
    assert.match(html, /<strong>期限超過<\/strong>/); // 「期限超過」がアクティブ表示
  } finally {
    await ctx.close();
  }
});

test("GET /reminders?range=6m-plus: 6ヶ月超のクライアントのみ表示する", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [
        { clientName: "期限切れ建設", licenses: [{ licenseId: "既定", grantDateIso: "2015-04-01" }] }, // 満了はとっくに過ぎている
        { clientName: "余裕建設", licenses: [{ licenseId: "既定", grantDateIso: "2030-01-01" }] }, // 満了はずっと先
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders?range=6m-plus`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /余裕建設/);
    assert.doesNotMatch(html, /期限切れ建設/);
    assert.match(html, /<strong>6ヶ月超<\/strong>/);
  } finally {
    await ctx.close();
  }
});

test("GET /reminders?range=不正な値: 不正な値はフォールバックして全件表示する", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [{ clientName: "テスト建設", licenses: [{ licenseId: "既定", grantDateIso: "2020-04-01" }] }],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/reminders?range=not-a-real-range`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /テスト建設/);
    assert.match(html, /<strong>すべて<\/strong>/); // 不正な値は「すべて」扱いにフォールバック
  } finally {
    await ctx.close();
  }
});

test("GET /clients.csv: 登録済みクライアントをCSVとして返す（1行＝1許可。M7・ADR-0008）", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients(
      [
        {
          clientName: "テスト建設",
          licenses: [
            { licenseId: "般-建築工事業", grantDateIso: "2024-04-01" },
            { licenseId: "特-とび土工工事業", licenseType: "特定", grantDateIso: "2025-06-01" },
          ],
        },
      ],
      ctx.clientsPath
    );
    const res = await fetch(`${ctx.baseUrl}/clients.csv`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/csv/);
    const text = await res.text();
    assert.match(text, /^clientName,licenseId,licenseCategory,licenseType,grantDateIso,fiscalYearEndIso,contactEmail/);
    assert.match(text, /テスト建設,般-建築工事業,construction,,2024-04-01/);
    assert.match(text, /テスト建設,特-とび土工工事業,construction,特定,2025-06-01/); // 2件目の許可も1行として出力される
  } finally {
    await ctx.close();
  }
});

test("GET /drafts: 下書きが無い場合はその旨を表示する", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/drafts`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /保存済みの下書きはありません/);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: 下書きを新規保存し、保存済み通知と共にフォームを再表示する", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleApplicantProfile();
    const body = new URLSearchParams({ profileJson: JSON.stringify(profile), draftId: "" });
    const res = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /下書きを保存しました/);
    // フォームの初期値は INITIAL_PROFILE として埋め込まれ、ブラウザ側JSで
    // 各inputへ反映される（SSRではvalue属性として出力しない設計のため、
    // 埋め込みJSONに正しい値が含まれることを確認する）。
    assert.match(html, /"applicantName":"サンプル建設株式会社"/);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].profile.applicantName, "サンプル建設株式会社");
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: 既存のdraftIdを指定すると新規作成せず上書き更新する", async () => {
  const ctx = await startTestServer();
  try {
    const first = await upsertDraft(buildSampleApplicantProfile(), undefined, undefined, ctx.draftsPath);
    const updatedProfile = { ...buildSampleApplicantProfile(), applicantName: "更新後の名前" };
    const body = new URLSearchParams({ profileJson: JSON.stringify(updatedProfile), draftId: first.id });
    await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].profile.applicantName, "更新後の名前");
  } finally {
    await ctx.close();
  }
});

test("GET /drafts/<id>: 下書きの内容でフォームを事前入力する", async () => {
  const ctx = await startTestServer();
  try {
    const record = await upsertDraft(buildSampleApplicantProfile(), undefined, undefined, ctx.draftsPath);
    const res = await fetch(`${ctx.baseUrl}/drafts/${record.id}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /"applicantName":"サンプル建設株式会社"/);
    assert.match(html, new RegExp(`id="draftId" value="${record.id}"`));
  } finally {
    await ctx.close();
  }
});

test("GET /drafts/<id>: 存在しない下書きは404を返す", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/drafts/no-such-id`);
    assert.equal(res.status, 404);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts/<id>/delete: 指定した下書きのみ削除する", async () => {
  const ctx = await startTestServer();
  try {
    const a = await upsertDraft(buildSampleApplicantProfile(), undefined, undefined, ctx.draftsPath);
    await upsertDraft({ ...buildSampleApplicantProfile(), applicantName: "B社" }, undefined, undefined, ctx.draftsPath);

    const res = await fetch(`${ctx.baseUrl}/drafts/${a.id}/delete`, { method: "POST" });
    assert.equal(res.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].profile.applicantName, "B社");
  } finally {
    await ctx.close();
  }
});

test("不正なHostヘッダーのリクエストは403で拒否する（DNS rebinding対策）", async () => {
  const ctx = await startTestServer();
  try {
    const { port } = new URL(ctx.baseUrl);
    const status = await new Promise((resolve, reject) => {
      const req = http.request(
        { host: "127.0.0.1", port, path: "/", headers: { Host: "evil.example" } },
        (res) => { res.resume(); resolve(res.statusCode); }
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(status, 403);
    const ok = await fetch(`http://localhost:${port}/`);
    assert.equal(ok.status, 200);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=kobutsuで保存すると古物商許可として記録され、続きから入力すると古物商フォームが開く（#73）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleKobutsuProfile();
    const body = new URLSearchParams({
      profileJson: JSON.stringify(profile),
      licenseCategory: "kobutsu",
      draftId: "",
    });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);
    const savedHtml = await saveRes.text();
    assert.match(savedHtml, /古物商許可 申請者情報インテイク/);
    assert.match(savedHtml, /下書きを保存しました/);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "kobutsu");

    const listRes = await fetch(`${ctx.baseUrl}/drafts`);
    const listHtml = await listRes.text();
    assert.match(listHtml, /古物商許可/);

    const reopenRes = await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`);
    assert.equal(reopenRes.status, 200);
    const reopenHtml = await reopenRes.text();
    assert.match(reopenHtml, /古物商許可 申請者情報インテイク/);
    assert.match(reopenHtml, /"applicantName":"山田 太郎"/);
  } finally {
    await ctx.close();
  }
});

test("他サイトのOriginからのPOSTは403で拒否し、同一OriginのPOSTは受理する", async () => {
  const ctx = await startTestServer();
  try {
    const body = new URLSearchParams({ companyName: "x" });
    const evil = await fetch(`${ctx.baseUrl}/drafts`, { method: "POST", body, headers: { Origin: "http://evil.example" } });
    assert.equal(evil.status, 403);
    const crossSite = await fetch(`${ctx.baseUrl}/drafts`, { method: "POST", body, headers: { "Sec-Fetch-Site": "cross-site" } });
    assert.equal(crossSite.status, 403);
    const same = await fetch(`${ctx.baseUrl}/drafts`, { method: "POST", body, headers: { Origin: ctx.baseUrl } });
    assert.notEqual(same.status, 403);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=nouchi-tenyoで保存すると農地転用許可として記録され、続きから入力すると農地転用フォームが開く（#73）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleNouchiTenyoProfile();
    const body = new URLSearchParams({
      profileJson: JSON.stringify(profile),
      licenseCategory: "nouchi-tenyo",
      draftId: "",
    });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "nouchi-tenyo");

    const reopenRes = await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`);
    const reopenHtml = await reopenRes.text();
    assert.match(reopenHtml, /農地転用許可 申請者情報インテイク/);
    assert.match(reopenHtml, /"applicantName":"サンプル建設株式会社"/);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=inshokuten-eigyoで保存すると飲食店営業許可として記録され、続きから入力すると飲食店営業フォームが開く（#290）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleInshokutenEigyoProfile();
    const body = new URLSearchParams({
      profileJson: JSON.stringify(profile),
      licenseCategory: "inshokuten-eigyo",
      draftId: "",
    });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "inshokuten-eigyo");

    const listHtml = await (await fetch(`${ctx.baseUrl}/drafts`)).text();
    assert.match(listHtml, /飲食店営業許可/);

    const reopenRes = await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`);
    const reopenHtml = await reopenRes.text();
    assert.match(reopenHtml, /飲食店営業許可 申請者情報インテイク/);
    assert.match(reopenHtml, /"applicantName":"サンプル太郎"/);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=sanpaiで保存すると産廃許可として記録され、続きから入力すると産廃フォームが開く（#291）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleSanpaiProfile();
    const body = new URLSearchParams({
      profileJson: JSON.stringify(profile),
      licenseCategory: "sanpai",
      draftId: "",
    });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "sanpai");

    const listHtml = await (await fetch(`${ctx.baseUrl}/drafts`)).text();
    assert.match(listHtml, /産業廃棄物収集運搬業許可/);

    const reopenRes = await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`);
    const reopenHtml = await reopenRes.text();
    assert.match(reopenHtml, /産業廃棄物収集運搬業許可 申請者情報インテイク/);
    assert.match(reopenHtml, /"applicantName":"サンプル運輸株式会社"/);
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=minpakuで保存すると民泊届出として記録され、続きから入力すると民泊フォームが開く（#292）", async () => {
  const ctx = await startTestServer();
  try {
    const profile = buildSampleMinpakuProfile();
    const body = new URLSearchParams({
      profileJson: JSON.stringify(profile),
      licenseCategory: "minpaku",
      draftId: "",
    });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "minpaku");

    const listHtml = await (await fetch(`${ctx.baseUrl}/drafts`)).text();
    assert.match(listHtml, /住宅宿泊事業（民泊）届出/);

    const reopenHtml = await (await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`)).text();
    assert.match(reopenHtml, /住宅宿泊事業（民泊）届出 届出者情報インテイク/);
    assert.match(reopenHtml, new RegExp(`"applicantName":"${profile.applicantName}"`));
  } finally {
    await ctx.close();
  }
});

test("POST /drafts: licenseCategory=keiei-jiko-shinsaで保存すると経審として記録され、続きから入力すると経審フォームが開く（#293）", async () => {
  const ctx = await startTestServer();
  try {
    await saveClients([buildSampleClientWithConstruction()], ctx.clientsPath);
    const profile = buildSampleKeieiJikoShinsaProfile();
    const body = new URLSearchParams({
      profileJson: JSON.stringify(profile),
      licenseCategory: "keiei-jiko-shinsa",
      draftId: "",
    });
    const saveRes = await fetch(`${ctx.baseUrl}/drafts`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    assert.equal(saveRes.status, 200);

    const drafts = await loadDrafts(ctx.draftsPath);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].licenseCategory, "keiei-jiko-shinsa");

    const listHtml = await (await fetch(`${ctx.baseUrl}/drafts`)).text();
    assert.match(listHtml, /経営事項審査（経審）/);

    const reopenHtml = await (await fetch(`${ctx.baseUrl}/drafts/${drafts[0].id}`)).text();
    assert.match(reopenHtml, /経営事項審査（経審） 申請者情報インテイク/);
    assert.match(reopenHtml, new RegExp(`"applicantName":"${profile.applicantName}"`));
    assert.match(reopenHtml, /<option value="サンプル建設株式会社"><\/option>/);
  } finally {
    await ctx.close();
  }
});

test("全レスポンスにセキュリティヘッダーを付与する", async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/`);
    assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
  } finally {
    await ctx.close();
  }
});

test("既存（licenseCategory未設定）の下書きは建設業許可フォームとして開く（後方互換）", async () => {
  const ctx = await startTestServer();
  try {
    const record = await upsertDraft(buildSampleApplicantProfile(), undefined, undefined, ctx.draftsPath);
    const res = await fetch(`${ctx.baseUrl}/drafts/${record.id}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /建設業許可 申請者情報インテイク/);
  } finally {
    await ctx.close();
  }
});
