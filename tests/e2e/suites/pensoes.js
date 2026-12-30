const { expect } = require("@playwright/test");

async function runPensoesSuite(win, checkRoute) {
  const t0 = Date.now();
  await win.evaluate(() => { window.location.hash = "#/pensoes"; });
  await expect(win.locator('text=FIRE & Monte Carlo').first()).toBeVisible({ timeout: 10000 });
  const loadMs = Date.now() - t0;
  expect(loadMs).toBeLessThan(2500);
  await win.waitForTimeout(300);

  // Confirma remoção total da aba Laboratório "E Se..." (apenas 3 sub-abas)
  expect(await win.locator('[role="tab"]:has-text("Laboratório")').count()).toBe(0);
  expect(await win.locator('[role="tab"]').count()).toBe(3);

  // Verifica bloco SSOT "Origem dos dados & Pressupostos ativos" e ligação a O Meu Plano
  const ssotHeader = win.locator("text=Origem dos dados & Pressupostos ativos").first();
  await ssotHeader.waitFor({ state: "visible", timeout: 5000 });
  await expect(win.locator("body")).toContainText(/Ligado a O Meu Plano/i);

  // Expande e valida o detalhe de origem dos dados
  const detailBtn = win.locator('button:has-text("Ver origem dos dados")').first();
  await detailBtn.waitFor({ state: "visible", timeout: 5000 });
  await detailBtn.click();
  await expect(win.locator("body")).toContainText(/Retorno Real Anual/i);
  await expect(win.locator("body")).toContainText(/Horizonte de Avaliação/i);

  // Testa alternância Base Real vs Nominal
  const nomBtn = win.locator('button:has-text("Nominais (Futuros)")').first();
  await nomBtn.waitFor({ state: "visible", timeout: 5000 });
  await nomBtn.click();
  await win.waitForTimeout(150);
  const realBtn = win.locator('button:has-text("Preços de Hoje (Real)")').first();
  await realBtn.waitFor({ state: "visible", timeout: 5000 });
  await realBtn.click();
  await win.waitForTimeout(150);

  for (const tab of ["FIRE & Monte Carlo", "FIRE Bridge & SWR", "Pensão Seg. Social PT"]) {
    const el = win.locator(`[role="tab"]:has-text("${tab}")`).first();
    await el.waitFor({ state: "visible", timeout: 5000 });
    await el.click();
    await win.waitForTimeout(180);
    await checkRoute(`Pensões PT (${tab})`);

    const bodySnapshot = await win.locator("body").innerText();
    expect(bodySnapshot).not.toMatch(/\bNaN\b/);
    expect(bodySnapshot).not.toMatch(/\bInfinity\b/);

    if (tab === "FIRE & Monte Carlo") {
      expect(bodySnapshot).toMatch(/Piloto Automático|Ponto de Viragem/i);
      const volSlider = win.locator('input[type="range"]').first();
      await volSlider.waitFor({ state: "visible", timeout: 5000 });
      expect(await volSlider.getAttribute("aria-valuetext")).toMatch(/%$/);
      await volSlider.fill("22");
      const mcBtn = win.locator('button:has-text("10.000")').first();
      await mcBtn.waitFor({ state: "visible", timeout: 5000 });
      await mcBtn.click();
      await expect(win.locator("body")).toContainText(/10[\s\u00a0.]?000\s+cenários/i, { timeout: 8000 });
      const bodyTxt = await win.locator("body").innerText();
      expect(bodyTxt).toContain("volatilidade anual de 22%");
      expect(bodyTxt).not.toMatch(/compram o equivalente a\s*€0\b/i);
      await checkRoute("Pensões PT (Monte Carlo 10k + vol 22%)");
    }

    if (tab === "FIRE Bridge & SWR") {
      expect(bodySnapshot).toMatch(/Idade FIRE Automática/i);
      expect(await win.locator('input[type="range"]').count()).toBe(1);
      const consBtn = win.locator('button:has-text("Conservador")').first();
      await consBtn.waitFor({ state: "visible", timeout: 5000 });
      await consBtn.click();
      await win.waitForTimeout(120);
      const baseBtn = win.locator('button:has-text("Base (Plano)")').first();
      await baseBtn.waitFor({ state: "visible", timeout: 5000 });
      await baseBtn.click();
      await win.waitForTimeout(120);
      const guytonBtn = win.locator('button:has-text("Guyton-Klinger")').first();
      await guytonBtn.waitFor({ state: "visible", timeout: 5000 });
      await guytonBtn.click();
      await win.waitForTimeout(120);
      const irsBtn = win.locator('button:has-text("≤ 2 anos")').first();
      await irsBtn.waitFor({ state: "visible", timeout: 5000 });
      await irsBtn.click();
      await win.waitForTimeout(120);
      const bridgeTxt = await win.locator("body").innerText();
      expect(bridgeTxt).not.toMatch(/\bNaN\b/);
      expect(bridgeTxt).toMatch(/Ponte FIRE|IRS/i);
      await checkRoute("Pensões PT (FIRE Bridge automático + Guyton-Klinger + IRS 28%)");
    }

    if (tab === "Pensão Seg. Social PT") {
      const ssTxt = await win.locator("body").innerText();
      expect(ssTxt).toMatch(/Diferença Mensal a Cobrir pela Carteira/i);
      expect(ssTxt).toMatch(/Objetivo de Rendimento na Reforma/i);
      expect(ssTxt).toMatch(/Ageing Report|Sustentabilidade/i);
      // Por defeito só 3 sliders visíveis (ajustes avançados colapsados)
      expect(await win.locator('input[type="range"]').count()).toBe(3);
      await checkRoute("Pensões PT (Pensão Seg. Social PT simplificada)");
    }
  }
}

module.exports = { runPensoesSuite };
