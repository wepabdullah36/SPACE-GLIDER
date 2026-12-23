# Changelog

## Original (before the Hackathon)
Starting point: commit `861eb0dbe5a996f325d3b54d0abc77bc77e2a670`, tag `checkpoint-x-starting-point`.

A single `index.html` with: tap/click/Space thrust, gravity, magenta gates, one-hit game over, score and best score (`spaceGliderBest`), starfield, orange thrust particles, three sine-wave sound effects, start and game-over screens.

## Checkpoint X Lineage Hackathon development
Everything below is new, on branch `checkpoint-x-space-glider-upgrade`. Commit dates are in `git log`.

### Added
The 40 features listed in [FEATURES.md](FEATURES.md), unit and browser tests, and documentation.

### Kept
- Classic Flight uses the original gravity (0.4), thrust (-8), gap (200), speed (3), gate width (80), one-hit rule and one point per gate.
- Original ship shape, colours, beep pitches, titles and "ABDULLAH IMRAN" branding.
- An existing `spaceGliderBest` score is carried into the new save.

### Changed from the original
- Code is split into CSS and JavaScript modules; the original file is preserved as `legacy/original.html`.
- The game runs at a fixed 60 steps per second, so 120/144 Hz screens no longer play faster.
- START MISSION now opens mode selection.
- Thrust fires when the pointer is pressed, not on click release.
- The star-trail canvas effect is replaced by layered animated backgrounds.
- Small screens are scaled to show more of the course.
