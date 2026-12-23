// A plain browser window the size of a phone, without the app's preload.
const { app, BrowserWindow } = require('electron');

app.setPath('userData', process.env.MISSION_CONTROL_DATA_DIR);
app.whenReady().then(() => {
  new BrowserWindow({ width: 430, height: 860, useContentSize: true, title: 'Web app test' }).loadURL(process.env.WEB_APP_URL);
});
app.on('window-all-closed', () => app.quit());
