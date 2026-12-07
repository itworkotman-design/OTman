# lib/docArchive/fileResponse.ts

Response headers for `GET /api/archive/files/:id/download`. Tested in `fileResponse.test.ts`.

- `fileResponseHeaders({ mimeType, fileName, sizeBytes }, wantsDownload)` returns `Content-Type`, `Content-Disposition` and `Content-Length`.
  - Files are served `inline` by default, so the preview page and the browser can show them. With `?download=1` they're served as `attachment`.
  - HTML, XHTML, SVG, XML and JavaScript are always served as `attachment`. Opened inline on this site they could run script (stored XSS). An `<img>` still shows an SVG served this way.
  - The file name goes in `filename*=UTF-8''…` with an ASCII fallback in `filename=`. Before, a non-Latin-1 name such as one with "–" or an emoji made the response throw.
- `effectiveMimeType(mimeType, fileName)` — when the upload had no type or a generic one (`application/octet-stream`), it guesses a type the browser can preview from the extension (pdf, images, txt/csv/md/json, mp4/webm, mp3/wav).
- `fileExtension(fileName)` — the lower-case extension, or `""`.
