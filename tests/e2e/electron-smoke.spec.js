const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");

test("Electron arranca janela principal e expõe electronAPI", async () => {
  const electronApp = await electron.launch({
    args: [path.resolve(__dirname, "../..")],
    env: { ...process.env, NODE_ENV: "production" },
  });

  try {
    const win = await electronApp.firstWindow();
    await win.waitForFunction(() => Boolean(window.electronAPI && typeof window.electronAPI.loadData === "function"), { timeout: 15000 });
    const hasApi = await win.evaluate(() => Boolean(window.electronAPI && typeof window.electronAPI.loadData === "function"));
    expect(hasApi).toBe(true);
  } finally {
    await electronApp.close();
  }
});
