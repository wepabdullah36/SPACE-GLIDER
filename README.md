# SPACE-GLIDER

A browser space game by **Abdullah Imran**. Tap to thrust your ship through energy gates, then take it across five worlds, twenty levels and five game modes.

The original one-file game is still here: play it as **Classic Flight**, or open `legacy/original.html`.

## New features
Five ships with customisation and upgrades · 20 levels in 5 worlds · Endless, Time Trial and Survival modes · hull, fuel, checkpoints, combos and power-ups · missions, daily challenges and rewards · shop, achievements, trophies, leaderboard, profiles and statistics · pause, settings, music, touch and gamepad controls. Full list: [FEATURES.md](FEATURES.md).

## Controls

| Action | Keyboard | Mouse / touch | Gamepad |
|---|---|---|---|
| Thrust | Space, W, ↑ | Click / tap anywhere, or THRUST button | A |
| Descend (steering scheme) | S, ↓ | ▼ button | D-pad / stick down |
| Pause | P, Esc | ❚❚ button | Start |

Choose the scheme in **Settings**: *Tap to thrust* (original), *Hold to thrust*, or *Up / down steering*.

## Installation and running locally
No build step and no dependencies.

```bash
git clone https://github.com/wepabdullah36/SPACE-GLIDER.git
cd SPACE-GLIDER
git switch checkpoint-x-space-glider-upgrade
```

Open `index.html` in a browser, or serve the folder: `python3 -m http.server 8000` and visit <http://localhost:8000>. Any static host (GitHub Pages, Netlify) works.

## Project structure

```
index.html            page shell and HUD
css/style.css         interface and responsive layout
js/data.js            ships, worlds, levels, missions, shop data
js/storage.js         profiles and validated localStorage saves
js/progress.js        rewards, unlocks, leaderboard, shop rules
js/engine.js          game simulation (no DOM; testable in Node)
js/render.js          canvas graphics and particles
js/audio.js           synthesised effects and music
js/input.js           keyboard, pointer, touch, gamepad
js/ui.js              menu screens
js/main.js            game loop and HUD
legacy/original.html  the original game, unchanged
tests/                unit and browser tests
```

## Testing
`node --test tests/unit.test.js` and `node tests/e2e.js` (needs Playwright). Details: [TESTING.md](TESTING.md).

## Known limitations
- No backend: leaderboard, profiles and progress live in this browser only. Clearing site data erases them (use Settings → Export to back up).
- Saves can be edited by the player, so scores are not tamper-proof.
- Daily challenges and rewards follow the device clock.
- Tested in Chromium (including emulated phones and a tablet), not on physical devices, Safari or Firefox.
- Sound was checked as being generated, not judged by ear; the gamepad was tested with a simulated controller.
- Level difficulty was tuned with an autopilot and needs human play-testing.

## Space weather
In Levels, Endless and Survival, a warned event hits every so often: asteroid storm, meteor shower, cosmic radiation, solar flare or space fog.

## Install and deploy
Served over HTTPS, the game can be installed and plays offline after the first load. To deploy: in GitHub set Settings → Pages → Source to **GitHub Actions**, then push. If the `github-pages` environment rejects your branch, merge into `main`.

## Credits
- Original game and design: Abdullah Imran ([@wepabdullah36](https://github.com/wepabdullah36))
- Hackathon upgrade (Checkpoint X Lineage): Abdullah Imran, developed with Claude (Anthropic's AI assistant)
- Graphics are drawn in code and audio is synthesised; no third-party assets or libraries are shipped.
