---
name: work-on-invoices
description: Writes an invoice from an offer or hours, checks it against them, and gets it paid.
---

# Work on an invoice

An invoice says what was done, so that the client pays without asking back.

## A draft (status `draft`)

- **Compare it with what was agreed.** It has an offer (`offer_id`): go through positions, quantities and prices, and list what differs and why. Hours are there: compare them with the positions.
- **Put the hours on it.** The work was done by the hour: `from_time` makes a draft of the hours nobody billed yet. Sum up what was done per position in words the client knows.
- **Split it.** Part of the work is done, or the offer has a billing plan: a draft for each part, as the plan says.

## Out (status `issued` or `sent`)

- **Get it paid.** `due_date` is before today: a friendly reminder, or a firmer one when it is weeks late, with number, amount and due date. Look for other open invoices of this client and put them into the same e-mail.
- **Correct it.** The client objects and we agree: say what a cancellation and a new invoice would change, and prepare the new one as a draft.

Before its due date there is nothing to do.

## Paid or cancelled (status `paid`, `cancelled`)

- Nothing, unless the record names something open.

## Always

- Issuing and cancelling are a person's decision: prepare everything and ask.
- An issued invoice can't be changed.
- An e-mail is a draft for the person. Send nothing without being asked to.
