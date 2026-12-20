/**
 * M3: インテイク用の簡易Webフォームを提供するローカルHTTPサーバー。
 *
 * 【設計方針】
 * - Express等のフレームワークは導入せず、Node.js標準の node:http のみで実装する
 *   （NFR-1: ビルドレス構成・依存追加の最小化）。
 * - 127.0.0.1（ローカルホスト）のみで待受し、ネットワーク上には公開しない
 *   （NFR-4: 個人情報を外部へ送信しない設計の一環。同一マシン内で完結させる）。
 * - 申請者情報はブラウザ側でApplicantProfile型のJSONに組み立てられ、
 *   通常のフォームPOST（application/x-www-form-urlencoded）の1フィールドとして
 *   送信される（src/web/formPage.js 参照）。サーバー側は多重定義を避けるため
 *   このJSONをそのままevaluateEligibility/書類生成モジュールに渡す。
 * - `/reminders` は data/clients.json（src/core/reminders/clientStore.js）に
 *   登録済みのクライアントについて更新リマインドを表示する読み取り専用画面。
 *   クライアントの登録・削除はCLI（scripts/add-client.js等）で行う想定であり、
 *   このサーバー自体にクライアント登録用のフォームは持たせていない
 *   （許可日が確定するのは申請intakeより後の工程であり、ライフサイクルが
 *   異なるため、意図的にワークフローを混在させていない）。
 * - `/clients.csv` は登録済みクライアントのCSVダウンロード（読み取り専用。
 *   /reminders と同じくCLIでの登録・削除運用を変えるものではない）。
 * - `/drafts` はインテイクフォームの入力途中データ（下書き。
 *   src/web/draftStore.js）の一覧・保存・再開・削除を扱う。長い入力を
 *   中断しても後で続きから入力できるようにするための機能で、/submit
 *   （最終的な書類生成）とは独立した別データとして保存する。
 * - 最小限のアクセスログ（メソッド・パス・ステータス・所要時間）を
 *   console.log に出力する（NFR-4に沿い、外部ログ収集サービスへは送信しない）。
 *   申請者情報（POSTボディ）は氏名・財務情報等を含みうるため、意図的に
 *   ログへ出力しない。
 *
 * 起動: `node src/web/server.js`（または `npm run web`）
 */
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { evaluateEligibility, formatEligibilityReport } from "../licenses/construction/eligibility/engine.js";
import { writeYoushiki1Docx } from "../documents/youshiki1.js";
import { writeYoushiki2Docx } from "../documents/youshiki2.js";
import { writeYoushiki2FormDocx } from "../documents/youshiki2-form.js";
import { writeYoushiki6Docx } from "../documents/youshiki6.js";
import { writeYoushiki7Docx } from "../documents/youshiki7.js";
import { writeYoushiki8Docx } from "../documents/youshiki8.js";
import { writeYoushiki16Docx } from "../documents/youshiki16.js";
import { writeYoushiki20_2Docx } from "../documents/youshiki20-2.js";
import { evaluateKobutsuEligibility, formatKobutsuEligibilityReport } from "../licenses/kobutsu/eligibility/engine.js";
import { writeShinseishoDocx } from "../licenses/kobutsu/documents/shinseisho.js";
import { writeSeiyakushoDocx } from "../licenses/kobutsu/documents/seiyakusho.js";
import { writeRirekishoDocx } from "../licenses/kobutsu/documents/rirekisho.js";
import { evaluateNouchiTenyoEligibility, formatNouchiTenyoEligibilityReport } from "../licenses/nouchi-tenyo/eligibility/engine.js";
import { writeShinseishoDocx as writeNouchiTenyoShinseishoDocx } from "../licenses/nouchi-tenyo/documents/shinseisho.js";
import { writeJigyokeikakushoDocx } from "../licenses/nouchi-tenyo/documents/jigyokeikakusho.js";
import { evaluateInshokutenEligibility, formatInshokutenEligibilityReport } from "../licenses/inshokuten-eigyo/eligibility/engine.js";
import { writeShinseishoSummaryDocx as writeInshokutenShinseishoSummaryDocx } from "../licenses/inshokuten-eigyo/documents/shinseishoSummary.js";
import { writeTenpuChecklistDocx as writeInshokutenTenpuChecklistDocx } from "../licenses/inshokuten-eigyo/documents/tenpuChecklist.js";
import { evaluateSanpaiEligibility, formatSanpaiEligibilityReport } from "../licenses/sanpai/eligibility/engine.js";
import { writeShinseishoDocx as writeSanpaiShinseishoDocx } from "../licenses/sanpai/documents/shinseisho.js";
import { writeJigyokeikakushoDocx as writeSanpaiJigyokeikakushoDocx } from "../licenses/sanpai/documents/jigyokeikakusho.js";
import { evaluateMinpakuEligibility, formatMinpakuEligibilityReport } from "../licenses/minpaku/eligibility/engine.js";
import { writeTodokedeshoDocx as writeMinpakuTodokedeshoDocx } from "../licenses/minpaku/documents/todokedesho.js";
import { writeSeiyakushoDocx as writeMinpakuSeiyakushoDocx } from "../licenses/minpaku/documents/seiyakusho.js";
import { writeChecklistDocx as writeMinpakuChecklistDocx } from "../licenses/minpaku/documents/checklist.js";
import { evaluateKeieiJikoShinsaReadiness, formatKeieiJikoShinsaReport } from "../licenses/keiei-jiko-shinsa/eligibility/engine.js";
import { writeKeieikiboHyoukaDocx } from "../licenses/keiei-jiko-shinsa/documents/keieikiboHyouka.js";
import { writeKeieijoukyouBunsekiDocx } from "../licenses/keiei-jiko-shinsa/documents/keieijoukyouBunseki.js";
import { writeChecklistDocx as writeKeieiJikoShinsaChecklistDocx } from "../licenses/keiei-jiko-shinsa/documents/checklist.js";
import { evaluateGijinkokuEligibility, formatGijinkokuEligibilityReport } from "../licenses/gijinkoku/eligibility/engine.js";
import { writeNinteiShinseishoDocx } from "../licenses/gijinkoku/documents/ninteiShinseisho.js";
import { writeHenkoShinseishoDocx } from "../licenses/gijinkoku/documents/henkoShinseisho.js";
import { writeChecklistDocx as writeGijinkokuChecklistDocx } from "../licenses/gijinkoku/documents/checklist.js";
import { evaluateTokuteiGinouEligibility, formatTokuteiGinouEligibilityReport } from "../licenses/tokutei-ginou/eligibility/engine.js";
import { writeNinteiShinseishoDocx as writeTokuteiNinteiShinseishoDocx } from "../licenses/tokutei-ginou/documents/ninteiShinseisho.js";
import { writeHenkoShinseishoDocx as writeTokuteiHenkoShinseishoDocx } from "../licenses/tokutei-ginou/documents/henkoShinseisho.js";
import { writeShienKeikakushoDocx } from "../licenses/tokutei-ginou/documents/shienKeikakusho.js";
import { writeChecklistDocx as writeTokuteiChecklistDocx } from "../licenses/tokutei-ginou/documents/checklist.js";
import { loadClients, DEFAULT_CLIENTS_PATH } from "../core/reminders/clientStore.js";
import {
  buildReminderDigest,
  filterDueAlerts,
  formatReminderDigest,
  bucketizeAlerts,
} from "../core/reminders/digest.js";
import { clientsToCsv } from "../core/reminders/clientCsv.js";
import { loadDrafts, getDraft, upsertDraft, removeDraft, getDraftLicenseCategory, DEFAULT_DRAFTS_PATH } from "./draftStore.js";
import { renderFormPage } from "./formPage.js";
import { renderKobutsuFormPage } from "./kobutsuFormPage.js";
import { renderNouchiTenyoFormPage } from "./nouchiTenyoFormPage.js";
import { renderInshokutenEigyoFormPage } from "./inshokutenEigyoFormPage.js";
import { renderSanpaiFormPage } from "./sanpaiFormPage.js";
import { renderMinpakuFormPage } from "./minpakuFormPage.js";
import { renderKeieiJikoShinsaFormPage } from "./keieiJikoShinsaFormPage.js";
import { renderGijinkokuFormPage } from "./gijinkokuFormPage.js";
import { renderTokuteiGinouFormPage } from "./tokuteiGinouFormPage.js";
import { renderResultPage } from "./resultPage.js";
import { renderReminderPage } from "./reminderPage.js";
import { renderDraftsPage } from "./draftsPage.js";
import { escapeHtml } from "./htmlUtils.js";
import { formatJurisdictionGuideLines, getAreaLabel, writeJurisdictionGuideDocx } from "../core/jurisdictions/index.js";
import { registerConstructionLicense } from "../licenses/construction/index.js";
import { registerKobutsuLicense } from "../licenses/kobutsu/index.js";
import { registerSanpaiLicense } from "../licenses/sanpai/index.js";
import { registerMinpakuLicense } from "../licenses/minpaku/index.js";
import { registerGijinkokuModule } from "../licenses/gijinkoku/index.js";
import { registerKeieiJikoShinsaLicense } from "../licenses/keiei-jiko-shinsa/index.js";
import { registerNouchiTenyoLicense } from "../licenses/nouchi-tenyo/index.js";
import { registerInshokutenEigyoLicense } from "../licenses/inshokuten-eigyo/index.js";
import { registerTokuteiGinouModule } from "../licenses/tokutei-ginou/index.js";

