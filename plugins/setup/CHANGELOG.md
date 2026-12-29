# Changelog

## [0.1.4] - 2026-12-29

### Changed

- Themes comes from a repository of its own. Setup still installs it if you want it, which needs git.

### Fixed

- Setting up goes on by itself after Pi loaded its page anew, which could leave you without an organization.
- Setup leaves Themes alone if you installed it by itself. Before, it replaced it with an older version or stopped with an error.

## [0.1.3] - 2026-12-29

Nothing new here.

## [0.1.2] - 2026-12-29

### New

- Another organization: **New Organization** in the menu beside **New**, with apps and records of its own.

## [0.1.1] - 2026-12-26

### Changed

- The first version on npm, in the packages of `@getwizards`.

## [0.1.0] - 2026-12-26

### New

- First release: installs the apps you choose and fills them from your website and documents.
- Ask suggests up to two tasks that fit the open record. Your chat's model works them out, and they follow what you asked before; you can take entries out of that list.
