// 시연 기록기: 사람이 화면에서 누른 것, 고른 것, 적은 글을 접근성 정보와 함께 한 줄씩 적는다.
//
//   open -n -a "build/Phew, Go! 기록기.app" --args --out <파일> [--seconds N]
//   open -n -a "build/Phew, Go! 기록기.app" --args --out <파일> --probe <앱 이름> --names "이름1|이름2"
//
// 출력은 JSON Lines 다. 이 프로그램은 날것만 적는다. 그것을 시연 기록(moments)으로 묶는 일은 앱(Node)이 한다.
// 다시 빌드하면 손쉬운 사용 권한을 다시 줘야 할 수 있어서, 판단이 들어가는 일은 여기 두지 않는다.
//
//   start   기록 시작. trusted 가 false 면 손쉬운 사용 권한이 없어 아무것도 적지 못한다
//   click   누른 자리의 요소. chain 은 그 요소에서 창 쪽으로 올라가며 적은 것 (role, name, value)
//   text    입력란을 떠날 때의 값 (키 입력을 적지 않는다)
//   change  누른 선택 상자, 체크 상자 따위의 값이 바뀐 것
//   key     Return, Tab, Escape, 그리고 Cmd+C, Cmd+V 같은 단축키
//   screen  누르기나 Return 뒤, 앱을 바꾼 뒤에 앞 창에 보이는 글 (items: [종류, 이름, 값])
//   probe   (--probe) 이름으로 찾은 요소의 자리를 다시 짚었을 때 무엇이 읽히는지
//   stop    기록 끝
//
// 기록하는 동안 메뉴 막대에 "● 기록 중"이 보인다. 그것을 눌러 "기록 끝내기"를 고르면 끝난다.
// 그 밖에 --seconds 가 지나거나, <파일>.stop 파일이 생기거나, SIGTERM 을 받아도 끝낸다.
import ApplicationServices
import Cocoa

// ---- 인자와 출력 -------------------------------------------------------------
let argv = CommandLine.arguments
func arg(_ name: String) -> String? {
    guard let i = argv.firstIndex(of: name), i + 1 < argv.count else { return nil }
    return argv[i + 1]
}

let outPath = arg("--out") ?? (NSTemporaryDirectory() + "phewgo-recorder.jsonl")
let stopPath = outPath + ".stop"
FileManager.default.createFile(atPath: outPath, contents: nil)
try? FileManager.default.removeItem(atPath: stopPath)
let out = FileHandle(forWritingAtPath: outPath)!
let startedAt = Date()

let outLock = NSLock() // 화면 읽기는 다른 스레드에서 한다

func emit(_ kind: String, _ fields: [String: Any]) {
    var row = fields
    row["kind"] = kind
    row["t"] = (Date().timeIntervalSince(startedAt) * 100).rounded() / 100
    guard let data = try? JSONSerialization.data(withJSONObject: row, options: [.sortedKeys]) else { return }
    outLock.lock()
    out.write(data)
    out.write("\n".data(using: .utf8)!)
    outLock.unlock()
}

// ---- 접근성 읽기 -------------------------------------------------------------
func ax(_ el: AXUIElement, _ name: String) -> AnyObject? {
    var value: AnyObject?
    return AXUIElementCopyAttributeValue(el, name as CFString, &value) == .success ? value : nil
}

func clean(_ s: String?, _ limit: Int = 200) -> String? {
    guard let t = s?.components(separatedBy: .whitespacesAndNewlines).filter({ !$0.isEmpty }).joined(separator: " "), !t.isEmpty else { return nil }
    return t.count > limit ? String(t.prefix(limit)) + "…" : t
}

func axString(_ el: AXUIElement, _ name: String) -> String? { clean(ax(el, name) as? String) }

func axElement(_ el: AXUIElement, _ name: String) -> AXUIElement? {
    guard let v = ax(el, name), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }
    return (v as! AXUIElement)
}

func axChildren(_ el: AXUIElement) -> [AXUIElement] { (ax(el, kAXChildrenAttribute) as? [AXUIElement]) ?? [] }

