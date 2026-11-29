# macOS signing and DMG validation

The default build is explicitly **Ad-hoc signed, not notarized, and not Gatekeeper approved**. It does not claim an Apple-verified publisher. A valid Ad-hoc seal fixes the broken-resource signature; it does not grant the trust that Developer ID signing and Apple notarization provide.

## Build an Ad-hoc DMG

```sh
pnpm dist:mac:adhoc
```

`pnpm dist` uses the same path. The package version and bundle identifier remain unchanged. The output is `Eduba <version> Ad-hoc/Eduba Scriptorium <version> Ad-hoc.dmg` with a SHA-256 sidecar. Existing output is preserved in the new audit folder before replacement. The installed app is not overwritten.

The build sequence is enforced by electron-builder 26.15.3:

1. electron-vite builds the app; electron-builder rebuilds native dependencies, creates ASAR, copies resources, and updates Info.plist.
2. `afterPack` checks that ASAR and the native SQLite module exist and that the bundle includes no corpus DBs. Electron-builder applies any configured fuses before signing.
3. `@electron/osx-sign` signs nested code inside-out with explicit `identity: "-"`, then signs the outer app and creates its `Contents/_CodeSignature/CodeResources`.
4. `afterSign` checks the outer bundle and every discovered Mach-O executable, `.node`, dylib, Framework, Helper app, and XPC bundle. It saves a file-content/symlink manifest outside the app. It performs no resource deletion or cleanup.
5. electron-builder creates the DMG. The wrapper compares the app with the post-sign manifest, verifies the image, mounts it read-only, copies its app with `ditto` to a temporary directory, and verifies both copies. Every file and symlink must match the post-sign manifest before the DMG is published.

`forceCodeSigning` and strict verification are enabled. Setting `CSC_IDENTITY_AUTO_DISCOVERY=false` is rejected because it can disable signing, including an explicit Ad-hoc identity. Ad-hoc hardened-runtime entitlements include JIT, executable memory, and disabled library validation so the Electron runtime and signed native module can load without a Team ID. Future Developer ID signing uses its own entitlement file without disabled library validation.

The main Vite build first compiles `native/reader-scroll/reader_scroll.mm` with Node-API 8 into `resources/native/reader-scroll-darwin-<arch>.node`. This application-local AppKit monitor supplies finger/momentum phases without a global input hook or Accessibility permission. It is copied by the existing extraResources rule, loaded from `process.resourcesPath/resources/native` in packaged apps, and must pass the same Mach-O/nested-code signature audit. Do not copy or replace this module after signing. The compile step needs Node-API headers and Xcode command-line tools; it runs before resource collection and signing. Other platforms skip it.

Every build writes `build.log`, `after-sign.json`, and `final-verification.json` under a unique `artifacts/macos-signing-<version>-<mode>-…/` directory. Native rebuilding modifies build dependencies only. User settings, highlights, memos, corpus databases, app ID, and user-data paths are not part of the release pipeline.

## Verify a downloaded/copy-installed app

```sh
codesign --verify --deep --strict --verbose=2 "/path/to/Eduba Scriptorium.app"
test -f "/path/to/Eduba Scriptorium.app/Contents/_CodeSignature/CodeResources"
codesign --display --verbose=4 "/path/to/Eduba Scriptorium.app"
```

An Ad-hoc app should have `Signature=adhoc`, a sealed resource envelope, the Eduba bundle identifier, and no `linker-signed` flag. `spctl --assess --type execute` may reject it because there is no Developer ID/notarization. Do not report a codesign pass as Gatekeeper acceptance, remove resource files after signing, or advise deleting signatures/quarantine as a signing repair.

## Developer ID and notarization later

Install a valid **Developer ID Application** certificate with its private key in the signing keychain (or supply `CSC_LINK` and `CSC_KEY_PASSWORD` securely in CI). Set `EDUBA_MAC_SIGNING_IDENTITY` to the certificate name **without** its `Developer ID Application:` prefix or to its SHA-1 hash. The verifier requires the resulting signature to have a Developer ID authority, Team ID, and hardened runtime.

Prefer storing notarization credentials once with `xcrun notarytool store-credentials`, then set `APPLE_KEYCHAIN_PROFILE` (optionally `APPLE_KEYCHAIN`). Apple ID/app-specific-password/team-ID or App Store Connect API-key environment variables supported by electron-builder are also accepted. Never commit secrets or include their values in an audit report.

```sh
EDUBA_MAC_SIGNING_IDENTITY='Certificate name (TEAMID)' \
APPLE_KEYCHAIN_PROFILE='eduba-notary' \
pnpm dist:mac:developer-id
```

This mode fails before building if identity or notarization configuration is absent. It never falls back to Ad-hoc signing. Electron-builder signs and notarizes/staples the app before the afterSign audit; the wrapper then notarizes/staples the signed DMG, verifies tickets and signatures, and requires Gatekeeper acceptance for the extracted app. Output goes to `Eduba <version> Release/`. The end-to-end Developer ID path remains untested until credentials are available; check Apple submission results and stapler/Gatekeeper on a second Mac before distribution.

## 1.0.1 failure diagnosis

The installed 1.0.1 app reproduces `code has no resources but signature indicates they must be present`. Its main executable reports `Identifier=Electron`, `flags=...adhoc,linker-signed`, `Info.plist=not bound`, and `Sealed Resources=none`; `Contents/_CodeSignature/CodeResources` is missing. The same broken-resource state exists in the Framework/Helper bundles. The old project configured no signing identity, and this host has zero valid signing identities. electron-builder skips the final signing step without a certificate unless Ad-hoc signing is explicitly selected. The remaining linker signatures protect executable pages, not the completed Eduba app bundle. No project hook was found deleting a completed signature after signing.

The original DMG was no longer present when this repair began. The installed 1.0.1 app was inspected read-only as the failure specimen. New builds are validated from the DMG itself; image checksum validation alone is insufficient to verify app signatures.

Sources: [electron-builder v26 macOS settings](https://www.electron.build/v26/docs/mac/), [Apple code signing in depth](https://developer.apple.com/library/archive/technotes/tn2206/_index.html), [Apple notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution).
