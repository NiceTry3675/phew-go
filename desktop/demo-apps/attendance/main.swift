// 스칼라 근태관리: 시연용 가상 사내 프로그램 (설치형).
// 브라우저가 아니라 PC 에 설치해 쓰는 사내 시스템을 흉내 낸다. 근태 등록 내용(연차, 교육, 외근)을 조회만 한다.
// 데이터는 가상 업무 워크스페이스의 읽기 전용 API 에서 받는다. 화면에는 API 가 없는 것처럼 보이게 둔다.
//   빌드: desktop/demo-apps/attendance/build.sh
//   서버 바꾸기: open "스칼라 근태.app" --args -server https://hack2026-team12.pre-skala.com
import Cocoa

struct Person: Decodable {
    let id: String
    let name: String
    let department_id: String?
    let department_name: String?
}

struct Department: Decodable {
    let id: String
    let name: String
}

struct Attendance: Decodable {
    let id: String
    let person_id: String
    let kind: String
    let start_date: String
    let end_date: String?
    let label: String
    let registered_at: String?
}

struct Envelope<T: Decodable>: Decodable {
    let data: [T]
}

struct Row {
    let values: [String: String]
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSTableViewDataSource, NSTableViewDelegate {
    private let server = (UserDefaults.standard.string(forKey: "server") ?? "http://127.0.0.1:8781")
        .trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
    private let defaultFrom = "2026-11-01"
    private let defaultTo = "2026-12-31"

    private var window: NSWindow!
    private let nameField = NSTextField()
    private let deptPopup = NSPopUpButton()
    private let fromField = NSTextField()
    private let toField = NSTextField()
    private let table = NSTableView()
    private let status = NSTextField(labelWithString: "")

    private var people: [Person] = []
    private var departments: [Department] = []
    private var rows: [Row] = []

    private let columns: [(id: String, title: String, width: CGFloat)] = [
        ("name", "성명", 90), ("dept", "부서", 150), ("kind", "구분", 60), ("start", "시작일", 100),
        ("end", "종료일", 100), ("days", "일수", 50), ("label", "내용", 220), ("registered", "등록일", 100),
    ]

    // MARK: 화면

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        buildWindow()
        setStatus("조회 조건을 입력하고 [조회]를 누르십시오.")
        loadMasters { _ in }
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func buildMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "스칼라 근태 종료", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        main.addItem(appItem)
        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "편집")
        editMenu.addItem(withTitle: "잘라내기", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "복사", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "붙여넣기", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "전체 선택", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        main.addItem(editItem)
        NSApp.mainMenu = main
    }

    private func label(_ text: String) -> NSTextField {
        let l = NSTextField(labelWithString: text)
        l.font = .systemFont(ofSize: 13)
        return l
    }

    private func buildWindow() {
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 940, height: 520),
            styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "스칼라 근태관리"
        window.center()

        let heading = NSTextField(labelWithString: "근태 조회")
        heading.font = .boldSystemFont(ofSize: 16)

        nameField.placeholderString = "예: 홍길동"
        nameField.setAccessibilityLabel("성명")
        nameField.target = self
        nameField.action = #selector(search(_:))
        nameField.widthAnchor.constraint(equalToConstant: 120).isActive = true

        deptPopup.addItem(withTitle: "전체")
        deptPopup.setAccessibilityLabel("부서")

        for (field, value, name) in [(fromField, defaultFrom, "조회 시작일"), (toField, defaultTo, "조회 종료일")] {
            field.stringValue = value
            field.placeholderString = "2026-12-01"
            field.setAccessibilityLabel(name)
            field.widthAnchor.constraint(equalToConstant: 100).isActive = true
        }

