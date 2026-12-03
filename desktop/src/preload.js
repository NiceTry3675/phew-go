const { contextBridge, ipcRenderer } = require("electron");

// 렌더러에 노출하는 유일한 통로. 기능이 늘면 여기에 하나씩 추가한다.
contextBridge.exposeInMainWorld("phewgo", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  getInfo: () => ipcRenderer.invoke("api:info"),
  onDesktopNavigate: (callback) => ipcRenderer.on('desktop:navigate', (_event, page) => callback(page)),
  openCockpit: () => ipcRenderer.invoke('cockpit:open'),
  cockpitSkills: () => ipcRenderer.invoke('cockpit:skills'),
  installCockpitSkill: (id) => ipcRenderer.invoke('cockpit:install', id),
  openDemo: (id) => ipcRenderer.invoke('demo:open', id),
  listSkills: () => ipcRenderer.invoke("skills:list"),
  runSkill: (id, engine, input) => ipcRenderer.invoke("skills:run", { id, engine, input }),
  cancelRun: () => ipcRenderer.invoke("skills:cancel"),
  listRuns: () => ipcRenderer.invoke("runs:list"),
  deleteSkill: (id) => ipcRenderer.invoke("skills:delete", id),
  hideWindow: () => ipcRenderer.invoke("window:hide"),
  fitWindow: (size) => ipcRenderer.invoke("window:fit", size),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (patch) => ipcRenderer.invoke("settings:set", patch),
  onSkillEvent: (callback) => ipcRenderer.on("skills:event", (_event, e) => callback(e)),
  // 가르치기: 시연 기록 → 초안과 질문 → 답 반영 → 저장
  teachScripts: () => ipcRenderer.invoke("teach:scripts"), // 대신 해 보일 대본들 (없으면 빈 목록)
  teachStart: (head) => ipcRenderer.invoke("teach:start", head),
  teachStop: () => ipcRenderer.invoke("teach:stop"),
  teachDraft: () => ipcRenderer.invoke("teach:draft"),
  teachRevise: (answers, note) => ipcRenderer.invoke("teach:revise", { answers, note }),
  teachSave: (name, overwrite) => ipcRenderer.invoke("teach:save", { name, overwrite }),
  onTeachEvent: (callback) => ipcRenderer.on("teach:event", (_event, e) => callback(e)),
});