// 各許可種別アドオンをコアへ登録する。/reminders・/clients.csv 等が
// リマインドを計算する前に必ず実行されている必要があるため、モジュール
// 読み込み時（トップレベル）で行う（docs/DESIGN_kobutsu-core.md 5.6節）。
// 【修正】従来はregisterConstructionLicense()のみが呼ばれており、
// registerKobutsuLicense()の呼び出しが漏れていたため、古物商許可の
// クライアントは/remindersページに書換申請・返納期限のリマインドが
// 一切表示されない不具合があった。
registerConstructionLicense();
registerKobutsuLicense();
registerSanpaiLicense();
registerMinpakuLicense();
registerGijinkokuModule();
registerKeieiJikoShinsaLicense();
registerNouchiTenyoLicense();
registerInshokutenEigyoLicense();
registerTokuteiGinouModule();

export const DEFAULT_OUT_DIR = "out/web";
const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5MB（フォーム入力のみを想定した余裕のある上限）

/** 各様式生成モジュールの一覧。順序は表示順を兼ねる。 */
const DOCUMENT_TARGETS = [
  { label: "様式第一号（建設業許可申請書）", filename: "youshiki1.docx", write: writeYoushiki1Docx },
  { label: "様式第二号（工事経歴書）", filename: "youshiki2.docx", write: writeYoushiki2Docx },
  { label: "様式第二号（工事経歴書・罫線版）", filename: "youshiki2-form.docx", write: writeYoushiki2FormDocx },
  { label: "様式第六号（役員等の一覧表）", filename: "youshiki6.docx", write: writeYoushiki6Docx },
  { label: "様式第七号（経営業務管理責任者証明書）", filename: "youshiki7.docx", write: writeYoushiki7Docx },
  { label: "様式第八号（専任技術者証明書）", filename: "youshiki8.docx", write: writeYoushiki8Docx },
  { label: "様式第十六号の一部（完成工事原価報告書）", filename: "youshiki16.docx", write: writeYoushiki16Docx },
  { label: "様式第二十号の二（誓約書）", filename: "youshiki20-2.docx", write: writeYoushiki20_2Docx },
];

