/**
 * 保存済みの下書き（インテイクフォームの入力途中データ）一覧画面。
 * 「続きから入力」でフォームへ戻る、「削除」で不要な下書きを消す、の2操作のみ。
 */
import { escapeHtml } from "./htmlUtils.js";
import { getDraftLicenseCategory, isDraftStale, DRAFT_STALE_THRESHOLD_DAYS } from "./draftStore.js";

/** @type {Record<import('./draftStore.js').DraftLicenseCategory, string>} */
const LICENSE_CATEGORY_LABELS = {
  construction: "建設業許可",
  kobutsu: "古物商許可",
  "nouchi-tenyo": "農地転用許可",
  "inshokuten-eigyo": "飲食店営業許可",
  sanpai: "産業廃棄物収集運搬業許可",
  minpaku: "住宅宿泊事業（民泊）届出",
  "keiei-jiko-shinsa": "経営事項審査（経審）",
  gijinkoku: "在留資格「技術・人文知識・国際業務」",
  "tokutei-ginou": "在留資格「特定技能」（1号）",
};

/**
 * @param {{ drafts: import('./draftStore.js').DraftRecord[] }} params
 * @returns {string}
 */
export function renderDraftsPage({ drafts }) {
  const rows =
    drafts.length === 0
      ? `<p>保存済みの下書きはありません。</p>`
      : `<table>
    <thead><tr><th>許可種別</th><th>申請者名</th><th>保存日時</th><th>入力再開</th><th>削除</th></tr></thead>
    <tbody>
    ${drafts
      .map((d) => {
        const stale = isDraftStale(d);
        return `<tr>
        <td>${escapeHtml(LICENSE_CATEGORY_LABELS[getDraftLicenseCategory(d)])}</td>
        <td>${escapeHtml(d.profile?.applicantName || "（名称未設定）")}</td>
        <td>
          ${escapeHtml(new Date(d.savedAt).toLocaleString("ja-JP"))}
          ${stale ? `<br><span class="stale-warning">⚠ 作成から${DRAFT_STALE_THRESHOLD_DAYS}日以上経過（内容が古い可能性があります）</span>` : ""}
        </td>
        <td><a href="/drafts/${encodeURIComponent(d.id)}">続きから入力</a></td>
        <td>
          <form method="POST" action="/drafts/${encodeURIComponent(d.id)}/delete" onsubmit="return confirm('この下書きを削除しますか？');">
            <button type="submit" class="danger">削除</button>
          </form>
        </td>
      </tr>`;
      })
      .join("\n")}
    </tbody>
  </table>`;

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>下書き一覧 — kensetsu-kyoka-toolkit</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>保存済みの下書き</h1>
${rows}
<p><a href="/">← 新規に申請者情報を入力する</a></p>
</main>
</body>
</html>`;
}

const STYLE = `
  body { font-family: "Yu Gothic", sans-serif; max-width: 820px; margin: 0 auto; padding: 16px 20px 60px; line-height: 1.6; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid #ddd; padding: 8px; text-align: left; }
  form { display: inline; margin: 0; }
  button.danger { color: #a33; background: none; border: 1px solid #a33; border-radius: 4px; padding: 2px 8px; cursor: pointer; }
  .stale-warning { color: #a33; font-size: 0.85em; }
`;
