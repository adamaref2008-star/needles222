# Needle

Your music at the top of the screen, for **Windows** and **macOS**.

- **Island**: a black pill at the top of the screen (around the notch on MacBooks). It shows the cover and live beat bars, and opens on hover into a player with Weather, Timer and Notes pages. It also pops up for volume, charging and headphone moments.
- **Lyrics**: synced lyrics in five styles (Lines, Big Words, Lens, Stars, Terminal) over five backgrounds (Black, White, Cover, Aura, Live).
- **Lock Screen**: when you're away while music plays, a full-screen player with a big clock. Double-click the cover for lyrics.
- **Desktop**: the album lives on your desktop as a Turntable, Sleeve, Aura, Lyrics or Live widget.
- **Beat Glow**: light around the screen edges that flares to the beat (Rim, Edges, Corners, Sides).
- **Keys**: soft, typewriter or bubble keyboard sounds, plus Michael, a keycap that types along with you.
- **Headphones**: shows in the island when they connect.
- **Wallpapers**: your desktop wallpaper becomes the album that's playing.
- **Face Unlock (beta)**: pauses the music when you walk away from the camera.
- **Sound**: a 5-band equalizer for the sounds Needle plays.

## Download

| You have | Download |
|---|---|
| Windows 10/11 | [Needle-Setup-1.0.0-x64.exe](https://github.com/adamaref2008-star/needles222/raw/main/downloads/Needle-Setup-1.0.0-x64.exe) (81 MB) |
| Mac with M1, M2, M3 or M4 | [Needle-1.0.0-mac-AppleSilicon.zip](https://github.com/adamaref2008-star/needles222/raw/main/downloads/Needle-1.0.0-mac-AppleSilicon.zip) (85 MB) |
| Intel Mac | [Needle-1.0.0-mac-Intel.zip](https://github.com/adamaref2008-star/needles222/raw/main/downloads/Needle-1.0.0-mac-Intel.zip) (91 MB) |

**Mac says “Needle Not Opened”?** That's normal for apps not registered with Apple. Follow the picture guide: [How to open Needle on your Mac](docs/how-to-open-on-mac.png).

Not sure which Mac you have? Apple menu → **About This Mac**: "Chip: Apple M…" means Apple Silicon, "Processor: Intel…" means Intel.

## Install

**Windows 10/11:** run `Needle-Setup-1.0.0-x64.exe`. You don't need admin rights. If SmartScreen appears, click *More info → Run anyway*; the app isn't code-signed.
Or run `Needle-Portable-1.0.0-x64.exe` without installing anything.

**macOS 12+:** unzip `Needle-1.0.0-mac-AppleSilicon.zip` (M1–M4) or `Needle-1.0.0-mac-Intel.zip` and drag **Needle** to Applications.
The app is ad-hoc signed but not notarized, so the first time either right-click it and choose **Open**, or run:

```bash
xattr -dr com.apple.quarantine /Applications/Needle.app
```

macOS will ask once for permission to control Spotify / Music (to read Now Playing), for Input Monitoring (Keys), and for Screen & System Audio Recording (Beat Glow).

## Where music comes from
- **Windows**: any app in the Windows media controls, including Spotify, Apple Music, Media Player and YouTube in Chrome, Edge or Firefox.
- **macOS**: Spotify and Apple Music.
- Lyrics come from [LRCLIB](https://lrclib.net). Weather comes from Open-Meteo.

## Develop

```bash
npm install
npm start
```

Build everything (Windows installer, portable exe and both Mac zips):

```bash
./scripts/build-all.sh
```

On a Mac you can also run `npm run build:mac`, and on Windows `npm run build:win`.