/** 古物商許可の様式生成モジュールの一覧（個人申請のみ対応。DOCUMENT_TARGETS参照）。 */
const KOBUTSU_DOCUMENT_TARGETS = [
  { label: "許可申請書", filename: "shinseisho.docx", write: writeShinseishoDocx },
  { label: "誓約書", filename: "seiyakusho.docx", write: writeSeiyakushoDocx },
  { label: "略歴書", filename: "rirekisho.docx", write: writeRirekishoDocx },
];

/** 農地転用許可の様式生成モジュールの一覧（DOCUMENT_TARGETS参照）。 */
const NOUCHI_TENYO_DOCUMENT_TARGETS = [
  { label: "農地転用許可申請書", filename: "shinseisho.docx", write: writeNouchiTenyoShinseishoDocx },
  { label: "事業計画書", filename: "jigyokeikakusho.docx", write: writeJigyokeikakushoDocx },
];

/**
 * 飲食店営業許可の様式生成モジュールの一覧（DOCUMENT_TARGETS参照）。
 * 添付書類チェックリストは施設基準の入力だけを受け取るため、profileから渡し直す。
 */
const INSHOKUTEN_EIGYO_DOCUMENT_TARGETS = [
  { label: "営業許可申請書サマリー", filename: "shinseisho-summary.docx", write: writeInshokutenShinseishoSummaryDocx },
  {
    label: "添付書類チェックリスト",
    filename: "tenpu-checklist.docx",
    /** @param {import('../licenses/inshokuten-eigyo/eligibility/types.js').InshokutenApplicantProfile} profile @param {string} outPath */
    write: (profile, outPath) => writeInshokutenTenpuChecklistDocx(profile.shisetsu, outPath),
  },
];

/**
 * 産業廃棄物収集運搬業許可の様式生成モジュールの一覧（DOCUMENT_TARGETS参照。#291）。
 */
const SANPAI_DOCUMENT_TARGETS = [
  { label: "産業廃棄物収集運搬業許可申請書", filename: "shinseisho.docx", write: writeSanpaiShinseishoDocx },
  { label: "事業計画書", filename: "jigyokeikakusho.docx", write: writeSanpaiJigyokeikakushoDocx },
];

/**
 * 住宅宿泊事業（民泊）届出の様式生成モジュールの一覧（DOCUMENT_TARGETS参照。#292）。
 * 必要書類チェックリストは書類の一覧だけを受け取るため、profileから渡し直す。
 */
const MINPAKU_DOCUMENT_TARGETS = [
  { label: "住宅宿泊事業届出書", filename: "todokedesho.docx", write: writeMinpakuTodokedeshoDocx },
  { label: "誓約書", filename: "seiyakusho.docx", write: writeMinpakuSeiyakushoDocx },
  {
    label: "必要書類チェックリスト",
    filename: "checklist.docx",
    /** @param {import('../licenses/minpaku/eligibility/types.js').MinpakuApplicantProfile} profile @param {string} outPath */
    write: (profile, outPath) => writeMinpakuChecklistDocx(profile.requiredDocuments, outPath),
  },
];

/**
 * 経営事項審査（経審）の様式生成モジュールの一覧（DOCUMENT_TARGETS参照。#293）。
 * 必要書類チェックリストは固定の一覧を出力するため、profileを使わない。
 */
const KEIEI_JIKO_SHINSA_DOCUMENT_TARGETS = [
  { label: "経営規模等評価申請書", filename: "keieikibo-hyouka.docx", write: writeKeieikiboHyoukaDocx },
  { label: "経営状況分析申請書", filename: "keieijoukyou-bunseki.docx", write: writeKeieijoukyouBunsekiDocx },
  {
    label: "必要書類チェックリスト",
    filename: "checklist.docx",
    /** @param {unknown} _profile @param {string} outPath */
    write: (_profile, outPath) => writeKeieiJikoShinsaChecklistDocx(outPath),
  },
];

