# Studio: Projects and linked content

This branch extends the existing HTML-version CMS instead of migrating or resetting live content.

## Owner workflow

- Projects: add up to 10 projects, reorder, hide/show without deleting archived content, edit name, summary, facts, case-study sections, color and public URL.
- Screens: add/replace/remove up to six images per project, reorder, select device shape, upload or capture a permitted public URL. A project can have no screenshots. Existing bundled demo routes remain intact. New projects link to the public website or show their case study.
- Content: Arabic edits of content fields, metadata pairs, image descriptions, accessibility labels, company messages, and project text queue English translation. Manually reviewed translations override the generated ones. A failed pending translation blocks publication until corrected. Numbers and URLs remain shared. Existing unchanged content is not bulk-translated.
- Uploads and capture results are drafts. Use the existing explicit Publish action to create an immutable version. Opt-in background refresh is separate from manual drafts, as described below.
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

Limits: this is a data-driven project catalog and content editor, not a freeform layout builder. The built-in demos and generated interaction labels are still engineering assets. Arbitrary HTML/CSS/JS remains changeable in the existing advanced Studio editor, but is not needed for ordinary project and content updates. The background refresh endpoint is implemented; no scheduler is enabled by this branch.
## Server-side scheduled project media

Studio now records opt-in screenshot source URLs in the immutable published content version. An authenticated `GET /api/cms?a=refresh` refreshes up to three due screenshots per invocation (each waits at least 20 hours between attempts). It only changes a separate version-specific asset overlay; publishing another Studio version resets that overlay. Missing/failed captures keep the prior file; hashes avoid duplicate uploads for identical screenshots. Only the first screenshot uses the project URL as a fallback: other screenshots need individually supplied URLs.

Use a Vercel Schedule or approved external scheduler with Bearer `CRON_SECRET` in production (`PREVIEW_REFRESH_SECRET` for isolated previews), plus Browserless token and exact approved hosts. Schedule repeated invocations as needed for batches. No schedule or deployment settings are changed by this branch. The real provider and scheduling remain unconfigured and unverified. Run `node tests/studio-auto-shots.mjs` to exercise mocked capture and version isolation. In Studio Links, the WhatsApp number can be configured without code; existing valid wa.me links are promoted to primary automatically.

## AI representative and private Studio assistant

The on-demand public chat retrieves passages from the latest effective published project summaries, case studies and career path. It uses bilingual lexical retrieval, not an embedding database or fine-tuning. It calls a real Gemini 2.5 Flash Lite model through Vercel AI Gateway, with references and explicit AI disclosure. It stops on provider error; no canned answer or alternate paid provider. The API supports Vercel OIDC or a server-only Gateway key. Keep the Gateway on the free tier; do not buy credits or enable automatic top-up. Per-instance request limits are best effort, not a distributed quota. Provider limits govern the free tier.

Studio's authenticated assistant can save owner-written notes encrypted using AES-GCM with a key derived from the Studio signing secret. Only opt-in retrieved notes are sent to the model. Do not store credentials or confidential third-party data. Rotating the signing secret makes prior encrypted notes unreadable. Notes are versioned and historical encrypted records are retained; the public assistant never reads them. The assistant proposes and drafts; it does not autonomously send, publish or transact.

Run `node tests/guide.mjs` and the browser test to verify the isolation, API and UI with mocked inference. Live provider availability requires deployment verification. The existing HTML source and publish version precedence are unchanged.

RAA's public interface streams observable retrieval and generation events using NDJSON over the existing endpoint. The underlying provider uses real SSE streaming; retrieved reference titles are shown before the final cited evidence, never hidden model reasoning. There are no standalone service request buttons. A model function call can prepare a professional request for review when the visitor expresses clear intent, then the visitor explicitly consents and supplies a contact method before submitting. The server signs short-lived tickets, validates and deduplicates submissions, and stores approved request details encrypted with a separately derived AES-GCM key. Contact details entered in the review card are not sent to the model. Anonymous chats are not logged. Do not provide secrets in AI questions.

Studio's Requests page shows the most recent 60 approved requests, their contact method, summary, timing and follow-up status. Requests remain until managed under a future retention/deletion policy. Status changes create versioned events. A badge refreshes while Studio is visible and after returning to it; browser notifications require explicit permission and Studio open. No background push, email, automatic calendar confirmation, autonomous contracting, or automatic outgoing messages are implemented. WhatsApp remains a direct-contact fallback. Inference and storage use the existing services; no new paid service is enabled. Public submission limits are best-effort per function instance, not a global anti-spam quota. Secrets rotation requires migrating encrypted data before changing the signing secret.

### RAA lightweight assistant

The public assistant is a single-column text conversation. It does not load a 3D model, external rendering libraries, or avatar assets. Relevant case-study references appear beneath the response. Streaming progress, optional browser-native speech and dictation, and consent-based Studio requests remain available.

## Conversational website editing (Studio)

The owner-only editor uses the existing Gemini provider and an authenticated /api/guide edit action. It sends a bounded catalog of the current draft (not raw HTML, private notes, credentials or uploaded files) and recent editor messages. It receives a strict JSON proposal; both the server and browser validate the operations. The proposal is not applied until the owner clicks Apply to draft; the existing Publish button remains the only publication path. A changed draft invalidates a pending proposal. The latest applied batch can be undone in the same session if no intervening document/theme edits occurred.

Supported: existing simple bilingual text, title/description metadata, individual contact links, project creation/visibility/order/URL/colors, case-study paragraphs, adding/hiding custom text sections, existing media-library image replacement (with bilingual alt text), screenshot source URLs, and site palette. The existing manual live editor, project/media controls and version history remain available. Added public sections become eligible for public retrieval after publishing; hidden custom sections are excluded.

Limits: the agent does not execute HTML, CSS, JavaScript, GitHub imports, arbitrary layout changes, or automatic calendar/contract actions. Nested rich markup remains in the manual editor. The context selector constrains field discovery; broad requests may require multiple passes. New screenshots still depend on the already configured capture provider and scheduler; adding a source URL does not capture an image. The free AI provider can limit or reject requests. Current edits and session undo are local to the browser until explicitly published. Tests use mock model outputs and isolated storage, not production data.

## Studio assistant attachments

Attach up to three local files (2.5 MB each). PDF documents can be linked to the public contact section using a bilingual label; the resume slot replaces the prior Studio resume link. Images (PNG/JPEG/WebP) can replace existing image elements and are optimized to WebP. Text and code files are reference-only; no arbitrary code execution. File bytes are not sent to the model unless the owner explicitly checks Gemini analysis (2 MB total, 30 KB per text file). Applying a proposal stages the files locally; publishing uploads them to the existing versioned public Blob storage. Do not publish confidential documents: previous file URLs may remain accessible. Undo before publication restores staged file state. Model and storage use the existing project configuration; no new paid service.
