const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv } = require("./sharedFixture");
const { runMovimentosSuite } = require("./suites/movimentos");
const { runTrackerSuite } = require("./suites/tracker");
const { runPortfolioSuite } = require("./suites/portfolio");
const { runPlanningSuite } = require("./suites/planning");
const { runPensoesSuite } = require("./suites/pensoes");
const { runConfiguracoesSuite } = require("./suites/configuracoes");

test("Suíte E2E unificada: 1 janela Electron, cobertura estrita aba por aba", async () => {
  test.setTimeout(180000);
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
    expect(homeText).toMatch(/€\s*[\d.,]+/);
    expect(await win.locator("svg").count()).toBeGreaterThan(0);

    // Valida estritamente o gráfico principal e hover sem erros
    const chartSvg = win.locator(".recharts-wrapper svg").first();
    await chartSvg.waitFor({ state: "visible", timeout: 5000 });
    const box = await chartSvg.boundingBox();
    expect(box).not.toBeNull();
    await win.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await win.waitForTimeout(150);
    await checkRoute("Visão Geral (hover tooltip)");

    // Clica estritamente num botão de navegação da Home (ex.: Registar Operação →)
    const navBtn = win.locator('button:has-text("Registar Movimento")').first();
    await navBtn.waitFor({ state: "visible", timeout: 5000 });
    await navBtn.click();
    await win.waitForTimeout(250);
    await checkRoute("Visão Geral (navegação CTA)");
    await win.evaluate(() => { window.location.hash = "#/"; });
    await win.waitForTimeout(200);

    // Valida Relatório PDF: abre, tem scroll vertical, botões Descarregar PDF / Imprimir e Voltar funciona
    const pdfBtn = win.locator('button:has-text("Relatório PDF")').first();
    await pdfBtn.waitFor({ state: "visible", timeout: 5000 });
    await pdfBtn.click();
    await expect(win.locator('button:has-text("Descarregar PDF")').first()).toBeVisible({ timeout: 10000 });
    await expect(win.locator('button:has-text("Voltar")').first()).toBeVisible({ timeout: 10000 });
    const hasScroll = await win.evaluate(() => {
      const el = document.querySelector(".veltro-report-viewport");
      return Boolean(el && getComputedStyle(el).overflowY === "auto");
    });
    expect(hasScroll).toBe(true);
    await checkRoute("Relatório PDF");
    await win.locator('button:has-text("Voltar")').first().click();
    await expect(win.locator('text=/VISÃO GERAL/i').first()).toBeVisible({ timeout: 10000 });

    // ── 2. MOVIMENTOS (#/movimentos) ─────────────────────────────────────────
    await runMovimentosSuite(win, checkRoute);

    // ── 3. AUDITORIA MENSAL (#/tracker) ──────────────────────────────────────
    await runTrackerSuite(win, checkRoute);

    // ── 4. PORTFÓLIO (#/portfolio) ───────────────────────────────────────────
    await runPortfolioSuite(win, checkRoute);

    // ── 5. O MEU PLANO (#/plano) ─────────────────────────────────────────────
    await runPlanningSuite(win, checkRoute);

    // ── 6. PENSÕES PT (#/pensoes) ────────────────────────────────────────────
    await runPensoesSuite(win, checkRoute);

    // ── 7. CONFIGURAÇÕES & SEGURANÇA (#/configuracoes + LockScreen) ──────────
    await runConfiguracoesSuite(win, checkRoute);

    // ── 7b. RELATÓRIO PDF (#/relatorio) — Reconciliação estrita com Home & Monte Carlo ──
    await win.evaluate(() => { window.location.hash = "#/"; });
    await win.waitForTimeout(300);
    const homeBody = await win.locator("body").innerText();
    await win.evaluate(() => { window.location.hash = "#/relatorio"; });
    await win.waitForTimeout(450);
    await checkRoute("Relatório PDF (#/relatorio)");
    const relBody = await win.locator("body").innerText();
    expect(relBody).not.toContain("Sem dados suficientes");
    expect(relBody).not.toContain("Taxa de Poupança: 100,0%");
    const homeNwMatch = homeBody.match(/Patrim[oó]nio L[ií]quido[^€\n]*([\d.\s]+,\d{2}\s*€|€\s*[\d.\s]+,\d{2})/i);
    if (homeNwMatch && homeNwMatch[1]) {
      expect(relBody).toContain(homeNwMatch[1].trim());
    }

    await win.evaluate(() => { window.location.hash = "#/"; });
    await win.waitForTimeout(250);

    // ── 8. ATALHOS GLOBAIS (Control+H, Control+K, Control+J) ─────────────────
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "h", ctrlKey: true, bubbles: true })));
    await win.waitForTimeout(120);
    expect(await win.evaluate(() => document.body.classList.contains("hide-values"))).toBe(true);
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "h", ctrlKey: true, bubbles: true })));
    await win.waitForTimeout(120);
    expect(await win.evaluate(() => document.body.classList.contains("hide-values"))).toBe(false);

    // Command Palette (Control+K → abre → Escape fecha)
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
    const cmdInput = win.locator('input[placeholder*="Pesquisar"], input[placeholder*="Ir para"], input[placeholder*="comando"]').first();
    await cmdInput.waitFor({ state: "visible", timeout: 5000 });
    await win.keyboard.press("Escape");
    await cmdInput.waitFor({ state: "hidden", timeout: 5000 });

    // Copiloto Drawer (Control+J → abre → Escape fecha)
    await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true, bubbles: true })));
    await win.waitForTimeout(200);
    const copInput = win.locator('input[placeholder="Escreve um comando ou pergunta em PT..."]').first();
    await copInput.waitFor({ state: "visible", timeout: 5000 });
    await copInput.fill("Podes-me explicar o meu plano?");
    await copInput.press("Enter");
    await win.waitForTimeout(400);
    await checkRoute("Copiloto (Control+J + resposta)");
    await win.keyboard.press("Escape");
    await win.waitForTimeout(150);

    console.log("ALL-IN-ONE FINDINGS:", findings.length ? findings : "NONE");
    console.log("PAGE ERRORS:", pageErrors.length ? pageErrors : "NONE");
    console.log("CONSOLE ERRORS:", consoleErrors.length ? consoleErrors : "NONE");
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(findings).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
