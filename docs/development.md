# Development

Letterboxd Ratings is independent and not affiliated with Letterboxd or Netflix.

Use Node.js 24 or newer. Install with `npm ci`. Run `npm test` to type-check, build both variants and exercise the packaged extension. Rebuild and reload the extension after source changes. Existing Netflix tabs reconnect automatically.

## Shared cache

The default build uses the shared cache. For a standalone build, use `npm run build:standalone` and load `dist-standalone`. For a server-backed build, set `MONGODB_URI` only in the server environment. The default database is `letterboxd_ratings`. Run `npm start` to listen on loopback port 43127. Keep the URI out of the extension and source control.

The default build connects to the local service. For a private SSH deployment use `ssh -NT -o ExitOnForwardFailure=yes -L 127.0.0.1:43127:127.0.0.1:43127 your-host` with your own SSH host alias. Set `RATINGS_API` to the HTTPS origin at build time to target a deployed service. The shared build sends normalized title and slug to that origin and caches responses locally for one hour.

The shared build reads public aggregate scores on Letterboxd film pages you open. Observations stay local for up to 24 hours. A missing or stale Netflix match automatically submits the normalized title, slug and score. For visible Netflix titles missing a fresh score, MongoDB grants a single 30-second reservation. The viewing browser checks the public film page without cookies or a referrer, revealing the title slug and browser IP to Letterboxd. Background queue retries and the VPS never fetch film pages. Requests share a minimum 3.1-second interval. Unmatched results wait a day and throttling pauses all clients for at least an hour. On upgrade it queues previously cached film identifiers for server verification, excluding missed matches. Offline lookups are retried in batches of up to ten per minute while the browser is running.

The server stores ratings and coordinates refresh reservations in MongoDB. Every contribution and failure report must consume a matching, unexpired 30-second reservation. Fresh ratings are protected against replacement for seven days. A reservation limits who can complete a particular refresh but cannot prove a score is accurate. The API has no user accounts. Extension origins can be imitated. Monitor for inaccurate scores and abuse.

## Public deployment

Keep the application on 127.0.0.1:43127. The [Nginx site](../deploy/ratings.nginx) proxies only health, lookup and contribution routes over HTTPS. It disables access logging for this host, drops unnecessary client headers, caps request bodies and limits connections and requests per IP. Error logs may contain network metadata. Keep the database URI exclusively on the server.

For a new deployment enable only the port 80 block first, with the ACME webroot directory present. Issue a certificate with Certbot using the webroot /var/www/ratings-acme for ratings.hrish.site. Then install the full site, run `nginx -t` and reload Nginx. Keep certbot.timer enabled and configure a deploy hook to check and reload Nginx after this certificate renews. Verify with `certbot renew --cert-name ratings.hrish.site --dry-run` and run `npm run check:release` from outside the VPS. Test accepted writes against temporary MongoDB with `npm run test:mongo`.

Run `npm run test:mongo` to exercise the shared cache with a temporary MongoDB instance. The first run downloads a MongoDB binary.

## Data and limitations

The independent build derives a film URL from each visible title and requests the public Letterboxd page without cookies or a referrer. This reveals the requested film slug and your IP address to Letterboxd. Netflix IDs stay local. The worker reads the embedded JSON-LD average and caches matches and misses in local extension storage for 24 hours. Expired entries are replaced on their next lookup.

The [Netflix adapter](../src/sites/netflix.ts) maps a few IDs directly. Other titles rely on the cover label matching the film name. Same-name films, series and localized titles can produce incorrect or missing matches. The extension leaves cards blank when the score is unavailable. Netflix markup can change.

Letterboxd [documents the embedded ratings](https://support.letterboxd.com/hc/en-us/articles/17815623056911-Can-I-display-or-embed-Letterboxd-ratings-on-my-site-or-app) and [restricts automated extraction](https://letterboxd.com/legal/terms-of-use/). This experimental provider has no API approval. Obtain permission for automated use and confirm attribution and caching rules before distribution.

## Adding a streaming site

Create an entry point in [src/sites](../src/sites). Pass a card selector and callbacks for identification, placement and related title sections to [observeCards](../src/content.ts). Add the entry to the build and scope its manifest entry to that site. Badge rendering, visibility tracking and the ratings worker are shared.
