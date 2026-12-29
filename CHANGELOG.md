# Changelog

## 1.1.0

- Security: the command printed the full secret on its `Snippet` line. That line, and `preview` in the API, now mask every secret on the source line. If you ran an earlier version in CI and it found a real secret, rotate that secret and delete the log.
- A path that does not exist is now an error (exit code 2). It used to be reported as a clean scan. `scanPath` rejects.
- Files that are too large or unreadable are now listed instead of being skipped silently. `scanPath` has a new `onSkip` option for them.
- `.next/cache` is now ignored, as intended.
- Removed the claim that the package scans git staging. It scans files on disk.

## 1.0.5

- README: standard License section.
- CI tests Node 18, 20, 22 and 24, matching `engines`.

## 1.0.4

- Set the npm `author` field to Vijay Misal (https://github.com/vjymisal0).

## 1.0.1

- Fixed `require()` failing with `ERR_PACKAGE_PATH_NOT_EXPORTED`: the exports map only had an `import` condition. It now uses `default`, so CommonJS callers on Node 20.19+ / 22.12+ can `require()` the package. ESM imports are unchanged.
- Exposed `./package.json` in the exports map.

## 1.0.0

- Initial release.
