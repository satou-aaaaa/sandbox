/**
 * 在留資格「技術・人文知識・国際業務」（技人国）のインテイク用Webフォーム（画面）。
 *
 * 経審の`keieiJikoShinsaFormPage.js`・民泊届出の`minpakuFormPage.js`と
 * 同じ設計方針を踏襲する（#294。親Issue #233）。
 * - フレームワーク・ビルドステップは導入しない（NFR-1）。素のHTML/CSS/JSのみ。
 * - フォームの値は送信直前にブラウザ側のJavaScriptで
 *   `GijinkokuApplicantProfile`型と同じ構造のJSONに組み立て、hiddenフィールド
 *   経由で通常のPOSTとして送信する（ADR-0002）。判定は既存の`eligibility/`を
 *   サーバー側で呼び、画面側では再実装しない。
 * - 他の許可種別より専門性・リスクが高い分野のため、本モジュール専用の
 *   強調文言（`GIJINKOKU_SCREENING_NOTICE`。NFR-G2）を入力画面にも表示する
 *   （結果画面は判定レポート、生成docxは各様式が同じ文言を含む）。
 * - 外国人本人の旅券番号等の識別情報は入力させない（NFR-G1。型に無い項目は持たない）。
 * - 通信は常にローカルホスト内で完結する（NFR-4: 外部送信をしない）。
 * - 下書き保存機能（`/drafts`）は他の許可種別と共通の`draftStore.js`を使う。
 */
import { escapeHtml } from "./htmlUtils.js";
import { GIJINKOKU_SCREENING_NOTICE } from "../licenses/gijinkoku/eligibility/disclaimer.js";

/** 学歴の選択肢（`GakurekiInput.educationLevel`）。 */
const EDUCATION_LEVEL_OPTIONS = ["大学卒業以上", "専修学校専門課程修了", "それ以外"];

/**
 * 技人国のインテイクフォームのHTMLページを返す。
 * @param {{ error?: string, profile?: import('../licenses/gijinkoku/eligibility/types.js').GijinkokuApplicantProfile, draftId?: string, savedNotice?: boolean }} [options]
 * @returns {string}
 */
