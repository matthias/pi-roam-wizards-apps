# wizards apps

The apps of wizards in one package: Organization, Contacts, Offers, Invoices, Projects, Tasks, Time and Knowledge. People and agents work in them together.

```bash
pi-roam plugin install npm:@getwizards/pi-roam-apps
```

Then choose the app you want to start with in the sidebar.

To set up a whole organization step by step, install `npm:@getwizards/pi-roam-wizards-apps-setup` instead: it asks which apps you want and brings these along. Every app also comes as a package of its own, `npm:@getwizards/pi-roam-contacts` for example.

Colors, fonts and moving backgrounds come from GitHub: `pi-roam plugin install git:github.com/matthias/pi-roam-wizards-themes`.
