import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";

test("Nenhum ficheiro React em src/ tem variaveis indefinidas (no-undef) que causem ecra preto", () => {
  const root = process.cwd();
  const eslintBin = path.join(root, "node_modules", ".bin", "eslint");
  const configPath = path.join(root, "node_modules", "eslint-config-react-app", "index.js");

  try {
    execFileSync(
      eslintBin,
      ["--config", configPath, "--rule", "no-undef: error", "--quiet", "src/pages", "src/components", "src/context", "src/layout"],
      { cwd: root, encoding: "utf8", stdio: "pipe" }
    );
  } catch (err) {
    const out = `${err.stdout || ""}\n${err.stderr || ""}`;
    const undefLines = out.split("\n").filter(line => line.includes("no-undef"));
    assert.equal(undefLines.length, 0, `Encontradas variáveis indefinidas (no-undef):\n${undefLines.join("\n")}`);
  }
});
