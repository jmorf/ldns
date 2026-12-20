# LDNS 1.9.0 store submission notes

Prepared December 20, 2026 for Chrome and desktop Firefox. These are unsigned packages for the existing listings.

| Destination | File in `ldns-ext/` |
| --- | --- |
| Chrome Web Store package | `ldns-chrome.zip` |
| Firefox Add-ons package | `ldns-firefox.zip` |
| Firefox source code for reviewers | `ldns-source.zip` |
| Long description for either store | [STORE_DESCRIPTION.txt](STORE_DESCRIPTION.txt) |
| Firefox version notes | [Release notes](CHANGELOG.md#release-notes) |
| Privacy policy | [ldns.com/extension/privacy](https://ldns.com/extension/privacy) |
| Source and support | [github.com/jmorf/ldns](https://github.com/jmorf/ldns) |

## Shared listing

**LDNS - DNS & Domain Tools**

Compare DNS answers, see what changed on refresh, and check registration, mail policies and server details for any domain.

Use the full description for Chrome. For Firefox, use the description above the What's New section and paste the current release notes into the separate version notes field.

## Chrome Web Store

### Single purpose

LDNS helps people diagnose how a domain is configured. It checks DNS, registration, mail and server records for the current hostname or a domain the user enters.

### Permission justifications

| Permission | Text for the reviewer |
| --- | --- |
| activeTab | When the user opens LDNS, it reads the active tab URL to identify the hostname for the lookup. It discards the page path, query and credentials. |
| storage | Save preferences, recent domains, an optional CertSpotter key and review prompt counters locally. Session storage lets the user reopen a recent lookup. |
| sidePanel | Keep the same lookup tools visible while browsing. When following the active tab, the panel looks up each new hostname. |
| HTTP and HTTPS hosts | Users can inspect any supported domain. LDNS needs cross-origin access to check that host and its redirects and to query DNS, registry, certificate, network and security data services directly. The registry host depends on the domain. LDNS injects no scripts into web pages. |

### Remote code

No. All executable code, including the Svelte runtime, is packaged locally. Responses from external services supply lookup data only.

### Privacy disclosures

The active hostname is browsing activity. The extension sends it to lookup providers when the user opens LDNS and as an open panel follows navigation. The browser also contacts servers being checked. Lookup services see connection IPs. Domain checks can involve related hostnames, IP addresses and network identifiers. Location results describe the target IP. A user-supplied CertSpotter API key is authentication information used only with that service. The extension has no analytics, ads or account system. See the [data flow for each tool](PRIVACY.md).

## Firefox Add-ons

### Reviewer notes

The add-on ID is `ldns@ldns.com`. It targets desktop Firefox 140 and later. The sidebar background script handles toolbar clicks. Lookup code runs in the popup or sidebar. The required browsing activity declaration covers transmitting hostnames to lookup providers, including automatic queries while the sidebar follows the active tab. Only users who configure a CertSpotter key need optional authentication consent. Declining leaves anonymous scans available.

The separate source upload includes readable Svelte and TypeScript sources, the shared core, the lockfile and build scripts. Extract it and run `npm ci` followed by `npm run build:firefox` at the extracted root. Compare `ldns-ext/dist-firefox/` to the unpacked submission. See [build instructions](SOURCE_BUILD_INSTRUCTIONS.md) for versions and details. No login, key or external build service is required.

### Local lint findings

Mozilla Add-ons Linter 10.18.0 reported zero errors and two warnings.

- The Android version warning concerns data consent on Android before 142. This submission targets desktop Firefox. The manifest has no `gecko_android` entry. See [Mozilla's platform settings](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) and [Firefox data consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/).
- The bundled popup uses Svelte's `innerHTML` helper to construct compiled templates. The extension source contains no raw HTML directives or assignments of provider content to `innerHTML`. Lookup strings render as text.

## Test instructions for either store

1. Open LDNS on a public HTTPS page or enter a domain such as `example.com`. DNS answers appear without a login.
2. Use Refresh to compare the latest answers with the previous successful answers. Unchanged DNS data can produce an empty change list. Compare shows independent resolver results.
3. Open RDAP, Email and Server. Available data depends on the domain and resolver. Use the download menu for CSV, BIND or full JSON. Full JSON also loads missing RDAP, Email and Server results.
4. For a public address with route information, choose the RPKI check to request validation from RIPEstat. Open Subs and start a scan to query public certificate logs.
5. Open Settings to try side panel mode. Recent searches can be cleared from the search view.

## Build and verify

From the full repository root with Node.js 24 and npm 11, run the following commands.

```sh
npm ci
npm run check
npm test
npm run build -w ldns-site
npm run package:release -w ldns-ext
```

The release command regenerates store copy using the first Release notes section of the extension changelog. It rebuilds both packages and the reviewer archive. The version comes from `ldns-ext/package.json`. ZIPs are ignored by Git. The command does not sign, submit or publish anything.
