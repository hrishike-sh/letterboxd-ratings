# Letterboxd Ratings

A Chrome Manifest V3 extension for displaying Letterboxd ratings on streaming sites. Netflix is the first supported site. **All scores are fictional and marked DEMO.** The extension runs locally on www.netflix.com without network requests or account access.

## Try it

1. With Node.js 24 LTS or newer, run `npm ci` and `npm run build`.
2. Open `chrome://extensions`, enable Developer mode, choose Load unpacked and select the generated `dist` folder.
3. Refresh Netflix and search for Marriage Story or Glass Onion. Look for a badge in the lower left of the cover. Only IDs in [the sample list](src/sites/netflix.ts) have badges. Availability and card markup can vary.
4. After edits, rebuild, reload the extension and refresh the Netflix tab.

Run `npm test` to type-check, build and test the packaged script against simulated Netflix cards. Live Netflix layouts still need verification.

## Adding a streaming site

Each site has its own entry point in [src/sites](src/sites). Supply a card selector and rating lookup to [observeCards](src/content.ts), then add the bundle to the build and scope its manifest entry to that site. Badge rendering and card updates are shared.

## Live ratings

[Letterboxd API access](https://letterboxd.com/api-beta/access/) requires approval. Before connecting live data, confirm attribution and caching rules and keep any client secret out of the extension. Match by title, year and media type, leaving uncertain matches and [unsupported series](https://letterboxd.zendesk.com/hc/en-us/articles/15269096507407-Do-you-support-TV-shows) unmarked.
