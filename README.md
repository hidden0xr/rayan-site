# Rayan Filfilan — portfolio

Live: https://rayan-filfilan.vercel.app · Studio: /admin

The site remains static-first. api/page.js serves the checked-in HTML or a newer published Studio version. api/cms.js manages immutable Vercel Blob versions. The release preserves the existing x-base-ts and does not overwrite a newer Studio version. Compare the active Studio version to the branch before merging and publishing any reconciliation through Studio. Stored asset overrides and historical versions remain available.

Preview deployments serve the checked-in HTML and disable the CMS API, so preview requests cannot touch the production Blob. To test Studio end to end, run the handlers locally with BLOB_MOCK_DIR set to a disposable directory, with test-only values for ADMIN_PASSWORD and SESSION_SECRET.

## Checks

From the repository root, run:

    node tests/cms.mjs

The test invokes the actual handlers in-process with a temporary mock Blob directory. It covers login, authenticated state, upload, publish, stylesheet rendering, preservation across restore, and Preview isolation. It needs no credentials and makes no network requests.

To review the site manually, serve the repository with a local HTTP server and load /_site.html. Open both languages, follow a project link, use Back and Escape, and try the Raqeeb dashboard at a 390 CSS-pixel viewport. Open and close the dashboard twice and confirm a fresh simulation on reopening. Also review the backdrop, project gallery and contact section at desktop width. The local static server does not simulate Vercel caching.

### Browser benchmark

Set CHROME_PATH to a Chromium or Chrome Headless Shell executable, then run:

    node tests/benchmark.mjs . benchmark-output 2 --verify

The harness uses CDP over a pipe and fulfills requests from repository files. It runs desktop, tablet, mobile and a 20× CPU-throttled profile. Each pair uses Arabic and English. Keep traces and screenshots outside the repository. Byte counts reflect uncompressed asset payloads. The interception removes real network latency, compression, CDN and server timing. Synthetic clicks prove outcomes and are unsuitable for INP. Use an isolated test runner for Chrome and collect real field metrics separately.
