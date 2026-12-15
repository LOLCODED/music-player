import Foundation
import Capacitor

/// Downloaded songs and covers live under Application Support, which iOS never
/// purges, excluded from iCloud backups. Paths are relative to `root`.
enum OfflineFiles {
    static let folderName = "OfflineMusic"
    private static let indexName = "index.json"

    static let root: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var url = base.appendingPathComponent(folderName, isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
        return url
    }()

    static func url(for relativePath: String) -> URL? {
        let parts = relativePath.split(separator: "/")
        guard !parts.isEmpty, !parts.contains(where: { $0 == ".." || $0 == "." }) else { return nil }
        return root.appendingPathComponent(relativePath)
    }

    static func exists(_ relativePath: String) -> Bool {
        url(for: relativePath).map { FileManager.default.fileExists(atPath: $0.path) } ?? false
    }

    /// A saved queue keeps the container path from before an app update, and the
    /// web view hands out its own URL scheme for local files: both map back here.
    static func resolve(_ url: URL) -> URL {
        let components = url.pathComponents
        guard url.isFileURL || url.path.hasPrefix(CapacitorBridge.fileStartIdentifier),
              let index = components.lastIndex(of: folderName) else { return url }
        return components[(index + 1)...].reduce(root) { $0.appendingPathComponent($1) }
    }

    static func listFiles() -> [String: Int] {
        let keys: [URLResourceKey] = [.fileSizeKey, .isRegularFileKey]
        guard let enumerator = FileManager.default.enumerator(at: root, includingPropertiesForKeys: keys) else { return [:] }
        let rootPath = root.resolvingSymlinksInPath().path + "/"
        var files: [String: Int] = [:]
        for case let url as URL in enumerator {
            guard let values = try? url.resourceValues(forKeys: Set(keys)), values.isRegularFile == true else { continue }
            let path = url.resolvingSymlinksInPath().path
            guard path.hasPrefix(rootPath) else { continue }
            let relative = String(path.dropFirst(rootPath.count))
            if relative != indexName { files[relative] = values.fileSize ?? 0 }
        }
        return files
    }

    static func remove(_ relativePaths: [String]) {
        for path in relativePaths {
            if let url = url(for: path) { try? FileManager.default.removeItem(at: url) }
        }
    }

    static func size(of relativePath: String) -> Int {
        url(for: relativePath).flatMap { try? $0.resourceValues(forKeys: [.fileSizeKey]).fileSize } ?? 0
    }

    static func moveIntoPlace(_ location: URL, as relativePath: String) throws {
        guard let destination = url(for: relativePath) else { throw CocoaError(.fileNoSuchFile) }
        let manager = FileManager.default
        try manager.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
        if manager.fileExists(atPath: destination.path) { try manager.removeItem(at: destination) }
        try manager.moveItem(at: location, to: destination)
    }

    static func readIndex() -> String? {
        (try? Data(contentsOf: root.appendingPathComponent(indexName))).flatMap { String(data: $0, encoding: .utf8) }
    }

    static func writeIndex(_ json: String) throws {
        try Data(json.utf8).write(to: root.appendingPathComponent(indexName), options: .atomic)
    }

    static func storage() -> (available: Int64, total: Int64) {
        let keys: Set<URLResourceKey> = [.volumeAvailableCapacityForImportantUsageKey, .volumeTotalCapacityKey]
        let values = try? URL(fileURLWithPath: NSHomeDirectory()).resourceValues(forKeys: keys)
        return (values?.volumeAvailableCapacityForImportantUsage ?? 0, Int64(values?.volumeTotalCapacity ?? 0))
    }
}
