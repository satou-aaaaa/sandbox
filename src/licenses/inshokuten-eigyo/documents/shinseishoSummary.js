/**
 * 飲食店営業許可申請書の記載内容サマリー（FR-I2.1）。
 * 他モジュールと同じ3関数パターン（resolve<様式名>Rows / build<様式名>Document /
 * write<様式名>Docx）を踏襲する。
 */
import { Document } from "docx";
import {
  A4_PAGE_PROPERTIES,
  buildTitleHeading,
  buildDisclaimerParagraph,
  buildLabeledTable,
  buildBulletList,
  orNotEntered,
  writeDocxFile,
} from "../../../core/documents/common.js";
import { HACCP_CONTINUING_OBLIGATION_NOTICE } from "../eligibility/disclaimer.js";
import { formatYen, kawagoeShokuhinFee } from "../../../core/jurisdictions/index.js";

/**
 * @param {import('../eligibility/types.js').InshokutenApplicantProfile} profile
 * @returns {[string, string][]}
 */
export function resolveShinseishoSummaryRows(profile) {
  /** @type {[string, string][]} */
  const rows = [
    ["申請者（営業者）氏名", orNotEntered(profile.applicantName)],
    ["屋号", orNotEntered(profile.businessName)],
    ["営業所所在地", orNotEntered(profile.storeAddress)],
    ["管轄自治体（保健所）", orNotEntered(profile.municipalityName)],
    ["食品衛生責任者", orNotEntered(profile.sekininsha?.name)],
    ["資格の種別", orNotEntered(profile.sekininsha?.qualificationType)],
    ["開業予定日", orNotEntered(profile.plannedOpeningDateIso)],
  ];
  // 川越市保健所の管轄なら、川越市の手数料を載せる（川越市「許可業種と手数料」
  // https://www.city.kawagoe.saitama.jp/sangyo/b-shokuhin/1012381/1012389.html 。2026-12-01 確認）
  if ((profile.municipalityName ?? "").includes("川越")) {
    const shinki = kawagoeShokuhinFee("飲食店営業", "shinki");
    const keizoku = kawagoeShokuhinFee("飲食店営業", "keizoku");
    rows.push(["申請手数料（川越市保健所）", `新規 ${formatYen(shinki ?? null)} / 継続 ${formatYen(keizoku ?? null)}（提出前に保健所で確認）`]);
  }
  return rows;
}

/**
 * @param {import('../eligibility/types.js').InshokutenApplicantProfile} profile
 * @returns {Document}
 */
export function buildShinseishoSummaryDocument(profile) {
  return new Document({
    sections: [
      {
        properties: A4_PAGE_PROPERTIES,
        children: [
          buildTitleHeading("飲食店営業許可申請書 — 申請内容サマリー"),
          buildDisclaimerParagraph(),
          buildLabeledTable(resolveShinseishoSummaryRows(profile)),
          ...buildBulletList("重要な注意事項", [HACCP_CONTINUING_OBLIGATION_NOTICE], { warning: true }),
        ],
      },
    ],
  });
}

/**
 * @param {import('../eligibility/types.js').InshokutenApplicantProfile} profile
 * @param {string} outPath
 */
export async function writeShinseishoSummaryDocx(profile, outPath) {
  await writeDocxFile(buildShinseishoSummaryDocument(profile), outPath);
}
