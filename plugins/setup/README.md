# Setup

Sets up your organization in Pi: it installs the wizards apps you choose, makes a place for the organization, and fills the apps from your website and documents.

```bash
pi-roam plugin install npm:@getwizards/pi-roam-wizards-apps-setup
```

Then choose **Set up your organization** in the sidebar. It asks for your organization's name and which apps you want, installs those that are missing, and goes on to your website and documents.

- You check what was found before anything is taken over, and can undo it.
- An agent does the rest: services, voice, questions, prices.

## With the other apps

What Setup finds goes to Organization, Contacts and Knowledge where they are in the same place. Without them, it keeps what it found.

Every app also comes as a package of its own, `npm:@getwizards/pi-roam-contacts` for example, and all of them without Setup as `npm:@getwizards/pi-roam-apps`.

Turned off or removed, its data stays in your Pi and is there again when you install it again.
