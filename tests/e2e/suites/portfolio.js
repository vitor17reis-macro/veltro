const { expect } = require("@playwright/test");

async function runPortfolioSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/portfolio"; });
  await win.waitForTimeout(450);
  expect(await win.locator("body").innerText()).toMatch(/Vanguard|VUAA|ETF/i);
  await checkRoute("Portfólio (Posições)");

  // 1. Abre modal + Novo Ativo e fecha com Escape
  const novoBtn = win.locator('button:has-text("Novo Ativo")').first();
  await novoBtn.waitFor({ state: "visible", timeout: 5000 });
  await novoBtn.click();
  await win.locator('input[placeholder="ex: Bitcoin"]').waitFor({ state: "visible", timeout: 5000 });
  await checkRoute("Portfólio (Modal Novo Ativo)");
  await win.keyboard.press("Escape");
  await win.locator('input[placeholder="ex: Bitcoin"]').waitFor({ state: "hidden", timeout: 5000 });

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

  // 1c. Editar Ativo E2E via DetalheAtivo → Editar
  await win.getByText("Ativo E2E", { exact: true }).first().click();
  await win.getByRole("button", { name: "Editar", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "Editar", exact: true }).click();
  await win.locator('input[placeholder="ex: Bitcoin"]').waitFor({ state: "visible", timeout: 5000 });
  await win.locator('input[placeholder="ex: Bitcoin"]').fill("Ativo E2E Editado");
  await win.getByRole("button", { name: "Guardar Alterações" }).click();
  await win.waitForSelector("text=Ativo E2E Editado", { timeout: 5000 });
  await checkRoute("Portfólio (Ativo E2E Editado)");

  // 1d. Registar Compra + Venda em ModalTransacoes (no ano corrente para aparecer em Fiscalidade & IRS)
  await win.getByText("Ativo E2E Editado", { exact: true }).first().click();
  await win.getByRole("button", { name: "Transações", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "Transações", exact: true }).click();
  await win.getByRole("button", { name: "+ Adicionar Transação" }).waitFor({ state: "visible", timeout: 5000 });

  // Compra: Qtd 4, Preço 50
  const txNums = win.locator('input[type="number"][placeholder="0.00"]');
  await txNums.nth(0).fill("4");
  await txNums.nth(1).fill("50");
  await win.locator('input[placeholder="ex: DCA mensal"]').fill("Compra E2E");
  await win.getByRole("button", { name: "+ Adicionar Transação" }).click();
  await win.waitForSelector("text=Compra E2E", { timeout: 5000 });

  // Trocar Tipo para Venda via DarkDropdown e adicionar Venda: Qtd 1, Preço 80
  await win.locator('div:has(> label:text-is("Tipo")) button').first().click();
  await win.locator('button:has-text("Venda")').last().click();
  await txNums.nth(0).fill("1");
  await txNums.nth(1).fill("80");
  await win.locator('input[placeholder="ex: DCA mensal"]').fill("Venda E2E");
  await win.getByRole("button", { name: "+ Adicionar Transação" }).click();
  await win.waitForSelector("text=Venda E2E", { timeout: 5000 });

  // Ajuste de quantidade em ModalTransacoes
  await win.locator("div:has(> label:text-is(\"Tipo\")) button").first().click();
  await win.locator("button:has-text(\"Ajuste de quantidade\")").last().click();
  await win.locator("input[type=\"number\"]").first().fill("0.25");
  await win.locator("input[placeholder=\"ex: DCA mensal\"]").fill("Ajuste E2E");
  await win.getByRole("button", { name: "+ Adicionar Transação" }).click();
  await win.waitForSelector("text=Ajuste E2E", { timeout: 5000 });

  await win.getByRole("button", { name: "Guardar Transações" }).click();
  await win.getByRole("button", { name: "Guardar Transações" }).waitFor({ state: "hidden", timeout: 5000 });
  await checkRoute("Portfólio (Compra + Venda guardadas)");

  // 1e. Simulador DCA (DCAModal)
  await win.getByText("Ativo E2E Editado", { exact: true }).first().click();
  await win.getByRole("button", { name: "DCA", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "DCA", exact: true }).click();
  await win.waitForSelector("text=Simulador de Compra & Preço Médio", { timeout: 5000 });
  await win.getByRole("button", { name: "+€300", exact: true }).click();
  await win.waitForTimeout(150);
  await checkRoute("Portfólio (DCAModal +€300)");
  await win.locator("button:text-is(\"✕\")").last().click();
  await win.locator("text=Simulador de Compra & Preço Médio").waitFor({ state: "hidden", timeout: 5000 });

  // 2. Atualizar cotações
  const refreshBtn = win.locator('button:has-text("Atualizar")').first();
  await refreshBtn.waitFor({ state: "visible", timeout: 5000 });
  await refreshBtn.click();
  await win.waitForTimeout(250);
  await checkRoute("Portfólio (Atualizar cotações)");

  // 3. Alocação & Risco: alterar alvos em Rebalanceamento e confirmar que NÃO reverte ao mudar de aba
  const alocTab = win.locator('text=/Alocação & Risco/i').first();
  await alocTab.waitFor({ state: "visible", timeout: 5000 });
  await alocTab.click();
  await win.waitForSelector("text=Rebalanceamento", { timeout: 5000 });
  await win.getByRole("button", { name: "Editar Alvos" }).click();
  const presetBtn = win.locator('button:has-text("Conservador"), button:has-text("Equilibrado"), button:has-text("Crescimento")').first();
  await presetBtn.waitFor({ state: "visible", timeout: 5000 });
  await presetBtn.click();
  await win.getByRole("button", { name: "Guardar Alvos" }).click();
  await win.getByRole("button", { name: "Editar Alvos" }).waitFor({ state: "visible", timeout: 5000 });
  const alvosTextAfterSave = await win.locator("body").innerText();
  await checkRoute("Portfólio (Alocação & Risco — alvos guardados)");

  // Mudar para outra aba e voltar para confirmar persistência real dos alvos
  await win.locator('text=/Radar & Simulador/i').first().click();
  await win.waitForTimeout(200);
  await checkRoute("Portfólio (Radar & Simulador)");
  await alocTab.click();
  await win.waitForSelector("text=Rebalanceamento", { timeout: 5000 });
  expect(await win.locator("body").innerText()).toMatch(/Rebalanceamento/i);
  const targetMatch = alvosTextAfterSave.match(/→\s*\d+%/);
  expect(targetMatch).not.toBeNull();
  expect(await win.locator("body").innerText()).toContain(targetMatch[0]);

  // 4. Transações tab
  await win.locator('text=/^Transações$/i').first().click();
  await win.waitForTimeout(200);
  await checkRoute("Portfólio (Transações)");

  // 5. Fiscalidade & IRS: validar venda realizada e trocar anoFiscal
  const irsTab = win.locator('text=/Fiscalidade & IRS/i').first();
  await irsTab.waitFor({ state: "visible", timeout: 5000 });
  await irsTab.click();
  await win.waitForSelector("text=Vendas realizadas em", { timeout: 5000 });
  expect(await win.locator("body").innerText()).toContain("Ativo E2E Editado");
  const curYear = String(new Date().getFullYear());
  const anoBtn = win.locator(`button:has-text("Ano fiscal")`).first();
  await anoBtn.waitFor({ state: "visible", timeout: 5000 });
  await anoBtn.click();
  await win.locator(`button:has-text("Ano fiscal ${curYear}")`).last().click();
  expect(await anoBtn.innerText()).toContain(curYear);
  await checkRoute("Portfólio (Fiscalidade & IRS)");

  // 6. Voltar a Posições e apagar Ativo E2E Editado via ModalConfirmar
  await win.locator('text=/^Posições$/i').first().click();
  await win.waitForSelector("text=Ativo E2E Editado", { timeout: 5000 });
  await win.getByText("Ativo E2E Editado", { exact: true }).first().click();
  await win.getByRole("button", { name: "Remover", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "Remover", exact: true }).click();
  await win.waitForSelector("text=Remover Ativo", { timeout: 5000 });
  await win.getByRole("button", { name: "Remover", exact: true }).last().click();
  await win.waitForTimeout(350);
  expect(await win.getByText("Ativo E2E Editado", { exact: true }).count()).toBe(0);
  await checkRoute("Portfólio (Ativo E2E removido)");
}

module.exports = { runPortfolioSuite };
