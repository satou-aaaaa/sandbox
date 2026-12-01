/**
 * 地域ごとの「申請先・手数料・払い方・手順」の案内（許可種別に依存しない共通コア）。
 *
 * いまは埼玉県川越市だけを登録している（docs/adr/0022-kawagoe-jurisdiction.md）。
 * 案内は判定（合否）に使わない。結果画面・押印前レビューパック・案内のdocxに出すだけ。
 *
 * 【根拠・出典】データと出典URLは ./saitamaKawagoe.js の冒頭にまとめている。
 * 産業廃棄物の振り分けの根拠: 川越市「産業廃棄物処理業 許可申請等の手引き（令和8年2月）」Ⅲ-2
 * https://www.city.kawagoe.saitama.jp/_res/projects/default_project/_page_/001/012/269/tebiki-0802.pdf
 */
import { Document } from "docx";
import {
  A4_PAGE_PROPERTIES,
  buildBulletList,
  buildDisclaimerParagraph,
  buildHeaderedTable,
  buildLabeledTable,
  buildSubHeading,
  buildTitleHeading,
  writeDocxFile,
} from "../documents/common.js";
import { KAWAGOE_AREA_LABEL, KAWAGOE_GUIDES, KAWAGOE_SANPAI_FEES, KAWAGOE_SHOKUHIN_FEES } from "./saitamaKawagoe.js";

/** 既定の地域（この版は埼玉県川越市向け）。 */
export const DEFAULT_AREA = "saitama-kawagoe";

/**
 * 登録済みの地域。キーを外から受け取るため、プロトタイプのキー名で引かれないよう Map で持つ
 * （prefectureRules.js と同じ考え方）。
 * @type {ReadonlyMap<string, {label: string, guides: ReadonlyMap<string, import('./saitamaKawagoe.js').JurisdictionGuide>}>}
 */
const AREAS = new Map([["saitama-kawagoe", { label: KAWAGOE_AREA_LABEL, guides: new Map(Object.entries(KAWAGOE_GUIDES)) }]]);

/** 食品営業許可の手数料（川越市）を業種名で引くための Map。 */
const SHOKUHIN_FEES = new Map(Object.entries(KAWAGOE_SHOKUHIN_FEES));

/** 産廃処理業の手数料（川越市）を区分名で引くための Map。 */
const SANPAI_FEES = new Map(Object.entries(KAWAGOE_SANPAI_FEES));

/** 案内を見直す目安（月数）。これを過ぎたら「古いかもしれない」と注意を出す。 */
export const REVIEW_INTERVAL_MONTHS = 6;

/**
 * 登録済みの地域のキー一覧。
 * @returns {string[]}
 */
export function listAreas() {
  return [...AREAS.keys()];
}

/**
 * 地域の表示名。未登録なら undefined。
 * @param {string} [area]
 * @returns {string | undefined}
 */
export function getAreaLabel(area = DEFAULT_AREA) {
  return AREAS.get(area)?.label;
}

/**
 * 許可種別の、地域での申請先の案内を返す。未登録の地域・許可種別なら undefined。
 * @param {string} licenseCategory
 * @param {string} [area]
 * @returns {import('./saitamaKawagoe.js').JurisdictionGuide | undefined}
 */
export function getJurisdictionGuide(licenseCategory, area = DEFAULT_AREA) {
  return AREAS.get(area)?.guides.get(licenseCategory);
}

/**
 * 出典を確認した日から見直しの目安を過ぎているか。
 * @param {string} checkedOnIso 出典を確認した日（YYYY-MM-DD）
 * @param {string} todayIso 今日（YYYY-MM-DD）
 * @param {number} [months]
 * @returns {boolean}
 */
export function isGuideStale(checkedOnIso, todayIso, months = REVIEW_INTERVAL_MONTHS) {
  const [y, m, d] = checkedOnIso.split("-").map(Number);
  const limit = new Date(Date.UTC(y, m - 1 + months, d));
  return new Date(`${todayIso}T00:00:00Z`).getTime() > limit.getTime();
}

/**
 * 金額の表示（null は「要確認」）。
 * @param {number | null} amountYen
 * @returns {string}
 */
