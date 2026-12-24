# PIXEL KOMBAT 3 — Assets

Everything you see and hear in PIXEL KOMBAT 3 is **original and generated at runtime** — the game ships with no
external image, font, sprite or audio files, so there are no third-party licenses to worry about and nothing to
download before playing.

| Folder | What normally lives here | How the game provides it |
| --- | --- | --- |
| `characters/` | fighter sprites, portraits, animation sheets | `js/animPoses.js` + `js/animDraw.js` + `js/animation.js` paint 8 original fighters as skeletal pixel-art poses onto cached offscreen canvases (idle, walk, run, jumps, crouch, punches, kicks, block, hit, fall, get-up, win/lose, intro, specials). Character-select / VS portraits are rendered with `renderPortrait()` / `drawPreview()`. |
| `stages/` | parallax stage layers | `js/stages.js` generates 6 arenas (layered parallax, animated ambience, lighting, weather) once per stage and caches the layers as bitmaps. |
| `backgrounds/` | menu / UI backdrops | Menu, mode and select screens use CSS gradients + the live attract-mode fight rendered on the canvas behind the UI. |
| `effects/` | particle sprites, hit sparks | `js/particles.js` renders pooled procedural particles (hit sparks, blocks, parries, dust, fire, slashes, lightning, confetti, afterimages). |
| `sounds/` | SFX files | `js/audio.js` synthesises every sound effect (punches, kicks, blocks, parries, specials, KO, UI blips, fighter voices as formant/noise bursts) with the Web Audio API. |
| `music/` | music tracks | `js/audio.js` runs a small step sequencer with original chiptune/synth compositions for menu, select, versus, practice, each stage, the boss and results. |

These folders are kept as placeholders for anyone who wants to swap in recorded assets later; the game itself
never fetches them, so the whole project runs offline from any static file server.
