const { expect } = require("@playwright/test");

async function runPensoesSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/pensoes"; });
  await win.waitForTimeout(350);

  for (const tab of ["FIRE & Monte Carlo", "FIRE Bridge & SWR", "Pensão Seg. Social PT", "Laboratório"]) {
    const el = win.locator(`text=/${tab}/i`).first();
    await el.waitFor({ state: "visible", timeout: 5000 });
    await el.click();
    await win.waitForTimeout(180);
    await checkRoute(`Pensões PT (${tab})`);

    if (tab === "FIRE & Monte Carlo") {
      const mcBtn = win.locator('button:has-text("10.000")').first();
      await mcBtn.waitFor({ state: "visible", timeout: 5000 });
      await mcBtn.click();
      await win.waitForTimeout(500);
      await checkRoute("Pensões PT (Monte Carlo)");
    }
    if (tab === "Laboratório") {
      // Altera um slider para garantir delta != 0 e testar Repor Zero estritamente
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
