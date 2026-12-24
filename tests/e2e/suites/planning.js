const { expect } = require("@playwright/test");
const { selectVeltroMonth } = require("../sharedFixture");

async function runPlanningSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/plano"; });
  await win.waitForTimeout(400);

  // 1. Real vs. Plano
  await win.locator("text=/Real vs\\. Plano/i").first().click();
  await win.waitForTimeout(250);
  await checkRoute("O Meu Plano (Real vs. Plano)");

  // 2. Arquitetura & Fases: editar pressupostos/sliders + confirmar entrada no Diário
  await win.locator("text=Arquitetura & Fases").click();
  await win.waitForSelector("text=Concluir Objetivo Antecipadamente", { timeout: 10000 });

  await win.locator('button:has-text("Editar Plano")').first().click();
  await win.waitForSelector("text=Editor do Plano & Regras", { timeout: 5000 });

  // Ajustar slider de Salário Base Líquido e guardar para registar entrada no Diário
  const firstSlider = win.locator('input[type="range"]').first();
  await firstSlider.waitFor({ state: "visible", timeout: 5000 });
  await firstSlider.fill("1550");
  await win.locator('button:has-text("Guardar Plano Oficial")').first().click();
  await win.waitForTimeout(300);

  // 2b. Adicionar e remover extraGoal em "2. Metas & Objetivos"
  await win.locator('button:has-text("2. Metas & Objetivos")').first().click();
  await win.getByRole("button", { name: "+ Adicionar Novo Objetivo" }).waitFor({ state: "visible", timeout: 5000 });
  await win.getByRole("button", { name: "+ Adicionar Novo Objetivo" }).click();
  await win.waitForSelector('input[value="Objetivo #1"]', { timeout: 5000 });
  await win.locator('input[value="Objetivo #1"]').locator('..').locator('button:text-is("✕")').click();
  await win.waitForTimeout(200);
  expect(await win.locator('input[value="Objetivo #1"]').count()).toBe(0);

  // Fechar modal Editor do Plano com Escape (testa handler Escape)
  await win.keyboard.press("Escape");
  await win.locator("text=Editor do Plano & Regras").waitFor({ state: "hidden", timeout: 5000 });
  await checkRoute("O Meu Plano (Editor + extraGoal)");

  // 2c. Gravar novo regime em RegimeHistoryPanel
  const regimeToggle = win.locator('div:has(> div > .sec-title:has-text("Regimes & Evolução Salarial")) > button').first();
  await regimeToggle.waitFor({ state: "visible", timeout: 5000 });
  await regimeToggle.click();
  await win.locator('input[placeholder="ex: Aumento salarial 2027"]').fill("Regime E2E 2027");
  await win.locator('input[placeholder="ex: 13 = Abr 2027"]').fill("13");
  await win.getByRole("button", { name: /Gravar Regime/i }).click();
  await win.waitForTimeout(300);
  // Reabrir painel e validar que "Regime E2E 2027" foi gravado
  await regimeToggle.click();
  await win.waitForSelector("text=Regime E2E 2027", { timeout: 5000 });
  await regimeToggle.click();
  await checkRoute("O Meu Plano (RegimeHistoryPanel)");

  // 3. Conclusão parcial com Manter €500, split multi-destino, bloqueio >100% e Diário
  await selectVeltroMonth(win, "2027-07");
  await win.locator('input[placeholder="Manter €"]').first().fill("500");

  const f1Inputs = win.locator('div:has(> span:text-is("F1")) input[type="number"]');
  await f1Inputs.nth(0).fill("50");
  await f1Inputs.nth(1).fill("30");
  expect(await win.locator("body").innerText()).toContain("Livre: 20%");
  await f1Inputs.nth(2).fill("30");
  expect(await win.getByRole("button", { name: "Registar Conclusão" }).isDisabled()).toBe(true);
  await f1Inputs.nth(2).fill("0");
  await win.getByRole("button", { name: "Registar Conclusão" }).click();
  await win.waitForSelector("text=FM 50% + SP 30% + Livre 20%", { timeout: 5000 });

  const savedBody = await win.locator("body").innerText();
  expect(savedBody).toContain("manter €500");
  expect(savedBody).toContain("Conclusão antecipada:");
  expect(savedBody).toContain("F1*:");

  // 4. Projeção: selo ✓, F1*, residual €500/€0/€0 e selo visual ↺ F2→F1
  await win.locator("text=/Projeção/i").first().click();
  await win.waitForTimeout(300);
  const projText = await win.locator("body").innerText();
  expect(projText).toContain("● REAL");
  expect(projText).toContain("✓ POUPANÇA VEÍCULO");
  expect(projText).toContain("F1*");
  expect(projText).toContain("↺ F2→F1");
  expect(projText).toMatch(/Jul 2027.*€500\s+€0\s+€0/s);
  await checkRoute("O Meu Plano (Projeção + ↺ F2→F1)");

  // 5. Remover conclusão e confirmar limpeza
  await win.locator("text=Arquitetura & Fases").click();
  await win.waitForSelector('button:has-text("Remover")', { timeout: 5000 });
  await win.getByRole("button", { name: "Remover" }).first().click();
  await win.waitForTimeout(200);
  expect(await win.locator("text=em 2027-07").count()).toBe(0);
}

module.exports = { runPlanningSuite };
