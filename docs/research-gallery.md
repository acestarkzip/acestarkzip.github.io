# Research gallery media publishing
The gallery is separate from Notion-to-GitHub article sync. Keep article diagrams and technical figures in articles. Do not migrate or delete them automatically.
Edit `data/gallery.json` (an array of albums), using only verified, publication-approved media. No sample albums are published.
Album format:
```json
[{"id":"unique-slug","date":"2026-12-15","category":"simulation","title":{"ko":"앨범 제목","en":"Album title"},"cover":"/images/gallery/approved-cover.webp","archive":{"ko":"/archive/existing-slug/","en":"/en/archive/existing-slug/"},"media":[{"type":"photo","src":"/images/gallery/approved-photo.webp","alt":{"ko":"사진 설명","en":"Photo description"},"caption":{"ko":"실험 설명","en":"Experiment notes"}},{"type":"youtube","id":"REPLACE_ME_","caption":{"ko":"영상 설명","en":"Video description"}}]}]
```
Use existing verified archive paths (omit absent translations rather than inventing links). Categories: simulation, robotics, research, events. Types: photo, video (HTTPS MP4 with optional poster and WebVTT captions), youtube (11-character video ID). The example uses placeholders; never publish it as-is. Compress photos, remove EXIF location metadata, obtain consent for identifiable people, avoid secrets and copyrighted material, and use hosted video for large files. Add related gallery links to individual articles only when an approved album exists. Notion automation integration and actual content migration are separate tasks.


## Administrator publishing (v1)
When the backend is deployed, use **Admin Center → Gallery management** (`/admin/gallery` on the existing protected admin hostname). Enter both titles, choose a date and category, add photos or videos by file selection/drop and/or add YouTube watch, Shorts, live, embed or youtu.be URLs. Enter bilingual photo alt text, optional media captions, descriptions and existing archive paths; change ordering and select the cover. Save as draft or explicitly publish. Editing and deletion use revisions to avoid overwriting concurrent edits. A direct video cover uses the generic fallback unless another photo/YouTube cover is chosen. Public video playback is on demand. YouTube embedding availability is controlled by the video owner; links do not upload anything to YouTube.

Photos: JPEG/PNG/WebP up to 20 MiB before client-side conversion; re-encoded to a max 1800px long side, WebP if supported. Video: MP4/WebM up to 25 MiB; recommend YouTube for longer recordings. The API independently checks declared media type, size, and format signature; these are not antivirus or full decoder validation. Draft and unpublished assets remain in private R2, and the public API only serves assets referenced by a published album. Deleted albums are immediately removed from the API, but unreferenced R2 objects and asset rows are retained for manual cleanup; downloaded copies cannot be recalled. Do not enable bucket public access or attach a public custom domain.