export function formatYen(amountYen) {
  return amountYen === null ? "要確認" : `${amountYen.toLocaleString("ja-JP")}円`;
}

/**
 * 川越市保健所の食品営業許可の手数料。業種が表に無ければ undefined。
 * @param {string} gyoshu 許可業種（例: "飲食店営業"）
 * @param {"shinki" | "keizoku"} kind 新規か継続か
 * @returns {number | undefined}
 */
export function kawagoeShokuhinFee(gyoshu, kind) {
  const fee = SHOKUHIN_FEES.get(gyoshu);
  if (!fee) return undefined;
  return kind === "shinki" ? fee.shinki : fee.keizoku;
}

/**
 * @typedef {Object} SanpaiRouteInput 川越市の産業廃棄物処理業の申請先を決めるための入力
 * @property {"collection" | "disposal"} businessType 収集運搬業か処分業か
 * @property {boolean} hasTsumikaeHokan 積替え保管をするか
 * @property {boolean} [tsumikaeInKawagoe] 積替え保管の施設が川越市内か（hasTsumikaeHokan のときだけ使う）
 * @property {boolean} [disposalInKawagoe] 処分の施設が川越市内か（disposal のときだけ使う）
 * @property {boolean} hasOrPlansOtherSaitamaPermit 埼玉県知事・さいたま市長・越谷市長・川口市長の収集運搬業許可を持っている、または申請する予定か
 */

/**
 * @typedef {Object} SanpaiRoute
 * @property {"埼玉県" | "川越市" | "要確認"} authority 申請先
 * @property {string} reason 理由
 */

/**
 * 川越市の事業者の産業廃棄物処理業の申請先（埼玉県か川越市か）を決める。
 *
 * 川越市の手引きⅢ-2: 積替え保管を除く収集運搬業は、埼玉県知事・さいたま市長・越谷市長・川口市長の
 * 許可を既に持つか申請予定なら、川越市には申請できない。処分業と、川越市内での積替え保管は川越市。
 * 施設が川越市の外にある場合はこの関数の対象外（その施設の所在地の行政庁）なので「要確認」を返す。
 *
 * @param {SanpaiRouteInput} input
 * @returns {SanpaiRoute}
 */
export function resolveKawagoeSanpaiAuthority(input) {
  if (input.businessType === "disposal") {
    return input.disposalInKawagoe
      ? { authority: "川越市", reason: "処分施設が川越市内にあるため、川越市長の許可（手引きⅢ-2）" }
      : { authority: "要確認", reason: "処分施設が川越市外にあるため、施設の所在地の行政庁へ確認する" };
  }
  if (input.hasTsumikaeHokan) {
    return input.tsumikaeInKawagoe
      ? { authority: "川越市", reason: "川越市内で積替え保管をするため、川越市長の許可。紛争予防条例の事前手続きが要る（手引きⅢ-1・Ⅲ-2）" }
      : { authority: "要確認", reason: "積替え保管の施設が川越市外にあるため、施設の所在地の行政庁へ確認する" };
  }
  if (input.hasOrPlansOtherSaitamaPermit) {
    return { authority: "埼玉県", reason: "県等の収集運搬業許可を持つ・申請予定のため、川越市には申請できない（手引きⅢ-2の※）" };
  }
  return {
    authority: "要確認",
    reason:
      "県等の収集運搬業許可を持たず申請する予定もなければ川越市に申請できる（手引きⅢ-2）。運ぶ範囲が川越市の外にも及ぶなら埼玉県への申請になる見込みなので、事業範囲を決めてから窓口で確認する",
  };
}

/**
 * 川越市の産業廃棄物処理業の手数料（新規・更新・変更）。
 * @param {keyof typeof KAWAGOE_SANPAI_FEES} kubun
 * @param {"shinki" | "koushin" | "henkou"} kind
 * @returns {number}
 */
export function kawagoeSanpaiFee(kubun, kind) {
  const fee = SANPAI_FEES.get(kubun);
  if (!fee) throw new Error(`川越市の産廃処理業の手数料の区分が未登録です: ${kubun}`);
  if (kind === "shinki") return fee.shinki;
  return kind === "koushin" ? fee.koushin : fee.henkou;
}

