# Changelog

This project follows [Semantic Versioning](https://semver.org).

## 6.0.0 (2026-12-23)

First public version. Changes since the private 5.x versions:

### Added

- English interface. Quick input understands English dates and priorities, and still accepts the Russian ones.
- New logo and icons.
- A safety copy before an import, an erase, or data from another device replaces what you have.
- The web app opens offline.
- Unit tests and tests that drive the real app.

### Changed

- The GitHub token for sync is encrypted with a key from the macOS Keychain and is no longer part of your data. The upgrade also removes it from the daily backups on your Mac.
- A damaged data file is set aside and the newest backup is opened instead.
- The command palette shows exact matches first.

### Fixed

- Text from an imported file or from sync can no longer run as code in the app.
- Failed saves, copies and sync requests show a message.
- The Finances and Content sections fit an iPhone screen.

### Security

- If you used sync in 5.x, create a new GitHub token and delete the old one. Backups exported from 5.x contain it as readable text.
