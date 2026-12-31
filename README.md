# Letterboxd Ratings

A Manifest V3 extension for Chromium browsers, including Helium. Netflix is the first supported streaming site.

## Load locally

1. With Node.js 24 or newer, run `npm ci` and `npm run build`.
2. Open `chrome://extensions`, enable Developer mode, choose Load unpacked and select the generated `dist` folder.
3. Refresh Netflix. Search for Marriage Story or Glass Onion and look for a star, a score out of five and LB in the lower left of the cover.
4. After edits, rebuild, reload the extension and refresh Netflix.

Run `npm test` to type-check, build and test the packaged scripts with simulated Netflix cards and mocked responses.

## Data and limitations

The extension derives a film URL from each visible title and requests the public Letterboxd page without cookies or a referrer. This reveals the requested film slug and your IP address to Letterboxd. Netflix IDs stay local. The worker reads the embedded JSON-LD average and caches matches and misses in local extension storage for 24 hours. Expired entries are replaced on their next lookup.

The [Netflix adapter](src/sites/netflix.ts) maps a few IDs directly. Other titles rely on the cover label matching the film name. Same-name films, series and localized titles can produce incorrect or missing matches. The extension leaves cards blank when the score is unavailable. Netflix markup can change.

Letterboxd [documents the embedded ratings](https://support.letterboxd.com/hc/en-us/articles/17815623056911-Can-I-display-or-embed-Letterboxd-ratings-on-my-site-or-app) and [restricts automated extraction](https://letterboxd.com/legal/terms-of-use/). This experimental provider has no API approval. Obtain permission for automated use and confirm attribution and caching rules before distribution.

## Adding a streaming site

Create an entry point in [src/sites](src/sites). Pass a card selector and a function returning the film title and optional slug to [observeCards](src/content.ts). Add the entry to the build and scope its manifest entry to that site. Badge rendering, visibility tracking and the ratings worker are shared.
