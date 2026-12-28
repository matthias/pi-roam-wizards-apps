# Changelog and releases

## With every change

- What a person using a plugin notices gets a line in `plugins/<plugin>/CHANGELOG.md`, in the same commit. Refactoring, tests and docs get none.
- It goes under `## [Unreleased]` at the top; add that heading if it is missing. Sections, in this order: **Breaking**, **New**, **Changed**, **Fixed**.
- One line per entry, in plain words: what is different for the person, not how it was done. After **Breaking**, say what to do.
- A change that shows in several plugins gets the same line in each of them. The release notes merge them.
- Released versions stay as they are.

Pi shows these files on its Plugins page, under **What's new**, after an update.

## When

A merge is not a release. `main` can be released at any time. Release when

- something new is complete,
- or a fix has to reach people now.

At most one release a day, unless the last one is broken. A broken release is followed by a new version, never replaced.

## Version

One version for the whole repository: every package and every `plugin.json`. The other repositories have their own.

- **0.2.0** (minor): something new, or something breaking.
- **0.1.1** (patch): changes and fixes.
- **1.0.0** once stored data and the contracts for other plugins stay compatible.

Stored data changes only with a migration and a test that opens the old data.

## Steps

Start from GitHub's `main`.

1. Read the notes. Below them are the commits that changed a plugin without an entry.

   ```bash
   npm run release
   ```

2. Set version and changelogs, as one commit on `release/v…`. It picks patch or minor from the entries.

   ```bash
   npm run release cut
   ```

3. Push the branch, open a pull request with the commit's title, and squash-merge it once CI is green.

4. Tag it. This starts the release on GitHub: tests, packages to npm for approval, release notes, `wizards-apps.tar.gz` for Pi Roams without npm, and the branch `themes`.

   ```bash
   npm run release tag
   ```

5. Approve the packages on npmjs.com under **Staged Packages**. Until then nobody gets them.

6. Install it in a Pi and look at **What's new**.

## Themes without npm

The branch `themes` holds Themes alone, without a `package.json`, so Pi installs it without npm. `scripts/themes-branch.ts` makes it from `plugins/themes`, with the icons built in, and adds one commit per release. A Pi that has it finds the new version when it checks for updates. Never change the branch by hand.

To look at what it holds:

```bash
node scripts/themes-branch.ts .data/themes-alone
```

## The first release of a package

npm takes a package from GitHub only once it exists. So the first version is published from a computer, after steps 1 to 4:

```bash
npm login
```

```bash
npm run release publish
```

Before the second release, allow GitHub to hand in new versions, for each package. npm forgets this after two days without a release.

```bash
npm trust github <package> --repo <owner/repository> --file release.yml --allow-stage-publish
```

Then set the repository variable `NPM` to `on`.
