# Perfect Strike (PF1e)

Foundry VTT module for Pathfinder 1e that adds a **Perfect Strike** checkbox to eligible attack dialogs and applies the feat's special attack roll behavior.

## Screenshot

![Perfect Strike attack dialog](docs/screenshot.png)

## Repository

- GitHub: `https://github.com/jpreston84/foundry-perfect-strike-pf1`

## Why I Built This

I wrote this for my weekly game with friends. One of our players runs a Zen Archer and wanted to use Perfect Strike regularly, but doing the extra rolls and tracking uses by hand every time was tedious. This module automates that action.

## Requirements

- Foundry VTT v13
- PF1e system

## Features

- Adds a checkbox to eligible PF1 attack dialogs:
  - `Perfect Strike (X left)`
- Detects actor-owned Perfect Strike tracker items by key-like names:
  - `perfectStrike`
  - `perfectStrikeZenArcher`
  - plus spacing/punctuation/case variations
- Uses the matching actor item's `uses` value as the remaining counter.
- Disables the checkbox when remaining uses are `0`.
- Applies Perfect Strike only to the **first attack** in an attack sequence.
- Skips applying Perfect Strike to critical confirmation rolls.
- Uses labeled roll notation:
  - `2d20kh[Perfect Strike]` (standard)
  - `3d20kh[Perfect Strike]` (Zen Archer monk 10+)

## Eligibility Rules

Perfect Strike is available when all of the following are true:

1. Actor has a supported Perfect Strike item (see above).
2. Current attack uses an eligible weapon:
   - monk weapon, or
   - bow while actor qualifies as Zen Archer.

## Uses Tracking

- Uses are decremented from the matching actor-owned Perfect Strike item.
- There is no compendium seeding behavior.
- There is no automatic rest/party-rest reset behavior.

## Manual Installation

> **Note:** This module is not in Foundry's official Add-on Modules listing yet. After we've run it in our game for a while and feel good about stability, I may submit it there.

1. Download this repository as a ZIP from:  
   `https://github.com/jpreston84/foundry-perfect-strike-pf1`
2. Extract it into your Foundry user data modules folder so the final path is:
   - `<Foundry User Data>/Data/modules/jpreston-perfect-strike-pf1/`
3. Ensure `module.json` is directly inside that extracted module folder.
4. Restart Foundry (or reload setup), then enable **Perfect Strike (PF1e)** in your world.

## Quick Usage

1. Add a supported Perfect Strike item (`perfectStrike` or `perfectStrikeZenArcher`) to the actor.
2. Open an eligible attack dialog.
3. Check `Perfect Strike (X left)`.
4. Roll the attack.

## Troubleshooting

- Checkbox does not appear:
  - Confirm PF1e system is active.
  - Confirm the actor has a supported Perfect Strike item key/name.
  - Confirm the weapon is eligible (monk weapon, or bow for Zen Archer).
- Checkbox appears but is disabled:
  - Actor item has `0` remaining uses.
