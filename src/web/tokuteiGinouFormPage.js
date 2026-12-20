/**
 * 在留資格「特定技能」（1号）のインテイク用Webフォーム（画面）。
 *
 * 技人国の`gijinkokuFormPage.js`と同じ設計方針を踏襲する（#295。親Issue #233 の着手順 6/6）。
 * - フレームワーク・ビルドステップは導入しない（NFR-1）。素のHTML/CSS/JSのみ。
 * - フォームの値は送信直前にブラウザ側のJavaScriptで`TokuteiGinouApplicantProfile`型と
 *   同じ構造のJSONに組み立て、hiddenフィールド経由で通常のPOSTとして送信する（ADR-0002）。
 *   判定は既存の`eligibility/`をサーバー側で呼び、画面側では再実装しない。
 * - 専門性・リスクが高い分野のため、本モジュール専用の強調文言
 *   （`TOKUTEI_GINOU_SCREENING_NOTICE`。NFR-T2）を入力画面にも表示する
 *   （結果画面は判定レポート、生成docxは各様式が同じ文言を含む）。
 * - 特定産業分野（`fieldKey`）は分野レジストリの登録分野から選ばせる。
 * - 外国人本人の旅券番号等の識別情報は入力させない（NFR-T1。型に無い項目は持たない）。
 * - 通信は常にローカルホスト内で完結する（NFR-4: 外部送信をしない）。
 * - 下書き保存機能（`/drafts`）は他の許可種別と共通の`draftStore.js`を使う。
 */
import { escapeHtml } from "./htmlUtils.js";
import { TOKUTEI_GINOU_SCREENING_NOTICE } from "../licenses/tokutei-ginou/eligibility/disclaimer.js";
import { listFields } from "../licenses/tokutei-ginou/eligibility/fieldRegistry.js";
import { MANDATORY_SUPPORT_LABELS } from "../licenses/tokutei-ginou/eligibility/shienTaisei.js";

/**
 * 特定技能のインテイクフォームのHTMLページを返す。
 * @param {{ error?: string, profile?: import('../licenses/tokutei-ginou/eligibility/types.js').TokuteiGinouApplicantProfile, draftId?: string, savedNotice?: boolean }} [options]
 * @returns {string}
 */
