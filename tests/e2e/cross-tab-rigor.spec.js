const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");

test("Rigor cross-tab: fonte, conclusão parcial com split e impacto nas restantes abas", async () => {
  test.setTimeout(60000);
  const { env, cleanup } = createIsolatedEnv("veltro-rigor-", {
    completedGoals: {
      car: {
        ym: "2027-07",
        fundedBy: ["fm", "car", "cas"],
        residualByBucket: { fm: 500, car: 0, cas: 0 },
        reallocateSplitByPhase: {
          F1: { fm: 50, sp: 30, cas: 0, car: 0 },
          F2: { fm: 0, sp: 100, cas: 0, car: 0 },
        },
      },
    },
  });

  const electronApp = await electron.launch({
    args: [path.resolve(__dirname, "../..")],
    env,
  });

  const pageErrors = [];
  const findings = [];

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

    // 1. Verifica que --app-font-heading está definida globalmente
    const headingFont = await win.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--app-font-heading").trim()
    );
    expect(headingFont.length).toBeGreaterThan(0);

    // 2. Verifica #/plano → Projeção: selo ✓ + saldo residual €500 no FM + €0 Carro + €0 Casa
    await win.evaluate(() => { window.location.hash = "#/plano"; });
    await win.waitForTimeout(400);
    await win.locator('text=/Projeção/i').first().click();
    await win.waitForTimeout(400);
    const projText = await win.locator("body").innerText();
    expect(projText).toContain("✓ POUPANÇA VEÍCULO");
    expect(projText).toMatch(/Jul 2027.*€500\s+€0\s+€0/s);

    // 3. Percorre todas as outras abas para garantir zero regressões cross-tab
    for (const [hash, label] of [
      ["#/", "Visão Geral"],
      ["#/movimentos", "Movimentos"],
      ["#/tracker", "Auditoria Mensal"],
      ["#/portfolio", "Portfólio"],
      ["#/pensoes", "Pensões PT"],
      ["#/configuracoes", "Configurações"],
    ]) {
      await win.evaluate((r) => { window.location.hash = r; }, hash);
      await win.waitForTimeout(350);
      const t = await win.locator("body").innerText();
      if (t.trim().length < 20) findings.push(`[${label}] página vazia`);
      if (t.includes("Algo correu mal")) findings.push(`[${label}] ErrorBoundary`);
      if (/\bNaN\b|\bundefined\b|\bInfinity\b/.test(t)) findings.push(`[${label}] valor inválido`);
    }

    console.log("CROSS-TAB FINDINGS:", findings.length ? findings : "NONE");
    console.log("PAGE ERRORS:", pageErrors.length ? pageErrors : "NONE");
    expect(pageErrors).toEqual([]);
    expect(findings).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
