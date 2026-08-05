# `services/media`

**Sprint 3A, Stage 3. Reserved.**

Stores and serves images uploaded through admin screens — the restaurant logo,
category pictures, menu-item photos. Knows about files and IPC; the _path_
and _validation_ foundations it will build on already exist, one directory
over, because Sprint 2's rule is that `src/services/**` holds only
`*.service.ts` and `*.client.ts` — anything else there is linted with browser
globals and excluded from the Node `tsconfig`.

## Where the Stage 1 foundation actually lives

| Concern                       | File                                                                                                                              |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Media directory / file paths  | `electron/main/paths.ts` (`resolveMediaDirectory`, `resolveMediaKindDirectory`, `buildStoredMediaPath`, `resolveStoredMediaPath`) |
| Kinds, size limit, extensions | `electron/main/media/media-constants.ts`                                                                                          |
| Real-format image validation  | `electron/main/media/image-validation.ts` (`assertValidImage`)                                                                    |
| Error codes                   | `MEDIA_INVALID_IMAGE`, `MEDIA_FILE_TOO_LARGE` in `@rms/shared-types`                                                              |

None of the above does any file I/O. They are pure path arithmetic and
buffer-sniffing, ready for this folder's future service to call.

## Planned contents

| File               | Responsibility                                                              |
| ------------------ | --------------------------------------------------------------------------- |
| `media.service.ts` | `saveImage(dataUri, kind)`, `readImageDataUri(path)` — the actual file I/O. |
| `media.client.ts`  | Renderer facade: picks a file via the main process, previews the result.    |

## Design constraints

- **The renderer never receives a filesystem path.** It is sandboxed and
  cannot read one back; images cross the boundary as data URIs, decoded and
  re-encoded on the main-process side.
- **Validate content, not the declared type.** `assertValidImage` sniffs
  magic bytes — a renamed file claiming to be a PNG must not be written into
  the media directory as if it were one.
- **Stored on disk, not as a SQLite blob.** Keeps the transactional database
  small, so `VACUUM`, backup and integrity-check times stay bounded as the
  estate of photos grows.
- **The stored DB value is relative to the media root** (`buildStoredMediaPath`),
  so it stays valid if `RMS_DATA_DIR` ever points somewhere else.
