const { contextBridge, ipcRenderer } = require('electron');
// 콕핏 웹 화면에는 지정된 앱 열기만 제공한다. 파일과 계정 정보는 노출하지 않는다.
contextBridge.exposeInMainWorld('phewDesktop', {
  openAgent: () => ipcRenderer.invoke('desktop:panel'),
  openDemo: (id) => ipcRenderer.invoke('demo:open', id),
});
