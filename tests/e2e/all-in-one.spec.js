const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");
const { runMovimentosSuite } = require("./suites/movimentos");
const { runTrackerSuite } = require("./suites/tracker");
const { runPortfolioSuite } = require("./suites/portfolio");
const { runPlanningSuite } = require("./suites/planning");
const { runPensoesSuite } = require("./suites/pensoes");
const { runConfiguracoesSuite } = require("./suites/configuracoes");

test("Suíte E2E unificada: 1 janela Electron, organizada aba por aba", async () => {
  test.setTimeout(90000);
  const { env, cleanup } = createIsolatedEnv("veltro-one-");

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

    const checkRoute = async (label) => {
      const t = await win.locator("body").innerText();
      if (t.trim().length < 20) findings.push(`[${label}] página vazia`);
      if (t.includes("Algo correu mal")) findings.push(`[${label}] ErrorBoundary`);
      if (/\bNaN\b|\bundefined\b|\bInfinity\b/.test(t)) findings.push(`[${label}] valor inválido`);
    };

    // ── 1. VISÃO GERAL (#/) ──────────────────────────────────────────────────
    await win.evaluate(() => { window.location.hash = "#/"; });
    await win.waitForTimeout(300);
    await checkRoute("Visão Geral");
    const homeText = await win.locator("body").innerText();
    expect(homeText).toMatch(/VISÃO GERAL/i);
    expect(homeText).toContain("€");
    // Confere que o KPI de património/metas da sharedFixture aparece sem valores zero/quebrados
    expect(homeText).toMatch(/€\s*[\d.,]+/);
    expect(await win.locator("svg").count()).toBeGreaterThan(0);
    // Clica num card de alerta visível (se existir) e confirma que não dispara erro
    const alertCard = win.locator('button:has-text("→"), [role="button"]:has-text("Ver")').first();
    if (await alertCard.count() > 0 && await alertCard.isVisible()) {
      await alertCard.click();
      await win.waitForTimeout(200);
      await checkRoute("Visão Geral (clique alerta)");
      await win.evaluate(() => { window.location.hash = "#/"; });
      await win.waitForTimeout(200);
    }
    // Hover sobre o gráfico principal para validar que tooltips não disparam erros
    const chartSvg = win.locator(".recharts-wrapper svg").first();
    if (await chartSvg.count() > 0 && await chartSvg.isVisible()) {
      const box = await chartSvg.boundingBox();
      if (box) {
        await win.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await win.waitForTimeout(150);
        await checkRoute("Visão Geral (hover tooltip)");
      }
    }

    // ── 2. MOVIMENTOS (#/movimentos) — Suite modular estrita (Fase 1) ────────
    await runMovimentosSuite(win, checkRoute);

    // ── 3. AUDITORIA MENSAL (#/tracker) — Suite modular estrita (Fase 2) ─────
    await runTrackerSuite(win, checkRoute);

    // ── 4. PORTFÓLIO (#/portfolio) — Suite modular estrita (Fase 3) ──────────
    await runPortfolioSuite(win, checkRoute);

    // ── 5. O MEU PLANO (#/plano) — Suite modular estrita (Fase 4) ────────────
    await runPlanningSuite(win, checkRoute);

    // ── 6. PENSÕES PT (#/pensoes) — Suite modular estrita (Fase 5) ───────────
    await runPensoesSuite(win, checkRoute);

    // ── 7. CONFIGURAÇÕES (#/configuracoes) — Suite modular estrita (Fase 5) ──
    await runConfiguracoesSuite(win, checkRoute);

    // ── 8. ATALHOS GLOBAIS (Control+H, Control+K, Control+J) ─────────────────
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "h", ctrlKey: true, bubbles: true })));
    await win.waitForTimeout(120);
    expect(await win.evaluate(() => document.body.classList.contains("hide-values"))).toBe(true);
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "h", ctrlKey: true, bubbles: true })));

    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
    await win.waitForTimeout(150);
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true, bubbles: true })));
    await win.waitForTimeout(150);
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

    console.log("ALL-IN-ONE FINDINGS:", findings.length ? findings : "NONE");
    console.log("PAGE ERRORS:", pageErrors.length ? pageErrors : "NONE");
    console.log("CONSOLE ERRORS:", consoleErrors.length ? consoleErrors : "NONE");
    expect(pageErrors).toEqual([]);
    expect(findings).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
