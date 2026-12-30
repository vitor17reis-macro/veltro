const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");

test("Configurações: auditoria E2E de abas, preferências e ausência de erros", async () => {
  test.setTimeout(60000);
  const { env, cleanup } = createIsolatedEnv("veltro-cfg-");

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

    await win.evaluate(() => { window.location.hash = "#/configuracoes"; });
    await expect(win.locator('text=/Configurações/i').first()).toBeVisible({ timeout: 10000 });

    const checkPage = async (label) => {
      const text = await win.locator("body").innerText();
      if (text.trim().length < 20) findings.push(`[${label}] página vazia`);
      if (text.includes("Algo correu mal")) findings.push(`[${label}] ErrorBoundary`);
      if (/\bNaN\b|\bundefined\b|\bInfinity\b/.test(text)) findings.push(`[${label}] valor inválido visível`);
    };

    await checkPage("Configurações Inicial");

    // Percorre obrigatoriamente todas as abas de Configurações (asserções estritas)
    const tabLabels = ["Aparência", "Segurança", "Dados"];
    for (const lbl of tabLabels) {
      const el = win.locator(`button:has-text("${lbl}")`).first();
      await el.waitFor({ state: "visible", timeout: 5000 });
      await el.click();
      await win.waitForTimeout(250);
      await checkPage(`Aba ${lbl}`);
    }

    console.log("CONFIG FINDINGS:", findings.length ? findings : "NONE");
    console.log("PAGE ERRORS:", pageErrors.length ? pageErrors : "NONE");
    console.log("CONSOLE ERRORS:", consoleErrors.length ? consoleErrors : "NONE");

    expect(pageErrors).toEqual([]);
    expect(findings).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
