# 1 2 3 SMILE!

A little photobooth for people, wherever they are.

Open a booth, send the link, and take photobooth pictures together from different places. Everyone sees and hears each other live, one tap starts the countdown for all, and each person decorates and saves their own copy.

## What it does

- **Up to six people**, or just one.
- **Four layouts:** one big photo, two up, a strip of three, or a grid of six.
- **Twelve frames**, plus filters, stickers and text. Everyone decorates their own copy.
- **A picture and a video.** The video plays each shot inside the same frame, without sound or decorations.
- **No accounts.** The booth code is the invitation.

Photos and video stay in the browsers of the people in the booth. They never reach a server, and they are gone once everyone closes the page, so save before you leave.

## Run it

You need Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without any keys, booths work between tabs of one browser, which is enough for trying it out.

### Connect other devices

1. Create a [Supabase](https://supabase.com) project.
2. Run the SQL in [`supabase/migrations`](supabase/migrations) in the project's SQL Editor, or use `npx supabase link` and `npx supabase db push`.
3. Copy `.env.example` to `.env.local`, fill it in, and restart the dev server.

| Variable | Needed | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Publishable key, never the secret key |
| `CLOUDFLARE_TURN_KEY_ID` | No | TURN key ID |
| `CLOUDFLARE_TURN_KEY_API_TOKEN` | No | TURN key secret. Keep it on the server |

Without the TURN key, people on strict networks may not be able to connect to each other.

Browsers only allow the camera on `localhost` or over `https`, so test phones on a deployed site.

## Deploy

Import the repo in [Vercel](https://vercel.com/new) and add the variables above before the first deploy. The `NEXT_PUBLIC_` ones are read at build time, so redeploy after changing them.

## How it works

- **Next.js** serves the pages.
- **Supabase** holds the booth: its code, names, layout and countdown. It also passes the messages browsers need to find each other. Booths stop working after 24 hours, and old ones are deleted when someone opens a new booth.
- **WebRTC** carries the live video, voices, photos and clips straight between browsers.

| Folder | What's there |
|---|---|
| `app/` | Pages, styles and the route that hands out relay credentials |
| `components/` | The booth, camera screen and editor |
| `lib/` | Booth rules, calls, photo sharing and making the files to save |
| `supabase/migrations/` | The database |

[PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md) cover the product decisions and the design system.

## Checks

```bash
npm test
npm run typecheck
npm run build
```

## Known limits

The booth code is the only key. Anyone who has it can join, and someone technical could pose as a person in the booth or change its state. Share links only with people you trust.
