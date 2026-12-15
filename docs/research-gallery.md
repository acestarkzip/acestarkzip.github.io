# Research gallery media publishing
The gallery is separate from Notion-to-GitHub article sync. Keep article diagrams and technical figures in articles. Do not migrate or delete them automatically.
Edit `data/gallery.json` (an array of albums), using only verified, publication-approved media. No sample albums are published.
Album format:
```json
[{"id":"unique-slug","date":"2026-12-15","category":"simulation","title":{"ko":"앨범 제목","en":"Album title"},"cover":"/images/gallery/approved-cover.webp","archive":{"ko":"/archive/existing-slug/","en":"/en/archive/existing-slug/"},"media":[{"type":"photo","src":"/images/gallery/approved-photo.webp","alt":{"ko":"사진 설명","en":"Photo description"},"caption":{"ko":"실험 설명","en":"Experiment notes"}},{"type":"youtube","id":"REPLACE_ME_","caption":{"ko":"영상 설명","en":"Video description"}}]}]
```
Use existing verified archive paths (omit absent translations rather than inventing links). Categories: simulation, robotics, research, events. Types: photo, video (HTTPS MP4 with optional poster and WebVTT captions), youtube (11-character video ID). The example uses placeholders; never publish it as-is. Compress photos, remove EXIF location metadata, obtain consent for identifiable people, avoid secrets and copyrighted material, and use hosted video for large files. Add related gallery links to individual articles only when an approved album exists. Notion automation integration and actual content migration are separate tasks.
