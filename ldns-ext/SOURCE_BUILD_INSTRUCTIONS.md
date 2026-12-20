# Building LDNS from the Firefox source archive

The source ZIP contains a standalone npm workspace. The extension in `ldns-ext/` imports the local TypeScript sources in `packages/core/`. The website and a running server are unnecessary for the build.

## Environment

Use Node.js 22.19 or newer, npm 10 or newer, and the `zip` and `unzip` utilities on macOS, Linux or Windows with WSL. I built the release with Node.js 24.21.0 and npm 11.19.0 on macOS. The dependency installation uses the public npm registry. The build requires no API keys, credentials or global JavaScript packages.

## Reproduce the Firefox package

Start in the directory containing the supplied `ldns-source.zip`. Extract to a fresh directory and run the commands at the root of that extracted workspace.

```sh
unzip ldns-source.zip -d ldns-review
cd ldns-review
npm ci
npm run build:firefox
```

The unsigned add-on is `ldns-ext/ldns-firefox.zip`. Its unpacked files are in `ldns-ext/dist-firefox/`. Compare those files with the contents of the supplied Firefox ZIP. Compare individual files because ZIP timestamps and other archive metadata can vary.

To test this build in Firefox, open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on** and choose `ldns-ext/dist-firefox/manifest.json`.

## How the build works

1. The archive root delegates to the extension workspace. The supplied lockfile pins npm packages. The shared library resolves locally through the workspace link.
2. `ldns-ext/scripts/package-extension.js` runs Vite in Firefox mode. The entry point is `ldns-ext/src/popup/popup.html`. Svelte, TypeScript and Tailwind CSS compile into local assets. The extension includes the domain parser from `tldts` and the shared modules it uses.
3. `ldns-ext/vite.config.ts` reads `public/manifest.firefox.json` and takes the version from `ldns-ext/package.json`. It copies the icons and Firefox sidebar bridge from `ldns-ext/public/`.
4. The script zips the contents of the output directory with `manifest.json` at the root. It performs no signing or publishing.

The archive includes the original UI, styling, TypeScript, configuration, tests, manifests, scripts and packaged artwork. Runtime responses from DNS and other lookup providers supply data only. All executable code ships with the extension.

## Optional checks

From the extracted workspace root, run the following commands to check the extension, run the shared and extension tests, or build Chrome.

```sh
npm run check -w ldns-ext
npm test
npm run build:chrome
```

The optional Chrome build writes `ldns-ext/dist/`. The full repository also has a website workspace with separate tests. Those tests are outside this archive.
