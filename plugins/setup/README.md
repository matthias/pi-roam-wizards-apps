# Setup

Sets up your organization in Pi: it installs the wizards apps you choose, makes a place for the organization, and fills the apps from your website and documents.

```bash
pi-roam plugin install git:github.com/wizards-hq/pi-roam-wizards-apps@release
```

Then choose **Set up your organization** in the sidebar. It asks for your organization's name and which apps you want, turns on those that are off, and goes on to your website and documents.

- You check what was found before anything is taken over, and can undo it.
- An agent does the rest: services, voice, questions, prices.

## With the other apps

What Setup finds goes to Organization, Contacts and Knowledge where they are in the same place. Without them, it keeps what it found.

Turned off or removed, its data stays in your Pi and is there again when you install it again.
