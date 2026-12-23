const { expect } = require("@playwright/test");

async function runPlanningSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/plano"; });
  await win.waitForTimeout(400);

  // 1. Real vs. Plano
  await win.locator("text=/Real vs\\. Plano/i").first().click();
  await win.waitForTimeout(250);
  await checkRoute("O Meu Plano (Real vs. Plano)");

  // 2. Arquitetura & Fases: conclusão parcial com Manter €500, split multi-destino, bloqueio >100% e Diário
  await win.locator("text=Arquitetura & Fases").click();
  await win.waitForSelector("text=Concluir Objetivo Antecipadamente", { timeout: 10000 });
  await win.locator('input[type="month"]').fill("2027-07");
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

  // 3. Projeção 417m: selo ✓, F1*, residual €500/€0/€0 + filtro por ano
  await win.locator("text=/Projeção/i").first().click();
  await win.waitForTimeout(300);
  const projText = await win.locator("body").innerText();
  expect(projText).toContain("● REAL");
  expect(projText).toContain("✓ POUPANÇA VEÍCULO");
  expect(projText).toContain("F1*");
  expect(projText).toMatch(/Jul 2027.*€500\s+€0\s+€0/s);
  await checkRoute("O Meu Plano (Projeção 417m)");

  // 4. Remover conclusão e confirmar limpeza
  await win.locator("text=Arquitetura & Fases").click();
  await win.waitForSelector('button:has-text("Remover")', { timeout: 5000 });
  await win.getByRole("button", { name: "Remover" }).first().click();
  await win.waitForTimeout(200);
  expect(await win.locator("text=em 2027-07").count()).toBe(0);
}

module.exports = { runPlanningSuite };