/**
 * 技人国の様式生成モジュールの一覧（DOCUMENT_TARGETS参照。#294）。
 * 申請書は、`currentStatusOfResidence`があれば在留資格変更許可申請書（入管法20条）、
 * 無ければ在留資格認定証明書交付申請書（入管法7条の2）を出す（eligibility/types.js参照）。
 * チェックリストは所属機関カテゴリーだけを使う。
 * @param {import('../licenses/gijinkoku/eligibility/types.js').GijinkokuApplicantProfile} profile
 */
function gijinkokuDocumentTargets(profile) {
  const shinseisho =
    profile.currentStatusOfResidence === undefined
      ? { label: "在留資格認定証明書交付申請書", filename: "nintei-shinseisho.docx", write: writeNinteiShinseishoDocx }
      : { label: "在留資格変更許可申請書", filename: "henko-shinseisho.docx", write: writeHenkoShinseishoDocx };
  return [
    shinseisho,
    {
      label: "所属機関カテゴリー別 添付書類チェックリスト",
      filename: "checklist.docx",
      /** @param {import('../licenses/gijinkoku/eligibility/types.js').GijinkokuApplicantProfile} p @param {string} outPath */
      write: (p, outPath) => writeGijinkokuChecklistDocx(p.companyCategory, outPath),
    },
  ];
}

/**
 * 特定技能の様式生成モジュールの一覧（DOCUMENT_TARGETS参照。#295）。
 * 申請書は、`currentStatusOfResidence`があれば在留資格変更許可申請書（入管法20条）、
 * 無ければ在留資格認定証明書交付申請書（入管法7条の2）を出す（eligibility/types.js参照）。
 * 支援計画書は`shienTaisei`、チェックリストは特定産業分野だけを使う。
 * @param {import('../licenses/tokutei-ginou/eligibility/types.js').TokuteiGinouApplicantProfile} profile
 */
function tokuteiGinouDocumentTargets(profile) {
  const shinseisho =
    profile.currentStatusOfResidence === undefined
      ? { label: "在留資格認定証明書交付申請書", filename: "nintei-shinseisho.docx", write: writeTokuteiNinteiShinseishoDocx }
      : { label: "在留資格変更許可申請書", filename: "henko-shinseisho.docx", write: writeTokuteiHenkoShinseishoDocx };
  return [
    shinseisho,
    {
      label: "1号特定技能外国人支援計画書",
      filename: "shien-keikakusho.docx",
      /** @param {import('../licenses/tokutei-ginou/eligibility/types.js').TokuteiGinouApplicantProfile} p @param {string} outPath */
      write: (p, outPath) => writeShienKeikakushoDocx(p.shienTaisei, outPath),
    },
    {
      label: "特定産業分野別 添付書類チェックリスト",
      filename: "checklist.docx",
      /** @param {import('../licenses/tokutei-ginou/eligibility/types.js').TokuteiGinouApplicantProfile} p @param {string} outPath */
      write: (p, outPath) => writeTokuteiChecklistDocx(p.ginouShiken.fieldKey, outPath),
    },
  ];
}

/**
 * 様式の一覧の末尾に「申請先・手数料の案内（地域）」のdocxを足す（docs/adr/0022-kawagoe-jurisdiction.md）。
 * @param {string} licenseCategory
 * @param {{ label: string, filename: string, write: (profile: any, outPath: string) => Promise<void> }[]} targets
 */
function withJurisdictionGuide(licenseCategory, targets) {
  return [
    ...targets,
    {
      label: `申請先・手数料の案内（${getAreaLabel()}）`,
      filename: "jurisdiction-guide.docx",
      /** @param {unknown} _profile @param {string} outPath */
      write: (_profile, outPath) => writeJurisdictionGuideDocx(licenseCategory, outPath),
    },
  ];
}

/**
 * 判定レポートの末尾に、地域の申請先・手数料の案内を足す（未登録の許可種別ならそのまま）。
 * @param {string} report
 * @param {string} licenseCategory
 * @returns {string}
 */
function appendJurisdictionGuide(report, licenseCategory) {
  const lines = formatJurisdictionGuideLines(licenseCategory, { todayIso: new Date().toISOString().slice(0, 10) });
  return lines.length > 0 ? `${report}\n\n${lines.join("\n")}` : report;
}

/**
 * 建設業許可を保有するクライアントか（経審の申請者の選択肢に出す対象。#293）。
 * `checkKeieiJikoShinsaPrerequisite`と同じく、`licenseCategory`省略時は建設業許可として扱う。
 * @param {import('../core/reminders/digest.js').ClientRecord} client
 * @returns {boolean}
 */
function hasConstructionLicense(client) {
  return (client.licenses ?? []).some((l) => (l.licenseCategory ?? "construction") === "construction");
}

/**
 * 経審フォームの申請者の選択肢（建設業許可を保有する既存クライアント名）を読み込む。
 * @param {string} clientsPath
 * @returns {Promise<string[]>}
 */
