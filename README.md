# The Birthmark

A mobile strategy RPG built with Phaser 3 (TypeScript) and Capacitor, targeting iOS and Android.

## Overview

The Birthmark is a turn-based tactical RPG where the player leads a band of companions across an overworld, recruits allies in taverns, and challenges city lords in real-time battles. The battle engine is a direct port of the 2D Battle Simulation engine originally developed as a graduation thesis project.

## Features

- **Overworld exploration** — Navigate a hand-crafted map, discover camps, and travel between cities
- **City system** — Six distinct cities, each governed by a lord with a unique personality and combat style
- **Tavern recruitment** — Meet and recruit companions with dialogue-driven interactions
- **Real-time battles** — Command squads in landscape-mode battles with formation tactics
- **Lord AI** — Each lord dynamically adjusts tactics based on the current power balance; personality biases shift their thresholds (Durran never retreats, Silas plays defensively, etc.)
- **Hero system** — Customisable hero with appearance, stats, and charisma-based unit rallying
- **Companion system** — Unique companion units with portrait-driven visual novel dialogue
- **Full EN / TR localisation** — Language toggle in settings; English by default

## Tech Stack

| Layer | Technology |
|---|---|
| Game engine | Phaser 3 (TypeScript) |
| Build tool | Vite |
| Mobile wrapper | Capacitor |
| Platforms | iOS · Android |

## Project Structure

```
src/
  engine/         # BattleEngine, Pathfinder — pure simulation logic
  scenes/         # Phaser scenes (Overworld, City, Taverna, Battle, …)
  types/          # Shared TypeScript interfaces and enums
  i18n/           # EN / TR string tables
public/
  assets/
    overworld/    # World map and camp markers
    companions/   # Battle spritesheets + portraits
    lords/        # Lord battle spritesheets + portraits
    terrain/      # Biome tile images
    city/         # City and taverna backgrounds
```

## Getting Started

```bash
npm install
npm run dev       # local dev server at http://localhost:5173
npm run build     # production build → dist/
```

## Battle System

Battles use a grid-based engine (landscape rectangle, ~165 × 92 tiles for lord battles) with:

- **Faction AI** — Bandit camps use a simple march AI; lords use a full tactical command system
- **12 lord tactics** — From `MERKEZ_SALDIRI` (central push) to `PUSU_HAZIRLIGI` (ambush setup), selected dynamically based on the live power ratio
- **Formation rotation** — All formation targets are computed relative to the current player centroid, so the lord's line always faces the player regardless of flanking manoeuvres
- **Courage system** — Units lose courage as they take casualties; low-courage units flee on-field (they do not exit the map)
- **Squad & formation management** — Player assigns squads to LINE, WEDGE, or SPREAD formations via the deploy UI

## Lord Personalities

| Lord | City | Bias |
|---|---|---|
| Maren | City 0 | Balanced |
| Sera | City 1 | Slightly aggressive |
| Keth | City 2 | Cautious |
| Durran | City 3 | Always attacks, never defensive |
| Silas | City 4 | Defensive |
| Ashra | City 5 | Aggressive |

## Localisation

Default language is English. Players can switch to Turkish in the in-game settings. All UI strings, dialogue, and battle labels are fully translated. To add a new language, extend `src/i18n/index.ts`.

## License

All rights reserved. Assets and source code are proprietary.