func axValue(_ el: AXUIElement) -> String? {
    let v = ax(el, kAXValueAttribute)
    if let s = v as? String { return clean(s, 500) ?? "" }
    if let n = v as? NSNumber { return n.stringValue }
    return nil
}

func axFrame(_ el: AXUIElement) -> CGRect? {
    guard let p = ax(el, kAXPositionAttribute), let s = ax(el, kAXSizeAttribute) else { return nil }
    var point = CGPoint.zero
    var size = CGSize.zero
    guard AXValueGetValue(p as! AXValue, .cgPoint, &point), AXValueGetValue(s as! AXValue, .cgSize, &size) else { return nil }
    return CGRect(origin: point, size: size)
}

// 요소 안에 보이는 글을 모은다. 큰 덩어리를 다 읽지 않게 살펴보는 수를 제한한다.
func innerText(_ el: AXUIElement, budget: inout Int, depth: Int = 0) -> String {
    if budget <= 0 || depth > 4 { return "" }
    var parts: [String] = []
    for child in axChildren(el) {
        budget -= 1
        if budget <= 0 { break }
        let role = axString(child, kAXRoleAttribute) ?? ""
        if role == "AXStaticText" || role == "AXTextField", let v = axValue(child), !v.isEmpty {
            parts.append(v)
        } else if let t = axString(child, kAXTitleAttribute) {
            parts.append(t)
        } else {
            let inner = innerText(child, budget: &budget, depth: depth + 1)
            if !inner.isEmpty { parts.append(inner) }
        }
    }
    return parts.joined(separator: " ")
}

let textRoles: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"]
// 안의 글을 이름으로 삼아도 되는 요소 (누르는 것, 한 줄)
let containerRoles: Set<String> = [
    "AXButton", "AXLink", "AXMenuItem", "AXMenuButton", "AXRadioButton", "AXCheckBox", "AXRow", "AXCell", "AXTab", "AXMenuBarItem", "AXPopUpButton",
]

// 요소의 이름. 입력란의 값은 이름으로 쓰지 않는다.
func label(_ el: AXUIElement, role: String) -> String? {
    if let t = axString(el, kAXTitleAttribute) { return t }
    if let d = axString(el, kAXDescriptionAttribute) { return d }
    if let titled = axElement(el, kAXTitleUIElementAttribute) {
        if let t = axString(titled, kAXTitleAttribute) ?? axValue(titled).flatMap({ clean($0) }) { return t }
    }
    if role == "AXStaticText" { return axValue(el).flatMap { clean($0) } }
    if textRoles.contains(role) { return axString(el, kAXPlaceholderValueAttribute) }
    if containerRoles.contains(role) {
        var budget = 40
        return clean(innerText(el, budget: &budget))
    }
    return nil
}

func describe(_ el: AXUIElement) -> [String: Any] {
    let role = axString(el, kAXRoleAttribute) ?? "?"
    var row: [String: Any] = ["role": role]
    if let sub = axString(el, kAXSubroleAttribute) { row["subrole"] = sub }
    if let name = label(el, role: role) { row["name"] = name }
    if sub(el) == "AXSecureTextField" {
        row["value"] = "(숨김)"
    } else if role != "AXStaticText", !["AXRow", "AXCell", "AXGroup", "AXWebArea", "AXScrollArea", "AXTable", "AXOutline"].contains(role), let v = axValue(el) {
        row["value"] = v
    }
    return row
}

func sub(_ el: AXUIElement) -> String? { axString(el, kAXSubroleAttribute) }

