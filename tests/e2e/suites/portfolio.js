const { expect } = require("@playwright/test");

async function runPortfolioSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/portfolio"; });
  await win.waitForTimeout(450);
  expect(await win.locator("body").innerText()).toMatch(/Vanguard|VUAA|ETF/i);
  await checkRoute("Portfólio (Posições)");

  // 1. Abre modal + Novo Ativo e fecha com Escape (sem if silencioso)
  const novoBtn = win.locator('button:has-text("Novo Ativo")').first();
  await novoBtn.waitFor({ state: "visible", timeout: 5000 });
  await novoBtn.click();
  await win.waitForTimeout(200);
  await checkRoute("Portfólio (Modal Novo Ativo)");
  await win.keyboard.press("Escape");
  await win.waitForTimeout(200);

  // 1b. Cria um ativo completo via + Novo Ativo e confirma na tabela
  await novoBtn.click();
  await win.locator('input[placeholder="ex: Bitcoin"]').fill("Ativo E2E");
  await win.locator('input[placeholder="ex: BTC-EUR"]').fill("E2E-EUR");
  const numInputs = win.locator('input[placeholder="0.00"]');
  await numInputs.nth(0).fill("2");
  await numInputs.nth(1).fill("50");
  await win.getByRole("button", { name: "Adicionar Ativo" }).click();
  await win.waitForSelector("text=Ativo E2E", { timeout: 5000 });
  await checkRoute("Portfólio (Ativo E2E criado)");

  // 2. Atualizar cotações (confirma que não está bloqueado pelo modal)
  const refreshBtn = win.locator('button:has-text("Atualizar")').first();
  await refreshBtn.waitFor({ state: "visible", timeout: 5000 });
  await refreshBtn.click();
  await win.waitForTimeout(250);
  await checkRoute("Portfólio (Atualizar cotações)");

  // 3. Percorre estritamente as restantes 4 abas reais
  for (const tab of ["Alocação & Risco", "Radar & Simulador", "Transações", "Fiscalidade & IRS"]) {
    const el = win.locator(`text=/${tab}/i`).first();
    await el.waitFor({ state: "visible", timeout: 5000 });
    await el.click();
    await win.waitForTimeout(200);
    await checkRoute(`Portfólio (${tab})`);
  }
}

module.exports = { runPortfolioSuite };
