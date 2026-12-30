import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, "../..");

export function loadElectronHarness({
  nodeEnv = "production",
  fetchImpl = async () => ({ ok: true, json: async () => ({}) }),
  dialogSaveResult = { canceled: true, filePath: undefined },
  touchIdResult = { ok: true },
  initialData = null,
} = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "veltro-sec-test-"));
  const dataPath = path.join(tmpDir, "dados.json");
  if (initialData !== null) {
    fs.writeFileSync(
      dataPath,
      typeof initialData === "string" ? initialData : JSON.stringify(initialData, null, 2),
      "utf8"
    );
  }

  let readyResolve;
  const readyPromise = new Promise((resolve) => {
    readyResolve = resolve;
  });

  const windows = [];
  const ipcHandlers = new Map();
  const ipcOnListeners = new Map();
  const trays = [];
  const menuTemplates = [];

  class MockBrowserWindow {
    constructor(options) {
      this.options = options;
      this.loadURLCalls = [];
      this.loadFileCalls = [];
      this.destroyed = false;
      this.shown = false;
      this.focused = false;
      this.windowOpenHandler = null;
      this.webContentsListeners = new Map();
      this.sentMessages = [];

      this.webContents = {
        setWindowOpenHandler: (fn) => {
          this.windowOpenHandler = fn;
        },
        on: (event, fn) => {
          if (!this.webContentsListeners.has(event)) {
            this.webContentsListeners.set(event, []);
          }
          this.webContentsListeners.get(event).push(fn);
        },
        send: (channel, ...args) => {
          this.sentMessages.push({ channel, args });
        },
        printToPDF: async () => Buffer.from("%PDF-1.4\n%mock\n"),
      };

      windows.push(this);
    }

    async loadURL(url) {
      this.loadURLCalls.push(url);
    }

    async loadFile(filePath, opts) {
      this.loadFileCalls.push({ filePath, opts });
    }

    show() {
      this.shown = true;
    }

    focus() {
      this.focused = true;
    }

    isDestroyed() {
      return Boolean(this.destroyed);
    }

    destroy() {
      this.destroyed = true;
    }
  }

  class MockTray {
    constructor(icon) {
      this.icon = icon;
      this.title = "";
      this.menu = null;
      trays.push(this);
    }
    setTitle(t) {
      this.title = t;
    }
    setContextMenu(m) {
      this.menu = m;
    }
  }

  const electronMock = {
    app: {
      whenReady: () => readyPromise,
      getPath: () => tmpDir,
      quit: () => {},
      on: () => {},
    },
    BrowserWindow: MockBrowserWindow,
    ipcMain: {
      handle: (channel, fn) => {
        ipcHandlers.set(channel, fn);
      },
      on: (channel, fn) => {
        if (!ipcOnListeners.has(channel)) {
          ipcOnListeners.set(channel, []);
        }
        ipcOnListeners.get(channel).push(fn);
      },
    },
    Tray: MockTray,
    Menu: {
      buildFromTemplate: (tpl) => {
        menuTemplates.push(tpl);
        return { items: tpl };
      },
    },
    nativeImage: {
      createFromDataURL: (url) => ({
        url,
        template: false,
        setTemplateImage(v) {
          this.template = !!v;
        },
      }),
    },
    dialog: {
      showSaveDialog: async () => dialogSaveResult,
    },
    systemPreferences: {
      promptTouchID: async () => {
        if (touchIdResult && touchIdResult.error) {
          throw new Error(touchIdResult.error);
        }
        return touchIdResult;
      },
    },
  };

  const electronSource = fs.readFileSync(path.join(REPO_ROOT, "electron.js"), "utf8");
  const virtualFilename = path.join(tmpDir, "electron.js");
  const realRequire = createRequire(path.join(REPO_ROOT, "electron.js"));
  const customRequire = (id) => {
    if (id === "electron") return electronMock;
    return realRequire(id);
  };

  const mod = { exports: {} };
  const scopedProcess = {
    ...process,
    env: {
      ...process.env,
      NODE_ENV: nodeEnv,
      CASHBOARD_DB_PATH: path.join(tmpDir, "cashboard.db"),
      CASHBOARD_ENC_PATH: path.join(tmpDir, "cashboard.db.enc"),
    },
  };
  const quietConsole = {
    ...console,
    error: () => {},
  };

  const wrapped = `(function(exports, require, module, __filename, __dirname, process, fetch, console) {\n${electronSource}\n})`;
  const fn = vm.runInThisContext(wrapped, { filename: path.join(REPO_ROOT, "electron.js") });
  fn(mod.exports, customRequire, mod, virtualFilename, tmpDir, scopedProcess, fetchImpl, quietConsole);

  return {
    tmpDir,
    dataPath,
    backupDir: path.join(tmpDir, "backups"),
    windows,
    ipcHandlers,
    ipcOnListeners,
    trays,
    menuTemplates,
    async triggerReady() {
      readyResolve();
      await new Promise((r) => setTimeout(r, 20));
    },
    async invokeIpc(channel, ...args) {
      const handler = ipcHandlers.get(channel);
      if (!handler) throw new Error(`IPC handler not registered: ${channel}`);
      return handler({ sender: null, senderFrame: { url: "file:///mock/build/index.html" } }, ...args);
    },
    emitIpc(channel, ...args) {
      const listeners = ipcOnListeners.get(channel) || [];
      listeners.forEach((l) => l({ sender: null, senderFrame: { url: "file:///mock/build/index.html" } }, ...args));
    },
    cleanup() {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

export function loadPreloadHarness() {
  const preloadSource = fs.readFileSync(path.join(REPO_ROOT, "preload.js"), "utf8");
  const preloadFilename = path.join(REPO_ROOT, "preload.js");
  const realRequire = createRequire(preloadFilename);

  const exposed = {};
  const invokeCalls = [];
  const sendCalls = [];
  const onListeners = [];
  const removeListenerCalls = [];

  const electronMock = {
    contextBridge: {
      exposeInMainWorld: (key, api) => {
        exposed[key] = api;
      },
    },
    ipcRenderer: {
      invoke: (channel, ...args) => {
        invokeCalls.push({ channel, args });
        return Promise.resolve({ channel, args });
      },
      send: (channel, ...args) => {
        sendCalls.push({ channel, args });
      },
      on: (channel, cb) => {
        onListeners.push({ channel, cb });
      },
      removeListener: (channel, cb) => {
        removeListenerCalls.push({ channel, cb });
      },
    },
  };

  const customRequire = (id) => {
    if (id === "electron") return electronMock;
    throw new Error(`preload.js tentou importar modulo inesperado: ${id}`);
  };

  const mod = { exports: {} };
  const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${preloadSource}\n})`;
  const fn = vm.runInThisContext(wrapped, { filename: preloadFilename });
  fn(mod.exports, customRequire, mod, preloadFilename, REPO_ROOT);

  return {
    exposed,
    invokeCalls,
    sendCalls,
    onListeners,
    removeListenerCalls,
    realRequire,
  };
}
