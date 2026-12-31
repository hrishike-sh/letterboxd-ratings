# Letterboxd Ratings for Netflix

[![Extension tests](https://github.com/hrishike-sh/letterboxd-ratings/actions/workflows/extension.yml/badge.svg)](https://github.com/hrishike-sh/letterboxd-ratings/actions/workflows/extension.yml)

See a movie’s average Letterboxd score out of five while you browse Netflix. The three dots and score sit in the corner of the poster, leaving the rest of the cover free to click.

![Netflix recommendations for Okja with Letterboxd scores in the top-right corner of the movie posters](docs/images/okja-more-like-this.jpg)

**Open a movie for more detail.** In the Netflix details dialog, click the rating beneath the cast, genres and tags to open the film on Letterboxd in a new tab. Your place in Netflix stays put.

On public movie pages the score sits beside the title, as shown here for *Okja*.

![Okja on Netflix with a Letterboxd score of 3.72 beside the movie title](docs/images/okja-metadata.jpg)

**Independent project. Not affiliated with or endorsed by Letterboxd or Netflix.** Names, logos and artwork belong to their respective owners.

## Using the extension

- Browse as usual. Ratings appear automatically on supported covers, search results and featured titles, including titles loaded as you scroll.
- Open the toolbar popup to check the connection or visit GitHub.
- Missing a score? Some movies have no matching entry, and Letterboxd covers only a limited selection of TV titles. Scores beside an Episodes heading apply to the series.

[Report a problem](https://github.com/hrishike-sh/letterboxd-ratings/issues/new/choose) · [Contribute](CONTRIBUTING.md) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Releases](docs/releasing.md)

## Try it locally

For a local build without a database, install Node.js 24 or later and run the following commands.

```sh
git clone https://github.com/hrishike-sh/letterboxd-ratings.git
cd letterboxd-ratings
npm ci
npm run build:standalone
```

Open `chrome://extensions` in Chrome or Helium, enable **Developer mode**, select **Load unpacked** and choose **dist-standalone**. The extension connects to open Netflix tabs automatically.

## How ratings work

The standalone build looks up public film pages from your browser and caches results locally. The shared build checks a private ratings service first. If a score is missing or stale, your browser may fetch the public film page and share the title, slug and score with that service. Neither build requires a Letterboxd login.

A lookup reveals the film slug and your IP address to Letterboxd. Titles with similar names can be mismatched. This project has no official API approval. See the [development notes](docs/development.md) for permissions, caching, hosting and distribution considerations.
