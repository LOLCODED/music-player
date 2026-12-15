import AVFoundation

protocol NativePlayerObserver: AnyObject {
    func nativePlayerDidChangeTrack(position: Int)
    func nativePlayerDidChangeState(playing: Bool, buffering: Bool)
    func nativePlayerDidProgress(time: Double, duration: Double)
    func nativePlayerDidFail(message: String)
}

/// Plays the queue natively so playback, track changes and remote controls keep
/// working while the web view is suspended in the background. Main thread only.
final class NativePlayer: NSObject {
    static let shared = NativePlayer()

    private static let restartThreshold: Double = 3
    private static let saveInterval: Double = 5

    weak var observer: NativePlayerObserver?
    private(set) var state = NativePlayerState()
    private let player = AVQueuePlayer()
    private var positionsByItem: [ObjectIdentifier: Int] = [:]
    // Items started part-way through via the server's timeOffset report time from that point.
    private var offsetsByItem: [ObjectIdentifier: Double] = [:]
    private var observations: [NSKeyValueObservation] = []
    private var itemStatusObservations: [ObjectIdentifier: NSKeyValueObservation] = [:]
    private var lastSavedTime: Double = 0
    private lazy var nowPlaying = NowPlayingController(player: self)

    var isPlaying: Bool { player.timeControlStatus != .paused }
    private var currentOffset: Double {
        player.currentItem.flatMap { offsetsByItem[ObjectIdentifier($0)] } ?? 0
    }
    var currentTime: Double { player.currentTime().seconds.finiteOrZero + currentOffset }
    var duration: Double {
        let itemDuration = player.currentItem?.duration.seconds.finiteOrZero ?? 0
        return itemDuration > 0 && currentOffset == 0 ? itemDuration : state.currentTrack?.duration ?? 0
    }

    override private init() {
        super.init()
        player.actionAtItemEnd = .advance
        observePlayer()
        observeAudioSession()
    }

    // Called at launch so remote controls can resume the last queue before the web app loads.
    func restoreSavedQueue() {
        nowPlaying.registerRemoteCommands()
        guard let saved = NativePlayerStore.load(), saved.currentTrack != nil else { return }
        state = saved
        load(position: saved.position, startTime: saved.time)
        nowPlaying.update()
    }

    func setQueue(_ newState: NativePlayerState, playing: Bool) {
        state = newState
        load(position: newState.position, startTime: newState.time)
        playing ? play() : persist()
        nowPlaying.update()
    }

    func updateOrder(_ order: [Int], position: Int, meta: String?) {
        state.order = order
        state.position = position
        if let meta { state.meta = meta }
        positionsByItem = player.currentItem.map { [ObjectIdentifier($0): position] } ?? [:]
        enqueueNext()
        persist()
    }

    func setRepeatMode(_ mode: NativeRepeatMode) {
        state.repeatMode = mode
        enqueueNext()
        persist()
    }

    func skip(to position: Int) {
        guard state.track(at: position) != nil else { return }
        load(position: position, startTime: 0)
        play()
    }

    func play() {
        guard state.currentTrack != nil else { return }
        try? AVAudioSession.sharedInstance().setActive(true)
        if player.currentItem == nil { load(position: state.position, startTime: 0) }
        player.play()
    }

    func pause() {
        player.pause()
        persist()
    }

    func togglePlayPause() {
        isPlaying ? pause() : play()
    }

    func next() {
        guard let nextPosition = state.nextPosition else {
            pause()
            return
        }
        skip(to: nextPosition)
    }

    func previous() {
        if currentTime > Self.restartThreshold || (state.position == 0 && state.repeatMode != .all) {
            seek(to: 0)
            return
        }
        skip(to: state.position == 0 ? state.order.count - 1 : state.position - 1)
    }

    func seek(to time: Double) {
        guard let item = player.currentItem, let track = state.currentTrack else { return }
        // A stream still being transcoded has no known length and ignores seeks,
        // so ask the server to restart it from the new position instead.
        let seekable = item.duration.isNumeric && time >= currentOffset
        if Self.isTranscoded(track.url) && item.status == .readyToPlay && !seekable {
            restartCurrentTrack(at: time)
            return
        }
        player.seek(to: CMTime(seconds: max(time - currentOffset, 0), preferredTimescale: 1000)) { [weak self] _ in
            self?.nowPlaying.update()
            self?.persist()
        }
    }

    private func restartCurrentTrack(at time: Double) {
        let wasPlaying = isPlaying
        load(position: state.position, startTime: time)
        if wasPlaying { player.play() }
        nowPlaying.update()
        persist()
    }

    func setVolume(_ volume: Float) {
        player.volume = volume
    }

    func stop() {
        player.pause()
        player.removeAllItems()
        positionsByItem = [:]
        state = NativePlayerState()
        NativePlayerStore.clear()
        nowPlaying.clear()
    }

    // MARK: - Queue

    private func load(position: Int, startTime: Double) {
        player.removeAllItems()
        positionsByItem = [:]
        offsetsByItem = [:]
        state.position = position
        guard let item = enqueue(position: position, startTime: startTime) else { return }
        if startTime > 0 && offsetsByItem[ObjectIdentifier(item)] == nil {
            item.seek(to: CMTime(seconds: startTime, preferredTimescale: 1000), completionHandler: nil)
        }
        enqueueNext()
        observer?.nativePlayerDidChangeTrack(position: position)
    }

