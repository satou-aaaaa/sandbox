import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_AREA,
  listAreas,
  getAreaLabel,
  getJurisdictionGuide,
  isGuideStale,
  formatYen,
  kawagoeShokuhinFee,
  kawagoeSanpaiFee,
  resolveKawagoeSanpaiAuthority,
  formatJurisdictionGuideLines,
  writeJurisdictionGuideDocx,
} from "../src/core/jurisdictions/index.js";
import { KAWAGOE_GUIDES } from "../src/core/jurisdictions/saitamaKawagoe.js";
import { resolveReviewPack } from "../src/core/documents/reviewPack.js";
import { resolveShinseishoSummaryRows } from "../src/licenses/inshokuten-eigyo/documents/shinseishoSummary.js";

/** 9種の許可種別（src/licenses/ のディレクトリ名と同じキー）。 */
const NINE = ["construction", "kobutsu", "sanpai", "minpaku", "gijinkoku", "keiei-jiko-shinsa", "nouchi-tenyo", "inshokuten-eigyo", "tokutei-ginou"];

test("既定の地域は埼玉県川越市で、9種すべての案内がある", () => {
  assert.equal(DEFAULT_AREA, "saitama-kawagoe");
  assert.deepEqual(listAreas(), ["saitama-kawagoe"]);
  assert.equal(getAreaLabel(), "埼玉県川越市");
  for (const c of NINE) assert.ok(getJurisdictionGuide(c), `${c} の案内が無い`);
  assert.deepEqual(Object.keys(KAWAGOE_GUIDES).sort(), [...NINE].sort());
});

