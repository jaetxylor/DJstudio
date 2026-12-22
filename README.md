# DJstudio
Hackathon DJ Studio and 3D env

**Phase DJ Studio**

Practice transitions on a two-deck mixer and host a private set for two listeners. Phase uses the Next.js App Router on Vinext, a Cloudflare Worker and D1.

## Run locally

Use Node.js 24 (minimum 22.13), npm and a recent browser. Run these commands from the repository root. The build generates the local Wrangler configuration. Apply each migration once, in order, for a fresh local database.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_misty_vertigo.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_yummy_newton_destine.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_wakeful_gravity.sql
npm run dev
```

Open [localhost:5173](http://localhost:5173). For subsequent sessions run `npm run dev`. Use localhost or HTTPS for audio worklets. Audio starts on a user gesture. To try multiplayer locally, open the invite in two other browser tabs on the same computer. A localhost link on another device points to that device.

## Verify

Install FFmpeg on your PATH for the audio tests. In a POSIX shell, run

```sh
./node_modules/.bin/tsc --noEmit
PHASE_TRACKS=public/music node --test scripts/*.test.mjs
```

Tests cover invite links, room lifecycle and capacity, audio delivery, Vibe Cam, playlist imports, recommendations and camera geometry. Room tests run the actual route against in-memory SQLite with the supplied migrations.

## Mix and invite

1. Select **Start lesson**, play A, sync B, play B and slide the crossfader toward B.
2. Load studio tracks on both decks and select **Go live**. Share **Copy invite** or the six-character code. Each guest opens the invitation, enters a display name, picks an avatar, outfit colour and signature dance, and taps **Join & listen**. **Join room** also accepts a pasted link.
3. Keep the DJ tab open and in the foreground. Mobile app switching may pause audio. Return to the tab to resume. The DJ can lock or unlock the room, mute reactions and remove guests. Each listener has personal camera, volume, visual intensity and audio-only controls.

The browser sends the actual post-fader stereo mix in 400 ms blocks. Guests join near the latest block with their own jitter buffers. Lighting and cues travel with the mix. The relay keeps eight packet slots. Host and guest sessions have separate credentials. Ending a set clears guests and frames. Rooms expire after ten minutes without host audio or a heartbeat. Guest slots expire after 30 seconds of inactivity.

## Music and visuals

- Four original instrumentals are included. Their synthesis scripts live in `scripts/music`. Artist names and popularity rankings are illustrative.
- **Music sources** saves links for Spotify, SoundCloud and YouTube Music. For Spotify, link a playlist by URL or URI. Use **Paste tracks** for one `Artist - Title` per line or **Import track list** for Playlist1.json or a CSV. Phase automatically matches songs to private audio already in your library by artist and title. To mix without a track list, select **Add audio files** and choose your own playable files.
- Tap **A** or **B** by a song to choose a file once and load it, or **Load A + B** to cue the first two distinct ready tracks in order. Pause a deck before replacing it. Audio added directly to a playlist stays in this browser for private practice. Session imports disappear on reload. Removing a playlist deletes its own copies and leaves other sources intact.
- A Spotify link does not sign in or stream music in Phase. To mix streams with Premium, choose your playlist inside [supported DJ software](https://support.spotify.com/sg-en/article/dj-integration/) or use [Mix in Spotify](https://support.spotify.com/sg-en/article/mixed-playlists/) on a playlist you created. These play separately from Phase and stay out of live rooms.
- **Up next** recommends studio tracks and permitted local files by tempo, key, genre, energy and vocal language. Edit tags to correct missing data. The on-device regression model uses authored transition examples and up to 48 feedback patterns. Links, playlist exports and track names are excluded from model inputs. **Reset learning** clears feedback.
- Orbit and Midway interpret Zouk Singapore and MARQUEE Singapore. Each uses two generated views with limited parallax. Prism uses one. See `app/projection.js` for camera geometry. Free camera uses a procedural WebGL2 scene. The default views support software rendering. See [avatar credits](public/models/CREDITS.txt). In fullscreen, tap to reveal **Show** for the DJ or **Dance** for a guest.
- Neon Club, Rooftop, Beach, Forest and Space are walkable. The DJ picks one under **Show controls**, also mid-set, and every guest follows. Guests walk with WASD, the arrow keys or by tapping the floor. Shift runs, dragging looks around. The DJ avatar stays at the decks, but the DJ can roam with the **Walk** camera. These rooms need WebGL2. The code is in `app/world`; `map.js` holds walls and coordinates.
- **Vibe Cam** under **Show controls** needs two guests who are not muted. Each gets a private prompt for ten seconds. If both accept, their avatars go on the big screen and can high five by tapping within 0.6 of a beat of each other. Otherwise the screen shows the DJ, and nobody is told who declined. Either guest can step off, and the next round opens a minute after the last one started. Phase's older venues and audio-only mode show a small picture card instead of the big screen.

## Deployment

[Phase DJ Studio](https://phase-dj-studio.jaetxylor.chatgpt.site) checks `jaetxylor/DJstudio` on the hour, Singapore time. Push to `main` or merge a pull request into `main` to include it in the next check. Feature branches and unmerged pull requests stay off the live site.

The release job compares the latest `main` commit with the [deployed revision](https://phase-dj-studio.jaetxylor.chatgpt.site/phase-release.json). If they differ, it checks TypeScript, runs the test suite, builds the app and verifies the commit again. It skips unchanged revisions and leaves the last working build live if a check fails. Several changes within an hour ship together. If a check fails, push the fix to `main` for the next check.

The schedule is managed in Sites. This repository contains the local `DB` binding. Site identity, deployment credentials and live room data stay outside GitHub. Append new migrations and keep existing migrations unchanged.

To publish independently, configure a Worker with a persistent D1 database bound as `DB`, apply the migrations to that database and serve the built app and its room API together over HTTPS. Set the public invite origin in `app/invite.js` to your own URL and update the expected URL in `scripts/invite.test.mjs` before building. Static hosting alone cannot run the room API.
