const { expect } = require("@playwright/test");

async function runPensoesSuite(win, checkRoute) {
  const t0 = Date.now();
  await win.evaluate(() => { window.location.hash = "#/pensoes"; });
  await win.waitForSelector('text=FIRE & Monte Carlo', { timeout: 5000 });
  const loadMs = Date.now() - t0;
  expect(loadMs).toBeLessThan(2500);
  await win.waitForTimeout(300);

  // Verifica bloco SSOT "Origem dos dados & Pressupostos ativos" e ligação a O Meu Plano
  const ssotHeader = win.locator("text=Origem dos dados & Pressupostos ativos").first();
  await ssotHeader.waitFor({ state: "visible", timeout: 5000 });
  await expect(win.locator("body")).toContainText(/Ligado a O Meu Plano/i);

  // Expande e valida o detalhe de origem dos dados
  const detailBtn = win.locator('button:has-text("Ver origem dos dados")').first();
  await detailBtn.waitFor({ state: "visible", timeout: 5000 });
  await detailBtn.click();
  await expect(win.locator("body")).toContainText(/Retorno Real Anual \(Fisher\)/i);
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

  for (const tab of ["FIRE & Monte Carlo", "FIRE Bridge & SWR", "Pensão Seg. Social PT", "Laboratório"]) {
    const el = win.locator(`[role="tab"]:has-text("${tab}")`).first();
    await el.waitFor({ state: "visible", timeout: 5000 });
    await el.click();
    await win.waitForTimeout(180);
    await checkRoute(`Pensões PT (${tab})`);

    const bodySnapshot = await win.locator("body").innerText();
    expect(bodySnapshot).not.toMatch(/\bNaN\b/);
    expect(bodySnapshot).not.toMatch(/\bInfinity\b/);

    if (tab === "FIRE & Monte Carlo") {
      // Verifica unidade % no slider, 10.000 cenários e poder de compra real > €0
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
      expect(bridgeTxt).toMatch(/Bridge|SWR|IRS/i);
      await checkRoute("Pensões PT (FIRE Bridge Guyton-Klinger + IRS 28%)");
    }

    if (tab === "Pensão Seg. Social PT") {
      const ssTxt = await win.locator("body").innerText();
      expect(ssTxt).toMatch(/187\/2007|Segurança Social|Pensão/i);
      expect(ssTxt).toMatch(/Ageing Report|Sustentabilidade/i);
      await checkRoute("Pensões PT (Pensão Seg. Social PT)");
    }

    if (tab === "Laboratório") {
      const labSlider = win.locator('input[type="range"]').first();
      await labSlider.waitFor({ state: "visible", timeout: 5000 });
      await labSlider.fill("200");
      await win.waitForTimeout(150);
      const resetBtn = win.locator('button:has-text("Repor Zero")').first();
      await resetBtn.waitFor({ state: "visible", timeout: 5000 });
      await resetBtn.click();
      await win.waitForTimeout(150);
      expect(await labSlider.inputValue()).toBe("0");
      const labTxt = await win.locator("body").innerText();
      expect(labTxt).toMatch(/Amortizar|Investir/i);
      await checkRoute("Pensões PT (Laboratório + Repor Zero)");
    }
  }
}

module.exports = { runPensoesSuite };
