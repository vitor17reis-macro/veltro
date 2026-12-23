const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");

test("Movimentos & Auditoria Mensal: navegação, formulários e consistência em perfil isolado", async () => {
  test.setTimeout(60000);
  const { env, cleanup } = createIsolatedEnv("veltro-mov-");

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

    // 1. Movimentos: verifica estado inicial e ausência de erros numéricos
    await win.evaluate(() => { window.location.hash = "#/movimentos"; });
    await win.waitForTimeout(600);
    const movText = await win.locator("body").innerText();
    if (movText.trim().length < 20) findings.push("[Movimentos] página vazia");
    if (movText.includes("Algo correu mal")) findings.push("[Movimentos] ErrorBoundary");
    if (/\bNaN\b|\bundefined\b|\bInfinity\b/.test(movText)) findings.push("[Movimentos] valor inválido visível");

    // 2. Auditoria Mensal (#/tracker): verifica que os 2 meses reais carregam e não há NaN/undefined
    await win.evaluate(() => { window.location.hash = "#/tracker"; });
    await win.waitForTimeout(600);
    const trkText = await win.locator("body").innerText();
    if (trkText.trim().length < 20) findings.push("[Auditoria] página vazia");
    if (trkText.includes("Algo correu mal")) findings.push("[Auditoria] ErrorBoundary");
    if (/\bNaN\b|\bundefined\b|\bInfinity\b/.test(trkText)) findings.push("[Auditoria] valor inválido visível");

    // 3. Verifica que #/plano reflete os 2 meses reais carregados
    await win.evaluate(() => { window.location.hash = "#/plano"; });
    await win.waitForTimeout(400);
    await win.locator('text=/Projeção/i').first().click();
    await win.waitForTimeout(400);
    const planoText = await win.locator("body").innerText();
    expect(planoText).toContain("● REAL");
    expect(planoText).not.toContain("Algo correu mal");

    console.log("MOV/AUDIT FINDINGS:", findings.length ? findings : "NONE");
    console.log("PAGE ERRORS:", pageErrors.length ? pageErrors : "NONE");

    expect(pageErrors).toEqual([]);
    expect(findings).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