    @discardableResult
    private func enqueue(position: Int, startTime: Double = 0) -> AVPlayerItem? {
        guard let track = state.track(at: position) else { return nil }
        let offset = Self.isTranscoded(track.url) ? startTime.rounded(.down) : 0
        let item = AVPlayerItem(url: offset > 0 ? Self.url(track.url, startingAt: offset) : OfflineFiles.resolve(track.url))
        positionsByItem[ObjectIdentifier(item)] = position
        if offset > 0 { offsetsByItem[ObjectIdentifier(item)] = offset }
        itemStatusObservations[ObjectIdentifier(item)] = item.observe(\.status, options: [.new]) { [weak self] item, _ in
            guard item.status == .failed else { return }
            DispatchQueue.main.async { self?.itemDidFailToLoad(item) }
        }
        player.insert(item, after: player.items().last)
        return item
    }

    // Keeps exactly one upcoming item queued so the next track starts without a gap.
    private func enqueueNext() {
        for item in player.items() where item !== player.currentItem {
            player.remove(item)
            positionsByItem[ObjectIdentifier(item)] = nil
        }
        guard state.repeatMode != .one, let nextPosition = state.nextPosition else { return }
        enqueue(position: nextPosition)
    }

    // Runs asynchronously, so by now the queue may already hold the next item: keep its position.
    private func currentItemDidChange() {
        let queued = Set(player.items().map(ObjectIdentifier.init))
        itemStatusObservations = itemStatusObservations.filter { queued.contains($0.key) }
        positionsByItem = positionsByItem.filter { queued.contains($0.key) }
        offsetsByItem = offsetsByItem.filter { queued.contains($0.key) }
        guard let item = player.currentItem,
              let position = positionsByItem[ObjectIdentifier(item)],
              position != state.position else { return }
        state.position = position
        enqueueNext()
        persist()
        nowPlaying.update()
        observer?.nativePlayerDidChangeTrack(position: position)
    }

    @objc private func itemDidPlayToEnd(_ notification: Notification) {
        guard state.repeatMode == .one, let item = notification.object as? AVPlayerItem,
              item === player.currentItem else { return }
        seek(to: 0)
        player.play()
    }

    // The web app asks for "raw" unless a bitrate cap makes the server transcode.
    private static func isTranscoded(_ url: URL) -> Bool {
        URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?
            .contains { $0.name == "format" && $0.value != "raw" } ?? false
    }

    private static func url(_ url: URL, startingAt offset: Double) -> URL {
        guard var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return url }
        components.queryItems = (components.queryItems ?? []).filter { $0.name != "timeOffset" }
            + [URLQueryItem(name: "timeOffset", value: String(Int(offset)))]
        return components.url ?? url
    }

    private func persist() {
        state.time = currentTime
        lastSavedTime = state.time
        NativePlayerStore.save(state)
    }

    // MARK: - Observation

    private func observePlayer() {
        observations = [
            player.observe(\.currentItem, options: [.new]) { [weak self] _, _ in
                DispatchQueue.main.async { self?.currentItemDidChange() }
            },
            player.observe(\.timeControlStatus, options: [.new]) { [weak self] player, _ in
                DispatchQueue.main.async { self?.playbackStatusDidChange(player.timeControlStatus) }
            }
        ]
        player.addPeriodicTimeObserver(forInterval: CMTime(seconds: 1, preferredTimescale: 1000), queue: .main) { [weak self] _ in
            self?.reportProgress()
        }
        NotificationCenter.default.addObserver(self, selector: #selector(itemDidPlayToEnd), name: .AVPlayerItemDidPlayToEndTime, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(itemDidFail), name: .AVPlayerItemFailedToPlayToEndTime, object: nil)
    }

    private func playbackStatusDidChange(_ status: AVPlayer.TimeControlStatus) {
        observer?.nativePlayerDidChangeState(playing: status != .paused, buffering: status == .waitingToPlayAtSpecifiedRate)
        nowPlaying.update()
        if status == .paused { persist() }
    }

    private func reportProgress() {
        observer?.nativePlayerDidProgress(time: currentTime, duration: duration)
        if abs(currentTime - lastSavedTime) >= Self.saveInterval { persist() }
    }

    private func itemDidFailToLoad(_ item: AVPlayerItem) {
        guard item === player.currentItem else { return }
        observer?.nativePlayerDidFail(message: item.error?.localizedDescription ?? "Couldn't load this song")
    }

    @objc private func itemDidFail(_ notification: Notification) {
        let error = (notification.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error)?.localizedDescription
        observer?.nativePlayerDidFail(message: error ?? "Playback failed")
    }
}

// MARK: - Audio session

private extension NativePlayer {
    func observeAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default)
        NotificationCenter.default.addObserver(self, selector: #selector(audioSessionWasInterrupted), name: AVAudioSession.interruptionNotification, object: session)
        NotificationCenter.default.addObserver(self, selector: #selector(audioRouteDidChange), name: AVAudioSession.routeChangeNotification, object: session)
    }

    // Calls and Siri pause playback; resume afterwards when iOS says it's appropriate.
    @objc func audioSessionWasInterrupted(_ notification: Notification) {
        guard let info = notification.userInfo,
              let rawType = info[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: rawType) == .ended,
              let rawOptions = info[AVAudioSessionInterruptionOptionKey] as? UInt,
              AVAudioSession.InterruptionOptions(rawValue: rawOptions).contains(.shouldResume) else { return }
        DispatchQueue.main.async { self.play() }
    }

    // Pulling out headphones or AirPods pauses, like every other music app.
    @objc func audioRouteDidChange(_ notification: Notification) {
        guard let rawReason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              AVAudioSession.RouteChangeReason(rawValue: rawReason) == .oldDeviceUnavailable else { return }
        DispatchQueue.main.async { self.pause() }
    }
}

private extension Double {
    var finiteOrZero: Double { isFinite ? self : 0 }
}
