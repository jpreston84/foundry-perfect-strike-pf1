// Canonical normalized keys used to detect actor-owned Perfect Strike resources.
const PERFECT_STRIKE_KEYS = new Set(["perfectstrike", "perfectstrikezenarcher"]);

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

// Normalizes free-form names/tags for resilient exact-key matching.
function normalizeKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

// Finds actor-owned Perfect Strike tracker item by supported names.
export function getPerfectStrikeFeat(actor) {
  const items = actor?.items?.contents ?? actor?.items ?? [];
  return (
    items.find((item) => {
      const candidates = [
        item?.name,
        item?.system?.tag,
        item?.system?.id,
        item?.system?.identifier,
        ...(Array.isArray(item?.system?.tags) ? item.system.tags : []),
      ];
      return candidates.some((v) => PERFECT_STRIKE_KEYS.has(normalizeKey(v)));
    }) ?? null
  );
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

