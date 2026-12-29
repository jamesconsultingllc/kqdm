# Email templates

Source files for the ministry's emails. This folder is not part of the website: only files in `public/` are published. The repository is public, so never commit names, recipient lists or private links here.

| Folder | Design |
|---|---|
| `original-tiles` | Original tiles |
| `first-light` | First light |
| `satin-and-gold` | Satin and gold |

Each set has event, external and internal emails, a signature, versions to import into Canva, and a `How to use.txt`.

## Sending with Zeffy

Paste only what is inside `<body>`, with all styling inline: styles in `<head>` may not be applied. Pasted HTML cannot load pictures from a relative path such as `images/header.jpg`. Put the pictures in `public/images/`, release the site, and use the full address, such as `https://www.kqdm.org/images/header.jpg`. 

The `*-zeffy.html` files in `satin-and-gold` are ready to paste:

- `internal-zeffy.html`, `external-zeffy.html` and `event-zeffy.html` are blank. Fill in a copy: replace everything in [square brackets] and change the button and link addresses, which open the home page until you do. They have no "View in browser" link.
- `event-anniversary-zeffy.html` is a finished example.

The anniversary email's "View in browser" link opens a web copy of the email in `public/emails/`, such as `https://www.kqdm.org/emails/20th-anniversary`. Update both files together, and release the site before sending. Zeffy adds its own unsubscribe link.

Before sending, replace everything in [square brackets] and send yourself a test. Keep published pictures and web copies in place afterwards, because sent emails still use them.

## Sending with Outlook

Use the `*-outlook.html` files in `satin-and-gold`. Outlook does not run a mailing list, so send newsletters with Zeffy.

Release the site before using them, so the pictures are online.

- **Classic Outlook:** start an email, choose Insert > Attach File > Browse This PC, pick the file, then choose Insert as Text from the arrow beside Insert. If Insert as Text is missing, go to File > Options > Quick Access Toolbar > All Commands, add **Attach File** (the one without "..."), and use that button. To reuse it, save it as an Outlook Template (`.oft`).
- **New Outlook and Outlook on the web:** open the file in a browser, select all, copy, and paste it into an email.

Replace everything in [square brackets]. Buttons and links open the home page until you change them: right-click one and choose Edit Link or Edit Hyperlink. Do not commit `.oft` files, because they can contain the sender's account details.
