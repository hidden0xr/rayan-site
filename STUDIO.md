# Studio: Projects and linked content

This branch extends the existing HTML-version CMS instead of migrating or resetting live content.

## Owner workflow

- Projects: add up to 10 projects, reorder, hide/show without deleting archived content, edit name, summary, facts, case-study sections, color and public URL.
- Screens: add/replace/remove up to six images per project, reorder, select device shape, upload or capture a permitted public URL. A project can have no screenshots. Existing bundled demo routes remain intact. New projects link to the public website or show their case study.
- Content: Arabic edits of content fields, metadata pairs, image descriptions, accessibility labels, company messages, and project text queue English translation. Manually reviewed translations override the generated ones. A failed pending translation blocks publication until corrected. Numbers and URLs remain shared. Existing unchanged content is not bulk-translated.
- Uploads and capture results are drafts. Use the existing explicit Publish action to create an immutable version. Enabled automatic screenshot refresh occurs when opening Projects, at most hourly per browser session; it does not publish or run while Studio is closed.
- Existing Studio version precedence and x-base-ts are unchanged. No live records are migrated, reset, or copied to Git.

## Optional environment configuration

Browser-local translation uses Chrome's Translator API where available. The first model may need activation from the Studio translation setup button. A compatible model/browser is required. Optional Google Cloud Translation Basic fallback: set `STUDIO_TRANSLATION_API_KEY` (restrict the key to the Translation API, set quota/budget). When configured, edited text may be sent to the service. Keep the key server-side. The fallback is not called until local translation fails.

Automated screenshot capture: set `BROWSERLESS_TOKEN` and `CAPTURE_ALLOWED_HOSTS` to a comma-separated exact list of the owner's public project domains. Captures send the target URL to Browserless. Only HTTPS targets without URL credentials or custom ports are accepted. Do not include private/internal sites or URLs containing secrets. Screen capture is not browser-side scraping and external providers may have costs and anti-bot limitations.

Preview uses `PREVIEW_BLOB_READ_WRITE_TOKEN`, `PREVIEW_SESSION_SECRET`, and `PREVIEW_ADMIN_PASSWORD`; no fallback to production credentials. Preview storage is scoped to its branch. Without these, preview public fallback works but Studio cannot authenticate/publish. Configure only if approved. Never copy live private content into repository files.

## Verification

Run from repository root:
```sh
node tests/studio-cms.mjs
node tests/studio-preview.mjs
node tests/studio-browser.mjs . ./studio-test-output
```
The browser test uses a separate Chromium profile with mocked API/translation and blocked external network. Set CHROME_PATH if Chrome is installed elsewhere. The real cloud translation and screenshot providers require configured keys; the tests validate authentication and failure guards, not paid-service success.

Limits: this is a data-driven project catalog and content editor, not a freeform layout builder. The built-in demos and generated interaction labels are still engineering assets. Arbitrary HTML/CSS/JS remains changeable in the existing advanced Studio editor, but is not needed for ordinary project and content updates. No continuous screenshot scheduler or automatic live publication is enabled.
