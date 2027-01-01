// With a real finger on the glass of an iPhone (Xcode's simulator, set to Chinese): the list of photos, the keyboard and the share sheet belong to the phone, and no driver of a browser can press them.
// Started by tests/touch/run.sh. What it saw lies in /tmp/touch: touch.txt, a picture for each step, and what stood on the screen as text.
import XCTest

final class Touch: XCTestCase {
    var safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari") // or the page as an app of its own: home()
    let out = "/tmp/touch", start = Date()
    let address = ProcessInfo.processInfo.environment["ADDRESS"] ?? "https://willywangstudio.github.io/wigglegram/"
    var n = 0, bad = 0
    /// The glass itself: a tap there waits for nothing
    let bare = XCUIApplication(bundleIdentifier: "com.apple.springboard").coordinate(withNormalizedOffset: .zero)

    func say(_ s: String) {
        let line = String(format: "%5.0f ", -start.timeIntervalSinceNow) + s + "\n"; print(line, terminator: "")
        let f = "\(out)/touch.txt"; if let h = FileHandle(forWritingAtPath: f) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() } else { try? line.write(toFile: f, atomically: true, encoding: .utf8) }
    }
    func check(_ name: String, _ ok: Bool, _ more: String = "") { if !ok { bad += 1 }; say((ok ? "ok    " : "BAD   ") + name + (more.isEmpty ? "" : " " + more)) }
    func look(_ name: String, tree: Bool = false) {
        n += 1; let f = "\(out)/\(n)-\(name)"; try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: f + ".png"))
        if tree { try? safari.debugDescription.write(toFile: f + ".tree.txt", atomically: true, encoding: .utf8) }
    }
    /// What the glass showed from now on, picture after picture
    func series(_ name: String, _ seconds: Double) { let t = Date(); var all: [(Double, XCUIScreenshot)] = []; while -t.timeIntervalSinceNow < seconds { all.append((-t.timeIntervalSinceNow, XCUIScreen.main.screenshot())) }; n += 1; for (i, (at, s)) in all.enumerated() where i % (all.count / 24 + 1) == 0 { try? s.pngRepresentation.write(to: URL(fileURLWithPath: String(format: "%@/%d-%@-%05.2f.png", out, n, name, at))) } }
    /// What bears one of these names, in the page or in what belongs to the phone
    func thing(_ names: [String], _ wait: Double, page: Bool = false, begins: Bool = false) -> XCUIElement? {
        let p = begins ? NSCompoundPredicate(orPredicateWithSubpredicates: names.map { NSPredicate(format: "label BEGINSWITH %@", $0) }) : NSPredicate(format: "label IN %@", names)
        let q = (page ? safari.webViews.firstMatch : safari).descendants(matching: .any).matching(p).firstMatch
        return q.waitForExistence(timeout: wait) ? q : nil
    }
    @discardableResult func tap(_ names: String..., wait: Double = 15, page: Bool = false, begins: Bool = false, quiet: Bool = false) -> Bool {
        guard let e = thing(names, wait, page: page, begins: begins) else { if !quiet { say("not there: \(names[0])"); look("no-\(names[0])", tree: true) }; return false }
        let r = e.frame; e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); say("tap on \(names[0]) at \(Int(r.midX)) \(Int(r.midY))"); return true
    }
    /// The phone's own share sheet is drawn by another process. In a busy simulator it comes up empty, now and then for good: that says nothing about the page. So: wait for what is in it, and when there is nothing, close it (a tap beside it), for another try
    func filled(_ wait: Double) -> Bool {
        if safari.cells.matching(NSPredicate(format: "identifier == 'actionGroupCell'")).firstMatch.waitForExistence(timeout: wait) { return true }
        say("the phone's own share sheet is empty"); look("empty", tree: true); bare.withOffset(CGVector(dx: board.frame.width / 2, dy: 70)).tap(); sleep(3); return false
    }
    func box(_ r: CGRect) -> String { "\(Int(r.minX)),\(Int(r.minY)) \(Int(r.width))x\(Int(r.height))" }

    /// A lesson of Safari's own, which it gives once to everybody who opens it for the first time
    func tips() { let p = safari.popovers.firstMatch; if p.waitForExistence(timeout: 3) { p.buttons.firstMatch.tap(); say("closed a lesson of Safari's"); sleep(1) } }
    var hands: XCUIElementQuery { safari.webViews.firstMatch.descendants(matching: .button).matching(NSPredicate(format: "label BEGINSWITH '改字：'")) }
    func words(_ when: String) { for i in 0..<hands.count { let e = hands.element(boundBy: i); say("  \(when): \(e.label) \(box(e.frame))") } }
    func hand(_ begins: String) -> XCUIElement { safari.webViews.firstMatch.descendants(matching: .button).matching(NSPredicate(format: "label BEGINSWITH %@", "改字：" + begins)).firstMatch }

    var board: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }
    /// The icon with this name, on the Home Screen and in reach of the finger. Behind its last page lies the App Library, which shows it as well, but there a tap opens a folder.
    func icon(_ name: String) -> XCUIElement? {
        let e = board.icons.matching(NSPredicate(format: "label == %@", name)).firstMatch, library = board.searchFields.firstMatch; func beyond() -> Bool { library.exists && library.isHittable }
        for _ in 0..<3 { XCUIDevice.shared.press(.home); sleep(3); XCUIDevice.shared.press(.home); sleep(2); for page in 0..<4 { if beyond() { break }; if e.exists && e.isHittable { return e }; if page < 3 { board.swipeLeft(); sleep(2) } } }; return nil
    }
    /// Out of Safari onto the Home Screen, and opened from there. The page is put there by Safari's own menus, which are not the same in each iOS. Only by hand: once in two times iOS 26 did not tell the test of the keyboard of an app of its own, though it stood on the glass and took what was typed (look at the pictures).
    func home() {
        if thing(["分享", "Share"], 3) == nil { tap("更多", "More"); sleep(1) }; tap("分享", "Share"); sleep(3)
        for i in 0..<5 { if let e = thing(["加入主畫面", "Add to Home Screen"], 2), e.isHittable { e.tap(); say("tap on 加入主畫面"); break }; if i == 2 { tap("檢視較多", "檢視更多", "View More", wait: 1, quiet: true) } else { safari.swipeUp() }; sleep(1) }
        let bar = safari.navigationBars.buttons; for b in ["加入", "新增", "Add"] where bar[b].waitForExistence(timeout: 5) { for _ in 0..<60 where !bar[b].isEnabled { sleep(1) }; bar[b].tap(); say("tap on \(b)"); break }
        sleep(4); look("home-screen"); let there = self.icon("晃片"); check("the page stands on the Home Screen", there != nil); guard let icon = there else { look("no-icon"); return }
        safari = XCUIApplication(bundleIdentifier: "com.apple.webapp"); safari.terminate() /* else it is where it was left the last time */; sleep(1); icon.tap(); let t = Date(); check("and opens as an app of its own", thing(["單張"], 60, page: true) != nil, String(format: "after %.1f s", -t.timeIntervalSinceNow)); sleep(2); look("own-app")
    }

    /// A button of Safari's own. The page draws the same keys, so a name alone would find those as well.
    func own(_ id: String, _ wait: Double) -> XCUIElement? { let q = safari.buttons.matching(NSPredicate(format: "identifier == %@", id)).firstMatch; return q.waitForExistence(timeout: wait) ? q : nil }

    /// Out of Safari onto the Home Screen, the way the page says it: each real button is held against the key that the page has drawn. Then the first moments of the app that comes of it.
    func testInstall() throws {
        continueAfterFailure = true; let wide = board.frame.width
        safari.terminate(); safari.activate(); XCUIDevice.shared.system.open(URL(string: address)!)
        guard thing(["單張"], 120, page: true) != nil else { check("the page comes", false); look("no-page", tree: true); return }
        sleep(2); tips(); check("the card comes by itself", thing(["先用用看"], 40, page: true) != nil); sleep(1); look("opened", tree: true)
        tap("安裝", page: true); sleep(2); look("steps", tree: true)
        let drawn = safari.debugDescription.components(separatedBy: "\n").filter { !$0.contains("identifier: ") } // what belongs to the page has none
        func says(_ name: String) -> Bool { drawn.contains { $0.contains("label: '\(name)'") } }
        check("the steps come", says("裝成 App") && says("我裝好了"))
        let more = own("MoreMenuButton", 2); guard let first = more ?? own("ShareButton", 4) else { check("Safari's first button", false); look("no-button", tree: true); return }
        let r = first.frame, name = first.label; say("Safari's first button: \(name) \(box(r)), its middle at \(Int(100 * r.midX / wide)) of 100 from the left"); check("the page names it so", says(name), name); first.tap(); sleep(2); look("first", tree: true)
        if more != nil { guard let share = own("ShareButton", 5) else { check("Safari's second button", false); return }; let l = share.label; say("then \(l) \(box(share.frame))"); check("the page names it so", says(l), l); share.tap(); sleep(3); look("share", tree: true) }
        for _ in 0..<3 { if filled(60) { break }; first.tap(); sleep(2); if more != nil { own("ShareButton", 5)?.tap(); sleep(3) } }
        let line = safari.cells.matching(NSPredicate(format: "identifier == 'actionGroupCell' AND label IN %@", ["加入主畫面", "Add to Home Screen"])).firstMatch; var gone = false
        for i in 0..<7 where !gone {
            if line.waitForExistence(timeout: 2) && line.isHittable { let l = line.label; look("line"); say("then \(l) \(box(line.frame))"); check("the page names it so", says(l), l); line.tap(); gone = true; continue }
            if tap("檢視較多", "View More", wait: 1, quiet: true) { sleep(2); look("all", tree: true) } else { safari.swipeUp(); sleep(1); look("swiped-\(i)", tree: i == 0) }
        }
        check("the line is found", gone); sleep(3); look("name-it", tree: true); let bar = safari.navigationBars.buttons
        for s in safari.switches.allElementsBoundByIndex { say("a switch: \(s.label) \(String(describing: s.value ?? "-"))") }
        for b in ["加入", "新增", "Add"] where bar[b].waitForExistence(timeout: 5) { for _ in 0..<60 where !bar[b].isEnabled { sleep(1) }; say("then \(b) \(box(bar[b].frame))"); check("the page names it so", says(b), b); bar[b].tap(); break }
        series("after", 4); look("home-screen"); let there = self.icon("晃片"); check("the page stands on the Home Screen", there != nil); guard let icon = there else { look("no-icon", tree: true); return }; look("icon")
        safari = XCUIApplication(bundleIdentifier: "com.apple.webapp")
        func open(_ name: String, _ leave: Bool = true) { safari.terminate(); sleep(2); let c = icon.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)); c.tap(); series(name, 9); let t = Date(); check("\(name): it opens as an app of its own", thing(["單張"], 240, page: true) != nil /* in the simulator iOS 27 needs minutes for the first start of any page, an empty one too */, String(format: "after %.1f s more", -t.timeIntervalSinceNow)); look(name + "-there", tree: true); if leave { XCUIDevice.shared.press(.home); sleep(2) } }
        open("first"); open("again", false); check("there it says nothing of installing", thing(["裝成 App"], 2, page: true) == nil && thing(["先用用看"], 1, page: true) == nil)
        if tap("傳給朋友", page: true) { sleep(2); look("friend", tree: true); check("the code for a friend", thing(["這個網站的 QR 碼"], 3, page: true) != nil); tap("傳連結", page: true); sleep(3); look("friend-share", tree: true) }
        XCUIDevice.shared.press(.home); sleep(2); XCUIDevice.shared.appearance = .dark; sleep(2); open("dark"); XCUIDevice.shared.appearance = .light
        say(bad == 0 ? "all right" : "\(bad) BAD")
    }

    func testFromTheLibraryToTheLibrary() throws {
        continueAfterFailure = true
        safari.terminate(); safari.activate(); XCUIDevice.shared.system.open(URL(string: address)!)
        guard thing(["單張"], 120, page: true) != nil else { check("the page comes", false); look("no-page", tree: true); return }
        sleep(2); tips(); look("opened"); tap("先用用看", wait: 15, page: true, quiet: true) /* the card of the first visit */; if ProcessInfo.processInfo.environment["BOARD"] != nil { home() }; tap("單張", page: true); sleep(1); tap("相簿", page: true); sleep(2); look("asks", tree: true)
        // the phone's own menu, and its list of photos
        tap("照片圖庫", "Photo Library", wait: 8); let photos = safari.images.matching(NSPredicate(format: "identifier == 'PXGGridLayout-Info' AND (label BEGINSWITH '照片' OR label BEGINSWITH 'Photo')")), t1 = Date(); check("the list of photos comes", photos.firstMatch.waitForExistence(timeout: 120), String(format: "after %.1f s", -t1.timeIntervalSinceNow)); sleep(1); look("library")
        say("photos: \(photos.count), the newest: \(photos.firstMatch.label)"); photos.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); sleep(1); look("chosen")
        for b in ["加入", "完成", "Add", "Done"] { let e = safari.navigationBars.buttons[b].firstMatch; if e.exists && e.isEnabled { e.tap(); say("tap on \(b)"); break } }
        let t0 = Date(), dock = thing(["文字"], 60, page: true); check("a photo out of the library moves", dock != nil, String(format: "after %.1f s", -t0.timeIntervalSinceNow)); sleep(2); look("moves", tree: true); guard dock != nil else { return }
        // words on it, with the keyboard of the phone
        tap("文字", page: true); sleep(3); tap("封面", page: true, begins: true); sleep(3); look("cover", tree: true); words("a cover")
        let head = safari.webViews.firstMatch.frame; let title = hand("今天不修圖").frame; bare.withOffset(CGVector(dx: title.midX, dy: title.midY)).tap(); series("comes", 4)
        let keys = safari.keyboards.firstMatch, came = keys.waitForExistence(timeout: 8); sleep(2); look("keyboard", tree: true); check("one tap on the title, and the keyboard comes", came, came ? box(keys.frame) : "")
        let field = safari.webViews.firstMatch.descendants(matching: .any).matching(NSPredicate(format: "label == '文字內容'")).firstMatch; func typed() -> String { field.exists ? String(describing: field.value ?? "-") : "no field" }
        if field.exists { say("  the field \(box(field.frame))"); if came { check("the field stands above the keyboard", field.frame.maxY <= keys.frame.minY && field.frame.minY > 20); words("with the keyboard"); check("and so does every line on the picture", (0..<hands.count).allSatisfy { let r = hands.element(boundBy: $0).frame; return r.maxY <= keys.frame.minY && r.minY >= field.frame.maxY }) } }
        for k in ["ㄋ", "ㄧ", "ˇ", "ㄏ", "ㄠ", "ˇ"] { let e = safari.keys.matching(NSPredicate(format: k == "ˇ" ? "label BEGINSWITH '三聲' OR label == 'ˇ'" : "label == %@", k)).firstMatch; if e.waitForExistence(timeout: 2) { e.tap() } else { say("no key \(k)") } }
        sleep(1); look("bopomofo", tree: true); say("  in the field: \(typed())"); words("while composing")
        for c in ["你好", "妳好"] { let e = safari.descendants(matching: .any).matching(NSPredicate(format: "label == %@", c)).firstMatch; if e.waitForExistence(timeout: 2) { say("candidate \(c) \(box(e.frame))"); e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); break } }
        sleep(1); look("chinese", tree: true); say("  in the field: \(typed())"); safari.typeText(" Hi"); sleep(1); look("english", tree: true); say("  in the field: \(typed())"); let end = typed()
        tap("完成", page: true); sleep(2); look("written", tree: true); words("written"); check("the keyboard goes away", !keys.exists); check("what was typed stands on the picture", hand(String(end.prefix(4))).exists, end)
        // the second time, with everything there, and the other way round
        let f2 = hand("WIGGLE").frame; bare.withOffset(CGVector(dx: f2.midX, dy: f2.midY)).tap(); series("again", 3); if let ok = thing(["完成"], 5, page: true) { let r = ok.frame; bare.withOffset(CGVector(dx: r.midX, dy: r.midY)).tap(); series("goes", 2) }
        // two fingers and one
        let e = hand(String(end.prefix(4))); if e.exists {
            let r = e.frame, c = e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)); c.press(forDuration: 0.05, thenDragTo: c.withOffset(CGVector(dx: 30, dy: -120))); sleep(1); let q = e.frame; check("a finger drags the words", abs(q.midY - r.midY + 120) < 30, "\(box(r)) -> \(box(q))"); look("dragged")
            e.pinch(withScale: 0.6, velocity: -1); sleep(1); let w = e.frame; check("two fingers make them smaller", w.width < q.width * 0.9, "\(box(q)) -> \(box(w))"); look("pinched", tree: true); check("the page itself stays as it is", safari.webViews.firstMatch.frame == head)
        }
        // and out of the page into the library, as a video and as a GIF
        if thing(["存 GIF"], 1, page: true) != nil { tap("選格式", page: true, begins: true); sleep(1); tap("影片", page: true); sleep(1); tap("關閉", page: true); sleep(1) } // what was made the last time in this simulator
        share("存影片", ["儲存影片", "Save Video"], "video")
        tap("選格式", page: true, begins: true); sleep(2); tap("GIF", page: true); sleep(3); look("as-gif", tree: true); sleep(8); share("存到手機", ["儲存影像", "Save Image"], "gif")
        say(bad == 0 ? "all right" : "\(bad) BAD")
    }
    /// The lowest thing in the page with this name: the title of a sheet may have the same one as its button
    func press(_ name: String) { let l = safari.webViews.firstMatch.descendants(matching: .any).matching(NSPredicate(format: "label == %@", name)).allElementsBoundByIndex.map { $0.frame }.filter { $0.width > 0 }; guard let r = l.max(by: { $0.midY < $1.midY }) else { say("not there: \(name)"); look("no-\(name)", tree: true); return }; bare.withOffset(CGVector(dx: r.midX, dy: r.midY)).tap(); say("tap on \(name) at \(box(r))") }
    /// The button of the page, the share sheet of the phone, and there the line that puts it with the photos
    func share(_ button: String, _ line: [String], _ name: String) {
        var there = false; for _ in 0..<8 { press(button); if thing(line, 10) != nil { there = true; break }; if safari.otherElements["ActivityListView"].exists && filled(60) { there = thing(line, 5) != nil; break }; look("waits") }
        sleep(1); look("share-" + name, tree: true); check("the share sheet offers to keep the \(name) with the photos", there); guard there else { return }
        tap(line[0], line[1]); sleep(3); let s = XCUIApplication(bundleIdentifier: "com.apple.springboard"); if s.alerts.firstMatch.waitForExistence(timeout: 4) { look("may-i"); say("asked: \(s.alerts.firstMatch.label)"); for b in ["允許", "好", "Allow", "OK"] where s.alerts.buttons[b].exists { s.alerts.buttons[b].tap(); break } }; sleep(5); look("kept-" + name, tree: true)
    }
}
