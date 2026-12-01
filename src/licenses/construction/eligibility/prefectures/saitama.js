/**
 * 建設業許可の都道府県固有ルール: 埼玉県（M6。docs/adr/0005-*.md の合成の仕組みに登録する最初の都道府県）。
 *
 * 共通5要件の合否は変えない。埼玉県知事許可で手続きの段取りに関わる点を、
 * 「満たす（passed: true）」の確認事項（warnings）として判定結果に加えるだけ
 * （要件そのものを増やすような埼玉県独自の許可基準は、公式の手引き「はじめに」には書かれていない）。
 *
 * 【根拠・出典】（2026-12-01 確認。データ本体は src/core/jurisdictions/saitamaKawagoe.js）
 * - 埼玉県「建設業許可申請の手引き はじめに」 https://www.pref.saitama.lg.jp/documents/44992/002_hajimeni_202504.pdf
 * - 埼玉県「建設業許可等申請窓口における手数料収納方法の変更」 https://www.pref.saitama.lg.jp/a1002/kensetugyo/cashless.html
 * - 埼玉県「建設業許可の電子申請」 https://www.pref.saitama.lg.jp/a1002/kensetugyo/denshi.html
 */
import { getJurisdictionGuide } from "../../../../core/jurisdictions/index.js";

export const SAITAMA = "埼玉県";

/**
 * 埼玉県知事許可の申請で確認する点を返す。
 * @param {import('../types.js').ApplicantProfile} _profile
 * @returns {import('../types.js').RequirementCheckResult[]}
 */
export function checkSaitamaProcedure(_profile) {
  const guide = getJurisdictionGuide("construction");
  const window = guide?.windows[0];
  return [
    {
      key: "saitamaProcedure",
      label: "埼玉県での申請手続き（確認事項）",
      passed: true,
      reasons: [`申請先は${window ? window.name : "埼玉県 県土整備部 建設管理課"}（埼玉県知事許可）`],
      warnings: [
        "手数料は窓口でキャッシュレスか、窓口で受け取る納付書で払う。収入証紙は使えない",
        "原則は窓口へ持参。電子申請（JCIP）で出せるのは許可申請書・変更届・廃業届で、承継の認可申請は電子申請できない",
        "許可後は決算後4か月以内に変更届（決算報告）を出す",
      ],
    },
  ];
}
