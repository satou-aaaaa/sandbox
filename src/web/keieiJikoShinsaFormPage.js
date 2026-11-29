/**
 * 経営事項審査（経審。建設業法第27条の23）のインテイク用Webフォーム（画面）。
 *
 * 民泊届出の`minpakuFormPage.js`・産廃許可の`sanpaiFormPage.js`と
 * 同じ設計方針を踏襲する（#293。親Issue #233）。
 * - フレームワーク・ビルドステップは導入しない（NFR-1）。素のHTML/CSS/JSのみ。
 * - フォームの値は送信直前にブラウザ側のJavaScriptで
 *   `KeieiJikoShinsaApplicantProfile`型と同じ構造のJSONに組み立て、hiddenフィールド
 *   経由で通常のPOSTとして送信する（ADR-0002）。判定は既存の`eligibility/`を
 *   サーバー側で呼び、画面側では再実装しない。
 * - 経審は建設業許可の保有が前提条件のため、申請者は既存クライアント
 *   （`data/clients.json`）から選ぶ形にする。サーバー側は`applicantName`と
 *   `clientName`が一致するクライアントレコードを判定に渡す
 *   （docs/DESIGN_keiei-jiko-shinsa-core.md 4.1節）。
 * - 評点（X1〜W・総合評定値P）は計算しない。結果は「申請準備が整っているか」の確認。
 * - 通信は常にローカルホスト内で完結する（NFR-4: 外部送信をしない）。
 * - 下書き保存機能（`/drafts`）は他の許可種別と共通の`draftStore.js`を使う。
 */
import { escapeHtml } from "./htmlUtils.js";

/**
 * W（社会性等）のうち、チェック欄で入力する項目。
 * キーは`WInput`のプロパティ名と一致させる（ADR-0002）。
 * @type {[string, string][]}
 */
const W_CHECKBOX_ITEMS = [
  ["hasDisasterAgreement", "防災協定を締結している"],
  ["hasBusinessSuspensionWithin1Year", "直近1年以内に指名停止・営業停止等の処分を受けた"],
  ["isIso9001Registered", "ISO9001（品質管理）を登録している"],
  ["isIso14001Registered", "ISO14001（環境管理）を登録している"],
];

/** Y（経営状況分析）の申請状況の選択肢（`KeieiJikoShinsaApplicantProfile.yBunsekiStatus`）。 */
const Y_STATUS_OPTIONS = ["未申請", "申請中", "結果受領済み"];

/**
 * 経営事項審査のインテイクフォームのHTMLページを返す。
 * @param {{ error?: string, profile?: import('../licenses/keiei-jiko-shinsa/eligibility/types.js').KeieiJikoShinsaApplicantProfile, draftId?: string, savedNotice?: boolean, clientNames?: string[] }} [options]
 *   `clientNames`は建設業許可を保有する既存クライアント名の一覧（申請者の選択肢）。
 * @returns {string}
 */
