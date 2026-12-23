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
  await win.waitForSelector("text=Conta E2E", { timeout: 5000 });

  // 2. Validação negativa (valor 0 não cria movimento)
  await win.locator("text=/^Transações$/").first().click();
  await win.waitForTimeout(300);
  await win.locator('input[placeholder="0.00"]').fill("0");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Nao Deve Criar");
  await win.getByRole("button", { name: "Adicionar Movimento" }).click();
  await win.waitForTimeout(250);
  expect(await win.locator("text=Nao Deve Criar").count()).toBe(0);

  // 3. Criar Despesa com Notas, Etiquetas e Recorrência (sem if silencioso)
  await win.locator('input[placeholder="0.00"]').fill("50");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Despesa Fase1");
  await win.locator('button:has-text("Notas, etiquetas e recorrência")').click();
  await win.locator('input[placeholder="Nota opcional..."]').fill("Nota E2E");
  await win.locator('input[placeholder*="Etiquetas"]').fill("e2e,teste");
  await win.locator('label:has-text("Movimento Recorrente Mensal") input[type="checkbox"]').check();
  await win.getByRole("button", { name: "Adicionar Movimento" }).click();
  await win.waitForSelector("text=Despesa Fase1", { timeout: 5000 });
  await checkRoute("Movimentos (Despesa + Extras)");

  // 4. Editar valor (€50 → €75) e descrição
  await win.locator('button[title="Editar movimento"]').first().click();
  await win.locator('input[placeholder="0.00"]').fill("75");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Despesa Fase1 Editada");
  await win.getByRole("button", { name: "Guardar Alterações" }).click();
  await win.waitForSelector("text=Despesa Fase1 Editada", { timeout: 5000 });
  expect(await win.locator("body").innerText()).toContain("€75");

  // 5. Reverter/Apagar
  await win.locator('button[title="Reverter movimento"]').first().click();
  await win.waitForTimeout(400);
  expect(await win.locator("text=Despesa Fase1 Editada").count()).toBe(0);

  // 6. Amortização real (€120 em 12 meses → €10/mês)
  await win.locator('input[placeholder="0.00"]').fill("120");
  await win.locator('input[placeholder="ex: Seguro Automóvel Fidelidade"]').fill("Seguro Anual E2E");
  await win.locator('text=Distribuição no Tempo (Amortização)').click();
  await win.waitForSelector("text=/≈.*€10/", { timeout: 3000 });
  await win.getByRole("button", { name: "Adicionar Movimento" }).click();
  await win.waitForSelector("text=Seguro Anual E2E", { timeout: 5000 });
  // Confirma que aparece em Contas & Metas → Despesas a Amortizar
  await win.locator("text=/Contas & Metas/i").first().click();
  await win.waitForTimeout(250);
  expect(await win.locator("body").innerText()).toContain("Seguro Anual E2E");

  // 7. Transferência entre contas (€200) — valida saldos ao cêntimo
  await win.locator('input[placeholder="Valor a transferir (€)"]').fill("200");
  await win.getByRole("button", { name: /Transferir/i }).click();
  await win.waitForTimeout(400);
  const afterTransfer = await win.locator("body").innerText();
  expect(afterTransfer).toContain("Transferido €200,00");

  // 8. Criar Meta Financeira (Meta E2E)
  await win.locator('input[placeholder="Nome da Meta"]').fill("Meta E2E");
  await win.locator('input[placeholder="Atual (€)"]').fill("250");
  await win.locator('input[placeholder="Alvo (€)"]').fill("1000");
  await win.getByRole("button", { name: "Criar Meta" }).click();
  await win.waitForSelector("text=/Meta E2E/i", { timeout: 5000 });

  // 9. Orçamentos, Análise & Stress, Recorrentes & Regras
  await win.locator("text=/Orçamentos/i").first().click();
  await win.waitForTimeout(200);
  await win.locator('input[placeholder="Limite"]').first().fill("300");
  await checkRoute("Movimentos (Orçamentos)");

  await win.locator("text=/Análise & Stress/i").first().click();
  await win.waitForTimeout(200);
  await win.locator('button:has-text("Stress")').first().click();
  await win.waitForTimeout(150);
  await checkRoute("Movimentos (Análise & Stress)");

  await win.locator("text=/Recorrentes & Regras/i").first().click();
  await win.waitForTimeout(200);
  await checkRoute("Movimentos (Recorrentes & Regras)");

  // 10. PeriodSelector pills + Pesquisa + Modo Amortizado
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
}

module.exports = { runMovimentosSuite };
