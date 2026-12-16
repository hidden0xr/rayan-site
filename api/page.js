// Serves the home page: the latest published version, or the built-in one before the first publish.
// Cached at the edge for 10 s and served stale while it refreshes, so a visitor never waits on storage.
const { current, render, baseSource, send } = require('./_lib');

const {withShots}=require('./_shots');

module.exports = async (req, res) => {
  let html;
  try { html = render(await withShots(await current())); }
  catch (e) { html = render(null); }
  if (!html) html = baseSource();
  send(res, 200, html, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=86400'
  });
};