// 요소에서 창까지 올라가며 적는다. 앱 이름, 창 제목, 웹 페이지의 주소도 함께 찾는다.
func context(of el: AXUIElement) -> [String: Any] {
    var chain: [[String: Any]] = []
    var row: [String: Any] = [:]
    var current: AXUIElement? = el
    var steps = 0
    while let node = current, steps < 40 {
        let role = axString(node, kAXRoleAttribute) ?? "?"
        if role == "AXApplication" { break }
        if role == "AXWindow" {
            if let title = axString(node, kAXTitleAttribute) { row["window"] = title }
            break
        }
        if role == "AXWebArea", row["url"] == nil, let url = ax(node, "AXURL") as? URL { row["url"] = url.absoluteString }
        if chain.count < 8 { chain.append(describe(node)) }
        current = axElement(node, kAXParentAttribute)
        steps += 1
    }
    // 창을 못 만나고 끝났으면(메뉴 따위) 창 제목은 앱의 앞 창에서 가져온다.
    var pid: pid_t = 0
    AXUIElementGetPid(el, &pid)
    if let app = NSRunningApplication(processIdentifier: pid) {
        row["app"] = app.localizedName ?? "?"
        if let path = app.bundleURL?.path { row["app_path"] = path }
        if row["window"] == nil, let window = axElement(AXUIElementCreateApplication(pid), kAXFocusedWindowAttribute), let title = axString(window, kAXTitleAttribute) {
            row["window"] = title
        }
    }
    row["chain"] = chain
    return row
}

let systemWide = AXUIElementCreateSystemWide()
AXUIElementSetMessagingTimeout(systemWide, 0.4)

func element(at point: CGPoint, in root: AXUIElement = systemWide) -> AXUIElement? {
    var hit: AXUIElement?
    return AXUIElementCopyElementAtPosition(root, Float(point.x), Float(point.y), &hit) == .success ? hit : nil
}

// Chrome 과 Electron 은 보조 기술이 붙었다고 알려 줘야 웹 화면의 접근성 정보를 만든다.
func wakeAccessibility(_ app: NSRunningApplication) {
    guard app.activationPolicy == .regular else { return }
    AXUIElementSetAttributeValue(AXUIElementCreateApplication(app.processIdentifier), "AXManualAccessibility" as CFString, kCFBooleanTrue)
}

// ---- 입력란과 선택 상자의 값 추적 ----------------------------------------------
struct Tracked {
    let el: AXUIElement
    let info: [String: Any] // app, window, url, target
    var before: String
    var last: String
    var since: Date
}

var focused: Tracked? // 초점이 있는 입력란
var pending: [Tracked] = [] // 누른 뒤 값이 바뀔 수 있는 것 (선택 상자, 체크 상자)

func focusedElement() -> AXUIElement? {
    if let el = axElement(systemWide, kAXFocusedUIElementAttribute) { return el }
    guard let app = NSWorkspace.shared.frontmostApplication else { return nil }
    return axElement(AXUIElementCreateApplication(app.processIdentifier), kAXFocusedUIElementAttribute)
}

func targetInfo(_ el: AXUIElement) -> [String: Any] {
    var info = context(of: el)
    info["target"] = (info["chain"] as? [[String: Any]])?.first ?? [:]
    info.removeValue(forKey: "chain")
    return info
}

// 초점이 있는 입력란의 값이 바뀌었으면 적는다. 누르기나 Return 을 적기 직전에도 부른다.
func checkpointFocus() {
    guard var f = focused else { return }
    if let now = axValue(f.el) { f.last = now }
    if f.last != f.before {
        var row = f.info
        row["before"] = f.before
        row["value"] = sub(f.el) == "AXSecureTextField" ? "(숨김)" : f.last
        emit("text", row)
        f.before = f.last
    }
    focused = f
}

func poll() {
    // 초점
    let current = focusedElement()
    if let f = focused, current == nil || !CFEqual(f.el, current!) {
        checkpointFocus()
        focused = nil
    }
    if let el = current {
        let role = axString(el, kAXRoleAttribute) ?? ""
        if focused == nil, textRoles.contains(role) {
            let value = axValue(el) ?? ""
            focused = Tracked(el: el, info: targetInfo(el), before: value, last: value, since: Date())
        } else if focused != nil, let now = axValue(el) {
            focused!.last = now
        }
    }
    // 누른 뒤 바뀌는 값
    pending = pending.filter { Date().timeIntervalSince($0.since) < 30 }
    for i in pending.indices {
        guard let now = axValue(pending[i].el), now != pending[i].before else { continue }
        var row = pending[i].info
        row["before"] = pending[i].before
        row["value"] = now
        emit("change", row)
        pending[i].before = now
    }
    if FileManager.default.fileExists(atPath: stopPath) { finish("stop file") }
}

