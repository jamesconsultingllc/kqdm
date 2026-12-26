-- Contact form submissions. Private: no endpoint reads these back; staff use the D1 console.
CREATE TABLE contact_submissions (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  interests TEXT NOT NULL,
  -- 1 when the hidden honeypot field was filled in; these are saved but not emailed.
  is_spam INTEGER NOT NULL DEFAULT 0 CHECK (is_spam IN (0, 1)),
  -- pending until the owner email is attempted; then sent, failed or skipped (spam).
  notification TEXT NOT NULL DEFAULT 'pending' CHECK (notification IN ('pending', 'sent', 'failed', 'skipped'))
);

CREATE INDEX contact_submissions_created_at ON contact_submissions (created_at);