test("どの案内にも行政庁・窓口・払い方・公式の出典（https）・確認日がある", () => {
  for (const c of NINE) {
    const g = /** @type {import('../src/core/jurisdictions/saitamaKawagoe.js').JurisdictionGuide} */ (getJurisdictionGuide(c));
    assert.equal(g.licenseCategory, c);
    assert.ok(g.authority.length > 0);
    assert.ok(g.windows.length > 0);
    assert.ok(g.payment.length > 0);
    assert.match(g.checkedOn, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(g.sources.length > 0);
    for (const s of g.sources) {
      assert.match(s.url, /^https:\/\/www\.(pref\.saitama\.lg\.jp|city\.kawagoe\.saitama\.jp|police\.pref\.saitama\.lg\.jp|moj\.go\.jp)\//, `${c}: 公式サイト以外の出典 ${s.url}`);
    }
  }
});

test("申請先の振り分け: 建設業・経審・民泊・農地は埼玉県、飲食店は川越市保健所、古物は公安委員会、在留は国", () => {
  assert.match(getJurisdictionGuide("construction")?.authority ?? "", /埼玉県知事/);
  assert.match(getJurisdictionGuide("keiei-jiko-shinsa")?.authority ?? "", /埼玉県知事/);
  assert.match(getJurisdictionGuide("minpaku")?.authority ?? "", /埼玉県知事/);
  assert.match(getJurisdictionGuide("nouchi-tenyo")?.authority ?? "", /埼玉県知事/);
  assert.match(getJurisdictionGuide("inshokuten-eigyo")?.authority ?? "", /川越市保健所/);
  assert.match(getJurisdictionGuide("kobutsu")?.authority ?? "", /埼玉県公安委員会/);
  assert.match(getJurisdictionGuide("gijinkoku")?.authority ?? "", /出入国在留管理庁/);
  assert.match(getJurisdictionGuide("tokutei-ginou")?.authority ?? "", /出入国在留管理庁/);
});

test("未登録の地域・許可種別は undefined・空配列", () => {
  assert.equal(getJurisdictionGuide("construction", "tokyo"), undefined);
  assert.equal(getJurisdictionGuide("unknown"), undefined);
  assert.equal(getAreaLabel("tokyo"), undefined);
  assert.deepEqual(formatJurisdictionGuideLines("unknown"), []);
});

test("川越市の食品営業許可の手数料（新規・継続）", () => {
  assert.equal(kawagoeShokuhinFee("飲食店営業", "shinki"), 17600);
  assert.equal(kawagoeShokuhinFee("飲食店営業", "keizoku"), 14000);
  assert.equal(kawagoeShokuhinFee("複合型そうざい製造業", "shinki"), 35000);
  assert.equal(kawagoeShokuhinFee("存在しない業種", "shinki"), undefined);
});

test("川越市の産廃処理業の手数料", () => {
  assert.equal(kawagoeSanpaiFee("収集運搬業", "shinki"), 81000);
  assert.equal(kawagoeSanpaiFee("収集運搬業", "koushin"), 73000);
  assert.equal(kawagoeSanpaiFee("特別管理処分業", "henkou"), 95000);
});

test("formatYen: 金額と、確かめられていない額（null）", () => {
  assert.equal(formatYen(17600), "17,600円");
  assert.equal(formatYen(null), "要確認");
});

test("産廃の申請先: 県等の収集運搬業許可を持つ・予定なら埼玉県", () => {
  const r = resolveKawagoeSanpaiAuthority({ businessType: "collection", hasTsumikaeHokan: false, hasOrPlansOtherSaitamaPermit: true });
  assert.equal(r.authority, "埼玉県");
});

test("産廃の申請先: 川越市内で積替え保管をするなら川越市", () => {
  const r = resolveKawagoeSanpaiAuthority({ businessType: "collection", hasTsumikaeHokan: true, tsumikaeInKawagoe: true, hasOrPlansOtherSaitamaPermit: true });
  assert.equal(r.authority, "川越市");
  assert.match(r.reason, /紛争予防条例/);
});

test("産廃の申請先: 川越市内の処分施設なら川越市、市外の施設は要確認", () => {
  assert.equal(resolveKawagoeSanpaiAuthority({ businessType: "disposal", hasTsumikaeHokan: false, disposalInKawagoe: true, hasOrPlansOtherSaitamaPermit: false }).authority, "川越市");
  assert.equal(resolveKawagoeSanpaiAuthority({ businessType: "disposal", hasTsumikaeHokan: false, disposalInKawagoe: false, hasOrPlansOtherSaitamaPermit: false }).authority, "要確認");
  assert.equal(resolveKawagoeSanpaiAuthority({ businessType: "collection", hasTsumikaeHokan: true, tsumikaeInKawagoe: false, hasOrPlansOtherSaitamaPermit: false }).authority, "要確認");
});

test("産廃の申請先: 県等の許可を持たない積替えなしの収集運搬は、事業範囲しだいで要確認", () => {
  const r = resolveKawagoeSanpaiAuthority({ businessType: "collection", hasTsumikaeHokan: false, hasOrPlansOtherSaitamaPermit: false });
  assert.equal(r.authority, "要確認");
  assert.match(r.reason, /川越市に申請できる/);
});

test("isGuideStale: 確認日から6か月を過ぎたら true", () => {
  assert.equal(isGuideStale("2026-12-01", "2027-06-01"), false);
  assert.equal(isGuideStale("2026-12-01", "2027-06-02"), true);
  assert.equal(isGuideStale("2026-12-01", "2026-12-01"), false);
});

test("formatJurisdictionGuideLines: 見出し・窓口・手数料・出典・確認の注意を含む", () => {
  const lines = formatJurisdictionGuideLines("inshokuten-eigyo", { todayIso: "2026-12-02" });
  const text = lines.join("\n");
  assert.match(lines[0], /申請先と手数料（埼玉県川越市）/);
  assert.match(text, /川越市保健所/);
  assert.match(text, /17,600円/);
  assert.match(text, /https:\/\/www\.city\.kawagoe\.saitama\.jp\//);
  assert.match(text, /提出前に必ず窓口で確認/);
  assert.doesNotMatch(text, /か月以上たっています/);
});

test("formatJurisdictionGuideLines: 古くなったら見直しの注意を出す", () => {
  const text = formatJurisdictionGuideLines("construction", { todayIso: "2027-12-01" }).join("\n");
  assert.match(text, /6か月以上たっています/);
});

test("案内のdocxを9種すべて書き出せる", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jurisdiction-"));
  try {
    for (const c of NINE) {
      const out = join(dir, `${c}.docx`);
      await writeJurisdictionGuideDocx(c, out);
      assert.ok(statSync(out).size > 0);
    }
    await assert.rejects(() => writeJurisdictionGuideDocx("unknown", join(dir, "x.docx")), /未登録/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("押印前レビューパック: licenseCategory を渡すと申請先の案内が入り、渡さなければ入らない", () => {
  const eligibility = { eligible: true, checks: [], blockingIssues: [] };
  const base = { title: "古物商許可申請", applicantLabel: "ダミー太郎", eligibility, generatedDateIso: "2026-12-01" };
  assert.deepEqual(resolveReviewPack(base).jurisdictionLines, []);
  const withGuide = resolveReviewPack({ ...base, licenseCategory: "kobutsu" });
  assert.ok(withGuide.jurisdictionLines.some((l) => l.includes("埼玉県公安委員会")));
});

test("飲食店営業許可サマリー: 川越市保健所なら川越市の手数料の行が付き、他の自治体なら付かない", () => {
  const profile = /** @type {any} */ ({ applicantName: "ダミー", storeAddress: "川越市内", municipalityName: "川越市", shisetsu: {}, sekininsha: {} });
  const rows = resolveShinseishoSummaryRows(profile);
  const fee = rows.find((r) => r[0].startsWith("申請手数料"));
  assert.ok(fee);
  assert.match(fee[1], /新規 17,600円 \/ 継続 14,000円/);
  const other = resolveShinseishoSummaryRows({ ...profile, municipalityName: "東京都" });
  assert.equal(other.find((r) => r[0].startsWith("申請手数料")), undefined);
});
