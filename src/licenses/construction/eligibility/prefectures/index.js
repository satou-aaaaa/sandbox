/**
 * 都道府県固有ルールの登録（M6）。evaluateEligibility を読み込んだ時点で登録する。
 * 都道府県を足すときは prefectures/<都道府県>.js を作ってここに1行足す（docs/adr/0022-kawagoe-jurisdiction.md）。
 *
 * 【根拠・出典】埼玉県「建設業許可申請の手引き はじめに」 https://www.pref.saitama.lg.jp/documents/44992/002_hajimeni_202504.pdf
 *（各都道府県の根拠は prefectures/<都道府県>.js の冒頭）
 */
import { registerPrefectureRules } from "../prefectureRules.js";
import { SAITAMA, checkSaitamaProcedure } from "./saitama.js";

/** 登録済みの都道府県固有ルールをすべて登録する（何度呼んでもよい）。 */
export function registerAllPrefectureRules() {
  registerPrefectureRules(SAITAMA, checkSaitamaProcedure);
}

registerAllPrefectureRules();
