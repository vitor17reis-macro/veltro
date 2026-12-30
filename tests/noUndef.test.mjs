import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";

const TARGET_DIRS = ["src/pages", "src/components", "src/context", "src/layout"];
const SOURCE_EXTS = new Set([".js", ".jsx", ".ts", ".tsx"]);
// TS2304: Cannot find name 'X'
// TS2552: Cannot find name 'X'. Did you mean 'Y'?
// TS2663: Cannot find name 'X'. Did you mean the instance member 'this.X'?
const UNDEF_CODES = new Set([2304, 2552, 2663]);

function collectSourceFiles(rootDir) {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (SOURCE_EXTS.has(path.extname(entry.name))) {
        files.push(full);
      }
    }
  };
  for (const rel of TARGET_DIRS) {
    const abs = path.join(rootDir, rel);
    assert.ok(fs.existsSync(abs), `Diretório obrigatório não encontrado: ${rel}`);
    walk(abs);
  }
  return files;
}

export function findUndefinedIdentifiers(filePaths, rootDir = process.cwd()) {
  const ambientTypes = path.join(rootDir, "src/types/veltro.d.ts");
  const rootNames = fs.existsSync(ambientTypes) ? [...filePaths, ambientTypes] : [...filePaths];

  const program = ts.createProgram(rootNames, {
    allowJs: true,
    checkJs: true,
    noEmit: true,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    resolveJsonModule: true,
    esModuleInterop: true,
    allowSyntheticDefaultImports: true,
    skipLibCheck: true,
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  });

  const targetSet = new Set(filePaths.map((p) => path.resolve(p)));
  const findings = [];

  for (const sf of program.getSourceFiles()) {
    if (!targetSet.has(path.resolve(sf.fileName))) continue;

    const syntaxDiags = program.getSyntacticDiagnostics(sf);
    const semanticDiags = program
      .getSemanticDiagnostics(sf)
      .filter((d) => UNDEF_CODES.has(d.code));

    for (const d of [...syntaxDiags, ...semanticDiags]) {
      const msg = ts.flattenDiagnosticMessageText(d.messageText, "\n");
      const pos = d.start != null ? sf.getLineAndCharacterOfPosition(d.start) : { line: 0, character: 0 };
      const rel = path.relative(rootDir, sf.fileName);
      findings.push(`${rel}:${pos.line + 1}:${pos.character + 1} TS${d.code}: ${msg}`);
    }
  }

  return findings;
}

test("Nenhum ficheiro React em src/ tem variaveis indefinidas (no-undef) ou erros de sintaxe", () => {
  const root = process.cwd();
  const files = collectSourceFiles(root);
  assert.ok(files.length > 0, "Nenhum ficheiro React encontrado em src/");

  const findings = findUndefinedIdentifiers(files, root);
  assert.equal(
    findings.length,
    0,
    `Encontradas variáveis indefinidas / erros de sintaxe (${findings.length}):\n${findings.join("\n")}`
  );
});

test("Auto-verificação anti-falso-negativo: findUndefinedIdentifiers deteta variável indefinida sintética", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-noundef-probe-"));
  const probeFile = path.join(tmpDir, "BrokenProbe.jsx");
  try {
    fs.writeFileSync(
      probeFile,
      `export function BrokenProbe() {\n  return <div>{variavelInexistenteV140}</div>;\n}\n`,
      "utf8"
    );
    const findings = findUndefinedIdentifiers([probeFile], tmpDir);
    assert.ok(
      findings.length > 0 && findings.some((f) => f.includes("variavelInexistenteV140")),
      `Esperava deteção de variavelInexistenteV140, mas obteve: ${JSON.stringify(findings)}`
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
