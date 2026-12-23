const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");

test("Electron arranca, navega nas 7 rotas sem erros e responde a atalhos globais", async () => {
  const electronApp = await electron.launch({
    args: [path.resolve(__dirname, "../..")],
    env: { ...process.env, NODE_ENV: "production" },
  });

  const pageErrors = [];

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
    ).catch(() => {
      if (pageErrors.length > 0) console.error("PAGE ERRORS:", pageErrors);
    });
    const hasApi = await win.evaluate(() =>
      Boolean(window.electronAPI && typeof window.electronAPI.loadData === "function")
    );
    expect(hasApi).toBe(true);

    const routes = ["#/", "#/movimentos", "#/tracker", "#/portfolio", "#/plano", "#/pensoes", "#/configuracoes"];
    for (const route of routes) {
      await win.evaluate((r) => {
        window.location.hash = r;
      }, route);
      await win.waitForTimeout(250);
      const bodyText = await win.locator("body").innerText();
      expect(bodyText.trim().length).toBeGreaterThan(20);
      expect(bodyText).not.toContain("Algo correu mal");
    }

    const isUnlocked = await win.evaluate(() => Boolean(document.querySelector('[title*="Copiloto"]')));
    if (isUnlocked) {
      // Modo Privacidade (Control+H)
      await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "h", ctrlKey: true, bubbles: true })));
      await win.waitForTimeout(100);
      const hidden = await win.evaluate(() => document.body.classList.contains("hide-values"));
      expect(hidden).toBe(true);
      await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "h", ctrlKey: true, bubbles: true })));

      // Command Palette (Control+K) e fecho com Escape
      await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })));
      await win.waitForTimeout(150);
      await win.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    }

    expect(pageErrors).toEqual([]);
  } finally {
    await electronApp.close();
  }
});