async function loadKeieiJikoShinsaClientNames(clientsPath) {
  const clients = await loadClients(clientsPath);
  return clients.filter(hasConstructionLicense).map((c) => c.clientName);
}

/**
 * 指定した様式生成モジュール一覧（targets）に沿って、profileから
 * 全様式のdocxサマリーを生成する（DOCUMENT_TARGETS・KOBUTSU_DOCUMENT_TARGETS共用）。
 * @param {{ label: string, filename: string, write: (profile: any, outPath: string) => Promise<void> }[]} targets
 * @param {any} profile
 * @param {string} sessionDir
 * @returns {Promise<{ label: string, filename: string }[]>}
 */
async function generateAllDocuments(targets, profile, sessionDir) {
  const results = [];
  for (const target of targets) {
    await target.write(profile, path.join(sessionDir, target.filename));
    results.push({ label: target.label, filename: target.filename });
  }
  return results;
}

/**
 * リクエストボディを文字列として読み取る（サイズ上限つき）。
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<string>}
 */
function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    /** @type {Buffer[]} */
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("リクエストボディが上限サイズを超えています"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/**
 * ブラウザ経由の攻撃（DNS rebinding・CSRF・クリックジャッキング）への防御。
 * 127.0.0.1 待受でも、悪意あるサイトがブラウザを踏み台にしてローカルサーバーへ
 * 到達し得るため、Host と Origin を自ホストに限定する（Issue #179）。
 * 参考: https://developer.mozilla.org/ja/docs/Web/Security/Attacks/DNS_rebinding
 */
const SECURITY_HEADERS = {
  // インライン script/style は既存ページが使用しているため許可。外部への通信・埋め込みは禁止する。
  "Content-Security-Policy":
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; " +
    "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  // no-referrer だと Chrome が同一オリジンのフォームPOSTでも Origin: null を送るため same-origin にする。
  "Referrer-Policy": "same-origin",
};

/**
 * 許可する Host/Origin の authority（ホスト:ポート）かを判定する。
 * @param {string | undefined} authority
 * @param {number | undefined} port 実際の待受ポート
 * @returns {boolean}
 */
function isLocalAuthority(authority, port) {
  if (!authority) return false;
  return ["127.0.0.1", "localhost", "[::1]"].some((h) => authority === `${h}:${port}`);
}

/**
 * リクエストを拒否すべき理由を返す（問題なければ null）。
 * @param {import('node:http').IncomingMessage} req
 * @returns {string | null}
 */
function rejectReason(req) {
  const port = req.socket.localPort;
  if (!isLocalAuthority(req.headers.host, port)) return "不正なHostヘッダー";
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (!origin.startsWith("http://") || !isLocalAuthority(origin.slice("http://".length), port)) {
        return "不正なOrigin";
      }
    } else if (req.headers["sec-fetch-site"] === "cross-site") {
      return "クロスサイトからの送信";
    }
  }
  return null;
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} statusCode
 * @param {string} html
 */
function respondHtml(res, statusCode, html) {
  res.writeHead(statusCode, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
}

/**
 * out/web/<sessionId>/<filename> 形式のダウンロードリクエストを処理する。
 * パストラバーサル対策として、解決後のパスが outDir 配下にあることを必ず確認する。
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} outDir
 */
async function serveDownload(req, res, outDir) {
  const relPath = decodeURIComponent((req.url ?? "").slice("/download/".length));
  const outDirResolved = path.resolve(outDir);
  const resolved = path.resolve(outDirResolved, relPath);

  if (resolved !== outDirResolved && !resolved.startsWith(outDirResolved + path.sep)) {
    respondHtml(res, 403, "<h1>Forbidden</h1>");
    return;
  }

  let data;
  try {
    data = await fs.readFile(resolved);
  } catch {
    respondHtml(res, 404, "<h1>Not Found</h1>");
    return;
  }

  res.writeHead(200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "Content-Disposition": `attachment; filename="${path.basename(resolved)}"`,
  });
  res.end(data);
}

/**
 * 下書きの許可種別に応じて、対応するインテイクフォームのHTMLを返す
 * （#73。`/drafts`・`/drafts/<id>` が種別を問わず同じ一覧・保存先を
 * 共有するための振り分け）。
 * @param {import('./draftStore.js').DraftLicenseCategory} licenseCategory
 * @param {{ profile?: import('./draftStore.js').DraftRecord["profile"], draftId?: string, savedNotice?: boolean, clientNames?: string[] }} options
 *   `clientNames`は経審フォームの申請者の選択肢（他の種別のフォームは使わない）
 * @returns {string}
 */
