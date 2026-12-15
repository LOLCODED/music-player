import MediaPlayer

/// Publishes the native player to the lock screen, Control Center, AirPods and
/// CarPlay, and routes their buttons back to it.
final class NowPlayingController {
    private static let artworkSize = CGSize(width: 600, height: 600)

    private unowned let player: NativePlayer
    private let artwork = CarPlayArtworkLoader()
    private var artworkTrackId: String?
    private var currentArtwork: MPMediaItemArtwork?
    private var commandsRegistered = false

    init(player: NativePlayer) {
        self.player = player
    }

    func registerRemoteCommands() {
        guard !commandsRegistered else { return }
        commandsRegistered = true
        let center = MPRemoteCommandCenter.shared()
        bind(center.playCommand) { $0.play() }
        bind(center.pauseCommand) { $0.pause() }
        bind(center.togglePlayPauseCommand) { $0.togglePlayPause() }
        bind(center.nextTrackCommand) { $0.next() }
        bind(center.previousTrackCommand) { $0.previous() }
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let self, let event = event as? MPChangePlaybackPositionCommandEvent,
                  self.player.state.currentTrack != nil else { return .noActionableNowPlayingItem }
            self.player.seek(to: event.positionTime)
            return .success
        }
        // Without these disabled iOS shows ±15s skip buttons instead of next/previous.
        [center.skipForwardCommand, center.skipBackwardCommand, center.seekForwardCommand, center.seekBackwardCommand]
            .forEach { $0.isEnabled = false }
    }

    func update() {
        guard let track = player.state.currentTrack else {
            clear()
            return
        }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.artist,
            MPMediaItemPropertyPlaybackDuration: player.duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: player.currentTime,
            MPNowPlayingInfoPropertyPlaybackRate: player.isPlaying ? 1.0 : 0.0,
            MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue
        ]
        if let album = track.album { info[MPMediaItemPropertyAlbumTitle] = album }
        if artworkTrackId == track.id, let currentArtwork { info[MPMediaItemPropertyArtwork] = currentArtwork }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        MPNowPlayingInfoCenter.default().playbackState = player.isPlaying ? .playing : .paused
        loadArtwork(for: track)
    }

    func clear() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        MPNowPlayingInfoCenter.default().playbackState = .stopped
        artworkTrackId = nil
        currentArtwork = nil
    }

    private func bind(_ command: MPRemoteCommand, _ action: @escaping (NativePlayer) -> Void) {
        command.isEnabled = true
        command.addTarget { [weak self] _ in
            guard let self, self.player.state.currentTrack != nil else { return .noActionableNowPlayingItem }
            action(self.player)
            return .success
        }
    }

    private func loadArtwork(for track: NativeTrack) {
        guard artworkTrackId != track.id else { return }
        artworkTrackId = track.id
        currentArtwork = nil
        guard let url = track.artworkUrl else { return }
        artwork.load(url, fitting: Self.artworkSize) { [weak self] image in
            guard let self, self.artworkTrackId == track.id else { return }
            self.currentArtwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
            self.update()
        }
    }
}
