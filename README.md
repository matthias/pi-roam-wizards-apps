# wizards apps for Pi Roam

Contacts, offers, invoices, projects, tasks, time and knowledge that people and agents work on together, in your [Pi](https://www.npmjs.com/package/@earendil-works/pi-roam).

It needs Pi Roam 1.11 or newer.

**In the Mac app**, which has no npm: download the apps in Terminal,

```bash
curl -fL https://github.com/matthias/pi-roam-wizards-apps/releases/latest/download/wizards-apps.tar.gz | tar xz -C ~
```

then open **Plugins** in Pi, choose **Add plugin** and enter `~/wizards-apps`. Keep the folder: Pi runs the apps from there.

**In a Pi Roam that has npm:**

```bash
pi-roam plugin install npm:@getwizards/pi-roam-wizards-apps-setup
```

Then choose **Set up your organization** in the sidebar. It asks for your organization's name and which apps you want. Themes among them needs git.

Every app but Themes is a plugin of its own in `plugins`, and a package of its own on npm. Installing a single one needs npm:

| App | Package |
| --- | --- |
| [Organization](plugins/organization) | `@getwizards/pi-roam-organization` |
| [Contacts](plugins/contacts) | `@getwizards/pi-roam-contacts` |
| [Offers](plugins/offers) | `@getwizards/pi-roam-offers` |
| [Invoices](plugins/invoices) | `@getwizards/pi-roam-invoices` |
| [Projects](plugins/projects) | `@getwizards/pi-roam-projects` |
| [Tasks](plugins/tasks) | `@getwizards/pi-roam-tasks` |
| [Time](plugins/time) | `@getwizards/pi-roam-time` |
| [Knowledge](plugins/knowledge) | `@getwizards/pi-roam-knowledge` |
| [Setup](plugins/setup) | `@getwizards/pi-roam-wizards-apps-setup` |
| [Themes](https://github.com/matthias/pi-roam-wizards-themes): colors, fonts and moving backgrounds | `git:github.com/matthias/pi-roam-wizards-themes`, without npm |
| All of them but Setup and Themes | `@getwizards/pi-roam-apps` |

## Working on it

It needs Node 26.15.1 or newer.

```bash
npm ci
npm run check
npm test
```

`node scripts/pack.ts` writes the packages to `.data/packages`; `node scripts/registry.ts` serves them from this machine, to try an installation before they are published.

How changes get into the changelog, and how a release is made: [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE). Wizard figures (`ui/wizard`) © Thru The Heart Creative GmbH - Matthias Platzer, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), see [LICENSE-FIGURES](LICENSE-FIGURES).