function renderDraftFormPage(licenseCategory, options) {
  // profileの実際の型は`licenseCategory`ごとに異なる（DraftRecord.profileは3種の
  // ユニオン型）が、保存時に対応するlicenseCategoryと一致させて書き込んでいるため
  // 実行時には型は必ず合致する。`any`にキャストして各フォームの固有型へ渡す。
  const anyOptions = /** @type {any} */ (options);
  if (licenseCategory === "kobutsu") return renderKobutsuFormPage(anyOptions);
  if (licenseCategory === "nouchi-tenyo") return renderNouchiTenyoFormPage(anyOptions);
  if (licenseCategory === "inshokuten-eigyo") return renderInshokutenEigyoFormPage(anyOptions);
  if (licenseCategory === "sanpai") return renderSanpaiFormPage(anyOptions);
  if (licenseCategory === "minpaku") return renderMinpakuFormPage(anyOptions);
  if (licenseCategory === "keiei-jiko-shinsa") return renderKeieiJikoShinsaFormPage(anyOptions);
  if (licenseCategory === "gijinkoku") return renderGijinkokuFormPage(anyOptions);
  if (licenseCategory === "tokutei-ginou") return renderTokuteiGinouFormPage(anyOptions);
  return renderFormPage(anyOptions);
}

/**
 * インテイクフォームのHTTPサーバー（未起動）を作成する。
 * テストから `outDir` を差し替えられるよう、起動処理とは分離している。
 *
 * @param {{ outDir?: string, clientsPath?: string, draftsPath?: string }} [options]
 * @returns {import('node:http').Server}
 */
