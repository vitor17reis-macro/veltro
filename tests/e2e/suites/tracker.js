const { expect } = require("@playwright/test");

async function runTrackerSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/tracker"; });
  await expect(win.locator('text=AUDITORIA MENSAL').first()).toBeVisible({ timeout: 10000 });
  await win.waitForTimeout(350);
  await checkRoute("Auditoria Mensal");

  // 0. Verifica 4 KPIs executivos e abas VeltroTabs (Fecho do Mês / Fluxo & Eficiência)
  const initialTxt = await win.locator("body").innerText();
  expect(initialTxt).toMatch(/Entradas \(Salário Real\)/i);
  expect(initialTxt).toMatch(/Despesas Operacionais/i);
  expect(initialTxt).toMatch(/Poupança Real vs\. Plano/i);
  expect(initialTxt).toMatch(/Desvio & Fecho de Caixa/i);

  const tabAnalise = win.locator('[role="tab"]:has-text("Fluxo & Eficiência")').first();
  await tabAnalise.waitFor({ state: "visible", timeout: 5000 });
  await tabAnalise.click();
  await win.waitForTimeout(180);
  await expect(win.locator("body")).toContainText(/Taxa de Poupança Líquida/i);
  await expect(win.locator("body")).toContainText(/Execução do Orçamento/i);
  await expect(win.locator("body")).toContainText(/Eficiência de Poupança & Impacto FIRE/i);
  const fluxoTxt = await win.locator("body").innerText();
  expect(fluxoTxt).not.toMatch(/\bNaN\b/);
  await checkRoute("Auditoria Mensal (aba Fluxo & Eficiência)");

  const tabFecho = win.locator('[role="tab"]:has-text("Fecho do Mês")').first();
  await tabFecho.waitFor({ state: "visible", timeout: 5000 });
  await tabFecho.click();
  await win.waitForTimeout(180);

  // 1. Fechar mês e confirmar estado bloqueado (Auditado + inputs disabled)
  const lockBtn = win.locator('button:has-text("Validar & Fechar Mês")').first();
  await lockBtn.waitFor({ state: "visible", timeout: 5000 });
  await lockBtn.click();
  await expect(win.locator('button:has-text("Auditado")').first()).toBeVisible({ timeout: 10000 });
  const disabledInputs = await win.locator('input[disabled]').count();
  expect(disabledInputs).toBeGreaterThan(0);
  await checkRoute("Auditoria Mensal (mês bloqueado)");

  // 2. Reabrir mês
  await win.locator('button:has-text("Auditado")').first().click();
  await expect(win.locator('button:has-text("Validar & Fechar Mês")').first()).toBeVisible({ timeout: 10000 });

  // 2b. Comparar & Lote toggles (estritos, sem if silencioso)
  const cmpBtn = win.locator('button:has-text("Comparar")').first();
  await cmpBtn.waitFor({ state: "visible", timeout: 5000 });
  await cmpBtn.click();
  await expect(win.locator('button:has-text("Cancelar")').first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Auditoria Mensal (modo Comparar)");
  await win.locator('button:has-text("Cancelar")').first().click();
  await cmpBtn.waitFor({ state: "visible", timeout: 5000 });

  const batchBtn = win.locator('button:has-text("Lote")').first();
  await batchBtn.waitFor({ state: "visible", timeout: 5000 });
  await batchBtn.click();
  await expect(win.locator('button:has-text("Cancelar")').first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Auditoria Mensal (modo Lote)");
  await win.locator('button:has-text("Cancelar")').first().click();
  await batchBtn.waitFor({ state: "visible", timeout: 5000 });

  // 3. Sincronizar SQLite
  const syncBtn = win.locator('button:has-text("Sincronizar")').first();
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
