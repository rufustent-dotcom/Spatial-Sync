# Spatial Sync

Spatial Sync is a lightweight, installable spatial board for placing and organizing named objects on a shared 2D map. It runs in a browser, works offline after its first visit, and saves each room on your device.

**Try it:** open the published Pages URL in a browser and choose **Install app** (or **Add to Home Screen** on mobile). Until the repository is made public and Pages is enabled, run it locally using the steps below.

## Use it

- Enter an object name and select **Add object**, or click the map to place it.
- Drag an object to move it. Open the same room in another tab on the same browser to see changes sync live.
- Enter a different room name to create or open another board.
- Use **Export** to download a room as JSON, or **Import** to load a previously exported room.

Rooms are stored in your browser. The first version syncs between tabs on the same device only; it does not have a server for syncing between different devices or users. Export a room to share or back it up.

## Run your own copy

Download the repository ZIP from GitHub, or clone it:

```sh
git clone https://github.com/rufustent-dotcom/Spatial-Sync.git
cd Spatial-Sync
```

Serve the files from a local web server (service workers and install prompts require HTTP or HTTPS):

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. To publish a public copy, create a public repository for your copy of these files, then enable **Settings → Pages → Build and deployment → Deploy from a branch** and select the `main` branch and `/(root)` folder. GitHub will publish the app at the Pages URL shown in those settings.

## Own and customize it

Spatial Sync is available under the [Apache License 2.0](LICENSE). You can download, run, modify, and redistribute your own copy under the license terms. Your rooms remain in your browser unless you export them.

The app is a static site with no build step or third-party runtime dependencies. Its main files are `index.html`, `styles.css`, and `app.js`; the web app manifest and service worker enable installation and offline use. The upstream repository must be public for anyone to download it from GitHub.