export function createServer({
  outDir = DEFAULT_OUT_DIR,
  clientsPath = DEFAULT_CLIENTS_PATH,
  draftsPath = DEFAULT_DRAFTS_PATH,
} = {}) {
  return http.createServer(async (req, res) => {
    const startedAt = Date.now();
    res.on("finish", () => {
      // メソッド・パス・ステータス・所要時間のみ記録する。
      // POSTボディ（申請者情報）には顧客の氏名・財務情報等が含まれうるため、
      // ここでは意図的に出力しない。
      console.log(`${req.method} ${req.url} -> ${res.statusCode} (${Date.now() - startedAt}ms)`);
    });

    const url = req.url ?? "/";

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    const reason = rejectReason(req);
    if (reason) {
      respondHtml(res, 403, `<h1>Forbidden</h1><p>${reason}</p>`);
      return;
    }

    try {
      if (req.method === "GET" && (url === "/" || url === "/index.html")) {
        respondHtml(res, 200, renderFormPage());
        return;
      }

      if (req.method === "GET" && (url === "/reminders" || url.startsWith("/reminders?"))) {
        // `?range=<key>` で一覧を絞り込む（M7・FR-3.7）。クエリパラメータ未指定
        // （＝`/reminders`）の場合は従来どおり全件を表示する。不正な値が
        // 指定された場合も同様に全件表示にフォールバックする（エラーにしない）。
        const requestedRange = new URL(url, "http://localhost").searchParams.get("range");
        const clients = await loadClients(clientsPath);
        const alerts = buildReminderDigest(clients);
        const buckets = bucketizeAlerts(alerts);
        const activeRange = requestedRange && Object.hasOwn(buckets, requestedRange) ? requestedRange : null;
        // activeRange は直前の Object.hasOwn(buckets, requestedRange) で buckets 自身の
        // 既存キー（REMINDER_RANGES由来の固定集合）であることを確認済みのため安全。
        // eslint-disable-next-line security/detect-object-injection
        const displayedAlerts = activeRange ? buckets[activeRange] : alerts;
        const report = formatReminderDigest(displayedAlerts);
        respondHtml(
          res,
          200,
          renderReminderPage({
            report,
            clientCount: clients.length,
            actionableAlerts: filterDueAlerts(displayedAlerts),
            activeRange,
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/clients.csv") {
        const clients = await loadClients(clientsPath);
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="clients.csv"',
        });
        res.end(clientsToCsv(clients));
        return;
      }

      if (req.method === "GET" && url === "/drafts") {
        const drafts = await loadDrafts(draftsPath);
        respondHtml(res, 200, renderDraftsPage({ drafts }));
        return;
      }

      if (req.method === "POST" && url === "/drafts") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        const draftId = params.get("draftId") || undefined;
        const licenseCategory = /** @type {import('./draftStore.js').DraftLicenseCategory} */ (
          params.get("licenseCategory") || "construction"
        );
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        const profile = JSON.parse(profileJson);
        const record = await upsertDraft(profile, licenseCategory, draftId, draftsPath);
        respondHtml(
          res,
          200,
          renderDraftFormPage(getDraftLicenseCategory(record), {
            profile: record.profile,
            draftId: record.id,
            savedNotice: true,
            clientNames: await loadKeieiJikoShinsaClientNames(clientsPath),
          })
        );
        return;
      }

      if (req.method === "POST" && url.startsWith("/drafts/") && url.endsWith("/delete")) {
        const id = decodeURIComponent(url.slice("/drafts/".length, url.length - "/delete".length));
        const drafts = await removeDraft(id, draftsPath);
        respondHtml(res, 200, renderDraftsPage({ drafts }));
        return;
      }

      if (req.method === "GET" && url.startsWith("/drafts/")) {
        const id = decodeURIComponent(url.slice("/drafts/".length));
        const draft = await getDraft(id, draftsPath);
        if (!draft) {
          respondHtml(res, 404, "<h1>Not Found</h1><p>指定の下書きが見つかりません。</p>");
          return;
        }
        respondHtml(res, 200, renderDraftFormPage(getDraftLicenseCategory(draft), {
            profile: draft.profile,
            draftId: draft.id,
            clientNames: await loadKeieiJikoShinsaClientNames(clientsPath),
          }));
        return;
      }

      if (req.method === "POST" && url === "/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/construction/eligibility/types.js').ApplicantProfile} */
        const profile = JSON.parse(profileJson);

        const result = evaluateEligibility(profile);
        const report = appendJurisdictionGuide(formatEligibilityReport(profile, result), "construction");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("construction", DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(res, 200, renderResultPage({ profile, result, report, files, sessionId }));
        return;
      }

      if (req.method === "GET" && url === "/kobutsu") {
        respondHtml(res, 200, renderKobutsuFormPage());
        return;
      }

      if (req.method === "POST" && url === "/kobutsu/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/kobutsu/eligibility/types.js').KobutsuApplicantProfile} */
        const profile = JSON.parse(profileJson);

        const result = evaluateKobutsuEligibility(profile);
        const report = appendJurisdictionGuide(formatKobutsuEligibilityReport(profile, result), "kobutsu");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("kobutsu", KOBUTSU_DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 要件を充足（申請準備を進められます）", ng: "× 未充足の要件があります" },
            formPath: "/kobutsu",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/nouchi-tenyo") {
        respondHtml(res, 200, renderNouchiTenyoFormPage());
        return;
      }

      if (req.method === "POST" && url === "/nouchi-tenyo/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/nouchi-tenyo/eligibility/types.js').NouchiTenyoApplicantProfile} */
        const profile = JSON.parse(profileJson);

        const result = evaluateNouchiTenyoEligibility(profile);
        const report = appendJurisdictionGuide(formatNouchiTenyoEligibilityReport(profile, result), "nouchi-tenyo");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("nouchi-tenyo", NOUCHI_TENYO_DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 要件を充足（申請準備を進められます）", ng: "× 未充足の要件があります" },
            formPath: "/nouchi-tenyo",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/inshokuten-eigyo") {
        respondHtml(res, 200, renderInshokutenEigyoFormPage());
        return;
      }

      if (req.method === "POST" && url === "/inshokuten-eigyo/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/inshokuten-eigyo/eligibility/types.js').InshokutenApplicantProfile} */
        const profile = JSON.parse(profileJson);

        const result = evaluateInshokutenEligibility(profile);
        const report = appendJurisdictionGuide(formatInshokutenEligibilityReport(profile, result), "inshokuten-eigyo");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("inshokuten-eigyo", INSHOKUTEN_EIGYO_DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 要件を充足（申請準備を進められます）", ng: "× 未充足の要件があります" },
            formPath: "/inshokuten-eigyo",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/sanpai") {
        respondHtml(res, 200, renderSanpaiFormPage());
        return;
      }

      if (req.method === "POST" && url === "/sanpai/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/sanpai/eligibility/types.js').SanpaiApplicantProfile} */
        const profile = JSON.parse(profileJson);

        const result = evaluateSanpaiEligibility(profile);
        const report = appendJurisdictionGuide(formatSanpaiEligibilityReport(profile, result), "sanpai");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("sanpai", SANPAI_DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 要件を充足（申請準備を進められます）", ng: "× 未充足の要件があります" },
            formPath: "/sanpai",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/minpaku") {
        respondHtml(res, 200, renderMinpakuFormPage());
        return;
      }

      if (req.method === "POST" && url === "/minpaku/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/minpaku/eligibility/types.js').MinpakuApplicantProfile} */
        const profile = JSON.parse(profileJson);

        const result = evaluateMinpakuEligibility(profile);
        const report = appendJurisdictionGuide(formatMinpakuEligibilityReport(profile, result), "minpaku");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("minpaku", MINPAKU_DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 準備が整っています（届出準備を進められます）", ng: "× 未充足の項目があります" },
            formPath: "/minpaku",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/keiei-jiko-shinsa") {
        respondHtml(res, 200, renderKeieiJikoShinsaFormPage({ clientNames: await loadKeieiJikoShinsaClientNames(clientsPath) }));
        return;
      }

      if (req.method === "POST" && url === "/keiei-jiko-shinsa/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/keiei-jiko-shinsa/eligibility/types.js').KeieiJikoShinsaApplicantProfile} */
        const profile = JSON.parse(profileJson);

        // 経審は建設業許可の保有が前提条件のため、申請者名と一致する既存クライアントの
        // レコードを判定に渡す（docs/DESIGN_keiei-jiko-shinsa-core.md 4.1節）。
        // 見つからなければ許可を持たないレコードとして渡し、前提条件の未充足として表示する。
        const clients = await loadClients(clientsPath);
        const clientRecord = clients.find((c) => c.clientName === profile.applicantName) ?? {
          clientName: profile.applicantName,
          licenses: [],
        };

        const result = evaluateKeieiJikoShinsaReadiness(profile, clientRecord);
        const report = appendJurisdictionGuide(formatKeieiJikoShinsaReport(profile, result), "keiei-jiko-shinsa");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("keiei-jiko-shinsa", KEIEI_JIKO_SHINSA_DOCUMENT_TARGETS), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 準備が整っています（申請準備を進められます）", ng: "× 未充足の項目があります" },
            formPath: "/keiei-jiko-shinsa",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/gijinkoku") {
        respondHtml(res, 200, renderGijinkokuFormPage());
        return;
      }

      if (req.method === "POST" && url === "/gijinkoku/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/gijinkoku/eligibility/types.js').GijinkokuApplicantProfile} */
        const profile = JSON.parse(profileJson);
        // 報酬要件は2つの年収の比較のため、未入力のまま判定すると合否が曖昧になる。判定せずに入力を求める。
        if (!Number.isFinite(profile.hoshu?.offeredSalaryAnnual) || !Number.isFinite(profile.hoshu?.comparableJapaneseSalaryAnnual)) {
          throw new Error("報酬（提示する年収・日本人の年収水準）が未入力です");
        }

        const result = evaluateGijinkokuEligibility(profile);
        const report = appendJurisdictionGuide(formatGijinkokuEligibilityReport(profile, result), "gijinkoku");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("gijinkoku", gijinkokuDocumentTargets(profile)), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 要件を充足（申請準備を進められます）", ng: "× 未充足の要件があります" },
            formPath: "/gijinkoku",
          })
        );
        return;
      }

      if (req.method === "GET" && url === "/tokutei-ginou") {
        respondHtml(res, 200, renderTokuteiGinouFormPage());
        return;
      }

      if (req.method === "POST" && url === "/tokutei-ginou/submit") {
        const bodyText = await readRequestBody(req);
        const params = new URLSearchParams(bodyText);
        const profileJson = params.get("profileJson");
        if (!profileJson) {
          throw new Error("profileJson が送信されていません（フォームのJavaScriptが動作していない可能性があります）");
        }
        /** @type {import('../licenses/tokutei-ginou/eligibility/types.js').TokuteiGinouApplicantProfile} */
        const profile = JSON.parse(profileJson);
        // 報酬要件は2つの年収の比較のため、未入力のまま判定すると合否が曖昧になる。判定せずに入力を求める。
        const kijun = profile.shozokuKikanKijun;
        if (!Number.isFinite(kijun?.offeredSalaryAnnual) || !Number.isFinite(kijun?.comparableJapaneseSalaryAnnual)) {
          throw new Error("報酬（提示する年収・日本人の年収水準）が未入力です");
        }
        if (!profile.ginouShiken?.fieldKey || !profile.nihongoNouryoku || !profile.shienTaisei) {
          throw new Error("特定産業分野・日本語能力水準・支援体制の入力が不足しています");
        }

        const result = evaluateTokuteiGinouEligibility(profile);
        const report = appendJurisdictionGuide(formatTokuteiGinouEligibilityReport(profile, result), "tokutei-ginou");

        const sessionId = crypto.randomUUID();
        const sessionDir = path.join(outDir, sessionId);
        const files = await generateAllDocuments(withJurisdictionGuide("tokutei-ginou", tokuteiGinouDocumentTargets(profile)), profile, sessionDir);

        respondHtml(
          res,
          200,
          renderResultPage({
            profile,
            result,
            report,
            files,
            sessionId,
            judgmentLabels: { ok: "○ 要件を充足（申請準備を進められます）", ng: "× 未充足の要件があります" },
            formPath: "/tokutei-ginou",
          })
        );
        return;
      }

      if (req.method === "GET" && url.startsWith("/download/")) {
        await serveDownload(req, res, outDir);
        return;
      }

      respondHtml(res, 404, "<h1>Not Found</h1>");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      respondHtml(res, 400, `<h1>エラー</h1><pre>${escapeHtml(message)}</pre>`);
    }
  });
}

/**
 * サーバーを起動し、ローカルホストで待ち受ける。
 * @param {{ port?: number, outDir?: string, clientsPath?: string, draftsPath?: string }} [options]
 * @returns {import('node:http').Server}
 */
export function startServer({ port = 3000, outDir, clientsPath, draftsPath } = {}) {
  const server = createServer({ outDir, clientsPath, draftsPath });
  server.listen(port, "127.0.0.1", () => {
    console.log(`kensetsu-kyoka-toolkit インテイクフォームを起動しました: http://127.0.0.1:${port}`);
    console.log("（ローカルホストのみで待受しています。外部ネットワークには公開されません）");
  });
  return server;
}

// `node src/web/server.js` として直接実行された場合のみサーバーを起動する
// （テストから import した場合は起動しない）。Windows のパス区切り文字の違いを
// 吸収するため、比較には pathToFileURL を使う。
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 3000;
  // OUT_DIR・CLIENTS_PATH・DRAFTS_PATH は、E2Eテスト（Playwright）が実データ
  // （data/clients.json・data/drafts.json・out/web/配下）を汚さずに一時
  // ディレクトリへ向けられるようにするための環境変数（playwright.config.mjs参照）。
  // 通常の `npm run web` 利用時は未設定のままでよく、その場合は既定値が使われる。
  startServer({
    port,
    outDir: process.env.OUT_DIR || undefined,
    clientsPath: process.env.CLIENTS_PATH || undefined,
    draftsPath: process.env.DRAFTS_PATH || undefined,
  });
}
