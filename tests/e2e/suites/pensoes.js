const { expect } = require("@playwright/test");

async function runPensoesSuite(win, checkRoute) {
  const t0 = Date.now();
  await win.evaluate(() => { window.location.hash = "#/pensoes"; });
  await win.waitForSelector('text=FIRE & Monte Carlo', { timeout: 5000 });
  const loadMs = Date.now() - t0;
  expect(loadMs).toBeLessThan(2500);
  await win.waitForTimeout(300);

  for (const tab of ["FIRE & Monte Carlo", "FIRE Bridge & SWR", "Pensão Seg. Social PT", "Laboratório"]) {
    const el = win.locator(`text=/${tab}/i`).first();
    await el.waitFor({ state: "visible", timeout: 5000 });
    await el.click();
    await win.waitForTimeout(180);
    await checkRoute(`Pensões PT (${tab})`);

    if (tab === "FIRE & Monte Carlo") {
      // Verifica unidade % no slider e poder de compra real > €0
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
      await checkRoute("Pensões PT (Laboratório + Repor Zero)");
    }
  }
}

module.exports = { runPensoesSuite };
