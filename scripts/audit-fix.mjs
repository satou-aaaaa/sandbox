#!/usr/bin/env node
/**
 * 依存の脆弱性を自動で直す（.github/workflows/audit-fix.yml から毎日。手元でも動く）。
 * 考え方は scripts/lib/auditFix.mjs の冒頭。
 *
 * 1. 本体と agent/ で `npm audit fix`（--force は使わない。メジャーは上げない）
 * 2. 本体の overrides にある名前に脆弱性が残ったら、同じメジャーの最新版を下限にして `npm install`
 * 3. 結果を --out のファイル（Markdown）に書く
 *
 * 終了コード: 0 = 脆弱性は残っていない（直したかどうかは git diff で見る）、
 *            3 = 自動では直せないものが残った（人が docs/DEPENDENCY_OVERRIDES.md の手順で直す）、それ以外 = 異常。
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { planOverrideBumps, vulnerableNames } from "./lib/auditFix.mjs";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const out = outIdx === -1 ? null : args[outIdx + 1];
const root = process.cwd();
const dirs = [".", "agent"];
const shell = process.platform === "win32";

/**
 * @param {string[]} cmd
 * @param {string} cwd
 */
function npm(cmd, cwd) {
  const r = spawnSync("npm", cmd, { cwd, encoding: "utf8", shell, maxBuffer: 64 * 1024 * 1024 });
  return r;
}

/** @param {string} cwd */
function audit(cwd) {
  const r = npm(["audit", "--json", "--package-lock-only"], cwd);
  try {
    return vulnerableNames(JSON.parse(r.stdout));
  } catch (e) {
    throw new Error(`npm audit の結果を読めません（${cwd}）: ${e instanceof Error ? e.message : String(e)} ${(r.stderr || "").slice(0, 300)}`, { cause: e });
  }
}

/** @type {string[]} */
const lines = ["## 依存の脆弱性の自動修正", ""];
/** @type {string[]} */
const remaining = [];

for (const d of dirs) {
  const cwd = path.join(root, d);
  const before = audit(cwd);
  if (before.length === 0) {
    lines.push(`- \`${d}\`: 脆弱性なし`);
    continue;
  }
  // scripts は動かさない（依存のインストールスクリプトを CI の書き込み権限の中で走らせない）
  npm(["audit", "fix", "--ignore-scripts", "--no-fund"], cwd);
  let after = audit(cwd);

  if (d === "." && after.length > 0) {
    const pkgPath = path.join(cwd, "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    const { bumps, manual } = planOverrideBumps(after, pkg.overrides ?? {}, (name, major) => {
      const r = npm(["view", `${name}@^${major}`, "version", "--json"], cwd);
      try {
        const v = JSON.parse(r.stdout);
        return Array.isArray(v) ? String(v.at(-1)) : typeof v === "string" ? v : null;
      } catch {
        return null;
      }
    });
    for (const b of bumps) {
      pkg.overrides[b.name] = b.to;
      lines.push(`- overrides の \`${b.name}\` を \`${b.from}\` → \`${b.to}\` に上げた（docs/DEPENDENCY_OVERRIDES.md の表も合わせること）`);
    }
    for (const m of manual) lines.push(`- overrides の \`${m}\` は自動では上げられない（^ 以外の書き方か、同じメジャーに新しい版が無い）`);
    if (bumps.length > 0) {
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
      npm(["install", "--ignore-scripts", "--no-audit", "--no-fund"], cwd);
      after = audit(cwd);
    }
  }

  const fixed = before.filter((n) => !after.includes(n));
  lines.push(`- \`${d}\`: 直した ${fixed.length} 件${fixed.length ? `（${fixed.join("・")}）` : ""}、残り ${after.length} 件${after.length ? `（${after.join("・")}）` : ""}`);
  remaining.push(...after.map((n) => `${d}:${n}`));
}

if (remaining.length > 0) {
  lines.push("", "自動では直せないものが残りました。docs/DEPENDENCY_OVERRIDES.md の手順で直してください（メジャーを上げる直しは人が確かめる）。");
}
const text = lines.join("\n") + "\n";
if (out) writeFileSync(out, text);
process.stdout.write(text);
process.exit(remaining.length > 0 ? 3 : 0);
