const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

// Set environmental variable to signal server.js not to open external browser
process.env.RUNNING_IN_ELECTRON = 'true';

// Start Express server
const server = require('./server.js');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    title: 'Google Play Refund Checker',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js') // in case we need it, though not strictly required
    }
  });

  // Give Express a split second to spin up, then load local server URL
  setTimeout(() => {
    mainWindow.loadURL('http://localhost:3000');
  }, 500);

  // Open external links (e.g. troubleshooting links) in user's default browser instead of inside Electron app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('ready', createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
