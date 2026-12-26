# Project architecture
- Keep public website pages under one React Router layout with shared navigation and footer, so page links and branding stay consistent.
- Process contact messages in a Lovable Cloud edge function with validation, private storage, and owner notifications; never expose submissions to anonymous readers.

## Event images

When writing a prompt, generating, cropping or checking an Events page image, follow the [event image skill](.agents/skills/event-images/SKILL.md). Target 1920 × 1080 px (16:9) with text readable at phone size. Prepare the image for ChMeetings, not for a commit.