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

  // 2b. Comparar & Lote toggles (estritos, sem if silencioso)
  const cmpBtn = win.locator('button:has-text("Comparar")').first();
  await cmpBtn.waitFor({ state: "visible", timeout: 5000 });
  await cmpBtn.click();
  await win.waitForSelector('button:has-text("Cancelar")', { timeout: 5000 });
  await checkRoute("Auditoria Mensal (modo Comparar)");
  await win.locator('button:has-text("Cancelar")').first().click();
  await cmpBtn.waitFor({ state: "visible", timeout: 5000 });

  const batchBtn = win.locator('button:has-text("Lote")').first();
  await batchBtn.waitFor({ state: "visible", timeout: 5000 });
  await batchBtn.click();
  await win.waitForSelector('button:has-text("Cancelar")', { timeout: 5000 });
  await checkRoute("Auditoria Mensal (modo Lote)");
  await win.locator('button:has-text("Cancelar")').first().click();
  await batchBtn.waitFor({ state: "visible", timeout: 5000 });

  // 3. Auto-Preencher SQLite / Sincronizar
  const syncBtn = win.locator('button:has-text("Auto-Preencher SQLite"), button:has-text("Sincronizar")').first();
  await syncBtn.waitFor({ state: "visible", timeout: 5000 });
  await syncBtn.click();
  await win.waitForTimeout(300);
  await checkRoute("Auditoria Mensal (após sincronizar SQLite)");

  // 4. Fecho Guiado modal (abre estritamente e fecha com Escape)
  const guidedBtn = win.locator('button:has-text("Fecho Guiado")').first();
  await guidedBtn.waitFor({ state: "visible", timeout: 5000 });
  await guidedBtn.click();
  const checklistHeading = win.locator("text=Checklist de Fim de Mês").first();
  await checklistHeading.waitFor({ state: "visible", timeout: 5000 });
  await checkRoute("Auditoria Mensal (Fecho Guiado)");
  await win.keyboard.press("Escape");
  await checklistHeading.waitFor({ state: "hidden", timeout: 5000 });
}

module.exports = { runTrackerSuite };
