# Letterboxd Ratings privacy policy

Updated December 31, 2026 · Version 0.5.0

Letterboxd Ratings is an independent extension. It is not affiliated with Netflix or Letterboxd. Its purpose is to display public Letterboxd ratings for titles you see on Netflix.

## What leaves your browser

- On Netflix, the extension reads title labels, links and artwork descriptions to identify visible titles. Opening a movie gives its lookup priority. A visible title does not mean you watched it.
- The shared build sends normalized title names and film URL identifiers to ratings.hrish.site for lookups and retries. When a score needs refreshing, your browser may automatically fetch the corresponding public Letterboxd film page. These background requests omit cookies and the referring page. Letterboxd receives the requested film identifier and your IP address.
- On Letterboxd film pages you open, the shared build reads the public film name and aggregate score. It stores these locally and can send a matching title, identifier and score to the ratings service when a Netflix lookup needs an update. Refresh failures may send a retry time, failure category and temporary reservation identifier.
- Clicking a film link opens Letterboxd in a normal browser tab, where your usual sign-in and site settings apply.
- The standalone developer build skips the shared service and looks up visible titles directly on Letterboxd.

Network services receive the connecting IP address. The extension does not send Netflix account identifiers, playback history, full Netflix URLs, passwords, cookies or personal reviews to the ratings service. It does not use analytics or advertising trackers.

## Storage and control

The browser caches shared results for up to an hour and local film observations or standalone results for up to 24 hours of reuse. Expired records may remain until cleanup or replacement. Pending lookups can persist across restarts and retry while the browser runs. Removing the extension clears its local storage and stops future requests.

The shared database stores film names, identifiers, public scores, timestamps and refresh state without a user account or device identifier. Film records may be retained indefinitely and become eligible for refresh after seven days. Hosting providers may process network metadata to deliver and secure requests. Removing the extension does not delete shared film records.

Data is used only to provide and maintain the ratings feature. It is not sold or used for advertising. Use of information received from Google APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data), including its Limited Use requirements.

For privacy questions, [contact the maintainer on GitHub](https://github.com/hrishike-sh/letterboxd-ratings/issues/new/choose). Issues are public. Do not include personal information, account details or browsing history. Use [private security reporting](https://github.com/hrishike-sh/letterboxd-ratings/security/advisories/new) for security concerns.
