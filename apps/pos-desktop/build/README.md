# Packaging resources

`electron-builder` reads installer assets from this directory
(`directories.buildResources` in `electron-builder.yml`).

## Expected files

| File                     | Purpose                                                            | Status               |
| ------------------------ | ------------------------------------------------------------------ | -------------------- |
| `icon.ico`               | Application and installer icon. 256×256 minimum, multi-resolution. | **Not yet supplied** |
| `installerSidebar.bmp`   | NSIS wizard sidebar, 164×314. Optional.                            | Not supplied         |
| `entitlements.mac.plist` | macOS hardened runtime. Only if macOS is ever targeted.            | Not applicable       |

Until `icon.ico` is added, `electron-builder` falls back to the stock Electron
icon and prints a warning. That is expected for Sprint 1 — branding is a
product decision, not a foundation one.

## Code signing

Windows SmartScreen will warn on an unsigned installer, which is unacceptable
for a commercial product. Signing is configured through environment variables
and must never be committed:

```
CSC_LINK=<path or base64 of the .pfx>
CSC_KEY_PASSWORD=<password>
```

Set these in the release pipeline's secret store, not in `.env`.
