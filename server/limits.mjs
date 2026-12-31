export function validLookup(title, slug) {
  if (typeof title !== "string" || typeof slug !== "string" || title.length > 160 || slug.length > 160) return false;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(title)) return false;
  return slug === title || (slug.startsWith(title + "-") && /^-(?:19|20)\d{2}$/.test(slug.slice(title.length)));
}

// Bound outstanding requests even when MongoDB or the upstream provider slows down.
export function admissionLimit(maxActive = 64, perMinute = 300) {
  let active = 0;
  let reset = 0;
  let count = 0;
  return function admit(response) {
    if (Date.now() >= reset) {
      reset = Date.now() + 60000;
      count = 0;
    }
    if (active >= maxActive || count >= perMinute) return false;
    count++;
    active++;
    response.once("close", () => { active--; });
    return true;
  };
}
