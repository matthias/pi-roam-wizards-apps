# Contacts

The companies and people you deal with.

```bash
pi-roam plugin install git:github.com/matthias/pi-roam-contacts
```

Then choose **Start with Contacts** in the sidebar. It adds Contacts to your Pi, or to an organization you have there.

- Type them in, import a table or vCards, or have an agent keep them.
- `@` names a contact in a chat, and Cmd+K finds it.

- A contact has as many e-mails and phones as it needs, and its page shows its offers, invoices and projects.
- Two contacts that are the same: **Merge with another contact** in the menu of the page. Last changes takes it back.

## The history: for other plugins and agents

A contact's page shows what happened with it: e-mails, calls, meetings, what an agent did or waits for. Contacts reads no mailbox itself. Whoever does writes it here, with the action `log`:

```ts
await contacts.act({ action: "log", input: { entries: JSON.stringify([{
  addresses: ["ida@mueller.example"], // or `contacts`: their ids
  kind: "email", // email, call, message, meeting, agent, file, or a word of your own
  direction: "in",
  at: "2026-12-21T15:40:00Z",
  title: "Re: Offer for the new website",
  summary: "Asks whether the shop can come in a second phase.",
  link: "https://mail.example/1",
  source: "mail",
  source_id: "1",
}]) } }, ctx);
```

`contacts` is the app's thing, held by its kind; an agent uses the tool `act` of Contacts with the same input.

- Up to 200 entries at once. The full text stays at its source: an entry has a title, a summary of up to 2,000 characters and a link.
- The same `source` and `source_id` written again replaces the entry, so a sync may run twice.
- An address nobody has makes no contact: the answer names it. The look `reached` tells beforehand whose addresses these are.
- `open: true` marks what an agent works on or waits for. Written again with `open: false`, it is done.
- The look `history` reads it, 20 at a time. The action `forget` deletes an entry for good, and its source can't bring it back.

## With the other apps

Contacts runs on its own. Offers, Invoices, Projects and Time tracking choose their clients from it where they are in the same place.

Turned off or removed, its data stays in your Pi and is there again when you install it again.

To have all wizards apps, remove this one first and install [all of them](https://github.com/matthias/pi-roam-wizards-apps): Pi takes each plugin from one place only. What you wrote stays.