export function renderGijinkokuFormPage(options = {}) {
  const errorBlock = options.error
    ? `<div class="error">入力内容の処理中にエラーが発生しました: ${escapeHtml(options.error)}</div>`
    : "";
  const savedNoticeBlock = options.savedNotice ? `<div class="saved-notice">下書きを保存しました。</div>` : "";

  const initialProfileJson = JSON.stringify(options.profile ?? null).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>kensetsu-kyoka-toolkit — 在留資格「技術・人文知識・国際業務」 申請者情報インテイク</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <h1>在留資格「技術・人文知識・国際業務」 申請者情報インテイク</h1>
  <p class="notice strong-notice">${escapeHtml(GIJINKOKU_SCREENING_NOTICE)}</p>
  <p class="notice">
    ※ 最終的な内容確認・提出は必ず登録行政書士（申請取次者）本人が行ってください。
    旅券番号などの識別情報はこの画面では入力しません。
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
<form id="gijinkokuForm" method="POST" action="/gijinkoku/submit">
  <input type="hidden" name="profileJson" id="profileJson">
  <input type="hidden" name="licenseCategory" value="gijinkoku">
  <input type="hidden" name="draftId" id="draftId" value="${escapeHtml(options.draftId ?? "")}">

  <section>
    <h2>1. 申請人（外国人本人）</h2>
    <label>氏名 <input type="text" id="applicantName" required></label>
    <label>国籍 <input type="text" id="nationality"></label>
  </section>

  <section>
    <h2>2. 所属機関（受入企業）</h2>
    <label>所属機関名 <input type="text" id="companyName" required></label>
    <label>所属機関カテゴリー（確定している場合のみ）
      <select id="companyCategory">
        <option value="">未確定</option>
        <option value="1">カテゴリー1</option>
        <option value="2">カテゴリー2</option>
        <option value="3">カテゴリー3</option>
        <option value="4">カテゴリー4</option>
      </select>
    </label>
  </section>

  <section>
    <h2>3. 申請の種類</h2>
    <label>申請の種類
      <select id="applicationType">
        <option value="nintei">新規招へい（在留資格認定証明書交付申請。入管法第7条の2）</option>
        <option value="henko">在留資格の変更（在留資格変更許可申請。入管法第20条）</option>
      </select>
    </label>
    <p class="hint">在留資格の変更の場合だけ、次の2項目を入力してください。</p>
    <label>現に有する在留資格（例: 留学） <input type="text" id="currentStatusOfResidence"></label>
    <label>現に有する在留資格の在留期限 <input type="date" id="currentZairyuKikanMatsuIso"></label>
  </section>

  <section>
    <h2>4. 学歴・実務経験（入管法基準省令）</h2>
    <label>最終学歴
      <select id="educationLevel">
        ${EDUCATION_LEVEL_OPTIONS.map((v) => `<option value="${v}">${v}</option>`).join("\n        ")}
      </select>
    </label>
    <label><input type="checkbox" id="isInternationalServiceCategory"> 国際業務（通訳・翻訳・語学の指導・広報・宣伝・海外取引業務・デザイン等）に従事する</label>
    <label><input type="checkbox" id="isTranslationInterpretationOrLanguageInstruction"> そのうち、通訳・翻訳・語学の指導に従事する</label>
    <label>関連する実務経験の年数 <input type="number" id="yearsOfRelevantExperience" min="0" step="1"></label>
  </section>

  <section>
    <h2>5. 専攻・職務の関連性（機械判定はしません）</h2>
    <label>専攻分野（または代替となる実務経験の分野） <textarea id="majorOrExperienceField" rows="2"></textarea></label>
    <label>従事する職務内容 <textarea id="jobDescription" rows="3"></textarea></label>
  </section>

  <section>
    <h2>6. 報酬（日本人と同等額以上）</h2>
    <label>提示する年収（円） <input type="number" id="offeredSalaryAnnual" min="0" step="1" required></label>
    <label>同種の業務に従事する日本人の年収水準（円） <input type="number" id="comparableJapaneseSalaryAnnual" min="0" step="1" required></label>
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

function buildProfile() {
  const checked = (id) => document.getElementById(id).checked;
  const category = document.getElementById("companyCategory").value;
  const isHenko = document.getElementById("applicationType").value === "henko";

  return {
    applicantName: text("applicantName"),
    nationality: text("nationality") || undefined,
    companyName: text("companyName"),
    companyCategory: category === "" ? undefined : Number(category),
    gakureki: {
      educationLevel: document.getElementById("educationLevel").value,
      yearsOfRelevantExperience: num("yearsOfRelevantExperience"),
      isInternationalServiceCategory: checked("isInternationalServiceCategory"),
      isTranslationInterpretationOrLanguageInstruction: checked("isTranslationInterpretationOrLanguageInstruction"),
    },
    kanrensei: {
      majorOrExperienceField: text("majorOrExperienceField"),
      jobDescription: text("jobDescription"),
    },
    hoshu: {
      offeredSalaryAnnual: num("offeredSalaryAnnual"),
      comparableJapaneseSalaryAnnual: num("comparableJapaneseSalaryAnnual"),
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
  const g = p.gakureki || {};
  const k = p.kanrensei || {};
  const h = p.hoshu || {};

  setVal("applicantName", p.applicantName);
  setVal("nationality", p.nationality);
  setVal("companyName", p.companyName);
  setVal("companyCategory", p.companyCategory === undefined ? "" : String(p.companyCategory));
  setVal("applicationType", p.currentStatusOfResidence === undefined ? "nintei" : "henko");
  setVal("currentStatusOfResidence", p.currentStatusOfResidence);
  setVal("currentZairyuKikanMatsuIso", p.currentZairyuKikanMatsuIso);
  if (g.educationLevel) setVal("educationLevel", g.educationLevel);
  setVal("yearsOfRelevantExperience", g.yearsOfRelevantExperience);
  setChecked("isInternationalServiceCategory", g.isInternationalServiceCategory);
  setChecked("isTranslationInterpretationOrLanguageInstruction", g.isTranslationInterpretationOrLanguageInstruction);
  setVal("majorOrExperienceField", k.majorOrExperienceField);
  setVal("jobDescription", k.jobDescription);
  setVal("offeredSalaryAnnual", h.offeredSalaryAnnual);
  setVal("comparableJapaneseSalaryAnnual", h.comparableJapaneseSalaryAnnual);
}

document.getElementById("gijinkokuForm").addEventListener("submit", () => {
  document.getElementById("profileJson").value = JSON.stringify(buildProfile());
});
`;
