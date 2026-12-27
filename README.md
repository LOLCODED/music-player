# music-player

A Subsonic-compatible music player. Works with any server that speaks the Subsonic API — Navidrome, Airsonic, Funkwhale, etc.

## Requirements

- Node 22+
- For iOS: Xcode + macOS
- For Android: Android Studio

## Running locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, enter your Subsonic server URL and credentials on first launch.

If your server doesn't allow cross-origin requests from localhost, proxy it through the dev server and sign in with `http://localhost:5173` as the server URL:

```bash
DEV_SERVER_PROXY=https://your-navidrome npm run dev
```

## Building

### Web

```bash
npm run build
```

Output goes to `dist/`. Serve it with any static file host.

### Android

```bash
npm run build
npx cap sync android
npx cap open android
```

Build and run from Android Studio, or use `npx cap run android` to deploy directly to a connected device.

### iOS

```bash
git pull
npm ci
npm run build
npx cap sync ios
npx cap open ios
```

`cap sync` copies the web build into the app and writes `ios/App/App/capacitor.config.json` (it holds the keyboard settings), so run it after every pull, not just after adding plugins. In Xcode, pick your iPhone as the run destination, set your team under Signing & Capabilities for the App target, and press ⌘R. If Xcode complains about Swift packages, use File › Packages › Reset Package Caches. Requires a Mac and an Apple developer account for device deployment.

#### Updates on iOS

After the first install the app downloads new web versions from this repo's releases, checks their signature and switches when you press **Switch now** or come back after a while. A version that does not start gives way to the last one that did. Changes to the Swift code or the Capacitor plugins can't travel that way; the app then says **Needs your Mac** and you repeat the steps above.

#### CarPlay

The CarPlay screen (Playlists, Recently Played, Recently Added) is built in, but Apple only shows apps in CarPlay that hold the CarPlay audio entitlement, which you have to request:

1. Request it at [developer.apple.com/contact/request/carplay](https://developer.apple.com/contact/request/carplay/) for the app's bundle ID (`com.lolcoded.cascade`) and wait for approval.
2. In the Apple Developer portal, add the CarPlay Audio capability to the App ID so new provisioning profiles include it.
3. In `ios/App/App.xcodeproj/project.pbxproj`, change both `"CODE_SIGN_ENTITLEMENTS[sdk=iphonesimulator*]" = App/App.entitlements;` lines to `CODE_SIGN_ENTITLEMENTS = App/App.entitlements;`. Until then, the entitlement is only applied to Simulator builds, because device signing fails if the profile lacks it.

To try it in the Simulator, run the app and open I/O › External Displays › CarPlay.

## Self-hosting with Docker

The web build can be served as a Docker container — same idea as running Navidrome, point a port at it and you're done.

### Build and run yourself

```bash
docker build -t music-player .
docker run -d -p 4533:80 --name music-player music-player
```

Then open `http://your-server:4533`.

### docker-compose

A `docker-compose.yml` is included. By default it pulls from the published image, but you can swap the `image:` line for `build: .` to build locally.

```bash
docker compose up -d
```

The app will be available on port `4533`. Change the port mapping in `docker-compose.yml` if that conflicts with something else.

### Updating from inside the app

Give the container the address of your music server and a volume to keep updates in:

```yaml
    environment:
      SUBSONIC_URL: http://navidrome:4533
    volumes:
      - cascade_updates:/var/lib/cascade
```

A new version then shows up in the sidebar for admins of that music server, with an **Update server** button. Without `SUBSONIC_URL` nothing runs in the background and you update by pulling a new image.

- The address must be reachable from inside the container. It is only used to ask who is signed in and whether they are an admin.
- The container downloads the web app from this repo's releases and checks its signature before using it. It needs no access to Docker or Git.
- If a new version does not start, the page offers the previous one.
- A newer image always wins over an update downloaded before it. Keep pulling images now and then: nginx and the container itself are only updated that way, and the app says so when a version needs it.

### Playlist covers (Navidrome 0.61+)

Uploading a playlist cover uses Navidrome's own API (`/auth/*` and `/api/*`), not the Subsonic one. Serve the player and Navidrome from the same origin by routing `/rest/*`, `/auth/*` and `/api/*` to Navidrome in your reverse proxy. The player asks for your password once per session and stores only Navidrome's session token, never the password.

## Releasing

1. `npm version minor` (or `patch`) sets the version, the Xcode numbers and the tag. Push with `git push --follow-tags`.
2. Publish a GitHub release for the tag. Lines starting with `-` in its text become the notes shown in the app.

`parts.json` numbers the two parts a web update can't change: the iOS app and the container. After changing either, run `npm run parts` and commit the result; CI fails otherwise. A release asks for the numbers in that file, so an older iOS app or container is never given a version it can't run.

Updates are signed with the private key in the `UPDATE_SIGNING_KEY` repository secret, which belongs to `update-key.pub.pem`. For a fork, make your own pair, and set `UPDATE_REPO` when building and `UPDATE_FEED_URL` on the container.

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out update-key.pem
openssl pkey -in update-key.pem -pubout -out update-key.pub.pem
```

## Stack

- React 19, TypeScript, Tailwind CSS
- Vite
- Capacitor (iOS / Android)
- Subsonic API
