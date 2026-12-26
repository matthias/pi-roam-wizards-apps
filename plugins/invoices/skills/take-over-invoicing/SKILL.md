---
name: take-over-invoicing
description: Goes on with the invoices of another program - numbers, tax, texts and terms, from its last invoices.
---

# Go on from another invoicing program

You need the last invoice written there, better the last three. They are in Setup as sources, or ask for them.

1. **Number.** Find what stays and what counts up: `RE-2026-0148` is the prefix `RE-{year}-` and the count 148. Set in `settings`: `invoice_id_prefix`, `invoice_id_postfix`, and `invoice_id_offset` to the count after the last one, 149. Numbers here have no leading zeros: say so if theirs do. Ask whether an invoice is still to be written in the old program first.
2. **Terms.** `due_in_days` from the time between the invoice date and the due date.
3. **Texts.** `default_intro` and `default_final_notes` from what is the same on all of them. Leave out names, dates and amounts.
4. **Sender.** Compare name, address, VAT ID, register number and bank with Organization, or with `sender_…` in `settings` where the place has no Organization. Fill in what is missing; a difference you report.
5. **Tax.** The rates they used go into Organization `tax_rate`. No tax on them: the reason, word for word, as `no_tax_reason`.
6. **Units and rates** of their lines: Organization `unit` and `discipline`.
7. **Clients** on them: the skill `import-contacts` of Contacts.

Then make a draft for a made-up client, look at it with the person, and delete it. Never issue it: an issued number can't be given back.

Don't enter old invoices again. Keep the files as documents in Knowledge if the person wants them at hand.

Have a person confirm the next number and the IBAN before the first real invoice.
