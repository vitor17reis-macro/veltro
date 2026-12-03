import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  REPO_ROOT,
  loadElectronHarness,
  loadPreloadHarness,
} from "./helpers/loadElectronMock.mjs";

function parseCspDirectives(cspContent) {
  const directives = new Map();
  for (const part of cspContent.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const tokens = trimmed.split(/\s+/);
    const name = tokens[0].toLowerCase();
    directives.set(name, tokens.slice(1));
  }
  return directives;
}

function extractCspMeta(html) {
  const match = html.match(
    /<meta\s+[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content="([^"]+)"[^>]*>/i
  ) || html.match(
    /<meta\s+[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content='([^']+)'[^>]*>/i
  ) || html.match(
    /<meta\s+[^>]*content="([^"]+)"[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i
  );
  return match ? match[1] : null;
}

test("dado_app_arranca_quando_cria_janela_principal_entao_webPreferences_isola_contexto_e_ativa_sandbox", async () => {
  const harness = loadElectronHarness({
    initialData: { inflationData: { fetchedAt: new Date().toISOString(), byYear: {} } },
  });
  try {
    await harness.triggerReady();
    assert.equal(harness.windows.length, 1);

    const mainWin = harness.windows[0];
    const wp = mainWin.options.webPreferences;
    assert.equal(wp.contextIsolation, true);
    assert.equal(wp.nodeIntegration, false);
    assert.equal(wp.sandbox, true);
    assert.ok(wp.preload && wp.preload.endsWith("preload.js"));
    assert.notEqual(wp.webviewTag, true);
    assert.notEqual(wp.nodeIntegrationInWorker, true);
  } finally {
    harness.cleanup();
  }
});

test("dado_ipc_export_pdf_quando_cria_janela_impressao_entao_segunda_BrowserWindow_tambem_ativa_sandbox", async () => {
  const harness = loadElectronHarness({
    initialData: { inflationData: { fetchedAt: new Date().toISOString(), byYear: {} } },
    dialogSaveResult: { canceled: true, filePath: undefined },
  });
  try {
    await harness.triggerReady();
    const res = await harness.invokeIpc("export-pdf");
    assert.deepEqual(res, { ok: false, cancelled: true });
    assert.equal(harness.windows.length, 2);

    const printWin = harness.windows[1];
    assert.equal(printWin.options.show, false);
    const wp = printWin.options.webPreferences;
    assert.equal(wp.contextIsolation, true);
    assert.equal(wp.nodeIntegration, false);
    assert.equal(wp.sandbox, true);
    assert.ok(wp.preload && wp.preload.endsWith("preload.js"));
    assert.equal(printWin.destroyed, true);
  } finally {
    harness.cleanup();
  }
});

test("dado_janela_principal_quando_renderer_tenta_abrir_nova_janela_entao_setWindowOpenHandler_nega", async () => {
  const harness = loadElectronHarness({
    initialData: { inflationData: { fetchedAt: new Date().toISOString(), byYear: {} } },
  });
  try {
    await harness.triggerReady();
    const mainWin = harness.windows[0];
    assert.equal(typeof mainWin.windowOpenHandler, "function");

    const urls = [
      "https://evil.example/phish",
      "http://localhost:3000/popup",
      "about:blank",
      "javascript:alert(1)",
      "file:///etc/passwd",
    ];
    for (const url of urls) {
      assert.deepEqual(mainWin.windowOpenHandler({ url }), { action: "deny" });
    }
  } finally {
    harness.cleanup();
  }
});

test("dado_janela_principal_quando_navega_para_urls_externas_ou_perigosas_entao_will_navigate_bloqueia", async () => {
  const harness = loadElectronHarness({
    initialData: { inflationData: { fetchedAt: new Date().toISOString(), byYear: {} } },
  });
  try {
    await harness.triggerReady();
    const mainWin = harness.windows[0];
    const listeners = mainWin.webContentsListeners.get("will-navigate") || [];
    assert.ok(listeners.length >= 1, "Deve registar listener will-navigate");

    const blockedUrls = [
      "https://evil.example/",
      "http://evil.example:3000/",
      "http://127.0.0.1:3000/",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
    ];

    for (const url of blockedUrls) {
      let prevented = false;
      const event = { preventDefault: () => { prevented = true; } };
      for (const fn of listeners) fn(event, url);
      assert.equal(prevented, true, `URL devia ser bloqueado por will-navigate: ${url}`);
    }
  } finally {
    harness.cleanup();
  }
});

test("dado_janela_principal_quando_navega_para_file_ou_localhost_entao_will_navigate_permite", async () => {
  const harness = loadElectronHarness({
    initialData: { inflationData: { fetchedAt: new Date().toISOString(), byYear: {} } },
  });
  try {
    await harness.triggerReady();
    const mainWin = harness.windows[0];
    const listeners = mainWin.webContentsListeners.get("will-navigate") || [];
    assert.ok(listeners.length >= 1);

    const allowedUrls = [
      "file:///Users/vitorreis/Documents/VeltroPRO/build/index.html",
      "http://localhost:3000/",
      "http://localhost:3000/#/portfolio",
    ];

    for (const url of allowedUrls) {
      let prevented = false;
      const event = { preventDefault: () => { prevented = true; } };
      for (const fn of listeners) fn(event, url);
      assert.equal(prevented, false, `URL permitido foi bloqueado indevidamente: ${url}`);
    }
  } finally {
    harness.cleanup();
  }
});

