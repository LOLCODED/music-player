import Capacitor

@objc(NativePlayerPlugin)
public class NativePlayerPlugin: CAPPlugin, CAPBridgedPlugin, NativePlayerObserver {
    public let identifier = "NativePlayerPlugin"
    public let jsName = "NativePlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        "setQueue", "updateOrder", "setRepeatMode", "skipTo", "play", "pause",
        "next", "previous", "seek", "setVolume", "stop", "getState"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private var player: NativePlayer { NativePlayer.shared }

    override public func load() {
        DispatchQueue.main.async { NativePlayer.shared.observer = self }
    }

    @objc func setQueue(_ call: CAPPluginCall) {
        let tracks = (call.getArray("tracks") ?? []).compactMap { ($0 as? JSObject).flatMap(Self.track) }
        guard !tracks.isEmpty else {
            call.reject("tracks are required")
            return
        }
        let state = NativePlayerState(
            tracks: tracks,
            order: Self.order(call, trackCount: tracks.count),
            position: call.getInt("position") ?? 0,
            time: call.getDouble("startTime") ?? 0,
            repeatMode: NativeRepeatMode(rawValue: call.getString("repeatMode") ?? "") ?? .off,
            meta: call.getString("meta")
        )
        let playing = call.getBool("playing") ?? true
        onMain(call) { $0.setQueue(state, playing: playing) }
    }

    @objc func updateOrder(_ call: CAPPluginCall) {
        let order = Self.order(call, trackCount: player.state.tracks.count)
        let position = call.getInt("position") ?? 0
        let meta = call.getString("meta")
        onMain(call) { $0.updateOrder(order, position: position, meta: meta) }
    }

    @objc func setRepeatMode(_ call: CAPPluginCall) {
        let mode = NativeRepeatMode(rawValue: call.getString("mode") ?? "") ?? .off
        onMain(call) { $0.setRepeatMode(mode) }
    }

    @objc func skipTo(_ call: CAPPluginCall) {
        let position = call.getInt("position") ?? 0
        onMain(call) { $0.skip(to: position) }
    }

    @objc func play(_ call: CAPPluginCall) { onMain(call) { $0.play() } }
    @objc func pause(_ call: CAPPluginCall) { onMain(call) { $0.pause() } }
    @objc func next(_ call: CAPPluginCall) { onMain(call) { $0.next() } }
    @objc func previous(_ call: CAPPluginCall) { onMain(call) { $0.previous() } }
    @objc func stop(_ call: CAPPluginCall) { onMain(call) { $0.stop() } }

    @objc func seek(_ call: CAPPluginCall) {
        let time = call.getDouble("time") ?? 0
        onMain(call) { $0.seek(to: time) }
    }

    @objc func setVolume(_ call: CAPPluginCall) {
        let volume = Float(call.getDouble("volume") ?? 1)
        onMain(call) { $0.setVolume(volume) }
    }

    @objc func getState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let player = self.player
            let state = player.state
            var result: JSObject = [
                "tracks": state.tracks.map(Self.json),
                "order": state.order,
                "position": state.position,
                "time": player.currentTime,
                "duration": player.duration,
                "playing": player.isPlaying,
                "repeatMode": state.repeatMode.rawValue
            ]
            if let meta = state.meta { result["meta"] = meta }
            call.resolve(result)
        }
    }

    // MARK: - NativePlayerObserver

    func nativePlayerDidChangeTrack(position: Int) {
        notifyListeners("trackChanged", data: ["position": position])
    }

    func nativePlayerDidChangeState(playing: Bool, buffering: Bool) {
        notifyListeners("playbackState", data: ["playing": playing, "buffering": buffering])
    }

    func nativePlayerDidProgress(time: Double, duration: Double) {
        notifyListeners("progress", data: ["time": time, "duration": duration])
    }

    func nativePlayerDidFail(message: String) {
        notifyListeners("error", data: ["message": message])
    }

    // MARK: - Helpers

    private func onMain(_ call: CAPPluginCall, _ action: @escaping (NativePlayer) -> Void) {
        DispatchQueue.main.async {
            action(NativePlayer.shared)
            call.resolve()
        }
    }

    private static func order(_ call: CAPPluginCall, trackCount: Int) -> [Int] {
        let order = (call.getArray("order") ?? []).compactMap { $0 as? Int }
        let isPermutation = order.count == trackCount && Set(order) == Set(0..<trackCount)
        return isPermutation ? order : Array(0..<trackCount)
    }

    private static func track(from json: JSObject) -> NativeTrack? {
        guard let id = json["id"] as? String,
              let url = (json["url"] as? String).flatMap(URL.init(string:)),
              let title = json["title"] as? String else { return nil }
        return NativeTrack(
            id: id,
            url: url,
            title: title,
            artist: json["artist"] as? String ?? "",
            album: json["album"] as? String,
            artworkUrl: (json["artworkUrl"] as? String).flatMap(URL.init(string:)),
            duration: json["duration"] as? Double,
            payload: json["payload"] as? String ?? "{}"
        )
    }

    private static func json(from track: NativeTrack) -> JSObject {
        var json: JSObject = [
            "id": track.id,
            "url": track.url.absoluteString,
            "title": track.title,
            "artist": track.artist,
            "payload": track.payload
        ]
        if let album = track.album { json["album"] = album }
        if let artworkUrl = track.artworkUrl { json["artworkUrl"] = artworkUrl.absoluteString }
        if let duration = track.duration { json["duration"] = duration }
        return json
    }
}
