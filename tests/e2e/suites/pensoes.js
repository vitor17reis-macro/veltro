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
      // Repor Zero só aparece quando algum delta != 0; verifica se está visível
      const resetBtn = win.locator('button:has-text("Repor Zero")').first();
      if (await resetBtn.count() > 0 && await resetBtn.isVisible()) {
        await resetBtn.click();
        await win.waitForTimeout(150);
        await checkRoute("Pensões PT (Repor Zero)");
      }
    }
  }
}

module.exports = { runPensoesSuite };