// ---- 누르기와 키 --------------------------------------------------------------
let changeRoles: Set<String> = ["AXPopUpButton", "AXCheckBox", "AXRadioButton", "AXComboBox", "AXMenuButton"]

func recordClick(at point: CGPoint, button: String) {
    checkpointFocus()
    guard let hit = element(at: point) else {
        emit("click", ["x": Int(point.x), "y": Int(point.y), "button": button, "miss": true])
        return
    }
    var hitPid: pid_t = 0
    AXUIElementGetPid(hit, &hitPid)
    if hitPid == getpid() { return } // 메뉴 막대의 "기록 중" 표시를 누른 것
    var row = context(of: hit)
    row["x"] = Int(point.x)
    row["y"] = Int(point.y)
    row["button"] = button
    emit("click", row)
    scheduleScreen()
    // 눌린 것이나 그 조상이 값이 바뀌는 요소면 지켜본다.
    var node: AXUIElement? = hit
    for _ in 0 ..< 5 {
        guard let el = node else { break }
        let role = axString(el, kAXRoleAttribute) ?? ""
        if changeRoles.contains(role), let value = axValue(el) {
            if !pending.contains(where: { CFEqual($0.el, el) }) {
                pending.append(Tracked(el: el, info: targetInfo(el), before: value, last: value, since: Date()))
            }
            break
        }
        node = axElement(el, kAXParentAttribute)
    }
}

let keyNames: [Int64: String] = [36: "Return", 76: "Enter", 48: "Tab", 53: "Escape"]
// Cmd 와 함께 누른 것 중 일의 흐름에 뜻이 있는 것만 적는다. 글자 키는 적지 않는다.
let commandKeys: [Int64: String] = [8: "Cmd+C", 9: "Cmd+V", 7: "Cmd+X", 0: "Cmd+A", 1: "Cmd+S", 6: "Cmd+Z"]

func recordKey(_ code: Int64, command: Bool) {
    guard let name = command ? commandKeys[code] : keyNames[code] else { return }
    checkpointFocus()
    if name == "Return" || name == "Enter" { scheduleScreen() }
    var row: [String: Any] = ["key": name]
    if let el = focusedElement() {
        for (k, v) in targetInfo(el) { row[k] = v }
    }
    emit("key", row)
}

// ---- 화면에 보이는 글 -----------------------------------------------------------
// 기록기는 입력만 붙잡는다. 사람이 무엇을 읽었는지는 알 수 없다. 대신 동작 뒤에 앞 창에 보이는 글을 적어 둔다.
// 접근성 트리를 읽는 데 시간이 걸려 다른 스레드에서 한다. 묶고 줄이는 일은 앱(Node)이 한다.
let screenQueue = DispatchQueue(label: "phewgo.recorder.screen")
var screenSeq = 0
let leafRoles: [String: String] = [
    "AXButton": "button", "AXLink": "link", "AXMenuItem": "menu item", "AXTab": "tab", "AXRadioButton": "radio", "AXCheckBox": "checkbox",
    "AXTextField": "field", "AXTextArea": "field", "AXComboBox": "dropdown", "AXPopUpButton": "dropdown", "AXMenuButton": "menu button",
]

func findRole(_ wanted: String, in root: AXUIElement, budget: Int) -> AXUIElement? {
    var queue = [root]
    var left = budget
    while !queue.isEmpty, left > 0 {
        let el = queue.removeFirst()
        left -= 1
        if axString(el, kAXRoleAttribute) == wanted { return el }
        queue.append(contentsOf: axChildren(el))
    }
    return nil
}

