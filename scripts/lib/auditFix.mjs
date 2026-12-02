/**
 * 依存の脆弱性を自動で直す（.github/workflows/audit-fix.yml・scripts/audit-fix.mjs）ための計算。
 *
 * 【なぜ要るか】
 * 2026-12-01、minimatch・glob に新しい脆弱性が公表され、main の Test・Nightly が npm audit で落ちた（#352・#353）。
 * この2つは package.json の overrides で版を決めているため、Dependabot のセキュリティ更新は
 * `security_update_not_possible` で毎回落ちる（Dependabot は overrides を書き換えない）。
 * `npm audit fix` も overrides の範囲の下限は上げない。人が気づくまで main が赤のままになっていた。
 * ここでは「overrides にある名前に脆弱性が残ったら、同じメジャーの最新版を下限にする」を計算する。
 * メジャーを上げる直しは壊れることがあるので自動ではしない（人に回す）。
 *   https://docs.npmjs.com/cli/commands/npm-audit （audit fix は semver の範囲の中でだけ直す）
 *   https://docs.npmjs.com/cli/configuring-npm/package-json#overrides
 */

/**
 * `^11.0.4` のような範囲の、メジャーと下限の版を読む。`^` 以外（固定・~・>= など）は null（自動では触らない）。
 * @param {unknown} spec
 * @returns {{ major: number, version: string } | null}
 */
export function parseCaret(spec) {
  if (typeof spec !== "string") return null;
  const m = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(spec.trim());
  if (!m) return null;
  return { major: Number(m[1]), version: `${m[1]}.${m[2]}.${m[3]}` };
}

/**
 * x.y.z どうしを比べる（a が大きければ正）。
 * @param {string} a
 * @param {string} b
 */
export function compareVersions(a, b) {
  const [a1 = 0, a2 = 0, a3 = 0] = a.split(".").map(Number);
  const [b1 = 0, b2 = 0, b3 = 0] = b.split(".").map(Number);
  return a1 - b1 || a2 - b2 || a3 - b3;
}

/**
 * 脆弱性が残っている名前のうち、overrides にあるものの下限を上げる案を作る。
 * @param {Iterable<string>} vulnerableNames `npm audit fix` のあとも残った脆弱性のパッケージ名
 * @param {Record<string, unknown>} overrides package.json の overrides（入れ子は扱わない）
 * @param {(name: string, major: number) => string | null} latestInMajor 同じメジャーの最新版（npm view）。無ければ null
 * @returns {{ bumps: Array<{ name: string, from: string, to: string }>, manual: string[] }}
 *   bumps: 書き換える案。manual: 自動では直せないので人に回す名前（^ 以外の書き方・同じメジャーに新しい版が無い）
 */
export function planOverrideBumps(vulnerableNames, overrides, latestInMajor) {
  /** @type {Array<{ name: string, from: string, to: string }>} */
  const bumps = [];
  /** @type {string[]} */
  const manual = [];
  const specs = new Map(Object.entries(overrides ?? {}));
  for (const name of new Set(vulnerableNames)) {
    if (!specs.has(name)) continue; // overrides に無いものは npm audit fix・Dependabot の受け持ち
    const from = String(specs.get(name));
    const cur = parseCaret(from);
    const latest = cur ? latestInMajor(name, cur.major) : null;
    if (!cur || !latest || compareVersions(latest, cur.version) <= 0) {
      manual.push(name);
      continue;
    }
    bumps.push({ name, from, to: `^${latest}` });
  }
  return { bumps, manual };
}

/**
 * `npm audit --json` から、脆弱性のあるパッケージ名（level 以上）を取り出す。
 * @param {unknown} report
 * @returns {string[]}
 */
export function vulnerableNames(report) {
  const vulns = /** @type {{ vulnerabilities?: Record<string, { name?: string }> }} */ (report ?? {}).vulnerabilities;
  if (!vulns || typeof vulns !== "object") {
    throw new Error("npm audit の結果に vulnerabilities がありません（npm audit が失敗した可能性）");
  }
  return Object.entries(vulns).map(([k, v]) => String(v?.name ?? k));
}
