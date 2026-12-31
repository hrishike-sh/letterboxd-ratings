# Letterboxd ratings on Netflix

A planned browser extension that displays Letterboxd community ratings on Netflix covers when a title can be matched confidently.

## First prototype

- Use a content script to add a small, non-interactive badge to visible cards, including cards loaded while scrolling.
- Start with local sample ratings keyed by Netflix title ID. Clear stale badges when Netflix reuses a card.
- For live data, verify matches using title, release year and media type. Leave ambiguous titles and unsupported series unmarked.
- Keep credentials out of the extension. Confirm permission for ratings display and caching before connecting a live provider.

## Data access

Letterboxd offers [API access by request](https://letterboxd.com/api-beta/access/) and [limited TV coverage](https://letterboxd.zendesk.com/hc/en-us/articles/15269096507407-Do-you-support-TV-shows). A member login does not grant an application API access.
