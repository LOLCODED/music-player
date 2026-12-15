import Foundation

struct NativeTrack: Codable {
    let id: String
    let url: URL
    let title: String
    let artist: String
    let album: String?
    let artworkUrl: URL?
    let duration: Double?
    // The web app's own record of the song, returned untouched on restore.
    let payload: String
}

enum NativeRepeatMode: String, Codable {
    case off, all, one
}

// Everything needed to rebuild the queue after the app is relaunched.
struct NativePlayerState: Codable {
    var tracks: [NativeTrack] = []
    // Playback order as indexes into `tracks`; `position` points into it.
    var order: [Int] = []
    var position = 0
    var time: Double = 0
    var repeatMode: NativeRepeatMode = .off
    // The web app's queue context (album, source page, shuffle), returned untouched.
    var meta: String?

    var currentTrack: NativeTrack? {
        order.indices.contains(position) ? tracks[safe: order[position]] : nil
    }

    func track(at position: Int) -> NativeTrack? {
        order.indices.contains(position) ? tracks[safe: order[position]] : nil
    }

    // The position that follows naturally, honouring repeat-all wrap-around.
    var nextPosition: Int? {
        if position + 1 < order.count { return position + 1 }
        return repeatMode == .all && !order.isEmpty ? 0 : nil
    }
}

enum NativePlayerStore {
    private static let key = "nativePlayerState"

    static func load() -> NativePlayerState? {
        guard let data = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(NativePlayerState.self, from: data)
    }

    static func save(_ state: NativePlayerState) {
        guard let data = try? JSONEncoder().encode(state) else { return }
        UserDefaults.standard.set(data, forKey: key)
    }

    static func clear() {
        UserDefaults.standard.removeObject(forKey: key)
    }
}

extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