/**
 * 案内をテキストの行にする（結果画面の判定レポートの末尾などに使う）。
 * 未登録なら空配列。
 * @param {string} licenseCategory
 * @param {{ area?: string, todayIso?: string }} [options]
 * @returns {string[]}
 */
export function formatJurisdictionGuideLines(licenseCategory, options = {}) {
  const area = options.area ?? DEFAULT_AREA;
  const guide = getJurisdictionGuide(licenseCategory, area);
  if (!guide) return [];
  const lines = [];
  lines.push(`## 申請先と手数料（${getAreaLabel(area)}）`);
  lines.push(`手続き: ${guide.procedureName}`);
  lines.push(`許可・受理する行政庁: ${guide.authority}`);
  for (const w of guide.windows) {
    lines.push(`窓口: ${[w.name, w.address, w.tel && `電話 ${w.tel}`, w.hours].filter(Boolean).join(" / ")}`);
  }
  for (const f of guide.fees) {
    lines.push(`手数料: ${f.label} ${formatYen(f.amountYen)}${f.note ? `（${f.note}）` : ""}`);
  }
  lines.push(`払い方: ${guide.payment}`);
  for (const s of guide.steps) lines.push(`- ${s}`);
  for (const u of guide.unverified) lines.push(`要確認: ${u}`);
  lines.push(`出典（${guide.checkedOn} 確認）:`);
  for (const s of guide.sources) lines.push(`- ${s.title} ${s.url}`);
  if (options.todayIso && isGuideStale(guide.checkedOn, options.todayIso)) {
    lines.push(`注意: 出典の確認から${REVIEW_INTERVAL_MONTHS}か月以上たっています。窓口・手数料が変わっていないか確かめてください`);
  }
  lines.push("※ 窓口・手数料は変わることがあります。提出前に必ず窓口で確認してください。");
  return lines;
}

/**
 * 案内のdocx（申請先・手数料の案内）を組み立てる。未登録の許可種別なら Error。
 * @param {string} licenseCategory
 * @param {{ area?: string }} [options]
 * @returns {Document}
 */
export function buildJurisdictionGuideDocument(licenseCategory, options = {}) {
  const area = options.area ?? DEFAULT_AREA;
  const guide = getJurisdictionGuide(licenseCategory, area);
  if (!guide) throw new Error(`申請先の案内が未登録です: ${area} / ${licenseCategory}`);
  return new Document({
    sections: [
      {
        properties: A4_PAGE_PROPERTIES,
        children: [
          buildTitleHeading(`申請先・手数料の案内 — ${guide.procedureName}（${getAreaLabel(area)}）`),
          buildDisclaimerParagraph(),
          buildLabeledTable([
            ["許可・受理する行政庁", guide.authority],
            ["払い方", guide.payment],
            ["出典を確認した日", guide.checkedOn],
          ]),
          buildSubHeading("窓口"),
          buildHeaderedTable(
            ["窓口", "所在地", "電話", "受付"],
            guide.windows.map((w) => [w.name, w.address ?? "", w.tel ?? "", w.hours ?? ""])
          ),
          ...(guide.fees.length > 0
            ? [buildSubHeading("手数料"), buildHeaderedTable(["内容", "金額", "補足"], guide.fees.map((f) => [f.label, formatYen(f.amountYen), f.note ?? ""]))]
            : []),
          ...buildBulletList("進め方・注意点", guide.steps),
          ...buildBulletList("公式情報源でまだ確かめられていないこと（窓口で確認）", guide.unverified, { warning: true }),
          ...buildBulletList("出典", guide.sources.map((s) => `${s.title} ${s.url}`)),
        ],
      },
    ],
  });
}

/**
 * 案内のdocxを書き出す。
 * @param {string} licenseCategory
 * @param {string} outPath
 * @param {{ area?: string }} [options]
 */
export async function writeJurisdictionGuideDocx(licenseCategory, outPath, options = {}) {
  await writeDocxFile(buildJurisdictionGuideDocument(licenseCategory, options), outPath);
}
