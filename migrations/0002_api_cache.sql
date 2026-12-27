-- Shared copy of data fetched from outside services (the ChMeetings events list), so visitors
-- don't each call the upstream API. fetched_at is Unix time in milliseconds.
CREATE TABLE api_cache (
  key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
