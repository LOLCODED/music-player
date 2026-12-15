import Capacitor

@objc(DownloadsPlugin)
public class DownloadsPlugin: CAPPlugin, CAPBridgedPlugin, OfflineDownloaderObserver {
    public let identifier = "DownloadsPlugin"
    public let jsName = "Downloads"
    public let pluginMethods: [CAPPluginMethod] = [
        "enqueue", "cancel", "remove", "getStatus", "getStorage", "readIndex", "writeIndex"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private let io = DispatchQueue(label: "com.cascade.music.offline-files", qos: .userInitiated)

    override public func load() {
        DispatchQueue.main.async { OfflineDownloader.shared.observer = self }
    }

    @objc func enqueue(_ call: CAPPluginCall) {
        let items: [(file: String, url: URL)] = (call.getArray("items") ?? []).compactMap {
            guard let json = $0 as? JSObject, let file = json["file"] as? String,
                  let url = (json["url"] as? String).flatMap(URL.init(string:)) else { return nil }
            return (file, url)
        }
        DispatchQueue.main.async {
            OfflineDownloader.shared.enqueue(items)
            call.resolve()
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        let files = Set(Self.files(call))
        DispatchQueue.main.async {
            OfflineDownloader.shared.cancel(files)
            call.resolve()
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        let files = Self.files(call)
        DispatchQueue.main.async {
            OfflineDownloader.shared.cancel(Set(files))
            self.io.async {
                OfflineFiles.remove(files)
                call.resolve()
            }
        }
    }

    @objc func getStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let active = OfflineDownloader.shared.activeFiles
            self.io.async {
                call.resolve([
                    "root": OfflineFiles.root.absoluteString,
                    "files": OfflineFiles.listFiles(),
                    "active": active
                ])
            }
        }
    }

    @objc func getStorage(_ call: CAPPluginCall) {
        io.async {
            let storage = OfflineFiles.storage()
            call.resolve(["available": storage.available, "total": storage.total])
        }
    }

    @objc func readIndex(_ call: CAPPluginCall) {
        io.async {
            var result: JSObject = [:]
            if let json = OfflineFiles.readIndex() { result["json"] = json }
            call.resolve(result)
        }
    }

    @objc func writeIndex(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else {
            call.reject("json is required")
            return
        }
        io.async {
            do {
                try OfflineFiles.writeIndex(json)
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // MARK: - OfflineDownloaderObserver

    func downloadDidProgress(file: String, written: Int64, expected: Int64) {
        notifyListeners("progress", data: ["file": file, "written": written, "expected": expected])
    }

    func downloadDidFinish(file: String, bytes: Int) {
        notifyListeners("finished", data: ["file": file, "bytes": bytes])
    }

    func downloadDidFail(file: String, message: String) {
        notifyListeners("failed", data: ["file": file, "message": message])
    }

    private static func files(_ call: CAPPluginCall) -> [String] {
        (call.getArray("files") ?? []).compactMap { $0 as? String }
    }
}
