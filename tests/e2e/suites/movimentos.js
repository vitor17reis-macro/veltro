const { expect } = require("@playwright/test");

async function runMovimentosSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/movimentos"; });
  await win.waitForTimeout(800);
  await checkRoute("Movimentos");

  // 1. Criar Conta E2E (€1000) em Contas & Metas
  await win.locator("text=/Contas & Metas/i").first().click();
  await win.locator('input[placeholder="Nome da conta"]').fill("Conta E2E");
  await win.locator('input[placeholder="Saldo (€)"]').fill("1000");
  await win.getByRole("button", { name: "Criar", exact: true }).first().click();
  await expect(win.locator("text=Conta E2E").first()).toBeVisible({ timeout: 10000 });

  // 2. Validação negativa (valor 0 não cria movimento)
  await win.locator("text=/^Transações$/").first().click();
  await win.waitForTimeout(300);
  await win.locator('input[placeholder="0.00"]').fill("0");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Nao Deve Criar");
  await win.getByRole("button", { name: "Adicionar Movimento" }).click();
  await win.waitForTimeout(250);
  expect(await win.locator("text=Nao Deve Criar").count()).toBe(0);

  // 3. Criar Despesa com Notas, Etiquetas e Recorrência (na Conta à Ordem)
  await win.locator('input[placeholder="0.00"]').fill("50");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Despesa Fase1");
  await win.locator('button:has-text("Notas, etiquetas e recorrência")').click();
  await win.locator('input[placeholder="Nota opcional..."]').fill("Nota E2E");
  await win.locator('input[placeholder*="Etiquetas"]').fill("e2e,teste");
  await win.getByRole("checkbox", { name: "Movimento Recorrente Mensal" }).click();
  await win.getByRole("button", { name: "Adicionar Movimento" }).click();
  await expect(win.locator("text=Despesa Fase1").first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Movimentos (Despesa + Extras)");

  // 4. Editar valor (€50 → €75), descrição, DATA (mudar de mês) e CONTA DE ORIGEM (estorno na antiga + débito na nova)
  await win.locator('button[title="Editar movimento"]').first().click();
  await win.locator('input[placeholder="0.00"]').fill("75");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Despesa Fase1 Editada");

  // 4a. Mudar data para dia 15 do mês anterior via VeltroDatePicker
  const dateBtn = win.locator('button:has-text("📅")').first();
  await dateBtn.waitFor({ state: "visible", timeout: 5000 });
  const oldDateText = (await dateBtn.innerText()).trim();
  await dateBtn.click();
  await win.locator('button:text-is("‹")').last().click();
  await win.locator('button:text-is("15")').last().click();
  const newDateText = (await dateBtn.innerText()).trim();
  expect(newDateText).not.toBe(oldDateText);
  expect(newDateText).toMatch(/^15\//);

  // 4b. Mudar Conta de Origem para Conta E2E (estorno de €50 na Conta à Ordem + débito de €75 na Conta E2E)
  const contaOrigemWrap = win.locator('div:has(> div:text-is("Conta de Origem"))').first();
  await contaOrigemWrap.locator("button").first().click();
  await win.locator('button:has-text("Conta E2E")').last().click();

  await win.getByRole("button", { name: "Guardar Alterações" }).click();
  await win.waitForTimeout(350);

  // Selecionar "Tudo" no PeriodSelector para ver o movimento que mudou de mês
  await win.locator('button:text-is("Tudo")').first().click();
  await expect(win.locator("text=Despesa Fase1 Editada").first()).toBeVisible({ timeout: 10000 });
  expect(await win.locator("body").innerText()).toContain("€75");

  // Validar saldos em Contas & Metas: Conta à Ordem voltou a €1.500 (estorno) e Conta E2E passou a €925 (débito de €75)
  await win.locator("text=/Contas & Metas/i").first().click();
  await win.waitForTimeout(300);
  const balAfterEdit = await win.locator("body").innerText();
  expect(balAfterEdit).toMatch(/Conta à Ordem[\s\S]*?€\s*1[.,\s]?500/);
  expect(balAfterEdit).toMatch(/Conta E2E[\s\S]*?€\s*925/);

  // 5. Reverter/Apagar Despesa Fase1 Editada (estorna €75 para Conta E2E → €1.000)
  await win.locator("text=/^Transações$/").first().click();
  await win.waitForTimeout(250);
  await win.locator('button:text-is("Tudo")').first().click();
  await expect(win.locator("text=Despesa Fase1 Editada").first()).toBeVisible({ timeout: 10000 });
  await win.locator('button[title="Reverter movimento"]').first().click();
  await win.locator('[data-testid="confirm-modal-submit"]').click();
  await win.waitForTimeout(400);
  expect(await win.locator("text=Despesa Fase1 Editada").count()).toBe(0);

  // 6. Amortização real (€120 em 12 meses → €10/mês)
  await win.locator('input[placeholder="0.00"]').fill("120");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Seguro Anual E2E");
  await win.locator('text=Distribuição no Tempo (Amortização)').click();
  await expect(win.locator("text=/≈.*€10/").first()).toBeVisible({ timeout: 10000 });
  await win.getByRole("button", { name: "Adicionar Movimento" }).click();
  await expect(win.locator("text=Seguro Anual E2E").first()).toBeVisible({ timeout: 10000 });

  // Confirma que aparece em Contas & Metas → Despesas a Amortizar
  await win.locator("text=/Contas & Metas/i").first().click();
  await win.waitForTimeout(250);
  expect(await win.locator("body").innerText()).toContain("Seguro Anual E2E");

  // 7. Transferência entre contas (€200) — valida toast e saldos
  await win.locator('input[placeholder="Valor a transferir (€)"]').fill("200");
  await win.getByRole("button", { name: /Transferir/i }).click();
  await win.waitForTimeout(400);
  const afterTransfer = await win.locator("body").innerText();
  expect(afterTransfer).toContain("Transferido €200,00");

  // 8. Criar, Editar e Apagar Meta Financeira (Meta E2E → Meta E2E Editada → apagar)
  await win.locator('input[placeholder="Nome da Meta"]').fill("Meta E2E");
  await win.locator('input[placeholder="Atual (€)"]').fill("250");
  await win.locator('input[placeholder="Alvo (€)"]').fill("1000");
  await win.getByRole("button", { name: "Criar Meta" }).click();
  await expect(win.locator("text=/Meta E2E/i").first()).toBeVisible({ timeout: 10000 });

  // Editar Meta E2E
  await win.locator('div:has(> div > span:text-is("Meta E2E"))').first().click();
  await win.locator('input[placeholder="Nome da Meta"]').fill("Meta E2E Editada");
  await win.locator('input[placeholder="Atual (€)"]').fill("400");
  await win.getByRole("button", { name: "Atualizar Meta" }).click();
  await expect(win.locator("text=Meta E2E Editada").first()).toBeVisible({ timeout: 10000 });

  // Apagar Meta E2E Editada
  await win.locator('div:has-text("Meta E2E Editada") button[title="Apagar meta"]').first().click();
  await win.locator('[data-testid="confirm-modal-submit"]').click();
  await win.waitForTimeout(350);
  expect(await win.locator("text=Meta E2E Editada").count()).toBe(0);

  // 8b. Editar e Apagar Conta E2E
  await win.locator('div:has(> div > div:text-is("Conta E2E"))').first().click();
  await win.locator('input[placeholder="Nome da conta"]').fill("Conta E2E Editada");
  await win.locator('input[placeholder="Saldo (€)"]').fill("1250");
  await win.getByRole("button", { name: "Atualizar", exact: true }).first().click();
  await expect(win.locator("text=Conta E2E Editada").first()).toBeVisible({ timeout: 10000 });

  // P1-04: Conta com transações associadas NÃO pode ser apagada
  await win.getByRole("button", { name: "Apagar conta Conta E2E Editada", exact: true }).click();
  await win.locator('[data-testid="confirm-modal-submit"]').click();
  await win.waitForTimeout(350);
  expect(await win.locator("text=Conta E2E Editada").count()).toBeGreaterThan(0);

  // Criar e apagar uma conta vazia (sem transações) deve funcionar
  await win.locator('input[placeholder="Nome da conta"]').fill("Conta Vazia E2E");
  await win.locator('input[placeholder="Saldo (€)"]').fill("0");
  await win.getByRole("button", { name: "Criar", exact: true }).first().click();
  await expect(win.locator("text=Conta Vazia E2E").first()).toBeVisible({ timeout: 10000 });
  await win.getByRole("button", { name: "Apagar conta Conta Vazia E2E", exact: true }).click();
  await win.locator('[data-testid="confirm-modal-submit"]').click();
  await win.waitForTimeout(350);
  expect(await win.locator("text=Conta Vazia E2E").count()).toBe(0);

  // 9. Orçamentos, Análise & Stress
  await win.locator("text=/Orçamentos/i").first().click();
  await win.waitForTimeout(200);
  const budgetInput = win.locator('input[placeholder="Limite"]').first();
  await budgetInput.fill("300");
  await budgetInput.blur();
  await checkRoute("Movimentos (Orçamentos)");

  await win.locator("text=/Análise & Stress/i").first().click();
  await win.waitForTimeout(200);
  await win.locator('button:has-text("Stress")').first().click();
  await win.waitForTimeout(150);
  await checkRoute("Movimentos (Análise & Stress)");

  // 10. Recorrentes & Regras: criar regra automática, validar auto-categorização e apagar regra
  await win.locator("text=/Recorrentes & Regras/i").first().click();
  await win.waitForTimeout(200);
  await win.locator('input[placeholder*="Se descrição contém"]').fill("PingoDoceE2E");
  await win.locator('button:has-text("Atribuir categoria")').first().click();
  await win.locator('button:has-text("Alimentação")').last().click();
  await win.getByRole("button", { name: "+ Regra" }).click();
  await expect(win.locator('text=PingoDoceE2E').first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Movimentos (Regra criada)");

  // Validar auto-categorização em Transações
  await win.locator("text=/^Transações$/").first().click();
  await win.waitForTimeout(250);
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Compra PingoDoceE2E");
  const catWrap = win.locator('div:has(> div:text-is("Categoria"))').first();
  await expect(catWrap.locator("button").first()).toContainText("Alimentação", { timeout: 5000 });
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("");

  // Apagar a regra automática criada
  await win.locator("text=/Recorrentes & Regras/i").first().click();
  await expect(win.locator('text=PingoDoceE2E').first()).toBeVisible({ timeout: 10000 });
  await win.locator('span:has-text("PingoDoceE2E")').locator('..').locator('button:text-is("✕")').first().click();
  await win.locator('[data-testid="confirm-modal-submit"]').click();
  await win.waitForTimeout(350);
  expect(await win.locator('text=PingoDoceE2E').count()).toBe(0);

  // 11. PeriodSelector pills + Pesquisa + Modo Amortizado
  await win.locator("text=/^Transações$/").first().click();
  await win.waitForTimeout(200);
  for (const pill of ["3M", "6M", "Tudo"]) {
    await win.locator(`button:text-is("${pill}")`).first().click();
    await win.waitForTimeout(100);
  }
  const search = win.locator('input[placeholder*="Pesquisar"]').first();
  await search.fill("Seguro Anual E2E");
  await win.waitForTimeout(150);
  expect(await win.locator("body").innerText()).toContain("Seguro Anual E2E");
  await search.fill("");

  await win.locator('button:has-text("Modo Amortizado")').first().click();
  await win.waitForTimeout(150);
  await checkRoute("Movimentos (Modo Amortizado)");

  // 12. Modal Importar CSV / OFX (pré-visualização, deteção de duplicados e fecho por Escape)
  await win.locator('button:has-text("Importar CSV / OFX")').first().click();
  const importDialog = win.locator('[role="dialog"][aria-label="Importar Extrato CSV ou OFX"]');
  await expect(importDialog).toBeVisible({ timeout: 5000 });
  const csvSample = [
    "Data;Descrição;Valor",
    "15/11/2026;Continente E2E CSV;-42,50",
    "15/11/2026;Continente E2E CSV;-42,50",
  ].join("\n");
  await importDialog.locator('input[type="file"]').setInputFiles({
    name: "extrato-e2e.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csvSample, "utf8"),
  });
  await expect(importDialog.locator("text=Continente E2E CSV").first()).toBeVisible({ timeout: 5000 });
  await expect(importDialog.locator("text=2 lidas")).toBeVisible({ timeout: 5000 });
  await expect(importDialog.locator("text=2 novas")).toBeVisible({ timeout: 5000 });
  await expect(importDialog.locator("text=/duplicados$/")).toHaveCount(0);
  await win.keyboard.press("Escape");
  await expect(importDialog).toBeHidden({ timeout: 5000 });
}

module.exports = { runMovimentosSuite };
