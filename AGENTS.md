# Project architecture
- Keep public website pages under one React Router layout with shared navigation and footer, so page links and branding stay consistent.
- Process contact messages in a Lovable Cloud edge function with validation, private storage, and owner notifications; never expose submissions to anonymous readers.