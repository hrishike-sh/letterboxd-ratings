# Releasing Letterboxd Ratings

The [Extension workflow](https://github.com/hrishike-sh/letterboxd-ratings/actions/workflows/extension.yml) runs on pushes, pull requests and manual dispatch. It installs locked dependencies, tests both builds and a temporary MongoDB instance, and creates a store candidate. Push and manual runs retain the ZIP and SHA-256 file for 14 days. No production credentials are needed.

## Before the first submission

1. Confirm authorization for automated Letterboxd lookups, caching and branding. Review the [provider notes](development.md). Verify the [privacy policy](../PRIVACY.md) against production logging and retention.
2. Configure DNS and HTTPS for ratings.hrish.site. Keep MongoDB and port 43127 private. Review the unauthenticated contribution endpoint, write validation and proxy limits before exposing it. Run `npm run check:release` from outside the VPS. This checks HTTPS and a read-only database lookup. It does not test writes.
3. Run `npm ci`, `npm test`, `npm run test:mongo` and `npm run package` on Node 24. Use `release/build` for unpacked testing in a separate browser profile. Check signed-in Movies, banner placement, a focused jbv dialog, the Letterboxd link, recommendation runtimes and automatic attachment to an existing tab. Check a cold cache and a repeat visit.
4. Once ready, tag the tested main commit with the manifest version, for example `git tag v0.5.0` and `git push origin v0.5.0`. A matching tag and passing production check create a **draft** GitHub release. A failed production check can be rerun after fixing the service. Never move a published tag.
5. Use the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole) to create the first item. Upload the inner letterboxd-ratings-0.5.0.zip, not the GitHub artifact wrapper or source archive. Use the [listing and assets](store/listing.md), verify actual data practices, complete account requirements, and submit manually. After approval add the store link to the README and publish the GitHub draft.

## Updates

Use `npm version patch --no-git-tag-version` or a suitable minor version, match the version in src/manifest.json and repeat the checks. Upload subsequent packages to the same item. Store installs update automatically. Unpacked installs require a rebuild and reload.

The workflow does not submit to Google. The [Web Store API](https://developer.chrome.com/docs/webstore/api) supports updates after the first manual upload. Configure publisher access and the item ID before enabling automated submission. Never commit credentials.
