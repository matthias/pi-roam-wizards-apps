# wizards apps for Pi Roam

Contacts, offers, invoices, projects, tasks, time and knowledge that people and agents work on together, in your [Pi](https://www.npmjs.com/package/@earendil-works/pi-roam).

```bash
pi-roam plugin install git:github.com/matthias/pi-roam-wizards-apps@release
```

Then choose **Set up your organization** in the sidebar. It asks for your organization's name and which apps you want, and brings them along.

You turn off what you don't need on Pi's Plugins page.

## One of them alone

```bash
pi-roam plugin install git:github.com/matthias/pi-roam-contacts
```

Every app works without the others and has a repository of its own, made from this one with each release:

| App | Install |
| --- | --- |
| [Organization](plugins/organization) | `git:github.com/matthias/pi-roam-organization` |
| [Contacts](plugins/contacts) | `git:github.com/matthias/pi-roam-contacts` |
| [Offers](plugins/offers) | `git:github.com/matthias/pi-roam-offers` |
| [Invoices](plugins/invoices) | `git:github.com/matthias/pi-roam-invoices` |
| [Projects](plugins/projects) | `git:github.com/matthias/pi-roam-projects` |
| [Tasks](plugins/tasks) | `git:github.com/matthias/pi-roam-tasks` |
| [Time](plugins/time) | `git:github.com/matthias/pi-roam-time` |
| [Knowledge](plugins/knowledge) | `git:github.com/matthias/pi-roam-knowledge` |
| [Themes](plugins/themes) | `git:github.com/matthias/pi-roam-themes` |

To go from single apps to all of them, remove the single ones first: Pi takes each plugin from one place only. What you wrote stays.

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
