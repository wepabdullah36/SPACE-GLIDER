# Testing

## Run
```bash
node --test tests/unit.test.js     # Node 18+, no packages
node tests/e2e.js                  # needs Playwright + Chromium (testing only)
```
`SHOTS=folder` saves screenshots; `URL=http://localhost:8000/index.html` tests a served copy.

## Results (23 December 2026, Linux, headless Chromium)
- Unit: **22 passed, 0 failed**
- Browser: **21 passed, 0 failed** from `file://`; no page errors or failed requests

Browser checks cover: menu pages; Classic mouse/key thrust, scoring, crash, best score, retry; pause/resume; settings persistence; steering, hold and simulated gamepad; tone generation and mute; five worlds; shop/hangar purchases; finishing level 1; checkpoint and revive restarts; Time Trial and Survival; daily reward, profiles, export/import/reset; corrupted save; layout and thrust on emulated iPhone 13 (portrait, landscape) and iPad; the original copy.

## Limits of these tests
- The all-levels unit test switches collisions off: it proves goals, checkpoints and wins work, not that a person finds each level fair.
- Not tested: physical phones/tablets, Safari, Firefox, real gamepads, audio by ear, frame rate on low-end hardware.

## Manual checklist before submitting
- [ ] Play one run in each mode on your phone
- [ ] Listen to music and effects; adjust volumes
- [ ] Play a few later levels (13–20) and judge difficulty
- [ ] Open in Firefox and Safari if available