### Owner deployment prerequisites
1. Create a dedicated D1 database (suggested name `sssrobotics-gallery`), then apply `cloudflare/gallery-migrations/0001_gallery.sql` **to that new database only**. Do not modify the analytics or member database.
2. Create a private R2 bucket (suggested name `sssrobotics-gallery-media`); leave r2.dev and public custom domains disabled.
3. Bind the same new D1 as `GALLERY_DB` and private bucket as `GALLERY_MEDIA` to the existing admin Worker and the new dedicated public Worker: `sssrobotics-admin` and `sssrobotics-gallery-public`. Preserve all existing bindings, secrets, routes and Access policy. The dedicated public Worker must not inherit administrator-only secrets or policy. Configuration IDs are provisioned by the owner, not invented in source. Do not replace the existing production configuration with incomplete repository TOML files.
4. Verify the existing admin Worker Access identity adapter (`ctx.access.getIdentity()`) is actually available in production and securely verifies Cloudflare Access identity; this code reuses the existing contract, fails closed without it, and does not trust raw email headers. If the runtime lacks the adapter, implement and validate JWT verification against the Access issuer, audience and keys before deployment. Protect all admin hostnames and paths, including /api/admin/gallery/* and workers.dev. Never protect the public gallery API with the admin Access application.
5. Deploy admin-worker.js and gallery-public-worker.js only after regression review, retaining existing live routing and bindings. The dedicated public Worker handles only www.sssrobotics.com/api/gallery/*; verify existing routes before attaching this exact narrow route. Create a new Worker if not present; leave existing homepage, membership and counter Workers unchanged. Disable its workers.dev and preview URLs after setup. Test anonymous/unauthorized access, wrong-origin mutation, draft isolation, publish/unpublish/delete, byte range playback, and both admin analytics tabs. Confirm a real image and video load on mobile and desktop and test YouTube embedding permissions. Merge the static frontend only after header/layout and language-switch checks; verify the gallery JS version and both URLs on the live site.
6. Rollback: redeploy the prior admin Worker version and remove the new gallery-only route if necessary and revert the static PR as needed. Preserve the new D1/R2 data until a deliberate owner cleanup. Existing Notion sync remains unchanged.

### Validation
Run `node --test cloudflare/admin-academy.test.mjs cloudflare/admin-gallery.test.mjs`. Tests use simulated D1/R2/Access; real Cloudflare binding, SQL behavior, storage, browser upload and live routing require staging/production smoke tests. No photos or videos have been registered automatically. The static manifest is a preview fallback for a missing public API (HTTP 404), not the production publishing source.

## Gallery UI/UX v2 (public page + admin Media CMS)
Frontend: `gallery/index.html`, `en/gallery/index.html`, `css/gallery.css`, `js/gallery.js` (cache key `20261217-uiux-v2`). The public data contract, `/api/gallery/*` routes and the homepage deep link `?album=<id>&media=<index>` are unchanged. The viewer now also writes that same deep link to the address bar while open (`history.replaceState`, removed on close), so a viewed item can be shared.

Admin: `/admin/gallery` is rebuilt as a Media CMS inside `cloudflare/admin-worker.js` (dashboard, album list with search/status/category filters, card/table view, sectioned editor, multi-file upload with progress and retry, drag-and-drop plus button reordering, cover selection, per-media bilingual caption/alt panel, translation-gap indicators, preview, draft/publish/unpublish, delete confirmation, unsaved-change guard and session backup). No automatic translation or paid service is connected.

### Backend changes (additive, Access-protected, no migration)
| Change | Reason | Security impact |
| --- | --- | --- |
| `GET /api/admin/gallery/media/<uuid>` | Show draft photo thumbnails in the CMS (drafts are intentionally not served by the public API). | Reached only after the existing `authorized()` Access check; images only (video/unknown → 404); `private, no-store`, `nosniff`, same-origin CORP. R2 stays private. Public Worker unchanged. |
| `updatedAt` in admin album list | "Recently modified" dashboard and list badges. | Read-only column that already exists (`updated_at`). |
| `orientation:"portrait"` on YouTube items added from `/shorts/` URLs | Render Shorts as 9:16 in the public viewer. | Optional JSON field inside the existing payload; older albums keep working (16:9). |
| CMS CSP adds `img-src 'self' blob: https://i.ytimg.com` | Thumbnails, local upload previews and YouTube thumbnails. | Scripts/connect/frame-ancestors policies unchanged. |

No D1 schema change and no data migration. Existing albums, revisions, upload limits, signature checks and the publish/draft isolation behave as before.

### Tests
- `node --test cloudflare/admin-academy.test.mjs cloudflare/admin-gallery.test.mjs` (includes v2 preview-endpoint, Shorts and CSP tests).
- `node cloudflare/admin-gallery-ui.browser.mjs` — CMS end-to-end in Chromium/Firefox/WebKit against the real Worker code with in-memory D1/R2 doubles.
- `node .github/scripts/gallery-v2.browser.mjs <origin>` — public page interactions against an isolated fixture API.