        let searchButton = NSButton(title: "조회", target: self, action: #selector(search(_:)))
        searchButton.keyEquivalent = "\r"
        let resetButton = NSButton(title: "초기화", target: self, action: #selector(reset(_:)))

        let form = NSStackView(views: [
            label("성명"), nameField, label("부서"), deptPopup, label("조회 기간"), fromField, label("~"), toField,
            searchButton, resetButton,
        ])
        form.orientation = .horizontal
        form.spacing = 8
        form.alignment = .centerY

        let box = NSBox()
        box.title = "조회 조건"
        box.contentViewMargins = NSSize(width: 10, height: 8)
        // 상자의 높이는 안의 줄이 정한다. contentView 로 그대로 넣으면 높이가 정해지지 않아
        // 상자가 눌리고, 제목 "조회 조건"이 "성명" 위에 겹쳐 그려진다.
        form.translatesAutoresizingMaskIntoConstraints = false
        if let inside = box.contentView {
            inside.addSubview(form)
            NSLayoutConstraint.activate([
                form.leadingAnchor.constraint(equalTo: inside.leadingAnchor),
                form.trailingAnchor.constraint(lessThanOrEqualTo: inside.trailingAnchor),
                form.topAnchor.constraint(equalTo: inside.topAnchor),
                form.bottomAnchor.constraint(equalTo: inside.bottomAnchor),
            ])
        }

        for c in columns {
            let column = NSTableColumn(identifier: NSUserInterfaceItemIdentifier(c.id))
            column.title = c.title
            column.width = c.width
            table.addTableColumn(column)
        }
        table.dataSource = self
        table.delegate = self
        table.usesAlternatingRowBackgroundColors = true
        table.gridStyleMask = [.solidVerticalGridLineMask, .solidHorizontalGridLineMask]
        table.rowHeight = 22
        table.allowsMultipleSelection = false
        table.setAccessibilityLabel("근태 조회 결과")

        let scroll = NSScrollView()
        scroll.documentView = table
        scroll.hasVerticalScroller = true
        scroll.borderType = .bezelBorder

        let serverLabel = NSTextField(labelWithString: "접속 서버: \(server)")
        serverLabel.textColor = .secondaryLabelColor
        serverLabel.font = .systemFont(ofSize: 11)
        status.setAccessibilityLabel("조회 상태")
        status.lineBreakMode = .byTruncatingTail
        status.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        let footer = NSStackView(views: [status, NSView(), serverLabel])
        footer.orientation = .horizontal

        let root = NSStackView(views: [heading, box, scroll, footer])
        root.orientation = .vertical
        root.alignment = .leading
        root.spacing = 10
        root.edgeInsets = NSEdgeInsets(top: 14, left: 16, bottom: 12, right: 16)
        root.translatesAutoresizingMaskIntoConstraints = false

        let content = NSView()
        content.addSubview(root)
        NSLayoutConstraint.activate([
            root.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            root.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            root.topAnchor.constraint(equalTo: content.topAnchor),
            root.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            scroll.widthAnchor.constraint(equalTo: root.widthAnchor, constant: -32),
            box.widthAnchor.constraint(equalTo: root.widthAnchor, constant: -32),
            footer.widthAnchor.constraint(equalTo: root.widthAnchor, constant: -32),
            scroll.heightAnchor.constraint(greaterThanOrEqualToConstant: 200),
        ])
        window.contentView = content
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(nameField)
    }

    private func setStatus(_ text: String) {
        status.stringValue = text
    }

    // MARK: 자료 받기

    private func fetch<T: Decodable>(_ resource: String, completion: @escaping ([T]?) -> Void) {
        guard let url = URL(string: "\(server)/api/office/v1/entities/\(resource)?limit=200") else {
            completion(nil)
            return
        }
        var request = URLRequest(url: url)
        request.timeoutInterval = 5
        request.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: request) { data, response, error in
            var result: [T]? = nil
            if error == nil, (response as? HTTPURLResponse)?.statusCode == 200, let data {
                result = try? JSONDecoder().decode(Envelope<T>.self, from: data).data
            }
            DispatchQueue.main.async { completion(result) }
        }.resume()
    }

    // 직원과 부서 목록. 한 번 받으면 다시 받지 않는다.
    private func loadMasters(_ done: @escaping (Bool) -> Void) {
        if !people.isEmpty && !departments.isEmpty {
            done(true)
            return
        }
        fetch("people") { (people: [Person]?) in
            self.fetch("departments") { (departments: [Department]?) in
                guard let people, let departments else {
                    done(false)
                    return
                }
                self.people = people.filter { $0.department_id != nil } // 사내 직원만
                self.departments = departments
                let selected = self.deptPopup.titleOfSelectedItem
                self.deptPopup.removeAllItems()
                self.deptPopup.addItem(withTitle: "전체")
                self.deptPopup.addItems(withTitles: departments.map(\.name))
                if let selected { self.deptPopup.selectItem(withTitle: selected) }
                done(true)
            }
        }
    }

    // MARK: 조회

    private func isDate(_ text: String) -> Bool {
        text.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil
    }

