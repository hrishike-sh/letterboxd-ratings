# Chrome Web Store listing draft

**Letterboxd Ratings** · Entertainment · English

## Summary

See Letterboxd ratings while browsing Netflix. Independent extension, not affiliated with Letterboxd or Netflix.

## Description

Compare movies without leaving Netflix. Letterboxd Ratings shows a film’s average score out of five on supported posters, search results and featured movies.

Open a movie to prioritize its rating. Click the score in the details panel to visit the film on Letterboxd in a new tab. On recommendation cards inside the panel, the score sits at the bottom left so you can still read the runtime.

No Letterboxd login is required. Some titles have no rating or matching entry. Localized titles and movies with the same name can produce incorrect matches.

The extension automatically checks a shared ratings cache using visible film names and identifiers. Your browser may request public Letterboxd film pages and share aggregate ratings to fill missing or stale entries. It can also reuse public scores from matching Letterboxd film pages you visit. See the privacy policy for details.

Independent project. Not affiliated with or endorsed by Netflix or Letterboxd.

## Dashboard fields

- [Homepage](https://github.com/hrishike-sh/letterboxd-ratings)
- [Support](https://github.com/hrishike-sh/letterboxd-ratings/issues/new/choose)
- [Privacy policy](https://github.com/hrishike-sh/letterboxd-ratings/blob/main/PRIVACY.md)
- [Icon, 128 × 128](../../src/icons/128.png)
- [Store screenshot, 1280 × 800](movie-ratings.png) showing two public Netflix views
- [Small promotional tile, 440 × 280](promo.png)

## Privacy practices and permissions

Single purpose — show public Letterboxd scores for titles visible on Netflix.

| Access | Reason |
| --- | --- |
| storage | Cache public scores, pending lookups and retry times between sessions. |
| scripting | Attach the bundled rating script and styles to already-open Netflix tabs after installation or an update. |
| alarms | Retry pending cache requests and clean up expired observations. |
| www.netflix.com | Identify visible films and the selected title, then place ratings beside them. |
| letterboxd.com | Fetch public aggregate ratings and read scores from matching film pages opened by the user. |
| ratings.hrish.site | Look up and refresh shared film scores over HTTPS. |

All executable code is bundled. Remote responses are parsed as data. Review website content, web history (film page identifiers), user activity (selected title), and IP-based location disclosures against actual hosting and logging before certifying. No account login is required for public Netflix title pages.

## Reviewer steps

Open https://www.netflix.com/title/80091936 in a region where Okja is available. Check its score and recommendations. For signed-in testing, open Movies, choose a supported movie and check the details link. The toolbar popup shows the connection state. No Letterboxd account is needed.
