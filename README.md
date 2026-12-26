# wizards apps for Pi Roam

Contacts, offers, invoices, projects, tasks, time and knowledge that people and agents work on together, in your [Pi](https://www.npmjs.com/package/@earendil-works/pi-roam).

```bash
pi-roam plugin install git:github.com/wizards-hq/pi-roam-wizards-apps@release
```

Then choose **Set up your organization** in the sidebar. It asks for your organization's name and which apps you want, and brings them along.

Every app is a plugin of its own. All of them come together, and you turn off those you don't need on Pi's Plugins page:

- [Organization](plugins/organization)
- [Contacts](plugins/contacts)
- [Offers](plugins/offers)
- [Invoices](plugins/invoices)
- [Projects](plugins/projects)
- [Tasks](plugins/tasks)
- [Time](plugins/time)
- [Knowledge](plugins/knowledge)
- [Setup](plugins/setup)
- [Themes](plugins/themes)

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
