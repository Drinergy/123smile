---
name: 1 2 3 SMILE!
description: A little photobooth for people, wherever they are.
colors:
  red: "#e65d48"
  red-deep: "#ce4734"
  red-hover: "#bf3a27"
  sage: "#a9b8aa"
  beige: "#d9b98b"
  blush: "#f3c6b6"
  cream: "#f5f0e7"
  cream-deep: "#eae1d1"
  photo: "#fffdf9"
  ink: "#1f1f1f"
  ink-soft: "#57514a"
typography:
  display:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "calc((100vw - 2 * clamp(1.25rem, 4vw, 4rem) - clamp(13rem, 25vw, 24rem)) / 2 / 4.25)"
    fontWeight: 700
    lineHeight: 0.8
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "clamp(2.5rem, 5.6vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  screen-title:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "clamp(2.25rem, 4.6vw, 4rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: 1.15
  lead:
    fontFamily: "DM Sans, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "DM Sans, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "DM Sans, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.55
  small:
    fontFamily: "DM Sans, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
  hand:
    fontFamily: "Caveat, cursive"
    fontSize: "2.1rem"
    fontWeight: 700
    lineHeight: 1
rounded:
  viewfinder: "0.5rem"
  swatch: "0.6rem"
  input: "0.75rem"
  option: "0.9rem"
  pill: "99px"
spacing:
  gutter: "clamp(1.25rem, 4vw, 4rem)"
components:
  button-red:
    backgroundColor: "{colors.red-deep}"
    textColor: "{colors.photo}"
    rounded: "{rounded.pill}"
    padding: "0.75rem 1.625rem"
    height: "3.375rem"
  button-red-hover:
    backgroundColor: "{colors.red-hover}"
  button-disabled:
    backgroundColor: "{colors.cream-deep}"
    textColor: "{colors.ink-soft}"
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.photo}"
    rounded: "{rounded.pill}"
    padding: "0.75rem 1.625rem"
    height: "3.375rem"
  button-dark-hover:
    backgroundColor: "#3b3835"
  button-light:
    backgroundColor: "{colors.photo}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  button-small:
    padding: "0.5rem 1.125rem"
    height: "2.75rem"
  input:
    backgroundColor: "{colors.photo}"
    textColor: "{colors.ink}"
    rounded: "{rounded.input}"
    padding: "0.5rem 1.125rem"
    height: "3.375rem"
  option:
    backgroundColor: "{colors.cream-deep}"
    textColor: "{colors.ink}"
    rounded: "{rounded.option}"
    padding: "0.4rem 0.4rem 0.55rem"
  option-hover:
    backgroundColor: "#e2d6c1"
  option-selected:
    backgroundColor: "{colors.photo}"
  seat:
    backgroundColor: "{colors.photo}"
    textColor: "{colors.ink}"
    padding: "0.55rem 0.55rem 0"
---

# Design System: 1 2 3 SMILE!

## Overview

**Creative North Star: "Your Half, My Half"**

Every photo is split down the middle: your place on the left, your friend's on the right, one frame around both. The split is how the product explains itself, so it carries the create preview and even the missing-booth screen.

Around the photos, the app is a table of cut paper. Flat red, sage, beige and blush shapes sit on cream. White photo stock is tilted, taped and lightly lifted off the page. People without a camera on are cut-paper characters. Type is loud in the headings and plain everywhere else, with a few handwritten notes.

There are two worlds with a hard border between them. The app's own chrome stays in the brand palette. The printed theme papers can be teal, navy, pixel green or anything their subject needs.

**Key Characteristics:**
- Two halves in one 4:3 frame, with no gap or divider.
- Flat cut-paper fields and people on cream.
- Tight, heavy Space Grotesk capitals against quiet DM Sans.
- White photo stock with a small tilt and a soft shadow.
- Printed frames that are real things (a ticket, a newspaper, a passport), with the people's own names and date on them.

## Colors

Warm paper and charcoal, one loud red, and three softer papers behind it.

