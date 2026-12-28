---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: ["app/create/page.tsx","app/join/page.tsx","app/b/[code]/page.tsx"]
---

# Homepage and create/join flow

Scope: homepage, create booth, join, booth door (name and camera), waiting room. Mode: Persuade on the homepage, Operate on the rest.
Audience and job: one person starts a booth and sends a link; the others get in from the link in under a minute.
Confirmed by the user: build from the moodboard; homepage photos come from the visitor's own camera, drawn artwork before that.
Constraints: six people, no accounts, photos and clips only in the open page's memory, never stored; the booth itself is deleted after 24 hours. No invented proof.
Built since: camera screen and reveal (components/Shoot.tsx), from moodboard compositions 04 and 06.
Saving: one PNG and one video of the same strip, moving, in the same frame but without decorations, per person, made in the browser (lib/keepsakes.ts).
Create page: layout only, by the user's decision; themes are picked in the editor.
Editor: each person decorates their own photos, kept per tab (components/Editor.tsx, lib/design.ts), from moodboard composition 05. Own copy per person is confirmed by the user.
Booths live in Supabase (supabase/migrations/). While the host is out, someone else inside can start.

## Direction contract

- **THESIS:** Every frame is split down the middle: your place and mine, one photo. Refuses the stock-photo couple beside a headline.
- **OWN-WORLD:** Cream paper, red cut-paper fields, charcoal; flat cut-paper people; white photo stock with red tape; Space Grotesk capitals, DM Sans, a little Caveat.
- **STORY:** You're apart, the booth joins the halves; try your half now; create a booth and send the link.
- **FIRST VIEWPORT:** Four-line capital headline left at up to 6rem, red Create a booth under it; tall tilted strip right, running over the fold into a red field. "Put me in" sits in the visitor's half of frame one.
- **FORM:** Moodboard compositions 01 to 03, refined. seed: none (pinned) "Build from moodboard"
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
