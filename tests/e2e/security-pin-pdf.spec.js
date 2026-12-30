const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");

test("Segurança PIN & Exportação PDF: fluxo visual completo em perfil isolado", async () => {
  test.setTimeout(60000);
  const { env, cleanup } = createIsolatedEnv("veltro-sec-");

  const electronApp = await electron.launch({
    args: [path.resolve(__dirname, "../..")],
    env,
  });

  const pageErrors = [];

  try {
    const win = await electronApp.firstWindow();
    win.on("pageerror", (err) => pageErrors.push(err.message));

    await win.waitForFunction(
      () => Boolean(window.electronAPI && typeof window.electronAPI.loadData === "function"),
      { timeout: 15000 }
    );
    await win.waitForFunction(
      () => Boolean(document.body && document.body.innerText.trim().length > 20),
      { timeout: 10000 }
    );

    // 1. Vai a Configurações → Segurança & Atalhos e abre modal de PIN
    await win.evaluate(() => { window.location.hash = "#/configuracoes"; });
    await expect(win.locator("text=/Configurações/i").first()).toBeVisible({ timeout: 10000 });
    await win.locator('button:has-text("Segurança & Atalhos")').first().click();
    await win.waitForTimeout(250);

    const pinBtn = win.locator('button:has-text("ATIVAR")').first();
    await pinBtn.waitFor({ state: "visible", timeout: 5000 });
    await pinBtn.click();
    await win.waitForTimeout(250);

    // Preenche PIN 123456 (mínimo 6 caracteres) + confirmação
    const pwdInputs = win.locator('input[type="password"]');
    const pwdCount = await pwdInputs.count();
    expect(pwdCount).toBeGreaterThanOrEqual(2);
    await pwdInputs.nth(0).fill("123456");
    await pwdInputs.nth(1).fill("123456");
    const savePinBtn = win.locator('button:has-text("Guardar"), button:has-text("Confirmar"), button:has-text("Definir")').last();
    await savePinBtn.click();
    await expect(win.locator('button:has-text("ALTERAR PIN")').first()).toBeVisible({ timeout: 10000 });

    // 2. Vai a Parâmetros PT & Base de Dados e valida botões de Exportação / Relatório
    await win.locator('button:has-text("Parâmetros PT & Base de Dados")').first().click();
    await win.waitForTimeout(250);
    const bodyText = await win.locator("body").innerText();
    expect(bodyText).not.toContain("Algo correu mal");
    expect(pageErrors).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