    private func dayCount(_ start: String, _ end: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        f.timeZone = TimeZone(identifier: "Asia/Seoul")
        guard let a = f.date(from: start), let b = f.date(from: end) else { return "" }
        return String(Int(b.timeIntervalSince(a) / 86400.0 + 0.5) + 1)
    }

    @objc private func search(_ sender: Any?) {
        let name = nameField.stringValue.trimmingCharacters(in: .whitespaces)
        let from = fromField.stringValue.trimmingCharacters(in: .whitespaces)
        let to = toField.stringValue.trimmingCharacters(in: .whitespaces)
        let dept = deptPopup.titleOfSelectedItem ?? "전체"
        rows = []
        table.reloadData()
        guard isDate(from), isDate(to), from <= to else {
            setStatus("조회 기간을 확인하십시오. 2026-12-01 형식으로 입력하고, 시작일이 종료일보다 늦을 수 없습니다.")
            return
        }
        setStatus("조회 중입니다.")
        loadMasters { ok in
            guard ok else {
                self.setStatus("서버에 연결하지 못했습니다. 접속 서버를 확인하십시오.")
                return
            }
            self.fetch("attendance") { (records: [Attendance]?) in
                guard let records else {
                    self.setStatus("서버에 연결하지 못했습니다. 접속 서버를 확인하십시오.")
                    return
                }
                let departmentId = self.departments.first { $0.name == dept }?.id
                let matched = self.people.filter {
                    (name.isEmpty || $0.name.contains(name)) && (departmentId == nil || $0.department_id == departmentId)
                }
                if !name.isEmpty && matched.isEmpty {
                    self.setStatus("조회 결과 0건. 성명이 '\(name)'인 직원이 \(dept == "전체" ? "" : "\(dept)에 ")없습니다.")
                    return
                }
                let byId = Dictionary(uniqueKeysWithValues: matched.map { ($0.id, $0) })
                let hits = records
                    .filter { byId[$0.person_id] != nil && $0.start_date <= to && ($0.end_date ?? $0.start_date) >= from }
                    .sorted { ($0.start_date, $0.person_id) < ($1.start_date, $1.person_id) }
                self.rows = hits.map { r in
                    let person = byId[r.person_id]!
                    let end = r.end_date ?? r.start_date
                    return Row(values: [
                        "name": person.name, "dept": person.department_name ?? "", "kind": r.kind,
                        "start": r.start_date, "end": end, "days": self.dayCount(r.start_date, end),
                        "label": r.label, "registered": String((r.registered_at ?? "").prefix(10)),
                    ])
                }
                self.table.reloadData()
                let who = name.isEmpty ? "전 직원" : matched.map(\.name).joined(separator: ", ")
                let scope = "\(from) ~ \(to), \(dept == "전체" ? "전체 부서" : dept), \(who)"
                self.setStatus(hits.isEmpty
                    ? "조회 결과 0건. 이 기간에 등록된 근태 내용이 없습니다. (\(scope))"
                    : "조회 결과 \(hits.count)건. (\(scope))")
            }
        }
    }

    @objc private func reset(_ sender: Any?) {
        nameField.stringValue = ""
        deptPopup.selectItem(withTitle: "전체")
        fromField.stringValue = defaultFrom
        toField.stringValue = defaultTo
        rows = []
        table.reloadData()
        setStatus("조회 조건을 입력하고 [조회]를 누르십시오.")
    }

    // MARK: 표

    func numberOfRows(in tableView: NSTableView) -> Int { rows.count }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        guard let id = tableColumn?.identifier else { return nil }
        let cell: NSTableCellView
        if let reused = tableView.makeView(withIdentifier: id, owner: self) as? NSTableCellView {
            cell = reused
        } else {
            cell = NSTableCellView()
            cell.identifier = id
            let text = NSTextField(labelWithString: "")
            text.lineBreakMode = .byTruncatingTail
            text.translatesAutoresizingMaskIntoConstraints = false
            cell.addSubview(text)
            cell.textField = text
            NSLayoutConstraint.activate([
                text.leadingAnchor.constraint(equalTo: cell.leadingAnchor, constant: 4),
                text.trailingAnchor.constraint(equalTo: cell.trailingAnchor, constant: -4),
                text.centerYAnchor.constraint(equalTo: cell.centerYAnchor),
            ])
        }
        cell.textField?.stringValue = rows[row].values[id.rawValue] ?? ""
        return cell
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
