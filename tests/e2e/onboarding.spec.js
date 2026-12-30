const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");

test("Fase 6 — Onboarding (4 passos): cria perfil novo do zero em perfil isolado", async () => {
  test.setTimeout(60000);
  const { env, cleanup } = createIsolatedEnv("veltro-onb-", {
    preferencias: { onboardingConcluido: false, nomeUtilizador: "" },
    realData: {},
  });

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
    await expect(win.locator('input[placeholder="Ex.: Ana Ferreira"]').first()).toBeVisible({ timeout: 10000 });

    // Passo 1 → Passo 2 → Passo 3 → Passo 4
    await win.locator('input[placeholder="Ex.: Ana Ferreira"]').fill("Vitor Teste");
    await win.getByRole("button", { name: /Seguinte/i }).click();
    await win.waitForTimeout(250);
    await win.getByRole("button", { name: /Seguinte/i }).click();
    await win.waitForTimeout(250);
    await win.getByRole("button", { name: /Seguinte/i }).click();
    await win.waitForTimeout(250);

    // Concluir Onboarding
    const finishBtn = win.locator('button:has-text("Criar"), button:has-text("Concluir"), button:has-text("Começar"), button:has-text("Aplicar")').first();
    await finishBtn.waitFor({ state: "visible", timeout: 5000 });
    await finishBtn.click();
    await win.waitForTimeout(500);

    const body = await win.locator("body").innerText();
    expect(body).not.toContain("Algo correu mal");
    expect(pageErrors).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
