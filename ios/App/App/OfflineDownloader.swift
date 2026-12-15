import Foundation

protocol OfflineDownloaderObserver: AnyObject {
    func downloadDidProgress(file: String, written: Int64, expected: Int64)
    func downloadDidFinish(file: String, bytes: Int)
    func downloadDidFail(file: String, message: String)
}

/// Downloads into `OfflineFiles` on a background session, so a long playlist keeps
/// downloading with the phone locked or the app closed. A file only appears once
/// complete, so its presence is the record of what's downloaded. Main thread only.
final class OfflineDownloader: NSObject {
    static let shared = OfflineDownloader()

    private static let sessionIdentifier = "com.cascade.music.offline-downloads"
    private static let progressInterval: TimeInterval = 0.5
    // Transcoding is heavy on a home server, so only a couple run at a time.
    private static let maxConnections = 2

    weak var observer: OfflineDownloaderObserver?
    var backgroundEventsHandler: (() -> Void)?
    // Running downloads by file, with their task so a cancelled one can't be mistaken for its replacement.
    private var inFlight: [String: Int] = [:]
    private var failures: [String: String] = [:]
    private var lastProgress: [String: Date] = [:]

    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.background(withIdentifier: Self.sessionIdentifier)
        config.isDiscretionary = false
        config.sessionSendsLaunchEvents = true
        config.httpMaximumConnectionsPerHost = Self.maxConnections
        return URLSession(configuration: config, delegate: self, delegateQueue: .main)
    }()

    // Reattaches downloads that kept running while the app wasn't.
    func activate() {
        session.getAllTasks { tasks in
            let running = tasks.filter { $0.state == .running || $0.state == .suspended }
            DispatchQueue.main.async {
                for task in running { if let file = task.taskDescription { self.inFlight[file] = task.taskIdentifier } }
            }
        }
    }

    func enqueue(_ items: [(file: String, url: URL)]) {
        for item in items where inFlight[item.file] == nil && !OfflineFiles.exists(item.file) {
            let task = session.downloadTask(with: item.url)
            task.taskDescription = item.file
            inFlight[item.file] = task.taskIdentifier
            task.resume()
        }
    }

    func cancel(_ files: Set<String>) {
        files.forEach { inFlight[$0] = nil }
        session.getAllTasks { tasks in
            tasks.filter { $0.taskDescription.map(files.contains) ?? false }.forEach { $0.cancel() }
        }
    }

    var activeFiles: [String] { Array(inFlight.keys) }

    // Subsonic reports errors (bad credentials, missing song) as a JSON or XML body.
    private static func failureMessage(_ response: URLResponse?) -> String? {
        guard let http = response as? HTTPURLResponse else { return "No response from the server" }
        if !(200..<300).contains(http.statusCode) { return "Server responded with HTTP \(http.statusCode)" }
        let type = http.mimeType ?? ""
        return type.contains("json") || type.contains("xml") ? "The server refused the download" : nil
    }
}

extension OfflineDownloader: URLSessionDownloadDelegate {
    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        guard let file = downloadTask.taskDescription else { return }
        if let message = Self.failureMessage(downloadTask.response) {
            failures[file] = message
            return
        }
        do {
            try OfflineFiles.moveIntoPlace(location, as: file)
        } catch {
            failures[file] = error.localizedDescription
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let file = task.taskDescription else { return }
        let failure = failures.removeValue(forKey: file)
        if let error = error as? URLError, error.code == .cancelled { return }
        guard inFlight[file] == nil || inFlight[file] == task.taskIdentifier else { return }
        inFlight[file] = nil
        lastProgress[file] = nil
        if let message = error?.localizedDescription ?? failure {
            observer?.downloadDidFail(file: file, message: message)
        } else {
            observer?.downloadDidFinish(file: file, bytes: OfflineFiles.size(of: file))
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64,
                    totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        guard let file = downloadTask.taskDescription else { return }
        let now = Date()
        if let last = lastProgress[file], now.timeIntervalSince(last) < Self.progressInterval { return }
        lastProgress[file] = now
        observer?.downloadDidProgress(file: file, written: totalBytesWritten, expected: totalBytesExpectedToWrite)
    }

    func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
        backgroundEventsHandler?()
        backgroundEventsHandler = nil
    }
}