func collect(_ el: AXUIElement, into items: inout [[String]], nodes: inout Int, deadline: Date) {
    if nodes <= 0 || items.count >= 260 || Date() > deadline { return }
    nodes -= 1
    let role = axString(el, kAXRoleAttribute) ?? ""
    switch role {
    case "AXStaticText":
        if let v = axValue(el).flatMap({ clean($0, 160) }) { items.append(["text", v]) }
    case "AXHeading":
        if let t = label(el, role: role) ?? { var b = 20; return clean(innerText(el, budget: &b), 160) }() { items.append(["heading", t]) }
    case "AXRow":
        var b = 60
        if let t = clean(innerText(el, budget: &b), 300) { items.append(["row", t]) }
    case "AXImage", "AXScrollBar", "AXMenuBar", "AXToolbar", "AXColumn", "AXSplitter", "AXGrowArea":
        // AXColumn 은 줄(AXRow)에서 이미 읽은 칸을 열 방향으로 다시 보여 준다.
        break
    default:
        if let kind = leafRoles[role] {
            var item = [kind, label(el, role: role) ?? ""]
            if sub(el) == "AXSecureTextField" { item.append("(숨김)") } else if let v = axValue(el), !v.isEmpty { item.append(String(v.prefix(160))) }
            if item[1].isEmpty, item.count == 2 { break }
            items.append(item)
        } else {
            for child in axChildren(el) { collect(child, into: &items, nodes: &nodes, deadline: deadline) }
        }
    }
}

func readScreen(pid: pid_t, appName: String) {
    let appEl = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(appEl, 0.4)
    guard let window = axElement(appEl, kAXFocusedWindowAttribute) ?? axElement(appEl, kAXMainWindowAttribute) else { return }
    var row: [String: Any] = ["app": appName]
    if let title = axString(window, kAXTitleAttribute) { row["window"] = title }
    // 브라우저는 주소 막대와 탭을 빼고 페이지만 읽는다.
    var root = window
    if let web = findRole("AXWebArea", in: window, budget: 500) {
        root = web
        if let url = ax(web, "AXURL") as? URL { row["url"] = url.absoluteString }
    }
    var items: [[String]] = []
    var nodes = 1500
    collect(root, into: &items, nodes: &nodes, deadline: Date().addingTimeInterval(1.5))
    row["items"] = items
    row["truncated"] = nodes <= 0 || items.count >= 260
    emit("screen", row)
}

// 조금 뒤에 앞 창을 읽는다. 그 사이에 또 누르면 앞의 예약은 버린다.
func scheduleScreen(after delay: Double = 0.9) {
    screenSeq += 1
    let seq = screenSeq
    DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
        guard seq == screenSeq, let front = NSWorkspace.shared.frontmostApplication, front.processIdentifier != getpid() else { return }
        let pid = front.processIdentifier
        let name = front.localizedName ?? "?"
        screenQueue.async { readScreen(pid: pid, appName: name) }
    }
}

func finish(_ reason: String) -> Never {
    checkpointFocus()
    emit("stop", ["reason": reason])
    try? FileManager.default.removeItem(atPath: stopPath)
    exit(0)
}

// ---- 이름표 시험 (--probe) -----------------------------------------------------
func probe(appName: String, names: [String]) {
    guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.localizedName == appName }) else {
        emit("probe", ["error": "앱을 찾지 못했습니다: \(appName)"])
        return
    }
    wakeAccessibility(app)
    Thread.sleep(forTimeInterval: 1.0)
    let root = AXUIElementCreateApplication(app.processIdentifier)
    var found: [String: [AXUIElement]] = [:]
    var queue: [AXUIElement] = (ax(root, kAXWindowsAttribute) as? [AXUIElement]) ?? []
    var visited = 0
    while !queue.isEmpty, visited < 6000 {
        let el = queue.removeFirst()
        visited += 1
        let role = axString(el, kAXRoleAttribute) ?? ""
        if let name = label(el, role: role), names.contains(name), (found[name]?.count ?? 0) < 2 {
            found[name, default: []].append(el)
        }
        queue.append(contentsOf: axChildren(el))
    }
    emit("probe", ["app": appName, "visited": visited])
    for name in names {
        guard let els = found[name] else {
            emit("probe", ["name": name, "found": false])
            continue
        }
        for el in els {
            var row: [String: Any] = ["name": name, "found": true, "self": describe(el)]
            if let frame = axFrame(el) {
                let center = CGPoint(x: frame.midX, y: frame.midY)
                row["center"] = [Int(center.x), Int(center.y)]
                if let hit = element(at: center, in: root) {
                    let ctx = context(of: hit)
                    row["hit"] = ctx["chain"]
                    row["window"] = ctx["window"]
                    row["url"] = ctx["url"]
                }
            }
            emit("probe", row)
        }
    }
}

