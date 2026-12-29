# Email templates

Source files for the ministry's emails. This folder is not part of the website: only files in `public/` are published. The repository is public, so never commit names, recipient lists or private links here.

| Folder | Design |
|---|---|
| `original-tiles` | Original tiles |
| `first-light` | First light |
| `satin-and-gold` | Satin and gold |

Each set has event, external and internal emails, a signature, versions to import into Canva, and a `How to use.txt`.

## Sending with Zeffy

Paste only what is inside `<body>`, with all styling inline: styles in `<head>` may not be applied. Pasted HTML cannot load pictures from a relative path such as `images/header.jpg`. Put the pictures in `public/images/`, release the site, and use the full address, such as `https://www.kqdm.org/images/header.jpg`. `satin-and-gold/Event email/event-anniversary-zeffy.html` is ready to paste.

The "View in browser" link opens a web copy of the email in `public/emails/`, such as `https://www.kqdm.org/emails/20th-anniversary`. Update both files together, and release the site before sending. Zeffy adds its own unsubscribe link.

Before sending, replace everything in [square brackets] and send yourself a test. Keep published pictures and web copies in place afterwards, because sent emails still use them.
