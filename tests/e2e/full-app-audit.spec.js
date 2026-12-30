const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv, selectVeltroMonth } = require("./sharedFixture");

test("Auditoria cética E2E: todas as 7 rotas em perfil isolado (NaN, undefined, erros, botões)", async () => {
  test.setTimeout(60000);
  const { env, cleanup } = createIsolatedEnv("veltro-audit-");

  const electronApp = await electron.launch({
    args: [path.resolve(__dirname, "../..")],
    env,
  });

  const pageErrors = [];
  const consoleErrors = [];
  const findings = [];

  try {
    const win = await electronApp.firstWindow();
    win.on("pageerror", (err) => pageErrors.push(err.message));
    win.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await win.waitForFunction(
      () => Boolean(window.electronAPI && typeof window.electronAPI.loadData === "function"),
      { timeout: 15000 }
    );
    await win.waitForFunction(
      () => Boolean(document.body && document.body.innerText.trim().length > 20),
      { timeout: 10000 }
    );

    const routes = [
      ["#/", "Visão Geral"],
      ["#/movimentos", "Movimentos"],
      ["#/tracker", "Auditoria Mensal"],
      ["#/portfolio", "Portfólio"],
      ["#/plano", "O Meu Plano"],
      ["#/pensoes", "Pensões PT"],
      ["#/configuracoes", "Configurações"],
    ];

    for (const [hash, label] of routes) {
      await win.evaluate((r) => { window.location.hash = r; }, hash);
      await win.waitForTimeout(450);
      const text = await win.locator("body").innerText();
      if (text.trim().length < 20) findings.push(`[${label}] página vazia`);
      if (text.includes("Algo correu mal")) findings.push(`[${label}] ErrorBoundary disparado`);
      if (/\bNaN\b/.test(text)) findings.push(`[${label}] contém "NaN" visível`);
      if (/\bundefined\b/.test(text)) findings.push(`[${label}] contém "undefined" visível`);
      if (/\bInfinity\b/.test(text)) findings.push(`[${label}] contém "Infinity" visível`);
    }

    // Testa o novo split multi-destino em #/plano
    await win.evaluate(() => { window.location.hash = "#/plano"; });
    await expect(win.locator('text=Concluir Objetivo Antecipadamente').first()).toBeVisible({ timeout: 10000 });
    await selectVeltroMonth(win, "2027-07");

    // Preenche F1: 50% FM + 30% S&P 500 → deve mostrar Livre: 20%
    const f1Inputs = win.locator('div:has(> span:text-is("F1")) input[type="number"]');
    await f1Inputs.nth(0).fill("50");
    await f1Inputs.nth(1).fill("30");
    const bodyAfterSplit = await win.locator("body").innerText();
    expect(bodyAfterSplit).toContain("Livre: 20%");

    await win.getByRole("button", { name: "Registar Conclusão" }).click();
    await expect(win.locator('text=FM 50% + SP 30% + Livre 20%').first()).toBeVisible({ timeout: 10000 });

    // Remove para limpar
    await win.getByRole("button", { name: "Remover" }).first().click();

    console.log("AUDIT FINDINGS:", findings.length ? findings : "NONE");
    console.log("PAGE ERRORS:", pageErrors.length ? pageErrors : "NONE");
    console.log("CONSOLE ERRORS:", consoleErrors.length ? consoleErrors : "NONE");

    expect(pageErrors).toEqual([]);
    expect(findings).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
