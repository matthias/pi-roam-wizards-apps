# wizards apps for Pi Roam

Contacts, offers, invoices, projects, tasks, time and knowledge that people and agents work on together, in your [Pi](https://www.npmjs.com/package/@earendil-works/pi-roam).

```bash
pi-roam plugin install npm:@wizards/pi-roam-wizards-apps-setup
```

Then choose **Set up your organization** in the sidebar. It asks for your organization's name and which apps you want, and brings them along.

Every app is a plugin of its own in `plugins`, and a package of its own on npm:

| App | Package |
| --- | --- |
| [Organization](plugins/organization) | `@wizards/pi-roam-organization` |
| [Contacts](plugins/contacts) | `@wizards/pi-roam-contacts` |
| [Offers](plugins/offers) | `@wizards/pi-roam-offers` |
| [Invoices](plugins/invoices) | `@wizards/pi-roam-invoices` |
| [Projects](plugins/projects) | `@wizards/pi-roam-projects` |
| [Tasks](plugins/tasks) | `@wizards/pi-roam-tasks` |
| [Time](plugins/time) | `@wizards/pi-roam-time` |
| [Knowledge](plugins/knowledge) | `@wizards/pi-roam-knowledge` |
| [Setup](plugins/setup) | `@wizards/pi-roam-wizards-apps-setup` |
| [Themes](plugins/themes) | `@wizards/pi-roam-themes` |
| All of them but Setup | `@wizards/pi-roam-apps` |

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
