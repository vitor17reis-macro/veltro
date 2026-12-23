const { expect } = require("@playwright/test");

async function runConfiguracoesSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/configuracoes"; });
  await win.waitForSelector("text=/Configurações/i", { timeout: 10000 });

  const headingFont = await win.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--app-font-heading").trim()
  );
  expect(headingFont.length).toBeGreaterThan(0);

  for (const lbl of ["Geral & Perfil", "Segurança & Atalhos", "Parâmetros PT & Base de Dados"]) {
    const btn = win.locator(`button:has-text("${lbl}")`).first();
    await btn.waitFor({ state: "visible", timeout: 5000 });
    await btn.click();
    await win.waitForTimeout(180);
    await checkRoute(`Configurações (${lbl})`);
    if (lbl === "Geral & Perfil") {
      // Testa troca de fonte ao vivo (ex: Futura) e confirma que --app-font-heading atualiza
      const futuraBtn = win.locator('button:has-text("Futura")').first();
      if (await futuraBtn.count() > 0 && await futuraBtn.isVisible()) {
        await futuraBtn.click();
        await win.waitForTimeout(200);
        const updatedFont = await win.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue("--app-font-heading").trim()
        );
        expect(updatedFont.toLowerCase()).toContain("futura");
      }
    }
  }
}

module.exports = { runConfiguracoesSuite };
