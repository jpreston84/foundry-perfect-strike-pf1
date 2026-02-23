// Canonical module ID for pack naming and references.
const MODULE_ID = "jpreston-perfect-strike-pf1e";
// Compendium key used in `moduleId.packName` format.
const PACK_NAME = "perfect-strike";
// Human-readable compendium label shown in the UI.
const PACK_LABEL = "Perfect Strike";
// Seeded feat name and actor lookup key.
const FEAT_NAME = "Perfect Strike";
// In-memory per-round usage guard (separate from per-day feat charges).
const ROUND_USAGE = new Map();

// Returns full pack collection string, e.g. "jpreston-perfect-strike-pf1e.perfect-strike".
function getPackCollectionName() {
  return `${MODULE_ID}.${PACK_NAME}`;
}

// Looks up module compendium by collection name.
function getPackIndex() {
  return game.packs?.get(getPackCollectionName()) ?? null;
}

// Creates a stable key for the current combat round/turn.
function getCombatRoundKey() {
  const combat = game.combat;
  if (!combat) return "no-combat";
  return `${combat.id}:${combat.round ?? 0}:${combat.turn ?? 0}`;
}

// Actor-scoped key for once-per-round tracking.
function getRoundUsageKey(actor) {
  return `${actor.id}:${getCombatRoundKey()}`;
}

// Reads current remaining uses from either common PF1 field location.
function getUsesValue(feat) {
  const direct = Number(feat?.system?.uses?.value);
  if (Number.isFinite(direct)) return direct;
  const alt = Number(feat?.system?.uses?.valueCurrent);
  if (Number.isFinite(alt)) return alt;
  return 0;
}

// Reads max uses from common field locations, defaulting to 5.
function getUsesMax(feat) {
  const direct = Number(feat?.system?.uses?.max);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const alt = Number(feat?.system?.uses?.maxFormula);
  if (Number.isFinite(alt) && alt > 0) return alt;
  return 5;
}

// Builds minimal PF1 feat system data for seeded compendium entry.
function buildFeatSystemData() {
  return {
    description: { value: "<p>Roll attack multiple times and take the highest.</p>" },
    uses: {
      value: 5,
      max: 5,
      per: "day",
      valueCurrent: 5,
      maxFormula: "5",
    },
  };
}

/**
 * Ensures module compendium exists and contains one seed feat:
 * - Pack label: "Perfect Strike"
 * - Pack type: Item (feat entry)
 * - Feat uses: 5/day
 */
export async function ensureCompendiumAndFeat() {
  // Only GM should create compendium content.
  if (!game.user?.isGM) return;

  let pack = getPackIndex();
  if (!pack) {
    // Shared payload for Foundry variants where key may be `package` or `packageName`.
    const createData = {
      label: PACK_LABEL,
      name: PACK_NAME,
      type: "Item",
      system: "pf1",
      ownership: { PLAYER: "OBSERVER", ASSISTANT: "OWNER", GAMEMASTER: "OWNER" },
    };
    try {
      // Current API shape in most modern Foundry versions.
      pack = await CompendiumCollection.createCompendium({ ...createData, package: MODULE_ID });
    } catch (_err) {
      // Compatibility fallback for variants that use `packageName`.
      pack = await CompendiumCollection.createCompendium({ ...createData, packageName: MODULE_ID });
    }
  }

  // Do not duplicate the seed feat if it is already present.
  const index = await pack.getIndex({ fields: ["name", "type"] });
  const hasFeat = index.some((entry) => String(entry.name ?? "").toLowerCase() === FEAT_NAME.toLowerCase());
  if (hasFeat) return;

  // Seed the single feat entry into the pack.
  await Item.create(
    [
      {
        name: FEAT_NAME,
        type: "feat",
        system: buildFeatSystemData(),
      },
    ],
    { pack: pack.collection, keepId: false }
  );
}

// Returns whether actor has not yet used Perfect Strike this combat round key.
export function canUseInCurrentRound(actor) {
  return !ROUND_USAGE.has(getRoundUsageKey(actor));
}

// Marks actor as having consumed their once-per-round usage.
export function markUsedInCurrentRound(actor) {
  ROUND_USAGE.set(getRoundUsageKey(actor), true);
}

// Removes stale per-round entries whenever the round/turn changes.
export function clearExpiredRoundUsage() {
  const current = getCombatRoundKey();
  for (const key of ROUND_USAGE.keys()) {
    const firstColon = key.indexOf(":");
    const roundKey = firstColon >= 0 ? key.slice(firstColon + 1) : "";
    if (roundKey !== current) ROUND_USAGE.delete(key);
  }
}

// Finds actor-owned Perfect Strike feat by exact case-insensitive name match.
export function getPerfectStrikeFeat(actor) {
  const items = actor?.items?.contents ?? actor?.items ?? [];
  return items.find((item) => item?.type === "feat" && String(item?.name ?? "").toLowerCase() === FEAT_NAME.toLowerCase()) ?? null;
}

// Gets remaining charges from feat.
export function getRemainingFeatUses(feat) {
  return Math.max(0, getUsesValue(feat));
}

/**
 * Consumes one feat charge.
 * Returns false when feat is missing or already at zero.
 */
export async function consumeFeatUse(feat) {
  if (!feat) return false;
  const current = getUsesValue(feat);
  if (current <= 0) return false;

  const next = current - 1;
  // Update both common current-value fields when present.
  const updates = { "system.uses.value": next };
  if (foundry.utils.hasProperty(feat, "system.uses.valueCurrent")) {
    updates["system.uses.valueCurrent"] = next;
  }

  await feat.update(updates);
  return true;
}

/**
 * Restores feat charges back to max and keeps per-day metadata consistent.
 */
export async function refreshFeatDailyUses(feat) {
  if (!feat) return;
  const maxUses = getUsesMax(feat);
  const updates = {
    "system.uses.max": maxUses,
    "system.uses.value": maxUses,
    "system.uses.per": "day",
  };
  if (foundry.utils.hasProperty(feat, "system.uses.maxFormula")) {
    updates["system.uses.maxFormula"] = String(maxUses);
  }
  if (foundry.utils.hasProperty(feat, "system.uses.valueCurrent")) {
    updates["system.uses.valueCurrent"] = maxUses;
  }
  await feat.update(updates);
}
