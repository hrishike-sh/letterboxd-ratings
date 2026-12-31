# Contributing

Letterboxd Ratings is an independent project, not affiliated with Letterboxd or Netflix.

## Report a problem

Search the [issues](https://github.com/hrishike-sh/letterboxd-ratings/issues) first. For a wrong match, include the Netflix title, release year, country and expected Letterboxd film URL. For layout bugs, include the browser version, zoom and where you saw it. Crop out your profile and recommendations.

Never post credentials, cookies, database addresses or private browsing data. Use the [security policy](SECURITY.md) for vulnerabilities.

## Make a change

1. Fork the repository and create a branch from main. Use Node.js 24 or newer and run `npm ci`.
2. Run `npm run build:standalone` and load `dist-standalone` unpacked. See [development notes](docs/development.md) for the shared cache.
3. Keep changes focused. Add a regression test for a fix and use simulated DOM and network responses in automated tests.
4. Run `npm test`. For cache changes also run `npm run test:mongo`.
5. Open a pull request describing the user-visible change, how you verified it, and any new permissions or data flows. Include before and after images for visual changes.

## Browser checks

- Try a movie row, search, a rotating hero and a details dialog. Verify the link opens the matching film in a new tab.
- Check a title without a rating and a recycled card. Neither should inherit the previous title's score.
- Leave Netflix open while reloading the extension. Confirm that one badge appears per supported location and Play still works.
- Avoid adding requests for hidden titles. Keep credentials and personal data out of logs, screenshots and commits.
