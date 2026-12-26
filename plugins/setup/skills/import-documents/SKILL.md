---
name: import-documents
description: Takes PDFs, Word and Excel files over - brand guides, price lists, terms, old offers and invoices.
---

# Take documents over

For every source of the kind `document` that is not `taken`:

1. Find out what it is, from its title and beginning. Read all of it with `look` "text"; go on at `next` until it is null. No text: it is a picture or a scan. Say so and ask for what is in it.
2. Put it where it belongs:

| Document | Goes to |
| --- | --- |
| Company profile, folder | Organization `profile.about`, `voice`, `fact`; Knowledge: a page per service |
| Brand guide | Organization `color` (value as `#rrggbb`), `font`, `text_style`, `voice`, `rule` with `do` and `dont` |
| Price list | Organization: a table with `make_table`, with units; hourly rates as `discipline.rate` |
| Terms | Knowledge: a page, word for word, with its date |
| Handbook, process | Knowledge: a page per topic |
| Questions and answers | Knowledge `question`: one record each |
| Table of clients or suppliers | Contacts: its skill `import-contacts` |
| Old offer | Organization `discipline`, `unit`; Offers `settings`: introduction, closing notes, how numbers look |
| Old invoice | Invoices: its skill `take-over-invoicing` |
| Other table | Organization: a table with `make_table`; a column per column, dates as 2027-01-31 |

3. Mark it with `taken`.

- Old offers and invoices are read for their terms only. Never enter them as new ones.
- Two documents contradict each other: the newer one counts. Name both in your report.
- Contracts with single people, pay slips and health data don't belong in Knowledge, where all of the place read them. Leave them and say so.
- A table over 200 lines: `make_table` with the first ones, then further lines in parts.
