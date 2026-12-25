# CLAUDE.md - Sky Typer

## Quick Reference

- **Stack**: Svelte 5 (runes) + Vite 8 + TypeScript
- **No framework**: Plain Svelte, not SvelteKit (single-page game, no routing)
- **Dev**: `npm run dev` (localhost:5173)
- **Validate**: `npm run validate` (types, lint, format, tests)
- **Build**: `npm run build` (static output to dist/)

## Hosting

- Own tailnet port (added 2026-12-09): https://shady-mac-mini.taila545c3.ts.net:8455 (tailnet only;
  `tailscale serve --bg --https=8455 http://127.0.0.1:5601`). Springboard tile under Kids (springboard#21).
- Also inside the Tater Tot Academy hub: https://shady-mac-mini.taila545c3.ts.net:8453/sky-typer/
  (`tailscale serve --bg --https=8453 --set-path=/sky-typer http://127.0.0.1:5601`). `base: "./"` in `vite.config.ts`
  makes the build work at both the root and that path. Both mappings point at the same server, so one deploy updates both.
- Deploys and the LaunchAgent use devkit (`~/Documents/development/projects/devkit`, private; its tools
  are on PATH in `~/.local/bin`). Moved onto it 2026-12-07.
- `npm run deploy` builds and runs `deploy-static sky-typer`, which copies `dist/` to `~/Sites/sky-typer/`
  and prints the bundle name. Hard-reload after; compare that bundle name (`assets/index-<hash>.js`)
  with `curl -s http://127.0.0.1:5601/`.
- LaunchAgent `com.webdevmario.sky-typer` (template in `scripts/launchd/`) runs devkit's `serve-spa` on
  127.0.0.1:5601 for `~/Sites/sky-typer`. Install or reinstall after changing the template:
  `install-agent com.webdevmario.sky-typer`.
- Logs: `~/Library/Logs/sky-typer/serve.log`.

## Project Structure

```
src/
  App.svelte              # Root - composes all screens
  app.css                 # Global CSS variables and base styles
  lib/
    stores/game.svelte.ts      # Game state (falling words mode)
    stores/training.svelte.ts  # Training mode state (separate store)
    components/                # Game UI components (screens + reusable)
    components/training/       # Training mode components
    data/words.ts              # Word pools per level + level names/badges
    data/difficulty.ts         # Difficulty presets (fall speed, spawn, misses, word count)
    data/training-lessons.ts   # Training stages, lessons, word lists, keyboard maps
    data/training-config.ts    # Training thresholds, badges, WPM labels
    utils/helpers.ts           # Scoring, grading, audio, high scores and custom words
    utils/storage.svelte.ts    # Saving on this device, and whether it worked
    types.ts                   # Shared TypeScript interfaces
```

## Code standards

Rules: `~/Documents/claude/projects/code-standards/core.md`. `npm run validate` runs types, lint, formatting and tests; it passes
before every commit, and GitHub runs it plus the build on every PR. Oxlint checks the code; ESLint is only here for the Svelte
templates. Tests sit next to the file they cover.

## Key Patterns

- Save and read through `utils/storage.svelte.ts`, never `localStorage` directly. A browser can refuse to save, and that must
  never stop a game: `writeJson` returns false and `SaveNotice.svelte` tells the player.
- `at(list, i)` for an item that has to be there (it throws if it isn't); a plain `list[i]` can be undefined.

- Game and training have separate stores (`game.svelte.ts` and `training.svelte.ts`)
- Both stores use the same closure pattern with Svelte 5 runes
- Components read state via getters (`game.score`) and call actions (`game.startGame()`)
- Reactive files use `.svelte.ts` extension (required for runes outside components)
- Styles are scoped per component; global vars in `app.css`
- Audio is procedural via Web Audio API (no audio files)
- Persistence via localStorage: `skytyper_hs` (high scores), `skytyper_cw` (custom words), `skytyper_training` (training progress)
- Avoid `new Date()` in `.svelte.ts` files (linter requires SvelteDate) - use helpers instead

## Style Rules

- Design: `~/Documents/claude/projects/design-md/core.md` + `styles/arcade.md` (this app is the reference for that style).
- Do not use em dashes anywhere. Use regular hyphens/dashes instead.
- Fonts: Fredoka (UI), Lilita One (titles), Nunito (secondary text)
- Target audience includes children (ages 7-10) - keep UI friendly and rewarding

## Game Flow

Start Screen -> Level Transition (1.8s) -> Game -> Level Up -> ... -> Win/Game Over

- ESC quits to home from gameplay
- 5 levels, words get longer each level
- 3 difficulties: easy/normal/hard

## Training Mode

6 stages: Home Row -> Top Row -> Bottom Row -> Space Bar -> Numbers -> Punctuation
Each stage has 3-5 lessons with 3 exercises each.

- Separate store (`training.svelte.ts`) from game store
- Per-key mastery tracking (accuracy + speed)
- WPM tracking with idle time exclusion (3s threshold)
- On-screen keyboard with finger-zone color coding
- 2 keyboard modes: Show / Hide (`always` / `hidden`)
- Star ratings (0-3) based on accuracy thresholds (70/85/95%)
- Badge system for achievements
- Daily practice streak tracking
- Lessons unlock sequentially; stages unlock when all previous stage lessons completed

## Design and usability rules

- Hidden screens are `inert`, so they can't take focus or keystrokes. Keep `inert={!(visible)}` on every overlay,
  and focus inputs with an `$effect` when their screen opens (not `autofocus`, which only fires once at page load).
- Text is at least 14px, and faint text stays at 0.72 white or 0.78 opacity or above (4.5:1 on the sky). Small buttons
  get a 48px tap area from `app.css` (`::before`), and `.btn` is at least 48px tall.
- Labels and buttons use sentence case. Lesson, badge and level names are names, so they keep their capitals.
- Key handlers ignore `e.repeat`, IME composition and Cmd/Ctrl shortcuts. Any timer that changes screens
  (level start, lesson advance) is stored and cleared on exit.

## Open work

1. (2026-12-09) Ideas from the design pass, waiting on Mario: one gold accent for every primary button (today the
   buttons mix blue, pink-red and gold; Try again is red, which the design core keeps for errors); a sound on/off
   toggle; a reduced-motion mode (no shake or confetti); keep Start enabled and point at the name box instead of
   disabling it.
2. (2026-12-24) Code standards: the shared settings, checks on GitHub, tests, and a message when saving fails
   (branch `claude/standards`). Dependencies are up to date (2026-12-24), except
   TypeScript: svelte-check needs 7.1, which was too new.
