---
name: import-contacts
description: Brings customers, suppliers and people in from Excel, CSV, an address book, e-mails or documents.
---

# Import contacts

## A table (Excel, CSV, vCard)

1. The file lies in the app Setup as a source with CSV as its text. No such app, or the table was pasted: give it as `table`.
2. Look at its first lines. Decide for each column which field it is. `import_table` finds the usual names in German and English by itself.
3. A column with an unusual name: give `columns` for all columns that count, e.g. `{"Kd-Name":"company","AP":"full_name"}`.
4. Every line is a client, or a supplier? Give `roles`: `client` or `supplier`.
5. Run `import_table` once. It makes organisations and people, connects who works where, and only fills in gaps of those that are there.
6. Compare its answer with the table: counts, which column became which field, which were not used. Wrong? `undo` the change and run it again with better `columns`.

## A text (e-mail signatures, a list in a PDF)

Write a CSV of it with the columns company, position, first_name, last_name, email, phone, address_street, address_zip, address_city, address_country, vat_id and give it as `table`.

## Afterwards

- Look for doubles with the look `duplicates`: contacts that share a name, a VAT ID, an e-mail or a phone. Two spellings ("Müller GmbH", "Müller Möbel GmbH") you find yourself. Show them and ask which one stays, then `merge` the `other` into it. It can be undone.
- Countries as two letters: AT, DE, CH.
- Report: how many are new, how many filled in, which lines were left out and why.

Never guess an e-mail address, a VAT ID or who works where.
