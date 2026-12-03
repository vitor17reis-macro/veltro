const { app, BrowserWindow, shell, nativeImage } = require('electron');
app.disableHardwareAcceleration();

const { spawn } = require('child_process');
const path = require('path');
const net = require('net');
const fs = require('fs');
const os = require('os');

function waitForPort(port, timeoutMs = 60000, intervalMs = 200) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const check = () => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() >= deadline) {
          reject(new Error(`Timeout waiting for port ${port}`));
        } else {
          setTimeout(check, intervalMs);
        }
      });
    };
    check();
  });
}

// Ao correr via `electron .` (fora de um .app empacotado por electron-builder),
// o Electron não lê automaticamente o nome/ícone do package.json — é preciso
// defini-los explicitamente, ou aparece "Electron" na barra de menu e no Dock.
app.setName('Veltro');
if (process.platform === 'darwin' && app.dock) {
  const dockIcon = nativeImage.createFromPath(path.join(__dirname, '../public/icon.png'));
  if (!dockIcon.isEmpty()) app.dock.setIcon(dockIcon);
}

const PORT = 3000;
let mainWindow;
let nextProcess;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Veltro',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    titleBarStyle: 'default',
    icon: path.join(__dirname, '../public/icon.png'),
  });
  mainWindow.show();
  mainWindow.focus();

  // NOTA: só este ecrã de loading é carregado aqui. O pedido a http://localhost
  // acontece uma única vez, depois de app.whenReady() confirmar via waitOn que o
  // servidor Next já está de pé — chamar loadURL(localhost) demasiado cedo aqui
  // causava ERR_ABORTED (servidor ainda não respondia) em corrida com a chamada
  // feita depois do waitOn, gerando uma unhandled promise rejection.
  mainWindow.loadURL('data:text/html,<html><body style="background:#0a0e14;margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:-apple-system,sans-serif;color:#10b981"><div style="text-align:center"><div style="font-size:14px;letter-spacing:2px;opacity:0.6">A ABRIR VELTRO...</div></div></body></html>');

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => { mainWindow = null });
}

function startNextServer() {
  const projectRoot = path.join(__dirname, '..');
  const buildExists = fs.existsSync(path.join(projectRoot, '.next', 'BUILD_ID'));
  const nextBin = require.resolve('next/dist/bin/next');
  const args = [nextBin, buildExists ? 'start' : 'dev', projectRoot, '-p', String(PORT)];
  const safeCwd = app.isPackaged ? app.getPath('userData') : projectRoot;

  nextProcess = spawn(process.execPath, args, {
    cwd: safeCwd,
    env: {
      ...process.env,
      HOME: process.env.HOME || os.homedir(),
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: buildExists ? 'production' : 'development',
    },
    shell: false,
  });

  nextProcess.on('error', (err) => {
    console.error('Erro ao iniciar Next.js:', err);
  });
}

app.whenReady().then(async () => {
  startNextServer();
  createWindow();

  try {
    await waitForPort(PORT, 60000, 200);
  } catch (err) {
    // Servidor Next não arrancou dentro do timeout — mostrar erro em vez de
    // deixar a janela presa no ecrã de loading sem qualquer feedback.
    console.error('Falha ao arrancar o servidor Next:', err);
    if (mainWindow) {
      mainWindow.loadURL(
        'data:text/html,<html><body style="background:#0a0e14;margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:-apple-system,sans-serif;color:#ef4444"><div style="text-align:center;padding:20px"><div style="font-size:14px;letter-spacing:1px">Falha ao arrancar o Veltro.<br/>Verifica o terminal para mais detalhes.</div></div></body></html>'
      );
    }
    return;
  }

  mainWindow.loadURL('http://localhost:' + PORT);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      mainWindow.loadURL('http://localhost:' + PORT);
    }
  });
});

app.on('before-quit', () => {
  if (nextProcess) {
    nextProcess.kill();
    nextProcess = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (nextProcess) {
      nextProcess.kill();
      nextProcess = null;
    }
    app.quit();
  }
});