### Primary
- **Booth Red** (#e65d48): the homepage's red field, "in!" in the headline, the logo, tape, the corner shape behind the photos and the selected-option ring. Never a button.
- **Deep Red** (#ce4734): the main button, invalid input borders and error icons. Error text itself stays charcoal, and on sage the icon is charcoal too. Errors are always set in DM Sans, never Caveat.
- **Pressed Red** (#bf3a27): hover on the red button only. It goes darker, because lighter would lose the white label.

### Secondary
- **Sage Paper** (#a9b8aa): the homepage closing section, the field behind the create preview, vacant seats and walls behind cut-paper people.

### Tertiary
- **Beige Paper** (#d9b98b): corner shape on booth screens, vacant seats and walls.
- **Blush Paper** (#f3c6b6): the opposite corner shape, vacant seats and walls. A tint added by the build.

### Neutral
- **Cream** (#f5f0e7): page background, large numerals on red.
- **Deep Cream** (#eae1d1): unselected options and every disabled button.
- **Photo White** (#fffdf9): photo stock, inputs, seats, the light button, the selected option, and labels on the red and dark buttons.
- **Charcoal** (#1f1f1f): text, input borders, focus rings, the dark button and viewfinder ground.
- **Soft Charcoal** (#57514a): text on disabled buttons.

### Named Rules
**The Two Reds Rule.** Fields are Booth Red with charcoal text (4.73:1). Buttons are Deep Red with photo white labels (4.52:1). Don't swap them: white on Booth Red is 3.43:1, charcoal on Deep Red is 3.6:1. Cream on Booth Red is 3.07:1, so it is only for very large type such as the 8rem to 15rem numerals. Red text on cream has the same 3.07:1 limit and appears only at headline and logo size.

**The Two Palettes Rule.** Theme papers may leave the brand palette. Buttons, inputs, navigation, headings and page backgrounds may not, whatever frame is picked.

## Typography

**Display Font:** Space Grotesk (with sans-serif)
**Body Font:** DM Sans (with sans-serif)
**Accent Font:** Caveat 700 (with cursive)

Space Grotesk shouts in tight capitals, DM Sans talks normally, and Caveat is somebody writing on the print.

### Hierarchy
- **Display** (700, 0.8, -0.02em): the homepage headline, lettered like the logo: capitals with a 0.05em outline, turned 5 degrees and slanted 9. Its size comes from the room beside the strip, so "Squeeze" and the much larger "in!" each fill their side. That room stops growing at 40rem.
- **Headline** (700, clamp(2.5rem, 5.6vw, 5rem), 0.95, -0.035em): large homepage section headings, in capitals. The red section uses a smaller clamp(2rem, 4vw, 3.25rem).
- **Screen title** (700, clamp(2.25rem, 4.6vw, 4rem), 0.95, -0.035em): the one heading on each booth screen, in capitals.
- **Title** (700, 1.625rem, 1.15): step names and small section headings, in sentence case. Fieldset legends use the same face at 1.125rem.
- **Lead** (400, 1.125rem, 1.55): the sentence under a heading. The homepage lead is 1.25rem on wide screens.
- **Body** (400, 1.0625rem, 1.55): everything else, capped at 62ch.
- **Label** (600, 1.0625rem, 1.55): form labels and names under seats. Button labels are 700 at a 1.15 line height.
- **Small** (400, 0.9375rem, 1.55): supporting notes, option labels (600) and small buttons (700).
- **Hand** (700, 1.3rem to 4rem, about 1): notes on photo stock and vacant seats.

Booth codes are Space Grotesk bold with 0.08em tracking, so people can read them aloud.

### Named Rules
**The Written on the Print Rule.** Caveat belongs on photo objects: strips, seats, theme papers. Headings, labels and controls never use it.

## Layout

Page edges use one gutter, clamp(1.25rem, 4vw, 4rem). Homepage sections and booth screens are asymmetric two-column grids, usually 7fr to 5fr or 5fr to 7fr, with column gaps from 2rem up to 7rem. The homepage steps descend in 5rem stairs. Homepage sections use 5rem to 7rem of vertical padding on wide screens; booth screens are tighter so the task fits in view.

The homepage strip hangs over the fold into the red field. Objects may cross a section edge like this; text does not.

Above laptop size the root font size grows with the window, `clamp(100%, min(1.05vw, 1.78vh), 150%)`, so text, controls and rem spacing all grow together. A 1440x900 window is still 1rem = 16px; 1920x1080 is about 19px. It never goes below the size set in the browser. Size new things in rem and they follow along.

Breakpoints:
- **75rem and up:** the create form centers beside its preview, and the photos get their widest layout.
- **62rem:** layout cards shrink to 62%, four in a row with Custom as one wide card below them, and the waiting room stacks its side panel under the seats, or above them while you are alone, since sending the link comes first.
- **44rem:** two-column layouts become one. Seats become two columns, and the create and door submit buttons go full width.

The create button is sticky at the bottom of its form on a cream ground, with safe-area padding on small screens.

## Elevation & Depth

Fields, controls and people are flat. Only photo objects are lifted, with one soft warm shadow, as if a print were lying on the page.

### Shadow Vocabulary
- **Lift** (`box-shadow: 0 1px 2px rgb(60 40 20 / 0.14), 0 18px 40px -14px rgb(60 40 20 / 0.34)`): printed sheets, the join artwork and the waiting-room paper.
- **On-photo control** (`box-shadow: 0 2px 8px rgb(60 40 20 / 0.25)`): a light button sitting on a photo or camera picture.

### Named Rules
**The Only Prints Lift Rule.** Lift goes on photo stock and theme paper. Page sections, inputs, options and ordinary buttons have no shadow.

## Shapes

Paper is square-cornered: sheets, seats and photos have no radius. Controls are rounded: full pills for buttons, 0.75rem for inputs, 0.9rem for options. The viewfinder has a slight 0.5rem corner.

Large fields have one uneven curved edge, as if cut by hand: the wave on the red section, the sage field behind the preview, the blush and beige corners on booth screens. Tape is a rough polygon in red at 0.9 opacity.

Whole prints tilt slightly, from -1.5deg to 4deg. Tape tilts -5deg and handwriting -4deg to -6deg. Controls sit straight unless they are on a tilted print.

Icons are 24-unit line drawings with 2-unit rounded strokes in the current text color.

## Components

### Buttons
Friendly pills that press in slightly.
- **Shape:** full pill (99px), 3.375rem minimum height, 0.75rem 1.625rem padding, bold label, optional icon at a 0.6rem gap.
- **Red:** photo white on deep red for the step that moves the booth forward, at most one per task.
- **Dark:** photo white on charcoal for supporting actions such as Join and Start now. Copy invite link is red while the host is alone, then dark once Start turns red.
- **Light:** charcoal on white with a soft shadow, for buttons on top of a photo such as Turn on camera. Dark buttons vanish against hair.
- **Round controls:** 2.75rem photo white icon buttons: microphone, then camera off. They sit in the top right corner of your own picture, and in the header as outlines once the picture is of the whole group, so they never cover a face. Deep red on hover, and the microphone stays deep red while muted. The camera button hides while a photo is being counted down; the microphone never does. The editor has the microphone at its top left when others are in the booth.
- **Microphone off mark:** a small crossed-out microphone after the name of anyone in the waiting room who can't be heard.
- **Line:** charcoal label in a 2px charcoal outline, no fill. For real actions that should not compete: Take another set, and, in the small size, Save photos only, Save video only and Leave.
- **Small:** 2.75rem minimum height and 0.5rem 1.125rem padding.
- **Hover:** red goes to #bf3a27, dark to #3b3835, light to deep cream, line fills with deep red and a photo white label, and the icon on links and submit buttons slides 3px right.
- **Active:** scales to 0.97.
- **Focus:** 3px charcoal outline, 3px away. This is the global focus style.
- **Disabled:** every button turns deep cream with soft charcoal text. The label says why, as in "Finishing your video".

### Text link
Medium charcoal with a 1px charcoal underline, 0.2em below, that thickens to 2px on hover. It is the quiet partner to a button, for going somewhere or trying again. Anything that saves, changes or clears something is a button. In the top bar it has no underline until hover or focus. Undo is an icon with a label, never underlined.

### Options
Picture-first radio cards for layouts on the create page, and frames, filters and ink colors in the editor.
- **Default:** deep cream, 0.9rem corners, a tiny real print of their own first photo in that frame, or a 6.75rem charcoal layout diagram, then the label.
- **Custom:** its diagram is the whole two by four, with the photos you get filled in and the rest outlined. Picking it shows two rows of small number cards, "Photos across" and "Photos down".
- **Hover:** #e2d6c1.
- **Selected:** photo white with a 3px inset red ring.
- **Focus:** 3px charcoal outline, 2px away. The native radio stays in place, invisible, over the whole card.

### Inputs
- **Style:** photo white, 2px charcoal border, 0.75rem corners, 3.375rem minimum height, 1.125rem text and a semi-bold label above. Placeholder text is #746c62.
- **Focus:** the global charcoal outline and a red caret.
- **Error:** deep red border, plus an alert icon and a charcoal sentence below that says what to do.

### Navigation
A single bar with the logo left and one or two actions right. Booth screens show the booth code and a small outline Leave button there instead; Leave hides while photos are being taken. At 44rem and below the homepage bar is only the logo, because the hero has both actions. The logo is live SVG text: charcoal "1 2 3" over a red, slanted "SMILE!".

### Opening a booth
`Opening` fills the page from the tap on "Open the booth" until the booth is on screen: a small strip whose photos come up from dark one after another, with "Getting your booth ready." It is the same on the create page and the booth page, so the move between them doesn't show. If it fails, the form comes back with the layout still picked.

### Split frame
The signature. `GroupFrame` is a 4:3 box with a place for each person and no gap. With two, the visitor's half is on the left and their friend's is on the right.
- Each place holds live video or a photo. Without one, a cut-paper person stands in.
- Halves crop their content to fill. Live video is mirrored.
- `GroupFrame` is the same photo for one to four cameras: one fills the frame, for a person alone or a group sharing it; two halves; one half plus two quarters; four quarters. People sit in the order they came in, the same on every screen.
- Six poses vary mood, lean, zoom and height so frames on one sheet do not repeat.
- Cursors: a hand on what you can press, an I where you can type, a grab hand on what you can drag, an arrow on the rest.
- Countdown and shutter cover the whole frame, across both halves.

### Cut-paper people
`Paper` stands in for anyone whose camera is off. There are six looks, each with fixed skin, hair, clothes and wall color, and four moods: smile, kiss, wink and laugh. They are flat shapes with simple line features and no outlines around the body.
- In the waiting room, the look follows the seat number.
- They fill any crop from a square 100-unit drawing and are hidden from assistive technology, so the person's name must appear as text.

### Printed sheet
`Sheet` is the finished-print object: theme paper, a layout of split frames and one printed line. Everything on it scales with its own width through container units, so a small preview and a large one are the same print.
- **Ground:** `--ground` is one flat color. `--art-top` and `--art-base` are SVGs pinned to the top and bottom. `--art-side` is a strip that repeats down the sheet a whole number of times: sprocket holes, ticket bites. Plain stripes are one tall piece instead, since repeats leave seams.
- **Cut:** where the photos lie is `cut` in `lib/booth.ts`: room above, below, beside and between them, and a card around each (`--photo-art`: a white border, a stamp). `paperOf` works out every position, and `carry` moves stickers to the same spot on the same photo when the frame changes. Front page turns photos black and white.
- **Printed lines:** each frame lists its lines in `lib/booth.ts` from the names and date, never the booth code: anyone who saw the photo could walk in. They shrink to fit and sit on clear paper. Names over 36 letters become "Mara & 5 more".
- **Type:** Anton (`--poster`), Bodoni Moda (`--serif`), IBM Plex Mono (`--mono`) and Pirata One (`--blackletter`) are for printed frames only, and load when a frame needs them.
- **Layouts:** one or two photos across and one to four down. One big one, Two up, Strip of three and Grid of six have cards of their own; Custom makes the rest. Three across is left out on purpose: with four people in each photo, faces get too small.

### The thirteen frames
Long cat, Smiley, Ribbon, Daisies and Stamps are simple, flat and bold: one idea each, made of the whole sheet, with the photos in a different place and size. The user picked them from drawn samples. New Year 2027 is a black and gold party card, after a photo card the user picked: falling foil confetti, a thin glowing line round each photo, the year in solid gold and balloons on both sides. It is the one frame with shading, because foil and balloons need light to read as gold.

Studio, Negative, Ticket, Front page, Boarding pass, Passport and Gingham. Each is a printed object people know, carried by its type and layout. None is a row of drawn motifs around the photos. All art is our own.

### Camera screen
One row: the whole group live, in the exact places and crops of the print, a huge count, and the real themed sheet filling up as photos are taken. On portrait screens the group sits on top with the count and sheet below, all in one view.
- **Start:** every photo waits at "Ready?" until anyone in the booth taps anywhere on their screen, Space or Enter included. The whole screen shows the hand cursor, and a red "Tap anywhere" label sits under the pose idea. One tap starts the count on every screen.
- **Count:** 1, 2, 3, SMILE!, always upward like the name. Numerals are charcoal Space Grotesk, clamp(5rem, min(23vw, 42dvh), 22rem), or clamp(min(8.5rem, 16dvh), 26vw, 15rem) on portrait screens. Words fill the column (27cqi), and "Smile!" is deep red at 29cqi, tilted -5deg.
- **Unexposed frames:** plain charcoal. A new photo develops from near black over 1.4s.
- **Shutter:** four sheets of cut paper (sage, beige, blush, then red on top) slap in from the corners and meet over the group, hold for a blink, then slide away from the shot. Under 1s in all. They are the same curved sheets that sit in the corners of the pages. The shot is then held until the next count. The homepage strip uses the same shutter. Never a drawing of camera parts.

### Reveal
The print and its video lie together like two photos on a table, with one column of text beside them. The print is in front, tilted -3deg, and always the larger object: it is sized by the height of the window (`--tall`, from the layout and the frame) and capped at 30vw. The video is the same print, moving, at 70% of its width, tucked behind its right edge and tilted 3deg. From 75rem up, the narrow layouts give the video more room (85% for a strip, 75% for two up), the pair and the text sit centered together, and the heading grows until it fills its line with its ticks. Every photo plays the clip of its own shot. A handwritten white label says which one moves. Tapping the video pauses it, and a round charcoal play mark shows only then. Under reduced motion it starts paused.

While the video is being made, its photos come up from dark over the time it needs. If it fails, that strip goes away and the error offers "Try again". On phones the pair is capped near half the screen height so the first button stays in view; a one-photo print has its video below it instead of beside it.

Every button keeps its color from start to finish: decorating is red ("Decorate your photos", then "Keep decorating"), saving is charcoal, saving just one is an outline. The deadline sits right under them in semi-bold. After saving, the deadline goes, and "Yours to keep." takes its place; changing the design brings it back. The text column starts at a fixed height, so buttons hold still while lines under them change. "Save photos only" and "Save video only" are small outline buttons side by side in the save group. They are there from the start, disabled until each file is ready, so nothing moves. When the text column is 32rem or wider the buttons form two columns and those two get icons.

"Take another set" is an outline button for the host, set apart from the save group. It opens a small photo-white dialog that names who hasn't saved and who is still decorating, with a charcoal "Keep these" first and focused. Nothing in it is red, because red means go ahead. It doesn't ask once everyone has saved. Guests are told in the waiting room that the last set was cleared. A reload brings people in the photos straight back to them.

The saved sheet is redrawn on a canvas by `lib/keepsakes.ts` at 1200px wide, upright and without a shadow. It draws the ground, art and lines from the page, so a new frame needs nothing there.

 People in a frame overlap by one pixel so the paper never shows between people.

### Editor
A full-screen `<dialog>` opened from the reveal by the "Decorate your photos" button. The print stands upright on cream; tools sit on photo white. Wide screens put the panel on the right. Portrait screens put it below the print, and a tall strip scrolls so faces stay big enough to decorate.
- **Tabs:** Frames, Stickers, Text, Filters. It opens on Frames, since this is the only place a theme is picked. Every print wears Studio until then. Semi-bold labels with a 3px red underline on the open one.
- Decorations go on the photos only, and the video takes just the frame. The screens don't explain this.
- **Stickers:** twelve flat die-cut shapes in `components/stickers.tsx`, each a silhouette with an 11-unit white edge and a few details on top. Same rules as cut-paper people: no shading, no fonts inside the drawing.
- **Lettering:** Caveat with a contrasting edge, in white, black, red, yellow or blue. Long text shrinks to stay on the print.
- **Filters:** seven old ways to make a picture, in `lib/looks.ts`. They remake the photo itself (detail, light, color, ink), never lay a tint over it, and faces stay easy to recognize. Each works on a whole photo, not on each person, 960px wide and off the page in a worker. The page and the saved file use the same result. They never touch the paper or the video.
- **Selection:** a dashed charcoal outline, a red round handle for size and turn, and five round tool buttons below. Dragging always has another way: tap the print, arrow keys, + and -, [ and ], or the buttons, whose tooltips name the keys. Undo also answers to Ctrl+Z and ⌘Z.
- **Cancel:** on the left of the top row, with Undo and Done on the right. It puts the print back to how it was when the editor opened, and asks first if anything changed. Escape keeps the work, like Done. Portrait phones and tablets have no room for the title, so it is only read out.
- Tiny prints in the Frames tab show the whole frame, scaled to fit a 4:5 box.
- Positions are hundredths of the sheet's width, with y counted from below the room at the top, so a design looks the same at any size.
- Tapping beside the print, or opening Frames or Filters, lets go of the selected item.
- **Scraps:** as the print finishes coming out, nine paper offcuts fly out from behind it once and drop off the table: cut-paper leaves and small round bits, behind all words and buttons. The heading's ticks draw themselves at the same moment. This is the only place either happens. No stars or generic confetti.
- Wide screens get the reveal's red corner and one set of ticks. Phones and tablets get neither.

### Seats
Four white photo prints on beige paper. An occupied seat shows live video, or a cut-paper person while the camera is off, with the name below. A vacant seat is sage, beige or blush with a handwritten guess at who is coming, such as "lola?". A new arrival drops in over 0.6s.

### Real prints
The homepage shows what five friends really made in the app, not drawings: their Long cat video in the hero, and their New Year 2027 photos with the video beside them, laid out like the photos screen. Cut-paper people are for anyone whose camera is off. The files are in `public/home/`.
- The hero reads "Squeeze [strip] in!": the strip falls between the two words, flattens them against the edges for a moment and rocks to a stop, then its tape sticks on. It takes 1.15s and plays once. At rest the words never cover a face. At 44rem and below the strip rises from below instead, and the words stack above it, with the sentence tucked beside "in!".
- Headlines are things people say around a photobooth ("Squeeze in!", "Who's missing?"), not three short sentences in a row.
- `Film` plays a print on a loop and pauses on a press. People who asked for less motion see the first picture and a play button.

## Do's and Don'ts

### Do:
- **Do** keep the visitor on the left and their friend on the right wherever a split frame appears.
- **Do** use charcoal (#1f1f1f) for text on Booth Red fields, and photo white for labels on Deep Red buttons.
- **Do** use `Paper` when a person has no camera picture.
- **Do** size everything on a printed sheet in cqi, so it scales with the print.
- **Do** give each theme a real printed object to be, and type that belongs to it.
- **Do** print names and the date where that object would have them.
- **Do** honor reduced motion. The build cuts every animation and transition to 0.01ms.

### Don't:
- **Don't** set cream or white text on Booth Red (#e65d48) below very large display sizes.
- **Don't** use red for body text on cream; it reaches only 3.07:1.
- **Don't** let theme colors reach buttons, inputs, headings or page backgrounds.
- **Don't** decorate a frame with rows of icons, or copy a template from Pinterest, Etsy or Canva.
- **Don't** put a gap, border or divider between the two halves of a frame.
- **Don't** use Caveat for headings, labels or controls.
- **Don't** add the lift shadow to page sections, inputs, options or ordinary buttons.
