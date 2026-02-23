# Perfect Strike (PF1e)

Foundry VTT v13 module for Pathfinder 1e that adds a **Perfect Strike** checkbox to eligible attack dialogs.

## What it does

- Creates a module compendium named `Perfect Strike` (Item/Feats) and seeds one feat: `Perfect Strike`.
- The seeded feat is configured with 5 uses per day.
- Detects a `Perfect Strike` feat on the actor by item name.
- Shows a checkbox in the attack dialog when the current weapon is eligible.
- Applies best-of roll behavior when checked:
  - Standard: roll 2d20, keep highest.
  - Zen Archer (monk 10+): roll 3d20, keep highest.
- Adds Zen Archer weapon support (bows) in addition to monk weapons.
- Enforces usage limits:
  - Once per round.
  - Decrements charges from the actor's `Perfect Strike` feat item.

## Notes on compatibility

PF1e hook signatures can vary across versions. This module uses non-invasive hook handlers around:

- `pf1PreAttackRoll`
- `renderDialog`
- `pf1PreD20Roll`
- `pf1AttackRoll`
- `pf1ActorRest` / `pf1PartyRest`

If your PF1e build changes event payloads, adjust actor/item/options extraction in `scripts/perfect-strike-runtime.js`.

## Manual test matrix

1. Monk with monk weapon:
   - Attack dialog shows the checkbox.
   - Checked roll uses 2d20 keep highest.
2. Zen Archer with bow, monk < 10:
   - Checkbox appears for bow attacks.
   - Checked roll uses 2d20 keep highest.
3. Zen Archer with bow, monk >= 10:
   - Checked roll uses 3d20 keep highest.
4. Ineligible weapon:
   - Checkbox does not appear.
5. Use-limit exhaustion:
   - After the feat's charges are consumed, warning appears and feature is blocked.
6. Once-per-round:
   - Second Perfect Strike attempt in same round is blocked.
   - New round allows one use again.
7. Rest/day reset:
   - `pf1ActorRest` or `pf1PartyRest` resets the feat charges back to max.
