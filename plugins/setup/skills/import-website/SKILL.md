---
name: import-website
description: Takes a website over into Organization and Knowledge - services, team, references, questions.
---

# Take a website over

1. `read_site` with the address, unless its pages are among the sources already. It reads up to 15 pages of patterns and text. If the answer names few pages or little text, the site is drawn by scripts: say so and ask for documents instead, or read the pages with a browser if you have one.
2. `look` "sources" lists the pages with their topic. Read each you need with `look` "text"; go on at `next` until it is null.
3. Put what they say where it belongs:

| Topic | Goes to |
| --- | --- |
| findings | Organization, all at once with its action `take_findings` |
| home, about | Organization `profile.about`, `tag_line`, `voice` |
| imprint, contact | Organization `profile`; opening hours and the like as `fact` |
| services | Knowledge: a page per service, in the folder "Leistungen"; Organization `discipline` for the kinds of work |
| prices | Organization: a table with `make_table`; hourly rates as `discipline.rate` |
| references | Knowledge: a page per project: client, task, result |
| team | Contacts: people with the role `team`, only with what the page says of them |
| questions | Knowledge `question`: one record per question with its answer |
| terms | Knowledge: a page, word for word |

4. Write pages in the site's language, in Markdown, shortened to facts: no menus, no calls to action. The last line links the page it came from.
5. Mark each source with `taken` once all of it is where it belongs.

Pages a person took over already stand in Knowledge in a folder called like the domain. Work from those; don't make them again, move or split them.

People on a team page are personal data: name, position, office phone and e-mail, nothing else.