export function renderKeieiJikoShinsaFormPage(options = {}) {
  const errorBlock = options.error
    ? `<div class="error">入力内容の処理中にエラーが発生しました: ${escapeHtml(options.error)}</div>`
    : "";
  const savedNoticeBlock = options.savedNotice ? `<div class="saved-notice">下書きを保存しました。</div>` : "";
  const clientNames = options.clientNames ?? [];
  const clientHint =
    clientNames.length > 0
      ? `建設業許可を保有する登録済みクライアント（${clientNames.length}件）から選べます。`
      : "建設業許可を保有する登録済みクライアントがありません。先にクライアントを登録してください（未登録の名前では前提条件が未充足と判定されます）。";

  const initialProfileJson = JSON.stringify(options.profile ?? null).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>kensetsu-kyoka-toolkit — 経営事項審査（経審） 申請者情報インテイク</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <h1>経営事項審査（経審） 申請者情報インテイク</h1>
  <p class="notice">
    ※ この画面の結果は「申請前の準備状況の確認」に過ぎません。評点（X1〜W・総合評定値P）は計算しません。
    最終的な内容確認・提出は必ず登録行政書士本人が行ってください。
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
<form id="keieiJikoShinsaForm" method="POST" action="/keiei-jiko-shinsa/submit">
  <input type="hidden" name="profileJson" id="profileJson">
  <input type="hidden" name="licenseCategory" value="keiei-jiko-shinsa">
  <input type="hidden" name="draftId" id="draftId" value="${escapeHtml(options.draftId ?? "")}">

  <section>
    <h2>1. 申請者（建設業許可を保有する既存クライアント）</h2>
    <p class="hint">${escapeHtml(clientHint)}</p>
    <label>申請者（クライアント名） <input type="text" id="applicantName" list="clientNameList" required></label>
    <datalist id="clientNameList">
      ${clientNames.map((name) => `<option value="${escapeHtml(name)}"></option>`).join("\n      ")}
    </datalist>
    <label>代表者氏名 <input type="text" id="representativeName"></label>
  </section>

  <section>
    <h2>2. 前提条件（建設業法第27条の23）</h2>
    <label><input type="checkbox" id="isKessanHenkoTodokeSubmitted"> 直近決算分の決算変更届を提出済み</label>
    <label>経審を受ける業種区分（1行に1業種） <textarea id="targetGyoshu" rows="3"></textarea></label>
  </section>

  <section>
    <h2>3. 完成工事高（X1）</h2>
    <label>平均の取り方
      <select id="averagingMethod">
        <option value="2年平均">2年平均</option>
        <option value="3年平均">3年平均</option>
      </select>
    </label>
    <label>直前1期目の完成工事高（円） <input type="number" id="completedWork1" min="0" step="1"></label>
    <label>直前2期目の完成工事高（円） <input type="number" id="completedWork2" min="0" step="1"></label>
    <label>直前3期目の完成工事高（円。3年平均の場合） <input type="number" id="completedWork3" min="0" step="1"></label>
  </section>

  <section>
    <h2>4. 経営規模（X2）</h2>
    <label>直近期の自己資本額（純資産合計。円） <input type="number" id="latestNetAssets" step="1"></label>
    <label>利払前利益の平均額（円） <input type="number" id="averageProfitBeforeInterest" step="1"></label>
  </section>

  <section>
    <h2>5. 経営状況分析（Y。建設業法第27条の24）</h2>
    <label>申請状況
      <select id="yBunsekiStatus">
        ${Y_STATUS_OPTIONS.map((v) => `<option value="${v}">${v}</option>`).join("\n        ")}
      </select>
    </label>
  </section>

  <section>
    <h2>6. 技術力（Z）</h2>
    <div id="technicalStaffContainer"></div>
    <button type="button" id="addTechnicalStaffBtn">＋ 資格区分を追加</button>
    <label>元請完成工事高の平均額（円） <input type="number" id="averageDirectContractCompletedWorkAmount" min="0" step="1"></label>
  </section>

  <section>
    <h2>7. 社会性等（W）</h2>
    <label>社会保険（健康保険・厚生年金・雇用保険）の加入
      <select id="isSocialInsuranceEnrolled">
        <option value="">未選択</option>
        <option value="true">すべて加入している</option>
        <option value="false">未加入のものがある</option>
      </select>
    </label>
    <label>営業継続年数 <input type="number" id="yearsInBusiness" min="0" step="1"></label>
    ${W_CHECKBOX_ITEMS.map(([id, label]) => `<label><input type="checkbox" id="${id}"> ${escapeHtml(label)}</label>`).join("\n    ")}
  </section>

  <div class="actions">
    <button type="submit" class="primary">準備状況の確認＋書類サマリーを生成する</button>
    <button type="submit" formaction="/drafts" formnovalidate class="secondary">下書きとして保存</button>
  </div>
</form>
</main>

<template id="technicalStaffRowTemplate">
  <fieldset class="row technical-staff-row">
    <legend>技術職員</legend>
    <label>資格区分 <input type="text" class="staff-qualification"></label>
    <label>人数 <input type="number" class="staff-count" min="0" step="1"></label>
    <button type="button" class="removeRowBtn">削除</button>
  </fieldset>
</template>

<script>
  const INITIAL_PROFILE = ${initialProfileJson};
  const W_CHECKBOX_IDS = ${JSON.stringify(W_CHECKBOX_ITEMS.map(([id]) => id))};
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
  .hint { font-size: 0.9em; color: #444; }
  .error { background: #FDECEC; border: 1px solid #C0392B; color: #7A1F1F; padding: 10px 14px; margin: 12px 0; }
  .saved-notice { background: #E7F6EC; border: 1px solid #1E7A34; color: #1E7A34; padding: 10px 14px; margin: 12px 0; }
  section { border: 1px solid #ddd; border-radius: 6px; padding: 12px 16px; margin: 16px 0; }
  section h2 { margin-top: 0; font-size: 1.05em; }
  label { display: block; margin: 8px 0; }
  input[type=text], input[type=number], select, textarea { width: 100%; max-width: 420px; box-sizing: border-box; padding: 4px 6px; }
  .row { border: 1px dashed #bbb; border-radius: 4px; padding: 8px; margin: 8px 0; }
  .row input[type=text], .row input[type=number] { width: auto; }
  button { cursor: pointer; }
  .actions { display: flex; gap: 10px; align-items: center; margin-top: 8px; }
  button.primary { font-size: 1.05em; padding: 10px 20px; }
  button.secondary { font-size: 0.95em; padding: 10px 16px; background: #fff; border: 1px solid #888; border-radius: 4px; }
  .removeRowBtn { color: #a33; margin-top: 8px; }
`;

const CLIENT_SCRIPT = `
function addTechnicalStaffRow(values) {
  const node = document.getElementById("technicalStaffRowTemplate").content.cloneNode(true);
  node.querySelector(".removeRowBtn").addEventListener("click", (e) => {
    e.target.closest(".row").remove();
  });
  if (values) {
    node.querySelector(".staff-qualification").value = values.qualification ?? "";
    node.querySelector(".staff-count").value = values.count ?? "";
  }
  document.getElementById("technicalStaffContainer").appendChild(node);
}

document.getElementById("addTechnicalStaffBtn").addEventListener("click", () => addTechnicalStaffRow());

/** 空欄は undefined（未入力）として扱う。0 は入力済みの値として残す。 */
function num(id) {
  const value = document.getElementById(id).value;
  return value === "" ? undefined : Number(value);
}

function collectTechnicalStaff() {
  return Array.from(document.querySelectorAll("#technicalStaffContainer .technical-staff-row"))
    .map((row) => {
      const qualification = row.querySelector(".staff-qualification").value.trim();
      if (!qualification) return null;
      const count = row.querySelector(".staff-count").value;
      return { qualification, count: count === "" ? 0 : Number(count) };
    })
    .filter((item) => item !== null);
}

function buildProfile() {
  const checked = (id) => document.getElementById(id).checked;
  const insurance = document.getElementById("isSocialInsuranceEnrolled").value;

  const w = {
    isSocialInsuranceEnrolled: insurance === "" ? undefined : insurance === "true",
    yearsInBusiness: num("yearsInBusiness"),
  };
  for (const id of W_CHECKBOX_IDS) w[id] = checked(id);

  return {
    applicantName: document.getElementById("applicantName").value.trim(),
    representativeName: document.getElementById("representativeName").value || undefined,
    prerequisite: {
      isKessanHenkoTodokeSubmitted: checked("isKessanHenkoTodokeSubmitted"),
      targetGyoshu: document.getElementById("targetGyoshu").value.split("\\n").map((s) => s.trim()).filter((s) => s),
    },
    x1: {
      annualCompletedWorkAmounts: ["completedWork1", "completedWork2", "completedWork3"].map(num).filter((v) => v !== undefined),
      averagingMethod: document.getElementById("averagingMethod").value,
    },
    x2: {
      latestNetAssets: num("latestNetAssets"),
      averageProfitBeforeInterest: num("averageProfitBeforeInterest"),
    },
    yBunsekiStatus: document.getElementById("yBunsekiStatus").value,
    z: {
      technicalStaff: collectTechnicalStaff(),
      averageDirectContractCompletedWorkAmount: num("averageDirectContractCompletedWorkAmount"),
    },
    w,
  };
}

// 下書きからの復元。
if (INITIAL_PROFILE) {
  const setVal = (id, value) => { document.getElementById(id).value = value ?? ""; };
  const setChecked = (id, value) => { document.getElementById(id).checked = !!value; };
  const p = INITIAL_PROFILE;
  const pre = p.prerequisite || {};
  const x1 = p.x1 || {};
  const x2 = p.x2 || {};
  const z = p.z || {};
  const w = p.w || {};
  const amounts = x1.annualCompletedWorkAmounts || [];

  setVal("applicantName", p.applicantName);
  setVal("representativeName", p.representativeName);
  setChecked("isKessanHenkoTodokeSubmitted", pre.isKessanHenkoTodokeSubmitted);
  setVal("targetGyoshu", (pre.targetGyoshu || []).join("\\n"));
  if (x1.averagingMethod) setVal("averagingMethod", x1.averagingMethod);
  setVal("completedWork1", amounts[0]);
  setVal("completedWork2", amounts[1]);
  setVal("completedWork3", amounts[2]);
  setVal("latestNetAssets", x2.latestNetAssets);
  setVal("averageProfitBeforeInterest", x2.averageProfitBeforeInterest);
  if (p.yBunsekiStatus) setVal("yBunsekiStatus", p.yBunsekiStatus);
  for (const s of z.technicalStaff || []) addTechnicalStaffRow(s);
  setVal("averageDirectContractCompletedWorkAmount", z.averageDirectContractCompletedWorkAmount);
  setVal("isSocialInsuranceEnrolled", w.isSocialInsuranceEnrolled === undefined ? "" : String(w.isSocialInsuranceEnrolled));
  setVal("yearsInBusiness", w.yearsInBusiness);
  for (const id of W_CHECKBOX_IDS) setChecked(id, w[id]);
}

// 技術職員の行が1つも無ければ、空の行を1つ出しておく。
if (!document.querySelector("#technicalStaffContainer .technical-staff-row")) addTechnicalStaffRow();

document.getElementById("keieiJikoShinsaForm").addEventListener("submit", () => {
  document.getElementById("profileJson").value = JSON.stringify(buildProfile());
});
`;
