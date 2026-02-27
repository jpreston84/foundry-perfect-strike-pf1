// Item-level helper used to detect actor ownership of the Perfect Strike feat.
import { getPerfectStrikeFeat } from "./feat-usage.js";

// Fuzzy matcher for Zen Archer archetype detection in class/item text blobs.
const ZEN_ARCHER_NAME = /zen archer/i;
const MONK_CLASS_NAME = /\bmonk\b/i;

// Baseline PF1 monk weapon names that are commonly represented by plain item name.
const MONK_WEAPON_NAMES = new Set(["kama", "nunchaku", "quarterstaff", "sai", "siangham"]);

// Normalizes free-form values for resilient case-insensitive comparisons.
function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

// Handles both Collection-backed and array-like item containers.
function getActorItems(actor) {
  return actor?.items?.contents ?? actor?.items ?? [];
}

// Collects mixed string/array/object values into a normalized text blob.
function flattenToSearchText(value) {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map((v) => flattenToSearchText(v)).join(" ");
  if (typeof value === "object") return Object.values(value).map((v) => flattenToSearchText(v)).join(" ");
  return normalize(value);
}

/**
 * Collect monk and non-monk class levels from PF1 class data.
 * This supports Zen Archer threshold checks for 3d20 mode.
 */
export function getMonkAndNonMonkLevels(actor) {
  const classes = actor?.system?.classes ?? {};
  let monk = 0;
  let nonMonk = 0;

  // Class keys can vary by actor data source, so check both key and class name.
  for (const [key, cls] of Object.entries(classes)) {
    const level = Number(cls?.level ?? cls?.levels ?? 0) || 0;
    if (MONK_CLASS_NAME.test(normalize(key)) || MONK_CLASS_NAME.test(normalize(cls?.name))) monk += level;
    else nonMonk += level;
  }

  // Some PF1 actor data stores class levels primarily on class items.
  for (const item of getActorItems(actor)) {
    if (item?.type !== "class") continue;
    const level = Number(item?.system?.levels ?? item?.system?.level ?? item?.system?.hd?.total ?? 0) || 0;
    if (level <= 0) continue;
    if (MONK_CLASS_NAME.test(normalize(item?.name))) monk += level;
    else nonMonk += level;
  }

  return { monk, nonMonk };
}

// Perfect Strike availability is represented by owning the feat item.
export function hasPerfectStrikeFeature(actor) {
  return Boolean(getPerfectStrikeFeat(actor));
}

/**
 * Detects Zen Archer via actor items and class/archetype text fields.
 * This intentionally uses broad matching because table data conventions vary.
 */
export function hasZenArcher(actor) {
  if (getActorItems(actor).some((item) => ZEN_ARCHER_NAME.test(item?.name))) return true;

  const classes = actor?.system?.classes ?? {};
  for (const cls of Object.values(classes)) {
    const archetypeText = flattenToSearchText([
      cls?.archetype,
      cls?.archetypes,
      cls?.subtype,
      cls?.subtypes,
      cls?.notes,
      cls?.name,
    ]);
    if (ZEN_ARCHER_NAME.test(archetypeText)) return true;
  }

  // PF1 often keeps archetype text on class items rather than actor.system.classes.
  for (const item of getActorItems(actor)) {
    if (item?.type !== "class") continue;
    const classText = flattenToSearchText([
      item?.name,
      item?.system?.name,
      item?.system?.archetype,
      item?.system?.archetypes,
      item?.system?.subtype,
      item?.system?.subtypes,
      item?.system?.notes,
      item?.system?.description?.value,
    ]);
    if (ZEN_ARCHER_NAME.test(classText)) return true;
  }
  return false;
}

/**
 * Determines whether a weapon should be treated as a monk weapon.
 * Checks exact names first, then type/group metadata, then explicit flags.
 */
export function isMonkWeapon(item) {
  const name = normalize(item?.name);
  if (MONK_WEAPON_NAMES.has(name)) return true;

  const weaponTypeBlob = [
    item?.system?.weaponType,
    item?.system?.weaponSubtype,
    item?.system?.subType,
    item?.system?.category,
    item?.system?.group,
  ]
    .map((v) => normalize(v))
    .join(" ");

  if (/monk/.test(weaponTypeBlob)) return true;

  const monkFlag = item?.system?.properties?.mnk ?? item?.system?.properties?.monk ?? item?.system?.isMonkWeapon;
  return Boolean(monkFlag);
}

// Detects bows via common metadata/name fields for Zen Archer compatibility.
export function isBow(item) {
  const blob = [
    item?.name,
    item?.system?.weaponType,
    item?.system?.weaponSubtype,
    item?.system?.subType,
    item?.system?.group,
    item?.system?.actionType,
  ]
    .map((v) => normalize(v))
    .join(" ");
  return /bow/.test(blob);
}

/**
 * Weapon is eligible if:
 * - it is a monk weapon, OR
 * - actor is Zen Archer and weapon is a bow.
 */
export function isEligibleWeapon(actor, item) {
  if (!item) return false;
  if (isMonkWeapon(item)) return true;
  if (hasZenArcher(actor) && isBow(item)) return true;
  return false;
}

// Zen Archer level 10+ upgrades Perfect Strike to 3d20 best-of mode.
export function getPerfectStrikeMode(actor) {
  const { monk } = getMonkAndNonMonkLevels(actor);
  if (hasZenArcher(actor) && monk >= 10) return 3;
  return 2;
}

/**
 * Unified eligibility payload consumed by runtime hooks/UI rendering.
 */
export function getPerfectStrikeEligibility(actor, item) {
  const hasFeature = hasPerfectStrikeFeature(actor);
  const eligibleWeapon = isEligibleWeapon(actor, item);
  const zenArcher = hasZenArcher(actor);
  return {
    hasFeature,
    eligibleWeapon,
    zenArcher,
    eligible: hasFeature && eligibleWeapon,
    mode: getPerfectStrikeMode(actor),
  };
}

