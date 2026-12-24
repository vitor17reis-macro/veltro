const { test, expect, _electron: electron } = require("@playwright/test");
const path = require("path");
const { createIsolatedEnv, selectVeltroMonth } = require("./sharedFixture");

test("Concluir Objetivo Antecipadamente: testa todos os botões em perfil isolado sem PIN", async () => {
  test.setTimeout(45000);
  const { env, cleanup } = createIsolatedEnv("veltro-e2e-", { realData: {} });

  const electronApp = await electron.launch({
    args: [path.resolve(__dirname, "../..")],
    env,
  });

  const pageErrors = [];

  try {
    const win = await electronApp.firstWindow();
    win.on("pageerror", (err) => pageErrors.push(err.message));

    console.log("E2E: window opened");
    await win.waitForFunction(
      () => Boolean(window.electronAPI && typeof window.electronAPI.loadData === "function"),
      { timeout: 15000 }
    );
    console.log("E2E: electronAPI ready");
    await win.waitForFunction(
      () => Boolean(document.body && document.body.innerText.trim().length > 20),
      { timeout: 10000 }
    );
    console.log("E2E: body mounted:", (await win.locator("body").innerText()).slice(0, 120).replace(/\n/g, " "));

    // 1. Navega para O Meu Plano → Arquitetura & Fases
    await win.evaluate(() => { window.location.hash = "#/plano"; });
    await win.waitForSelector('text=Concluir Objetivo Antecipadamente', { timeout: 10000 });
    console.log("E2E: card visible");

    // 2. Testa o seletor de data (2027-07)
    await selectVeltroMonth(win, "2027-07");

    // 3. Testa os checkboxes FM / Carro / Casa (desliga e volta a ligar FM)
    const fmCheck = win.getByRole("checkbox", { name: "FM", exact: true });
    await fmCheck.click();
    expect(await fmCheck.getAttribute("aria-checked")).toBe("false");
    await fmCheck.click();
    expect(await fmCheck.getAttribute("aria-checked")).toBe("true");

    // 4. Testa os inputs de split multi-destino por fase (F1: 50% FM + 30% S&P 500 → Livre: 20%)
    const f1Inputs = win.locator('div:has(> span:text-is("F1")) input[type="number"]');
    await f1Inputs.nth(0).fill("50");
    await f1Inputs.nth(1).fill("30");
    expect(await win.locator("body").innerText()).toContain("Livre: 20%");

    // 5. Testa validação dura > 100%: botão "Registar Conclusão" fica desativado
    await f1Inputs.nth(2).fill("30"); // soma = 110%
    expect(await win.getByRole("button", { name: "Registar Conclusão" }).isDisabled()).toBe(true);
    expect(await win.locator("body").innerText()).toContain("Excede 100%");
    await f1Inputs.nth(2).fill("0"); // volta para 80%
    expect(await win.getByRole("button", { name: "Registar Conclusão" }).isDisabled()).toBe(false);

    // 6. Clica em "Registar Conclusão" e valida o resumo gravado
    await win.getByRole("button", { name: "Registar Conclusão" }).click();
    await win.waitForSelector('text=em 2027-07', { timeout: 5000 });
    const summaryText = await win.locator('text=em 2027-07').first().innerText();
    expect(summaryText).toContain("2027-07");
    expect(summaryText).toContain("FM + CAR + CAS");
    expect(summaryText).toContain("FM 50% + SP 30% + Livre 20%");

    // 6. Muda para a aba Projeção e valida selo ✓ POUPANÇA VEÍCULO e saldos zerados em Jul 2027
    await win.locator('text=/Projeção/i').first().click();
    await win.waitForTimeout(400);
    const bodyProj = await win.locator("body").innerText();
    expect(bodyProj).not.toContain("Algo correu mal");
    expect(bodyProj).toContain("✓ POUPANÇA VEÍCULO");
    expect(bodyProj).toMatch(/Jul 2027.*€0\s+€0\s+€0/s);

    // 7. Volta a Arquitetura & Fases e testa o botão "Remover"
    await win.locator('text=Arquitetura & Fases').click();
    await win.waitForSelector('button:has-text("Remover")', { timeout: 5000 });
    await win.getByRole("button", { name: "Remover" }).first().click();
    await win.waitForTimeout(200);
    expect(await win.locator('text=em 2027-07').count()).toBe(0);

    expect(pageErrors).toEqual([]);
  } finally {
    await electronApp.close();
    cleanup();
  }
});
