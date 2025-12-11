const { app, BrowserWindow } = require("electron");

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
  });

  win.loadURL("http://localhost:2000");
}

app.whenReady().then(createWindow);
