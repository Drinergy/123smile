<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/design/logo-on-dark.svg">
    <img src="docs/design/logo.svg" alt="1 2 3 SMILE!" width="280">
  </picture>
</p>

<p align="center"><strong>Squeeze in! A photobooth for everyone who's not in the same room.</strong></p>

![The homepage: a strip of five friends, in a frame shaped like a long cat, standing between the words Squeeze and in](docs/screenshots/home.webp)

You know the photobooth at the mall. Everyone squeezes in, nobody is ready, somebody blinks, and you fight over who keeps the strip.

**1 2 3 SMILE! is that, for people who can't squeeze into the same booth.** Your best friend who moved away. Your sister on the night shift. Lola, who is still looking for the camera button. You each open the same link wherever you are, and you come out with one strip that has all of you in it.

It isn't a video call with a screenshot at the end. You see and hear each other live, so you can agree on a pose, argue about it, and do it wrong together. One tap starts the countdown on everyone's screen, and nobody has to say "wait, did you take it?"

## How a booth goes

### 1. Get everyone in

Open a booth, pick a layout or make your own with up to eight photos, and send the link. There's room for four. While you wait, the empty seats wonder who's missing.

![The waiting room with three friends inside and an empty seat marked "lola?"](docs/screenshots/waiting.webp)

### 2. Strike a pose

Fix your hair, make a plan, then anyone taps to start. 1, 2, 3, smile! Camera shy? Leave it off and a paper double poses for you.

![The camera screen, with four people in one frame and an empty strip waiting to be filled](docs/screenshots/camera.webp)

### 3. Look at you all

The strip is the same for everyone, but the decorating is yours. Pick from thirteen frames, from a very long cat and a sheet of postage stamps to a cinema ticket and a front page. Then add stickers, whatever you want to write on it, and a filter that remakes the photo: an old coin booth, a home video, a 2003 digicam, a 1974 album. Your sister can't veto your stickers. She has her own copy.

![The finished strip beside the words "Look at you all"](docs/screenshots/reveal.webp)

You go home with two things: **the photos**, and **a video of the same strip where every shot moves**, so you also keep the three seconds before each pose fell apart.

## What stays in the booth

There are no accounts, and no gallery of your faces on a server somewhere. Photos and video pass straight between the people in the booth and live only on their open pages. When everyone leaves, they're gone.

So save your strip before you go. The booth will remind you.

The link is the key: anyone who has it can walk in while there's room, though nobody can take your place or act as you. Send it only to people you'd squeeze in with.

---

<details>
<summary><strong>Run your own booth</strong></summary>

<br>

You need Node.js 22.18 or newer.

1. Create a [Supabase](https://supabase.com) project and run each file in [`supabase/migrations`](supabase/migrations), oldest first, in its SQL Editor.
2. Copy `.env.example` to `.env.local` and add the project URL and publishable key.
3. Run `npm install`, then `npm run dev`, and open http://localhost:3000.
4. To deploy, import the repo in [Vercel](https://vercel.com/new) and add the same two variables before the first build. `vercel.json` runs the site in Singapore, so change that to the region nearest your database. Phones need the deployed site, because browsers only allow the camera over `https`.

No Supabase project yet? `npm run standin` plays one on your computer. `.env.example` has the values for it.

Some strict networks, such as offices and schools, block direct connections between browsers. The booth says so, and another Wi-Fi or mobile data usually helps.

**Checks:** `npm test`, `npm run typecheck`, `npm run build`, and `npm run test:browsers`, which takes photos with several real Chrome windows

</details>

<details>
<summary><strong>How it's built</strong></summary>

<br>

- **Next.js** serves the pages.
- **WebRTC** carries the live video, voices, photos and clips between browsers.
- **Supabase** keeps the booth's code, names, layout and countdown, and helps the browsers find each other. A booth lasts 24 hours.

[PRODUCT.md](PRODUCT.md) has the product decisions and [DESIGN.md](DESIGN.md) the design system.

</details>
