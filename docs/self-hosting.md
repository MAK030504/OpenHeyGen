# Self-host OpenHeyGen

Host the editor as a static site. Your browser stores the projects and renders videos. To use a local image, voice or talking-photo model, pair the editor with a runner on the computer where you use the browser.

## Start with Docker Compose

From the repository root, run the following with Docker and the Compose plugin installed.

```sh
docker compose up --build
```

Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). The [Dockerfile](../Dockerfile) builds the web app with Node.js and copies the result into a Caddy image. [Compose](../compose.yaml) publishes the site only on this computer. You can start editing without a key, a GPU or a local Node.js installation.

- **Change the port.** If 8080 is busy, put `OPENHEYGEN_PORT=8081` in a file named `.env` at the repository root. Run the same command again and open [http://127.0.0.1:8081/](http://127.0.0.1:8081/).
- **Stop the site.** Press Ctrl+C. Run `docker compose down` to remove the container and network.
- **Update the site.** After updating the checkout, repeat `docker compose up --build`.

**Back up projects before changing addresses.** The library belongs to one browser profile, protocol, hostname and port. Returning to the original address restores the view of that library. In **Projects**, use **Export** on the project menu, then **Import** at the new address. Download finished videos separately. Removing the container leaves [browser storage](architecture/data-and-deletion.md) alone.

## Publish on a static host

With Node.js 22.18 or later, build from the repository root.

```sh
npm ci
npm run build
```

1. Publish only the contents of `apps/web/dist/`, including the `assets` and `notebooks` folders and `third-party-notices.txt`. Keep the generated paths intact.
2. Serve `index.html` at the site root or a subdirectory such as `/studio/`. The [Vite build](../apps/web/vite.config.ts) uses relative URLs. Links such as `#/projects` use the same entry page.
3. Use a dedicated HTTPS origin for a remote site. Serve `.js` and `.mjs` as JavaScript and `.wasm` as `application/wasm` so model workers can load.

The site serves the same editor to every visitor. Each visitor has a separate library in their browser. If you need to restrict access to the page, configure that on the host.

## Pair a runner

The Docker image and the static upload both serve the editor only. Run the commands below **on the browser's computer** from a separate terminal in the checkout. Keep the runner ports on loopback. The browser connects to them directly.

### Images and provider sessions

Use Node.js 22.23 or later. Open ComfyUI for local generation, or [configure a provider](provider-keys.md#configure-the-image-runner-manually) in the runner's environment.

```sh
npm ci --prefix runtime
node runtime/server.mjs
```

The image runner accepts the Docker site's address automatically. For another trusted website, set `STUDIO_ORIGIN` before starting the runner. For example, in a macOS or Linux shell use `STUDIO_ORIGIN=https://studio.example.org node runtime/server.mjs`. Use just the origin, even when the editor is under a subdirectory.

Follow [manual pairing](local-models.md#pair-the-web-studio-manually) in the editor you are hosting. Paste the runner's temporary token into **Pairing token**. A provider key stays with this runner. For automatic pairing in a separate local editor, use the [desktop launcher](local-models.md#run-the-latest-launcher-from-source).

### Voice and talking photos

Install any required [plugins](../apps/runner/README.md#add-a-plugin). With Node.js 22.18 or later, start the avatar runner and allow the exact address from your browser.

```sh
npm start -w @openheygen/runner -- --allow-origin http://127.0.0.1:8080
```

Replace the origin if you changed the port or use a hosted site. In **AI Sources → Advanced**, choose **Local runner** for **Voice** or **Animation** and enter the avatar runner's access token in **Token**. Select **Test connection**. This token is separate from the image runner's pairing token.

## Configuration

Only `OPENHEYGEN_PORT` in [the example settings](../.env.example) affects Compose. The runners read their own process environment. Set the variables you need in the terminal where you launch each runner. Keep keys and tokens out of the site files, container image and Git.

[API reference](api.md) · [Troubleshooting](troubleshooting.md) · [Manual](README.md)
