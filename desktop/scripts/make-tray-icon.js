// 메뉴 막대 아이콘을 로고의 쉼표로 만든다. 한 번만 돌리면 된다 (결과는 assets/ 에 넣어 둔다).
//   desktop/node_modules/.bin/electron desktop/scripts/make-tray-icon.js
// 쉼표 좌표는 docs/design/logo 의 것 그대로다. macOS 가 메뉴 막대 색에 맞춰 칠하도록 검은색 한 색으로 그린다(Template).
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow } = require("electron");

const COMMA = "M16.4 5.6A7 7 0 0 1 23.4 12.6C23.4 20.3 19.2 24.97 12.43 27.07L10.8 24.03C13.83 22.63 15.47 21.23 16.05 19.59A7 7 0 0 1 16.4 5.6Z";
const SIZE = 18; // 메뉴 막대 아이콘의 한 변 (pt)
const html = `<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" viewBox="5.4 3.6 22 26" width="${SIZE * 2}" height="${SIZE * 2}"><path d="${COMMA}" fill="#000"/></svg></body>`;

app.dock?.hide();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: SIZE * 2, height: SIZE * 2, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((r) => setTimeout(r, 300));
  const big = (await win.webContents.capturePage()).resize({ width: SIZE * 2, height: SIZE * 2 });
  const out = path.join(__dirname, "../assets");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "trayTemplate@2x.png"), big.toPNG());
  fs.writeFileSync(path.join(out, "trayTemplate.png"), big.resize({ width: SIZE, height: SIZE }).toPNG());
  console.log(`만듦: ${out}/trayTemplate.png, trayTemplate@2x.png`);
  app.quit();
});
