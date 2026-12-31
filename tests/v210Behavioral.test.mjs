import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseCsvStatement,
  dedupeTransactions,
} from "../src/utils/statementParser.ts";
import {
  planMonthToYearMonth,
  resolveTrackerBucket,
} from "../src/utils/trackerSync.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SEMANTIC_TOKENS = [
  "--v-cyan",
  "--v-teal",
  "--v-emerald",
  "--v-amber",
  "--v-amber-strong",
  "--v-orange",
  "--v-rose",
  "--v-blue",
  "--v-violet",
  "--v-purple",
];

function hexToRgb(hex) {
  const clean = hex.trim().replace(/^#/, "");
  assert.equal(clean.length, 6, `Hex inválido: ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function extractCssBlockTokens(cssText, selectorRegex) {
  const match = selectorRegex.exec(cssText);
  assert.ok(match, `Bloco CSS não encontrado para ${selectorRegex}`);
  const body = match[1];
  const tokens = {};
  const re = /(--v-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    tokens[m[1]] = m[2].toLowerCase();
  }
  return tokens;
}

test("v2.1.0 WCAG AA: todos os 10 tokens semânticos --v-* atingem contraste >= 4.5:1 em dark (#131417) e light (#ffffff)", () => {
  const css = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
  const darkTokens = extractCssBlockTokens(css, /:root\s*\{([\s\S]*?)\}/);
  const lightTokens = extractCssBlockTokens(css, /body\.theme-light\s*\{([\s\S]*?)\}/);

  for (const token of SEMANTIC_TOKENS) {
    assert.ok(darkTokens[token], `Token ${token} em falta em :root`);
    const darkRatio = contrastRatio(darkTokens[token], "#131417");
    assert.ok(
      darkRatio >= 4.5,
      `Contraste WCAG AA falhou em dark para ${token} (${darkTokens[token]} vs #131417): ${darkRatio.toFixed(2)}:1 < 4.5:1`
    );

    assert.ok(lightTokens[token], `Token ${token} em falta em body.theme-light`);
    const lightRatio = contrastRatio(lightTokens[token], "#ffffff");
    assert.ok(
      lightRatio >= 4.5,
      `Contraste WCAG AA falhou em light para ${token} (${lightTokens[token]} vs #ffffff): ${lightRatio.toFixed(2)}:1 < 4.5:1`
    );
  }
});

test("v2.1.0 TS Utils: statementParser.ts e trackerSync.ts comportam-se fielmente em importação nativa ESM", () => {
  const csvPt = [
    "Banco Exemplo PT — Extrato Mensal",
    "Data mov.;Descritivo;Débito;Crédito",
    "15/05/2026;Continente Modelo;42,50;",
    "15/05/2026;Café Central;1,20;",
    "15/05/2026;Café Central;1,20;",
    "28/05/2026;Salário Empresa;;2.150,00",
  ].join("\n");

  const parsed = parseCsvStatement(csvPt);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].date, "2026-05-15");
  assert.equal(parsed[0].amount, -42.5);
  assert.equal(parsed[0].type, "despesa");
  assert.equal(parsed[3].amount, 2150);
  assert.equal(parsed[3].type, "receita");

  const { unique, duplicates } = dedupeTransactions(
    parsed,
    [{ date: "2026-05-15", description: "Café Central", amount: -1.2 }],
  );
  assert.equal(duplicates.length, 1);
  assert.equal(unique.length, 3);

  assert.equal(planMonthToYearMonth(1, 2026, 4), "2026-04");
  assert.equal(planMonthToYearMonth(10, 2026, 4), "2027-01");

  const resolved = resolveTrackerBucket(
    {
      byYearMonth: {
        "2026-05": { txCount: 4, sal_real: 2150, d_alimentacao: 44.9 },
      },
      byPlanM: {
        2: { txCount: 1, sal_real: 999 },
      },
    },
    2,
    2026,
    4,
  );
  assert.ok(resolved);
  assert.equal(resolved.originLabel, "2026-05");
  assert.equal(resolved.bucket.sal_real, 2150);
});
