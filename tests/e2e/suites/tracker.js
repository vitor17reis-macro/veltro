const { expect } = require("@playwright/test");

async function runTrackerSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/tracker"; });
  await win.waitForTimeout(450);
  await checkRoute("Auditoria Mensal");

  // 1. Fechar mês e confirmar estado bloqueado (Auditado + inputs disabled)
  const lockBtn = win.locator('button:has-text("Validar & Fechar Mês")').first();
  await lockBtn.waitFor({ state: "visible", timeout: 5000 });
  await lockBtn.click();
  await win.waitForSelector('button:has-text("Auditado")', { timeout: 5000 });
  const disabledInputs = await win.locator('input[disabled]').count();
  expect(disabledInputs).toBeGreaterThan(0);
  await checkRoute("Auditoria Mensal (mês bloqueado)");

  // 2. Reabrir mês
  await win.locator('button:has-text("Auditado")').first().click();
  await win.waitForSelector('button:has-text("Validar & Fechar Mês")', { timeout: 5000 });

  // 2b. Comparar & Lote toggles
  const cmpBtn = win.locator('button:has-text("Comparar")').first();
  if (await cmpBtn.count() > 0 && await cmpBtn.isVisible()) {
    await cmpBtn.click();
    await win.waitForTimeout(150);
    await checkRoute("Auditoria Mensal (modo Comparar)");
    const exitCmp = win.locator('button:has-text("Cancelar"), button:has-text("Fechar"), button:has-text("Comparar")').first();
    if (await exitCmp.count() > 0 && await exitCmp.isVisible()) await exitCmp.click();
  }
  const batchBtn = win.locator('button:has-text("Lote")').first();
  if (await batchBtn.count() > 0 && await batchBtn.isVisible()) {
    await batchBtn.click();
    await win.waitForTimeout(150);
    await checkRoute("Auditoria Mensal (modo Lote)");
    const exitBatch = win.locator('button:has-text("Cancelar"), button:has-text("Fechar"), button:has-text("Lote")').first();
    if (await exitBatch.count() > 0 && await exitBatch.isVisible()) await exitBatch.click();
  }

  // 3. Auto-Preencher SQLite / Sincronizar
  const syncBtn = win.locator('button:has-text("Auto-Preencher SQLite"), button:has-text("Sincronizar")').first();
  await syncBtn.waitFor({ state: "visible", timeout: 5000 });
  await syncBtn.click();
  await win.waitForTimeout(300);
  await checkRoute("Auditoria Mensal (após sincronizar SQLite)");

  // 4. Fecho Guiado modal (abre e fecha)
  const guidedBtn = win.locator('button:has-text("Fecho Guiado")').first();
  if (await guidedBtn.count() > 0 && await guidedBtn.isVisible()) {
    await guidedBtn.click();
    await win.waitForTimeout(200);
    await checkRoute("Auditoria Mensal (Fecho Guiado)");
    await win.keyboard.press("Escape");
    await win.waitForTimeout(150);
  }
}

module.exports = { runTrackerSuite };