// ---- 시작 ---------------------------------------------------------------------
let trusted = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)

if let appName = arg("--probe") {
    emit("start", ["trusted": trusted, "mode": "probe"])
    if trusted { probe(appName: appName, names: (arg("--names") ?? "").components(separatedBy: "|").filter { !$0.isEmpty }) }
    emit("stop", ["reason": trusted ? "probe done" : "not trusted"])
    exit(trusted ? 0 : 1)
}

guard trusted else {
    emit("start", ["trusted": false])
    emit("stop", ["reason": "not trusted"])
    exit(1)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)

for running in NSWorkspace.shared.runningApplications { wakeAccessibility(running) }
NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { note in
    if let activated = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication {
        wakeAccessibility(activated)
        scheduleScreen()
    }
}

// 기록 중이라는 것을 메뉴 막대에 보여 주고, 거기서 끝낼 수 있게 한다.
final class StatusController: NSObject {
    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    override init() {
        super.init()
        let title = NSMutableAttributedString(string: "● ", attributes: [.foregroundColor: NSColor.systemRed])
        title.append(NSAttributedString(string: "기록 중"))
        item.button?.attributedTitle = title
        let menu = NSMenu()
        let stop = NSMenuItem(title: "기록 끝내기", action: #selector(stopRecording), keyEquivalent: "")
        stop.target = self
        menu.addItem(stop)
        item.menu = menu
    }

    @objc func stopRecording() { finish("menu") }
}

let status = StatusController()

// 누르기가 앱에 닿기 전에 그 자리의 요소를 읽어야 한다. 닿은 뒤에는 화면이 바뀌어 있을 수 있다.
// 그래서 지나가는 입력을 잠깐 붙잡는 탭(defaultTap)을 쓴다. 입력은 바꾸지 않고 그대로 넘긴다.
var tap: CFMachPort?
let mask = CGEventMask(1 << CGEventType.leftMouseDown.rawValue) | CGEventMask(1 << CGEventType.rightMouseDown.rawValue) | CGEventMask(1 << CGEventType.keyDown.rawValue)
tap = CGEvent.tapCreate(
    tap: .cgSessionEventTap, place: .headInsertEventTap, options: .defaultTap, eventsOfInterest: mask,
    callback: { _, type, event, _ in
        switch type {
        case .leftMouseDown: recordClick(at: event.location, button: "left")
        case .rightMouseDown: recordClick(at: event.location, button: "right")
        case .keyDown: recordKey(event.getIntegerValueField(.keyboardEventKeycode), command: event.flags.contains(.maskCommand))
        case .tapDisabledByTimeout, .tapDisabledByUserInput:
            if let tap = tap { CGEvent.tapEnable(tap: tap, enable: true) }
        default: break
        }
        return Unmanaged.passUnretained(event)
    },
    userInfo: nil
)

if let tap = tap {
    CFRunLoopAddSource(CFRunLoopGetMain(), CFMachPortCreateRunLoopSource(nil, tap, 0), .commonModes)
    CGEvent.tapEnable(tap: tap, enable: true)
    emit("start", ["trusted": true, "tap": "active"])
} else {
    // 탭을 만들지 못하면 지나간 뒤에 알려 주는 방식으로 누르기만 적는다.
    NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { event in
        if let location = event.cgEvent?.location { recordClick(at: location, button: event.type == .leftMouseDown ? "left" : "right") }
    }
    emit("start", ["trusted": true, "tap": "monitor"])
}

Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { _ in poll() }
scheduleScreen(after: 0.3) // 시작할 때 앞에 있는 화면
if let seconds = Double(arg("--seconds") ?? "") {
    Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { _ in finish("time") }
}
signal(SIGTERM, SIG_IGN)
let term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
term.setEventHandler { finish("signal") }
term.resume()

app.run()
