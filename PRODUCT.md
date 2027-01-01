# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js on Vercel, and Supabase for the booth only: its code, names, layout, countdown and how browsers find each other (`supabase/migrations/`). Photos, video and voices go straight between browsers and never reach a server. There is no relay for networks that block that, because the free ones ask for a payment card; the app tells people who can't be connected. Decided by the user. Both must fit their free plans. Keys go in `.env.local`, see `.env.example`.

## Users

Friends, family and couples who are in different places and want to take photobooth pictures together. One person creates a booth and shares an invite link; the others join from their own devices. It also works for one person alone, or a group in front of one computer's camera.

## Product Purpose

1 2 3 SMILE! is an online multiplayer photobooth: "A little photobooth for people, wherever they are." Success is a group finishing a session with a photo strip they made together and downloaded.

## Positioning

People on separate devices capture together, and everyone's captures are combined into one shared photobooth layout.

## Operating Context

The core flow:

1. Create a booth, or join one with an invite link.
2. Wait for friends or family to join, or start right away with one camera.
3. Capture photos together from separate devices, while the booth also records video of everyone posing.
4. Combine everyone's captures into a shared photobooth layout.
5. Customize the final photo strip.
6. Download the finished memory: every person gets both the photo strip and the video.

## Capabilities and Constraints

- Up to 4 people per booth.
- No accounts. The invite link is all a guest needs. Each tab gets a secret of its own, and the database checks it, so nobody can act as someone else. The browser remembers the last booth someone stepped into (its code, that id and secret, and which set they had photos of, never a picture), so closing the browser doesn't cost them their place. Leaving the booth erases it.
- The person who opened the booth starts the photos. While they are out, someone else inside can, so a booth is never stuck.
- Photos and clips are only in the open page's memory. Closing the booth, the tab or the browser erases them, so people must save first, and the app asks before they leave unsaved. Decided by the user. The booth itself (names, no pictures) is deleted after 24 hours.
- Each browser gets everyone's full-size photos and clips, and keeps what it saw live as a spare for anyone whose own never arrive.
- Works responsively across screen sizes and needs camera access on each device.
- The moodboard shows these options as direction, not a fixed feature list: layout when creating a booth; frames, stickers, text and filters in the editor.
- The host picks only the layout. Each person picks their own frame (theme) while decorating, after the shoot and before saving. Decided by the user, instead of the moodboard's theme picker on the create screen.
- Nobody gets rushed: each photo's countdown starts only when someone taps, and anyone in the booth can. Decided by the user.
- People in a booth hear and see each other live, in the waiting room and while the photos are taken, so they can match their poses and agree on when to start. Decided by the user. Everyone can mute their own microphone on every screen. Built in `lib/call.ts`; the browsers find each other through Supabase.
- Everyone can turn off their own camera at the door, in the waiting room and before each photo. The others then see their paper double. Decided by the user.
- There is no capture mode to choose. As in mall photobooths, every session ends with a photo copy and a video copy, ready to save as soon as the pictures are taken.
- Themes should be specific and varied, not generic patterns.
- Each person decorates their own photos with a frame, stickers, text and filters. The video takes only the frame. It is the strip itself, with every photo playing the clip of its own shot (about 5.5 seconds). Decided by the user.
- The saved video has no sound, and voices are never recorded. Decided by the user.
- Someone who drops while the photos are taken stays in the ones already taken. The others' browsers keep what they saw of them, and a paper double fills in after that.

## Brand Commitments

- Name: 1 2 3 SMILE!
- The user's moodboard is the binding visual reference: `docs/design/moodboard.webp`. It is creative direction, not a rigid template; a polished, responsive, functional product outranks recreating the mockups.
- Direction: Swiss editorial meets analog photography. Minimalist, playful, witty and modern, not childish.
- Palette: Cream #F5F0E7, Charcoal #1F1F1F, Red #E65D48, Beige #D9B98B, Sage #A9B8AA.
- Type: Space Grotesk (headings), DM Sans (body), Caveat (accents).
- Strong typography, generous whitespace, asymmetric layouts, and photobooth details: film strips, contact sheets, flash, countdowns, photo reveals.
- Avoid generic AI-looking UI, excessive gradients, glassmorphism and unnecessary decoration.
- Voice, from the moodboard: "Grab a snack, fix your hair, or just wait." The homepage says "Squeeze in!" and "Who's missing?" instead of the moodboard's "You're here. I'm there. Let's take a picture." and "Good pics. Bad poses. Great memories.", which the user found generic.

## Evidence on Hand

- `docs/design/moodboard.webp` is the reference. The logo as a file: `docs/design/logo.svg`, and `logo-on-dark.svg` for dark backgrounds.
- The people shown in it are mockup imagery, not confirmed as cleared for use on the site.
- `public/home/` holds real photos and videos the user made in the app with friends, for the homepage. Decided by the user, instead of illustrations. The user confirmed on 2027-01-01 that everyone in them agrees to be on the public site and repository.
- No testimonials, usage numbers or press exist. Do not invent them.

## Product Principles

- The camera experience is the main focus.
- Fun, not complicated: keep every step clean and intuitive.
- Motion has a purpose: subtle transitions and satisfying interactions.
- The visual identity stays consistent across all screens.
- Designed for making memories: the session ends with something worth keeping.
