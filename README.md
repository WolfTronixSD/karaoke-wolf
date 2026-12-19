# 🐺 Karaoke Wolf

A silly, sparkly karaoke app that actually helps you get better at singing.
Pick a song, turn on your mic, and follow the glowing notes.

It runs entirely in your browser: no server, no account, no install.

## What's inside

**Singing**
- A scrolling **pitch lane** shows every note as a bar. Your voice is the glowing trail, so you can see if you're too high or too low.
- Live **"higher / lower" arrows** when you drift off the note.
- **Karaoke lyrics** that fill in syllable by syllable, with a **bouncing wolf** that hops along the pitch dots above each word.
- Visual cues: pitch dots (higher dot = higher note), hold lines on long notes, 🌬️ breath marks, and countdown dots before each line.
- Every note is scored Perfect / Great / Okay / Miss, with combos and a hype meter. Fill it up for **HYPE MODE** (double points).

**Learning**
- **Coach Wolf** comments live ("a little flat, like a pancake 🥞") and gives tips at the end: whether you sing flat or sharp, how you did on long, high and low notes, and which line to practise.
- **👂 Listen** plays the whole song sung for you (no scoring), and **🔊 Hear line** sings just the current line, so you can learn the tune before you try. Pick the guide **Singer**: 🐺 Wolfie (warm), ✨ Aria (bright, clear), 🎸 Rocco (deep rock, an octave down) or 🎹 a plain synth.
- **Loop line** + **tempo** slider (50–130%) to drill the hard bits. Tap any line in the lyric sheet to jump there.
- **Key** buttons move a song into your range. The guide melody and band volumes are adjustable.
- **Record** your voice together with the music. Every take is saved on your device in **🎧 Takes**, where you can play, download or delete it.
- **Tune Mode** (Voice Lab): pick any note on the keyboard, hear it, then slide your voice onto the target line and hold it in the green band. Has a drone for constant reference and a scale-climb drill.
- **Voice Lab**: a tuner, a range finder (with a just-for-fun voice type), and **Match the Note**, an ear-training game.
- Settings for difficulty, octave forgiveness, headphones mode and an "Echo Wolf" reverb on your voice.

**Progress + practice**
- **📈 Progress** saves every scored song on your device: a day streak, a 5-week practice calendar, an accuracy-over-time chart per song and your recent runs.
- **☀️ Warm-up of the Day**: a fresh set of four vocal exercises every day, in your range. Practising (a scored song, a locked note in Tune Mode, a matched note) keeps your streak going.
- **Long-note feedback**: Coach Wolf listens to every long note and tells you if it was rock steady, had vibrato 🌊, wobbled, or ran out of air before the end.
- **Mic delay test** (Settings): plays a few clicks and measures how late your voice reaches the mic (Bluetooth headphones add a lot), so scoring lines up with your voice.
- The screen stays awake while a song plays.

**Party + sharing**
- **👥 Party mode**: two singers share the mic and take turns line by line (in duets, each sings their own part). Live scoreboard and a winner at the end.
- **📺 TV view** (key T): giant lyrics only, fullscreen, for singing to a room.
- **🖼 Share card**: a picture of your score, grade and streak to save or send.
- **📤 Share** (top bar) sends the app link, and **📣 Share score** sends your result, through the phone's share sheet (or copies it).

**✏️ Song Maker**
- Type the words, pick a note length, and tap a key for each syllable. The band is generated automatically. Try it, save it, and find it under **✏️ My songs**. Your songs stay on your device.

**Bells & whistles**
- Soundboard: howl, air horn, applause, ba-dum-tss, boing, crowd "ooh" (keys 1–6)
- Disco lights, confetti, emoji floaties, 27 badges to unlock, personal bests

## Songs

All songs are public domain or Karaoke Wolf originals (with some wolf-themed rewrites):
Twinkle Twinkle, Mary Had a Little Wolf, Are You Sleeping Brother Wolf, Howl Howl Howl Your Song,
Happy Howl-day, Old MacDonald Had a Wolf, plus originals *Howl at the Moon*, *My Cat Thinks He's a Wolf*,
*Pizza at Midnight*, the minor-key waltz *Lonely Moon*, the super fast *Zoomies!*,
the call-and-response duet *Howl Back at Me*, the sea shanty *What Shall We Do With a Sleepy Wolf?*, five original modern rock songs (*Full Moon Riot*, *Static Heart*, *Run With the Pack*, *Neon Fangs*, *Thunder in the Garage*) with a distorted-guitar rock band, and the *Wolf Warm-Up*.

Adding a song is easy: add an entry to [`js/songs.js`](js/songs.js). Each lyric line is a list of
`syllable:Note/beats` tokens, for example `'Twin-:C4 kle:C4 twin-:G4 kle:G4 lit-:A4 tle:A4 star:G4/2'`.
The backing band (chords, bass and drums) is generated from the melody automatically.
Start a line with `[A] `, `[B] ` or `[AB] ` to make a duet, and add `mode: 'minor'` for a song in A minor.

## Offline + install

Karaoke Wolf works offline once you've opened it. On a phone, use **Add to Home Screen**
(or **Install** in Chrome/Edge) to get it as an app with its own icon.

## Run it

Open `index.html` through any static web server, for example:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

The mic needs `localhost` or `https`. Headphones give the most accurate scoring.

## Test

A Playwright smoke test opens every screen and song, sings a song with a fake
microphone to check scoring, checks phone layouts and offline mode:

```sh
python3 -m http.server 8123 &
npm install --no-save playwright && npx playwright install chromium
node tests/smoke.mjs http://localhost:8123/
```

It also runs on every pull request (`.github/workflows/test.yml`).

## Deploy

The included GitHub Actions workflow publishes the app to GitHub Pages on every push to `main`.
Turn it on once in **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| R | Restart |
| L | Loop current line |
| ↑ / ↓ | Key up / down |
| 1–6 | Soundboard |
| D | Disco lights |
| Esc | Close / back |

Shortcuts are ignored while a dialog is open or when Ctrl/Cmd/Alt is held, so browser shortcuts like reload still work.
