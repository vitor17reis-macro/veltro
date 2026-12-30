const { expect } = require("@playwright/test");

async function runPortfolioSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/portfolio"; });
  await win.waitForTimeout(450);
  const bodyPos = await win.locator("body").innerText();
  expect(bodyPos).toMatch(/Património de Mercado/i);
  expect(bodyPos).toMatch(/Saúde Estrutural/i);
  await checkRoute("Portfólio (Posições v2)");

  // 1. Abre modal + Novo Ativo e fecha com Escape
  const novoBtn = win.locator('button:has-text("Novo Ativo")').first();
  await novoBtn.waitFor({ state: "visible", timeout: 5000 });
  await novoBtn.click();
  await win.locator('input[placeholder="ex: Bitcoin"]').waitFor({ state: "visible", timeout: 5000 });
  await checkRoute("Portfólio (Modal Novo Ativo)");
  await win.keyboard.press("Escape");
  await win.locator('input[placeholder="ex: Bitcoin"]').waitFor({ state: "hidden", timeout: 5000 });

  // 1b. Cria um ativo completo com metadados v2 (ISIN + Tese) via + Novo Ativo e confirma na tabela
  await novoBtn.click();
  await win.locator('input[placeholder="ex: Bitcoin"]').fill("Ativo E2E");
  await win.locator('input[placeholder="ex: BTC-EUR"]').fill("E2E-EUR");
  const numInputs = win.locator('input[placeholder="0.00"]');
  await numInputs.nth(0).fill("2");
  await numInputs.nth(1).fill("50");
  await win.locator('button:has-text("Metadados & Tese")').click();
  await win.locator('input[placeholder="ex: IE00B5BMR087"]').fill("IE00E2ETEST1");
  await win.locator('textarea').fill("Tese E2E core longo prazo");
  await win.getByRole("button", { name: "Adicionar Ativo" }).click();
  await expect(win.getByText("Ativo E2E").first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Portfólio (Ativo E2E criado com metadados v2)");

  // 1c. Editar Ativo E2E via DetalheAtivo → Editar (e confirmar ISIN + Tese no DetalheAtivo)
  await win.getByText("Ativo E2E", { exact: true }).first().click();
  await win.getByRole("button", { name: "Editar", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  const detalheText = await win.locator("body").innerText();
  expect(detalheText).toContain("IE00E2ETEST1");
  expect(detalheText).toContain("Tese E2E core longo prazo");
  await win.getByRole("button", { name: "Editar", exact: true }).click();
  await win.locator('input[placeholder="ex: Bitcoin"]').waitFor({ state: "visible", timeout: 5000 });
  await win.locator('input[placeholder="ex: Bitcoin"]').fill("Ativo E2E Editado");
  await win.getByRole("button", { name: "Guardar Alterações" }).click();
  await expect(win.getByText("Ativo E2E Editado").first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Portfólio (Ativo E2E Editado)");

  // 1d. Registar Compra + Venda + Ajuste em ModalTransacoes
  await win.getByText("Ativo E2E Editado", { exact: true }).first().click();
  await win.getByRole("button", { name: "Transações", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "Transações", exact: true }).click();
  await win.getByRole("button", { name: "+ Adicionar Transação" }).waitFor({ state: "visible", timeout: 5000 });

  const txNums = win.locator('input[type="number"][placeholder="0.00"]');
  await txNums.nth(0).fill("4");
  await txNums.nth(1).fill("50");
  await win.locator('input[placeholder="ex: DCA mensal"]').fill("Compra E2E");
  await win.getByRole("button", { name: "+ Adicionar Transação" }).click();
  await expect(win.getByText("Compra E2E").first()).toBeVisible({ timeout: 10000 });

  await win.locator('div:has(> label:text-is("Tipo")) button').first().click();
  await win.locator('button:has-text("Venda")').last().click();
  await txNums.nth(0).fill("1");
  await txNums.nth(1).fill("80");
  await win.locator('input[placeholder="ex: DCA mensal"]').fill("Venda E2E");
  await win.getByRole("button", { name: "+ Adicionar Transação" }).click();
  await expect(win.getByText("Venda E2E").first()).toBeVisible({ timeout: 10000 });

  await win.locator('div:has(> label:text-is("Tipo")) button').first().click();
  await win.locator('button:has-text("Ajuste de quantidade")').last().click();
  await win.locator('input[type="number"]').first().fill("0.25");
  await win.locator('input[placeholder="ex: DCA mensal"]').fill("Ajuste E2E");
  await win.getByRole("button", { name: "+ Adicionar Transação" }).click();
  await expect(win.getByText("Ajuste E2E").first()).toBeVisible({ timeout: 10000 });

  await win.getByRole("button", { name: "Guardar Transações" }).click();
  await win.getByRole("button", { name: "Guardar Transações" }).waitFor({ state: "hidden", timeout: 5000 });
  await checkRoute("Portfólio (Compra + Venda + Ajuste guardadas)");

  // 1e. Simulador DCA (DCAModal)
  await win.getByText("Ativo E2E Editado", { exact: true }).first().click();
  await win.getByRole("button", { name: "DCA", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "DCA", exact: true }).click();
  await expect(win.getByText("Simulador de Compra & Preço Médio").first()).toBeVisible({ timeout: 10000 });
  await win.getByRole("button", { name: "+€300", exact: true }).click();
  await win.waitForTimeout(150);
  await checkRoute("Portfólio (DCAModal +€300)");
  await win.locator('button:text-is("✕")').last().click();
  await win.locator("text=Simulador de Compra & Preço Médio").waitFor({ state: "hidden", timeout: 5000 });

  // 2. Atualizar cotações
  const refreshBtn = win.locator('button:has-text("Atualizar Cotações")').first();
  await refreshBtn.waitFor({ state: "visible", timeout: 5000 });
  await refreshBtn.click();
  await win.waitForTimeout(250);
  await checkRoute("Portfólio (Atualizar cotações)");

  // 3. Estratégia & Risco: configurar banda ±% e confirmar persistência ao trocar de aba
  const estratTab = win.locator('button:has-text("Estratégia & Risco")').first();
  await estratTab.waitFor({ state: "visible", timeout: 5000 });
  await estratTab.click();
  await expect(win.getByText("Raio-X & Saúde Estrutural")).toBeVisible({ timeout: 10000 });
  await expect(win.getByText("Stress Test de Cenários Extremos").first()).toBeVisible({ timeout: 10000 });
  await win.locator('button:has-text("Configurar Bandas")').click();
  const bandaInput = win.locator('div:has(> label:text-is("Banda ± (%)")) input').first();
  await bandaInput.waitFor({ state: "visible", timeout: 5000 });
  await bandaInput.fill("7");
  await win.getByRole("button", { name: "Guardar Estratégia" }).click();
  await expect(win.getByText("Rebalanceamento por Bandas (±7%)")).toBeVisible({ timeout: 10000 });
  await win.locator('button:has-text("Análise Quantitativa Avançada")').click();
  await expect(win.getByText("Painel de Risco").first()).toBeVisible({ timeout: 10000 });
  const quantText = await win.locator("body").innerText();
  expect(quantText).not.toMatch(/-\s*—/);
  expect(quantText).not.toMatch(/\bNaN\b/);
  await checkRoute("Portfólio (Estratégia & Risco — bandas guardadas + Painel de Risco)");

  // 4. Mercado & DCA e voltar a Estratégia & Risco para confirmar persistência real
  const mercadoTab = win.locator('button:has-text("Mercado & DCA")').first();
  await mercadoTab.click();
  await win.waitForTimeout(200);
  await checkRoute("Portfólio (Mercado & DCA)");
  await estratTab.click();
  await expect(win.getByText("Rebalanceamento por Bandas (±7%)")).toBeVisible({ timeout: 10000 });

  // 5. Aba Transações (ZONA CONGELADA — validar integridade)
  await win.locator('button:has-text("Transações")').first().click();
  await expect(win.getByText("Histórico Global de Transações")).toBeVisible({ timeout: 10000 });
  expect(await win.locator("body").innerText()).toContain("Compra E2E");
  await checkRoute("Portfólio (Transações — zona congelada)");

  // 6. Fiscalidade PT: validar lotes FIFO, Tax-Loss Harvesting e alienação realizada
  const irsTab = win.locator('button:has-text("Fiscalidade PT")').first();
  await irsTab.waitFor({ state: "visible", timeout: 5000 });
  await irsTab.click();
  await expect(win.getByText("Lotes Fiscais Abertos (FIFO · Art. 43.º CIRS)")).toBeVisible({ timeout: 10000 });
  const irsText = await win.locator("body").innerText();
  expect(irsText).toContain("Ativo E2E Editado");
  expect(irsText).toMatch(/Exportar Dossier FIFO \(CSV\)/i);
  const curYear = String(new Date().getFullYear());
  const anoBtn = win.locator('button:has-text("Ano fiscal")').first();
  await anoBtn.waitFor({ state: "visible", timeout: 5000 });
  await anoBtn.click();
  await win.locator(`button:has-text("Ano fiscal ${curYear}")`).last().click();
  expect(await anoBtn.innerText()).toContain(curYear);
  await checkRoute("Portfólio (Fiscalidade PT — FIFO & Anexo G)");

  // 7. Voltar a Posições e apagar Ativo E2E Editado via ModalConfirmar
  await win.locator('button:has-text("Posições")').first().click();
  await expect(win.getByText("Ativo E2E Editado").first()).toBeVisible({ timeout: 10000 });
  await win.getByText("Ativo E2E Editado", { exact: true }).first().click();
  await win.getByRole("button", { name: "Remover", exact: true }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "Remover", exact: true }).click();
  await expect(win.getByText("Remover Ativo").first()).toBeVisible({ timeout: 10000 });
  await win.getByRole("button", { name: "Remover", exact: true }).last().click();
  await win.waitForTimeout(350);
  expect(await win.getByText("Ativo E2E Editado", { exact: true }).count()).toBe(0);
  await checkRoute("Portfólio (Ativo E2E removido)");
}

module.exports = { runPortfolioSuite };
