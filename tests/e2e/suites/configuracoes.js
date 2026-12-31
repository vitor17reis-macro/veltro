const { expect } = require("@playwright/test");

async function runConfiguracoesSuite(win, checkRoute) {
  await win.evaluate(() => { window.location.hash = "#/configuracoes"; });
  await expect(win.locator("text=/Configurações/i").first()).toBeVisible({ timeout: 10000 });

  const initialFont = await win.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--app-font-heading").trim()
  );
  expect(initialFont.length).toBeGreaterThan(0);

  // 1. Geral & Perfil: Tema, Cor de Destaque, Slicers e Tipo de Letra ao vivo
  const geralBtn = win.locator('button:has-text("Geral & Perfil")').first();
  await geralBtn.waitFor({ state: "visible", timeout: 5000 });
  await geralBtn.click();
  await win.waitForTimeout(180);
  await checkRoute("Configurações (Geral & Perfil)");

  // 1a. Matriz real de 4 Temas (Obsidian, Midnight Slate, Emerald Private, Nordic Light) em 1280x800
  const themeBgs = {};
  for (const themeLabel of ["Obsidian", "Emerald Private", "Nordic Light", "Midnight Slate"]) {
    const tBtn = win.locator(`button:has-text("${themeLabel}")`).first();
    await tBtn.waitFor({ state: "visible", timeout: 5000 });
    await tBtn.click();
    await win.waitForTimeout(160);
    const audit = await win.evaluate(() => {
      const rootStyle = getComputedStyle(document.documentElement);
      const bg = rootStyle.getPropertyValue("--v-bg").trim();
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const header = document.querySelector(".font-syne");
      const headerStyle = header ? getComputedStyle(header) : null;
      const clip = headerStyle ? (headerStyle.webkitBackgroundClip || headerStyle.backgroundClip || "") : "";
      const headerColor = headerStyle ? headerStyle.color : "";
      const scrollOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;

      const mainEl = document.querySelector("main") || document.scrollingElement || document.documentElement;
      if (mainEl) mainEl.scrollTop = mainEl.scrollHeight;
      const copilotBtn = Array.from(document.querySelectorAll("button")).find(
        (b) => (b.textContent || "").includes("Copiloto") && getComputedStyle(b).position === "fixed"
      );
      const copRect = copilotBtn ? copilotBtn.getBoundingClientRect() : null;

      // Verificar ausência de colisão com toasts (se visíveis) e com o último botão não-fixo em <main>
      const toastEl = document.querySelector('[role="status"], [aria-live="polite"]');
      const toastRect = toastEl ? toastEl.getBoundingClientRect() : null;
      const intersects = (a, b) => Boolean(
        a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 &&
        !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)
      );
      const toastCollision = intersects(copRect, toastRect);

      const mainButtons = Array.from((document.querySelector("main") || document.body).querySelectorAll("button"))
        .filter((b) => getComputedStyle(b).position !== "fixed" && b.getBoundingClientRect().height > 0);
      const lastMainBtn = mainButtons.length ? mainButtons[mainButtons.length - 1] : null;
      const lastBtnCollision = intersects(copRect, lastMainBtn ? lastMainBtn.getBoundingClientRect() : null);

      if (mainEl) mainEl.scrollTop = 0;
      return { bg, bodyBg, clip, headerColor, scrollOverflow, toastCollision, lastBtnCollision };
    });
    expect(audit.bg.length).toBeGreaterThan(0);
    expect(audit.clip).not.toBe("text");
    expect(audit.headerColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(audit.headerColor).not.toBe(audit.bodyBg);
    expect(audit.scrollOverflow).toBe(false);
    expect(audit.toastCollision).toBe(false);
    expect(audit.lastBtnCollision).toBe(false);
    themeBgs[themeLabel] = audit.bg;
  }
  expect(themeBgs["Midnight Slate"]).not.toBe(themeBgs["Nordic Light"]);
  const bgMidnight = themeBgs["Midnight Slate"];
  await checkRoute("Configurações (Matriz 4 Temas)");

  // 1b. Trocar Cor de Destaque (Violeta)
  const accentBefore = await win.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--v-accent").trim()
  );
  const violetaBtn = win.locator('button[title="Violeta"]').first();
  await violetaBtn.waitFor({ state: "visible", timeout: 5000 });
  await violetaBtn.click();
  await expect.poll(
    () => win.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--v-accent").trim()),
    { timeout: 5000 }
  ).not.toBe(accentBefore);
  const accentAfter = await win.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--v-accent").trim()
  );

  // 1c. Testar todos os Slicers: radiusStyle, slicerStyle, cardStyle, densidade, moeda, formatoData
  for (const label of ["Preciso", "Suave", "Sublinhado", "Pílula", "Plano", "Elevado", "Compacto", "Normal", "$ USD", "€ EUR", "MM/DD/AAAA", "DD/MM/AAAA"]) {
    const btn = win.getByText(label, { exact: true }).first();
    await btn.waitFor({ state: "visible", timeout: 5000 });
    await btn.click();
    await win.waitForTimeout(80);
  }
  await checkRoute("Configurações (Slicers)");

  // 1d. Trocar Tipo de Letra via DarkDropdown para Futura + Avenir (Minimalista)
  const fontRow = win.locator('div:has(> div > div:text-is("Tipo de Letra"))').first();
  await fontRow.locator("button").first().click();
  await win.locator('button:has-text("Futura + Avenir")').last().click();
  await win.waitForTimeout(200);
  const switchedFont = await win.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--app-font-heading").trim()
  );
  expect(switchedFont.toLowerCase()).toContain("futura");

  // 1e. Validação cross-tab (Tema, Cor de Destaque e Fonte mantêm-se em Visão Geral, Plano e Portfólio)
  for (const [hash, label] of [["#/", "Visão Geral"], ["#/plano", "O Meu Plano"], ["#/portfolio", "Portfólio"]]) {
    await win.evaluate((r) => { window.location.hash = r; }, hash);
    await win.waitForTimeout(250);
    const snap = await win.evaluate(() => ({
      font: getComputedStyle(document.documentElement).getPropertyValue("--app-font-heading").trim(),
      accent: getComputedStyle(document.documentElement).getPropertyValue("--v-accent").trim(),
      bg: getComputedStyle(document.documentElement).getPropertyValue("--v-bg").trim(),
    }));
    expect(snap.font).toBe(switchedFont);
    expect(snap.accent).toBe(accentAfter);
    expect(snap.bg).toBe(bgMidnight);
    await checkRoute(`Cross-tab tema/cor/fonte (${label})`);
  }

  // 2. Segurança & Atalhos + fluxo visual real de LockScreen (mesma janela Electron)
  await win.evaluate(() => { window.location.hash = "#/configuracoes"; });
  await expect(win.locator("text=/Configurações/i").first()).toBeVisible({ timeout: 10000 });
  const secBtn = win.locator('button:has-text("Segurança & Atalhos")').first();
  await secBtn.waitFor({ state: "visible", timeout: 5000 });
  await secBtn.click();
  await win.waitForTimeout(180);
  await checkRoute("Configurações (Segurança & Atalhos)");

  // Ativar PIN 123456
  const pinBtn = win.locator('button:text-is("ATIVAR")').first();
  await pinBtn.waitFor({ state: "visible", timeout: 5000 });
  await pinBtn.click();
  const pwdInputs = win.locator('input[type="password"]');
  await pwdInputs.nth(0).waitFor({ state: "visible", timeout: 5000 });
  await pwdInputs.nth(0).fill("123456");
  await pwdInputs.nth(1).fill("123456");
  await win.getByRole("button", { name: "Confirmar", exact: true }).last().click();
  await expect(win.locator('button:has-text("ALTERAR PIN")').first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Configurações (PIN ativado)");

  // Testar Auto-Lock (5 min) e ALTERAR PIN (123456 -> 654321)
  await win.getByText("5 min", { exact: true }).first().click();
  await expect(win.locator("text=Auto-Lock atualizado").first()).toBeVisible({ timeout: 10000 });
  await win.getByRole("button", { name: "ALTERAR PIN", exact: true }).click();
  await pwdInputs.nth(2).waitFor({ state: "visible", timeout: 5000 });
  await pwdInputs.nth(0).fill("123456");
  await pwdInputs.nth(1).fill("654321");
  await pwdInputs.nth(2).fill("654321");
  await win.getByRole("button", { name: "Confirmar", exact: true }).last().click();
  await pwdInputs.nth(0).waitFor({ state: "hidden", timeout: 5000 });
  await checkRoute("Configurações (Auto-Lock + PIN alterado)");

  // Bloquear sessão e recarregar na mesma janela para validar LockScreen real
  await win.evaluate(() => window.electronAPI.securityLock());
  await win.reload();
  await expect(win.locator("text=Veltro PRO Bloqueado").first()).toBeVisible({ timeout: 10000 });

  // PIN errado (antigo 123456) rejeitado
  const lockInput = win.locator('input[placeholder="PIN"]').first();
  await lockInput.fill("123456");
  await win.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await expect(win.locator("text=PIN incorreto.").first()).toBeVisible({ timeout: 10000 });

  // PIN novo (654321) desbloqueia
  await lockInput.fill("654321");
  await win.getByRole("button", { name: "Desbloquear", exact: true }).click();
  await win.locator("text=Veltro PRO Bloqueado").waitFor({ state: "hidden", timeout: 10000 });
  await expect.poll(() => win.evaluate(() => (document.body.innerText || "").trim().length), { timeout: 10000 }).toBeGreaterThan(20);
  await checkRoute("LockScreen (desbloqueado)");

  // Voltar a Segurança & Atalhos e desativar PIN
  await win.evaluate(() => { window.location.hash = "#/configuracoes"; });
  await expect(win.locator("text=/Configurações/i").first()).toBeVisible({ timeout: 10000 });
  await win.locator('button:has-text("Segurança & Atalhos")').first().click();
  const desativarBtn = win.locator('button:text-is("DESATIVAR")').first();
  await desativarBtn.waitFor({ state: "visible", timeout: 5000 });
  await desativarBtn.click();
  await expect(win.locator('button:text-is("ATIVAR")').first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Configurações (PIN desativado)");

  // 3. Parâmetros PT & Base de Dados: botões Backup/PDF + modal RESET (Escape) + editar/guardar IAS & Idade Normal Reforma
  const ptBtn = win.locator('button:has-text("Parâmetros PT & Base de Dados")').first();
  await ptBtn.waitFor({ state: "visible", timeout: 5000 });
  await ptBtn.click();
  await win.waitForTimeout(180);
  await checkRoute("Configurações (Parâmetros PT & Base de Dados)");

  // Validar botões de Backup e PDF (visíveis e ativos; DOWNLOAD .JSON é seguro sem diálogo nativo)
  await expect(win.getByRole("button", { name: "GUARDAR .ENC" })).toBeVisible();
  await expect(win.getByRole("button", { name: "GUARDAR .ENC" })).toBeEnabled();
  await expect(win.getByRole("button", { name: "EXPORTAR PDF" })).toBeVisible();
  await expect(win.getByRole("button", { name: "EXPORTAR PDF" })).toBeEnabled();
  const dlJsonBtn = win.getByRole("button", { name: "DOWNLOAD .JSON" });
  await expect(dlJsonBtn).toBeVisible();
  await dlJsonBtn.click();
  await expect(win.locator("text=Backup exportado").first()).toBeVisible({ timeout: 10000 });

  // Editar e guardar parâmetros PT (IAS e Idade Normal Reforma) e repor defaults
  const iasInput = win.locator('div:has(> div:text-is("IAS (€)")) input[type="number"]').first();
  const idadeInput = win.locator('div:has(> div:text-is("Idade Normal Reforma (anos)")) input[type="number"]').first();
  await iasInput.waitFor({ state: "visible", timeout: 5000 });
  await iasInput.fill("550");
  await idadeInput.fill("67.5");
  await win.getByRole("button", { name: "Guardar Parâmetros" }).click();
  await expect(win.locator("text=Parâmetros PT guardados").first()).toBeVisible({ timeout: 10000 });

  await win.getByRole("button", { name: "Repor Defaults" }).click();
  await expect(iasInput).toHaveValue("537.13");
  await expect(idadeInput).toHaveValue("66.92");

  // Modal RESET SISTEMA: abre e fecha com Escape (valida fix de Escape)
  await win.getByRole("button", { name: "RESET SISTEMA" }).click();
  await expect(win.locator("text=Reset do Sistema").first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Configurações (Modal Reset Sistema)");
  await win.keyboard.press("Escape");
  await win.locator("text=Reset do Sistema").waitFor({ state: "hidden", timeout: 5000 });

  // Validar rota de Relatório PDF (#/relatorio) diretamente sem abrir diálogo OS
  await win.evaluate(() => { window.location.hash = "#/relatorio"; });
  await expect(win.locator("text=Veltro Pro — Relatório Mensal").first()).toBeVisible({ timeout: 10000 });
  await checkRoute("Relatório PDF (#/relatorio)");
}

module.exports = { runConfiguracoesSuite };
