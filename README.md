# Letterboxd Ratings

A Manifest V3 extension for Chromium browsers, including Helium. Netflix is the first supported streaming site.

## Load locally

1. With Node.js 24 or newer, run `npm ci` and `npm run build`.
2. Open `chrome://extensions`, enable Developer mode, choose Load unpacked and select the generated `dist` folder.
3. Refresh Netflix. Search for Marriage Story or Glass Onion and look for three dots and a score out of five at the top right of the cover. Supported hero banners and detail panels show the same score. The Episodes heading shows a series-wide rating when available.
4. After edits, rebuild, reload the extension and refresh Netflix.

Run `npm test` to type-check, build and test the packaged scripts with simulated Netflix cards and mocked responses.

## Shared cache

The default build uses the shared cache. For a standalone build, use `npm run build:standalone` and load `dist-standalone`. For a server-backed build, set `MONGODB_URI` only in the server environment. The default database is `letterboxd_ratings`. Run `npm start` to listen on loopback port 43127. Keep the URI out of the extension and source control.

The default build connects to the local service. For a private SSH deployment use `ssh -NT -o ExitOnForwardFailure=yes -L 127.0.0.1:43127:127.0.0.1:43127 hrish-vps` with your own SSH host alias. Set `RATINGS_API` to the HTTPS origin at build time to target a deployed service. The shared build sends normalized title and slug to that origin and caches responses locally for one hour. The shared build reads public aggregate scores on Letterboxd film pages you open. Observations stay local for up to 24 hours. A missing or stale Netflix match automatically submits the normalized title, slug and score. For visible Netflix titles missing a fresh score, MongoDB grants a single 30-second reservation. The viewing browser checks the public film page without cookies or a referrer, revealing the title slug and browser IP to Letterboxd. Background queue retries and the VPS never fetch film pages. Requests share a minimum 3.1-second interval. Unmatched results wait a day and throttling pauses all clients for at least an hour. On upgrade it queues previously cached film identifiers for server verification, excluding missed matches. Offline lookups are retried in batches of up to ten per minute while the browser is running. The popup reports the last successful API response and pending count.

The server stores ratings and coordinates refresh reservations in MongoDB. Fresh ratings are protected against replacement for seven days. Missing scores and stale updates rely on client submissions. Clients can supply inaccurate data, so keep write access private. The HTTP service is unauthenticated. Keep it on loopback behind a restricted proxy with client limits and TLS. Origin validation is not authentication.

Run `npm run test:mongo` to exercise the shared cache with a temporary MongoDB instance. The first run downloads a MongoDB binary.

## Data and limitations

The independent build derives a film URL from each visible title and requests the public Letterboxd page without cookies or a referrer. This reveals the requested film slug and your IP address to Letterboxd. Netflix IDs stay local. The worker reads the embedded JSON-LD average and caches matches and misses in local extension storage for 24 hours. Expired entries are replaced on their next lookup.

The [Netflix adapter](src/sites/netflix.ts) maps a few IDs directly. Other titles rely on the cover label matching the film name. Same-name films, series and localized titles can produce incorrect or missing matches. The extension leaves cards blank when the score is unavailable. Netflix markup can change.

Letterboxd [documents the embedded ratings](https://support.letterboxd.com/hc/en-us/articles/17815623056911-Can-I-display-or-embed-Letterboxd-ratings-on-my-site-or-app) and [restricts automated extraction](https://letterboxd.com/legal/terms-of-use/). This experimental provider has no API approval. Obtain permission for automated use and confirm attribution and caching rules before distribution.

## Adding a streaming site

Create an entry point in [src/sites](src/sites). Pass a card selector and callbacks for identification, placement and related title sections to [observeCards](src/content.ts). Add the entry to the build and scope its manifest entry to that site. Badge rendering, visibility tracking and the ratings worker are shared.