export function renderTokuteiGinouFormPage(options = {}) {
  const errorBlock = options.error
    ? `<div class="error">入力内容の処理中にエラーが発生しました: ${escapeHtml(options.error)}</div>`
    : "";
  const savedNoticeBlock = options.savedNotice ? `<div class="saved-notice">下書きを保存しました。</div>` : "";
  const initialProfileJson = JSON.stringify(options.profile ?? null).replace(/</g, "\\u003c");
  const fieldOptions = listFields()
    .map((f) => `<option value="${escapeHtml(f.fieldKey)}">${escapeHtml(f.fieldLabel)}</option>`)
    .join("\n        ");
  const mandatoryBoxes = MANDATORY_SUPPORT_LABELS.map(
    (label, i) => `<label><input type="checkbox" id="mandatory${i}"> ${escapeHtml(label)}</label>`
  ).join("\n    ");

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>kensetsu-kyoka-toolkit — 在留資格「特定技能」（1号） 申請者情報インテイク</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <h1>在留資格「特定技能」（1号） 申請者情報インテイク</h1>
  <p class="notice strong-notice">${escapeHtml(TOKUTEI_GINOU_SCREENING_NOTICE)}</p>
  <p class="notice">
    ※ 最終的な内容確認・提出は必ず登録行政書士（申請取次者）本人が行ってください。
    旅券番号などの識別情報はこの画面では入力しません。特定技能2号・技能実習は対象外です。
    実在の顧客情報を入力する場合、このツールはローカルでのみ動作し外部へは送信しません。
  </p>
  <p>
    <a href="/">← 建設業許可のインテイクフォームへ戻る</a>
    ・ <a href="/drafts">→ 保存済みの下書き一覧を見る</a>
  </p>
</header>
${errorBlock}
${savedNoticeBlock}
<main>
<form id="tokuteiGinouForm" method="POST" action="/tokutei-ginou/submit">
  <input type="hidden" name="profileJson" id="profileJson">
  <input type="hidden" name="licenseCategory" value="tokutei-ginou">
  <input type="hidden" name="draftId" id="draftId" value="${escapeHtml(options.draftId ?? "")}">

  <section>
    <h2>1. 申請人（外国人本人）</h2>
    <label>氏名 <input type="text" id="applicantName" required></label>
    <label>国籍 <input type="text" id="nationality"></label>
    <label>従事する職務内容 <textarea id="jobDescription" rows="3"></textarea></label>
  </section>

  <section>
    <h2>2. 申請の種類</h2>
    <label>申請の種類
      <select id="applicationType">
        <option value="nintei">新規招へい（在留資格認定証明書交付申請。入管法第7条の2）</option>
        <option value="henko">在留資格の変更（在留資格変更許可申請。入管法第20条）</option>
      </select>
    </label>
    <p class="hint">在留資格の変更の場合だけ、次の2項目を入力してください。</p>
    <label>現に有する在留資格（例: 技能実習） <input type="text" id="currentStatusOfResidence"></label>
    <label>現に有する在留資格の在留期限 <input type="date" id="currentZairyuKikanMatsuIso"></label>
  </section>

  <section>
    <h2>3. 特定産業分野・技能水準</h2>
    <label>特定産業分野
      <select id="fieldKey">
        ${fieldOptions}
      </select>
    </label>
    <label><input type="checkbox" id="hasPassedSkillTest"> 分野別の技能評価試験に合格している</label>
    <label><input type="checkbox" id="hasCompletedGinouJisshu2GoWell"> 技能実習2号を良好に修了している</label>
    <label><input type="checkbox" id="isSameWorkCategoryAsGinouJisshu"> 修了した技能実習の作業区分と特定技能の業務区分が同一と考えられる（自己申告。最終判断は人手確認）</label>
  </section>

  <section>
    <h2>4. 日本語能力水準</h2>
    <label><input type="checkbox" id="hasJlptN4OrAbove"> 日本語能力試験N4以上に合格している</label>
    <label><input type="checkbox" id="hasPassedJftBasic"> JFT-Basicに合格している</label>
    <label><input type="checkbox" id="isExemptByGinouJisshu2Go"> 技能実習2号の良好な修了により日本語試験が免除される対象である</label>
  </section>

  <section>
    <h2>5. 特定技能所属機関（受入れ企業）</h2>
    <label>所属機関名 <input type="text" id="companyName" required></label>
    <label><input type="checkbox" id="noLaborLawViolationWithin5Years"> 過去5年以内に労働関係法令違反による処分を受けていない</label>
    <label><input type="checkbox" id="noImmigrationLawViolationWithin5Years"> 過去5年以内に入管法令違反による処分を受けていない</label>
    <label>提示する年収（円） <input type="number" id="offeredSalaryAnnual" min="0" step="1" required></label>
    <label>同種の業務に従事する日本人の年収水準（円） <input type="number" id="comparableJapaneseSalaryAnnual" min="0" step="1" required></label>
  </section>

  <section>
    <h2>6. 1号特定技能外国人支援計画の実施体制</h2>
    <label>支援計画の実施方法
      <select id="shienMethod">
        <option value="自社実施">自社実施</option>
        <option value="全部委託">全部委託</option>
        <option value="一部委託">一部委託</option>
      </select>
    </label>
    <label>委託先の登録支援機関名（全部委託・一部委託の場合） <input type="text" id="registeredSupportOrgName"></label>
    <label><input type="checkbox" id="hasShienSekininsha"> 支援責任者を選任している</label>
    <label><input type="checkbox" id="hasShienTantousha"> 支援担当者を選任している</label>
    <label><input type="checkbox" id="hasStaffWithSodanExperience"> 過去2年以内に中長期在留者の生活相談業務に従事した経験がある者を配置している</label>
    <label><input type="checkbox" id="canSupportInUnderstandableLanguage"> 外国人が理解できる言語での支援体制がある</label>
    <fieldset>
      <legend>義務的支援10項目のうち、支援計画に含まれているもの</legend>
    ${mandatoryBoxes}
    </fieldset>
  </section>

  <div class="actions">
    <button type="submit" class="primary">要件判定＋書類サマリーを生成する</button>
    <button type="submit" formaction="/drafts" formnovalidate class="secondary">下書きとして保存</button>
  </div>
</form>
</main>

<script>
  const INITIAL_PROFILE = ${initialProfileJson};
  ${CLIENT_SCRIPT}
</script>
</body>
</html>`;
}

const STYLE = `
  :root { color-scheme: light; }
  body { font-family: "Yu Gothic", sans-serif; max-width: 820px; margin: 0 auto; padding: 16px 20px 60px; line-height: 1.6; }
  header h1 { margin-bottom: 4px; }
  .notice { background: #FFF4E5; border: 1px solid #E0A030; padding: 10px 14px; font-size: 0.9em; }
  .strong-notice { font-weight: bold; border-width: 2px; }
  .hint { font-size: 0.9em; color: #444; }
  .error { background: #FDECEC; border: 1px solid #C0392B; color: #7A1F1F; padding: 10px 14px; margin: 12px 0; }
  .saved-notice { background: #E7F6EC; border: 1px solid #1E7A34; color: #1E7A34; padding: 10px 14px; margin: 12px 0; }
  section { border: 1px solid #ddd; border-radius: 6px; padding: 12px 16px; margin: 16px 0; }
  section h2 { margin-top: 0; font-size: 1.05em; }
  label { display: block; margin: 8px 0; }
  input[type=text], input[type=number], input[type=date], select, textarea { width: 100%; max-width: 420px; box-sizing: border-box; padding: 4px 6px; }
  button { cursor: pointer; }
  .actions { display: flex; gap: 10px; align-items: center; margin-top: 8px; }
  button.primary { font-size: 1.05em; padding: 10px 20px; }
  button.secondary { font-size: 0.95em; padding: 10px 16px; background: #fff; border: 1px solid #888; border-radius: 4px; }
  fieldset { border: 1px solid #ddd; margin: 10px 0; }
`;

const CLIENT_SCRIPT = `
/** 空欄は undefined（未入力）として扱う。0 は入力済みの値として残す。 */
function num(id) {
  const value = document.getElementById(id).value;
  return value === "" ? undefined : Number(value);
}

function text(id) {
  return document.getElementById(id).value.trim();
}

const checked = (id) => document.getElementById(id).checked;

function buildProfile() {
  const isHenko = document.getElementById("applicationType").value === "henko";
  const mandatory = [];
  for (let i = 0; i < 10; i++) mandatory.push(checked("mandatory" + i));

  return {
    applicantName: text("applicantName"),
    nationality: text("nationality") || undefined,
    jobDescription: text("jobDescription"),
    ginouShiken: {
      fieldKey: document.getElementById("fieldKey").value,
      hasPassedSkillTest: checked("hasPassedSkillTest"),
      hasCompletedGinouJisshu2GoWell: checked("hasCompletedGinouJisshu2GoWell"),
      isSameWorkCategoryAsGinouJisshu: checked("isSameWorkCategoryAsGinouJisshu"),
    },
    nihongoNouryoku: {
      hasJlptN4OrAbove: checked("hasJlptN4OrAbove"),
      hasPassedJftBasic: checked("hasPassedJftBasic"),
      isExemptByGinouJisshu2Go: checked("isExemptByGinouJisshu2Go"),
    },
    shozokuKikanKijun: {
      companyName: text("companyName"),
      noLaborLawViolationWithin5Years: checked("noLaborLawViolationWithin5Years"),
      noImmigrationLawViolationWithin5Years: checked("noImmigrationLawViolationWithin5Years"),
      offeredSalaryAnnual: num("offeredSalaryAnnual"),
      comparableJapaneseSalaryAnnual: num("comparableJapaneseSalaryAnnual"),
    },
    shienTaisei: {
      shienMethod: document.getElementById("shienMethod").value,
      hasShienSekininsha: checked("hasShienSekininsha"),
      hasShienTantousha: checked("hasShienTantousha"),
      hasStaffWithSodanExperience: checked("hasStaffWithSodanExperience"),
      canSupportInUnderstandableLanguage: checked("canSupportInUnderstandableLanguage"),
      registeredSupportOrgName: text("registeredSupportOrgName") || undefined,
      mandatorySupportItemsCovered: mandatory,
    },
    // 在留資格変更許可申請（入管法20条）の場合だけ持たせる。無ければ新規招へいとして扱われる。
    currentStatusOfResidence: isHenko ? text("currentStatusOfResidence") : undefined,
    currentZairyuKikanMatsuIso: isHenko ? (text("currentZairyuKikanMatsuIso") || undefined) : undefined,
  };
}

// 下書きからの復元。
if (INITIAL_PROFILE) {
  const setVal = (id, value) => { document.getElementById(id).value = value ?? ""; };
  const setChecked = (id, value) => { document.getElementById(id).checked = !!value; };
  const p = INITIAL_PROFILE;
  const g = p.ginouShiken || {};
  const n = p.nihongoNouryoku || {};
  const s = p.shozokuKikanKijun || {};
  const t = p.shienTaisei || {};

  setVal("applicantName", p.applicantName);
  setVal("nationality", p.nationality);
  setVal("jobDescription", p.jobDescription);
  setVal("applicationType", p.currentStatusOfResidence === undefined ? "nintei" : "henko");
  setVal("currentStatusOfResidence", p.currentStatusOfResidence);
  setVal("currentZairyuKikanMatsuIso", p.currentZairyuKikanMatsuIso);
  if (g.fieldKey) setVal("fieldKey", g.fieldKey);
  setChecked("hasPassedSkillTest", g.hasPassedSkillTest);
  setChecked("hasCompletedGinouJisshu2GoWell", g.hasCompletedGinouJisshu2GoWell);
  setChecked("isSameWorkCategoryAsGinouJisshu", g.isSameWorkCategoryAsGinouJisshu);
  setChecked("hasJlptN4OrAbove", n.hasJlptN4OrAbove);
  setChecked("hasPassedJftBasic", n.hasPassedJftBasic);
  setChecked("isExemptByGinouJisshu2Go", n.isExemptByGinouJisshu2Go);
  setVal("companyName", s.companyName);
  setChecked("noLaborLawViolationWithin5Years", s.noLaborLawViolationWithin5Years);
  setChecked("noImmigrationLawViolationWithin5Years", s.noImmigrationLawViolationWithin5Years);
  setVal("offeredSalaryAnnual", s.offeredSalaryAnnual);
  setVal("comparableJapaneseSalaryAnnual", s.comparableJapaneseSalaryAnnual);
  if (t.shienMethod) setVal("shienMethod", t.shienMethod);
  setVal("registeredSupportOrgName", t.registeredSupportOrgName);
  setChecked("hasShienSekininsha", t.hasShienSekininsha);
  setChecked("hasShienTantousha", t.hasShienTantousha);
  setChecked("hasStaffWithSodanExperience", t.hasStaffWithSodanExperience);
  setChecked("canSupportInUnderstandableLanguage", t.canSupportInUnderstandableLanguage);
  (t.mandatorySupportItemsCovered || []).forEach((v, i) => setChecked("mandatory" + i, v));
}

document.getElementById("tokuteiGinouForm").addEventListener("submit", () => {
  document.getElementById("profileJson").value = JSON.stringify(buildProfile());
});
`;
