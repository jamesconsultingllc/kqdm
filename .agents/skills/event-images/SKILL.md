---
name: event-images
description: Create, crop or check images for events on the KQDM website's Events page (the image set on an event in ChMeetings). Use when asked to generate, design, resize, crop or review an event image, flyer or banner so it fits the site's event image box.
---

# Event images for the Events page

Prepare the image for the event in ChMeetings, not as a repository asset. Use the requested subject, style, colors and wording. These directions govern fit and readability, not the event's theme.

## The box

The Events page fits the whole image into a **16:9 box** without cropping (`.event-image` in `src/index.css`, `object-contain` in `src/components/EventsSection.tsx`). Other proportions leave navy bars. The box is about 480 × 270 px on a large desktop, 350 × 197 px on a phone and as small as 273 × 154 px at the tablet breakpoint.

## Reusable prompt

Append this to the user's event description. Select 16:9 in the generator when available.

> Create a **1920 × 1080 px landscape image (16:9)**. It must be clear at phone size (350 × 197 px). Use one strong focal point, high contrast and simple shapes without fine detail. If text is requested, use only the supplied wording, spelled exactly, in at most three short lines. Make letters at least 70 px tall at 1920 × 1080. Keep every letter and important detail inside the central 90% of both the width and height of the **final 16:9 frame**. Leave at least 5% on each edge for background only. Do not add dates, times, addresses, logos or watermarks.

## If the source isn't 16:9

Plan the largest centered 16:9 crop **before generating**. Specify the safe area in the prompt relative to that crop, not the full source. Only background may extend outside it. For example:

- **Square:** Ask for all text and key artwork inside the middle 90% of the source width and middle **50% of its height**. A 1024 × 1024 source retains only the middle 576 px (56.25%) after removing 224 px from both top and bottom.
- **3:2 landscape:** Use the middle 90% of the source width and middle **75% of its height**. A 1536 × 1024 source becomes 1536 × 864 by removing 80 px from both top and bottom.

Preview the crop before exporting. Compare it with the original and the requested wording: every letter and key element must survive with the 5% margins intact. If anything would be lost, recompose or extend the background to 16:9 instead. Never stretch the artwork.

## Before handing it over

1. Export a 16:9 sRGB JPG, ideally **1920 × 1080 px** and under about 1 MB. Verify the exported dimensions and spelling.
2. Check that the text is complete and legible at 350 × 197 and 273 × 154 px. Aim for at least 4.5:1 text contrast against the background.
3. Keep essential information in the ChMeetings event fields, not just the graphic. The site displays the details separately and screen readers skip the decorative image (`alt=""`).
4. Show the finished image inline for the user's approval before publishing. Do not commit event images to the repo.