test("dado_public_index_html_quando_analisa_meta_csp_entao_politica_existe_e_restringe_origens", () => {
  const publicHtml = fs.readFileSync(path.join(REPO_ROOT, "public", "index.html"), "utf8");
  const cspContent = extractCspMeta(publicHtml);
  assert.ok(cspContent, "public/index.html deve declarar meta Content-Security-Policy");

  const directives = parseCspDirectives(cspContent);
  for (const required of ["default-src", "script-src", "style-src", "font-src", "img-src", "connect-src"]) {
    assert.ok(directives.has(required), `Diretiva CSP em falta: ${required}`);
  }

  const scriptSrc = directives.get("script-src");
  assert.ok(scriptSrc.includes("'self'"));
  assert.ok(!scriptSrc.includes("'unsafe-eval'"), "script-src nao pode permitir 'unsafe-eval'");
  assert.ok(!scriptSrc.includes("*"), "script-src nao pode conter wildcard *");
  assert.ok(!scriptSrc.some((t) => t.startsWith("http:") || t.startsWith("https:")));

  const connectSrc = directives.get("connect-src");
  assert.deepEqual(connectSrc, ["'self'", "http://localhost:*"]);

  const imgSrc = directives.get("img-src");
  assert.ok(!imgSrc.includes("*") && !imgSrc.some((t) => t.startsWith("https:")));

  const buildHtmlPath = path.join(REPO_ROOT, "build", "index.html");
  if (fs.existsSync(buildHtmlPath)) {
    const buildHtml = fs.readFileSync(buildHtmlPath, "utf8");
    assert.equal(extractCspMeta(buildHtml), cspContent);
  }
});

test("dado_preload_quando_executado_entao_expoe_apenas_electronAPI_sem_ipcRenderer_bruto", () => {
  const { exposed } = loadPreloadHarness();
  assert.deepEqual(Object.keys(exposed), ["electronAPI"]);

  const api = exposed.electronAPI;
  assert.equal(typeof api, "object");
  assert.ok(api !== null);

  const forbiddenKeys = ["ipcRenderer", "require", "process", "Buffer", "fs", "child_process"];
  for (const k of forbiddenKeys) {
    assert.equal(k in api, false, `electronAPI nao pode expor ${k}`);
  }

  const entries = Object.entries(api);
  assert.ok(entries.length > 0);
  for (const [name, val] of entries) {
    assert.equal(typeof val, "function", `electronAPI.${name} deve ser uma funcao`);
  }
});

test("dado_preload_wrappers_quando_invocados_entao_encaminham_para_canais_registados_no_main", async () => {
  const harness = loadElectronHarness({
    initialData: { inflationData: { fetchedAt: new Date().toISOString(), byYear: {} } },
  });
  try {
    const {
      exposed,
      invokeCalls,
      sendCalls,
      onListeners,
      removeListenerCalls,
    } = loadPreloadHarness();

    const api = exposed.electronAPI;
    await api.loadData();
    await api.saveData({ ok: true });
    await api.fetchPrice("VWCE.DE", "VWCE");
    await api.refreshPrices();
    await api.fetchPriceHistory("VWCE.DE", "1mo", "VWCE");
    await api.getInflationData();
    await api.exportPDF();
    await api.securityStatus();
    await api.securitySetPin("1234");
    await api.securityDisable();
    await api.securityVerifyPin("1234");
    await api.securityTouchID("Unlock");
    await api.securityEnableEncryption("1234");
    await api.securityDisableEncryption("1234");
    await api.cashboardLoad();
    await api.cashboardAddTx({});
    await api.cashboardUpdateTx({});
    await api.cashboardDeleteTx("id");
    await api.cashboardUpdateBudget({ id: "1", budget: 100 });
    await api.cashboardSaveAccount({});
    await api.cashboardSaveGoal({});
    await api.cashboardSaveRule({});
    await api.cashboardDeleteRule("id");

    for (const call of invokeCalls) {
      assert.ok(
        harness.ipcHandlers.has(call.channel),
        `Canal invoke do preload sem handler em electron.js: ${call.channel}`
      );
    }

    api.updateTray({ patrimonio: 1000 });
    assert.equal(sendCalls.length, 1);
    assert.equal(sendCalls[0].channel, "update-tray");
    assert.ok(harness.ipcOnListeners.has("update-tray"));

    const cb = () => {};
    const offNav = api.onNavigateTo(cb);
    const offUpd = api.onDataUpdated(cb);
    const offClose = api.onAppClosing(cb);
    assert.deepEqual(
      onListeners.map((l) => l.channel),
      ["navigate-to", "data-updated", "app-closing"]
    );
    offNav();
    offUpd();
    offClose();
    assert.equal(removeListenerCalls.length, 3);
    assert.ok(removeListenerCalls.every((c) => c.cb === cb));
  } finally {
    harness.cleanup();
  }
});
