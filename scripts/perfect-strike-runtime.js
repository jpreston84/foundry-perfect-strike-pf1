// Eligibility helpers determine whether actor+weapon can use Perfect Strike.
import { getPerfectStrikeEligibility } from "./eligibility.js";
// Feat-usage helpers provide charge consumption and per-round guardrails.
import {
  canUseInCurrentRound,
  clearExpiredRoundUsage,
  consumeFeatUse,
  getPerfectStrikeFeat,
  getRemainingFeatUses,
  markUsedInCurrentRound,
  refreshFeatDailyUses,
} from "./feat-usage.js";

// Module namespace used in form fields and i18n keys.
const MODULE_ID = "jpreston-perfect-strike-pf1e";
// Per-user ephemeral state for a single attack flow.
const USER_FLOW = new Map();
// Safety timeout to avoid stale armed state affecting later rolls.
const ARMED_MS = 30_000;

// Millisecond clock helper for state timestamps.
function nowMs() {
  return Date.now();
}

// Lowercase normalizer for fuzzy string matching.
function normalize(value) {
  return String(value ?? "").toLowerCase();
}

// Lightweight "plain object" test used for unknown hook payloads.
function isPlainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

// Supports both raw HTMLElement and jQuery-like wrapper from Foundry hooks.
function unwrapHtml(html) {
  if (!html) return null;
  if (html instanceof HTMLElement) return html;
  if (html[0] instanceof HTMLElement) return html[0];
  return null;
}

/**
 * Attempts to infer actor/item from PF1 hook arguments.
 * This is defensive because payload shapes can vary by system version.
 */
function findActorAndItem(args = []) {
  let actor = null;
  let item = null;

  for (const arg of args) {
    if (!arg) continue;

    if (arg.documentName === "Actor" || arg instanceof Actor) actor ??= arg;
    if (arg.documentName === "Item" || arg instanceof Item) item ??= arg;

    if (!isPlainObject(arg)) continue;

    actor ??= arg.actor ?? arg.attacker ?? arg.subject?.actor ?? null;
    item ??= arg.item ?? arg.attack?.item ?? arg.subject?.item ?? null;
  }

  return { actor, item };
}

// Attempts to identify the options object used by PF1 d20 roll constructors.
function findOptionsObject(args = []) {
  for (let i = args.length - 1; i >= 0; i -= 1) {
    const arg = args[i];
    if (isPlainObject(arg) && ("skipDialog" in arg || "flavor" in arg || "staticRoll" in arg || "dice" in arg)) {
      return arg;
    }
  }
  return null;
}

// Retrieves current per-user attack flow state.
function getUserState(userId = game.user.id) {
  return USER_FLOW.get(userId) ?? null;
}

// Stores per-user attack flow state.
function setUserState(state, userId = game.user.id) {
  USER_FLOW.set(userId, state);
}

// Clears per-user flow state.
function clearUserState(userId = game.user.id) {
  USER_FLOW.delete(userId);
}

// Heuristic check to avoid injecting checkbox into unrelated dialogs.
function isLikelyAttackDialog(app, rootElement) {
  const title = normalize(app?.title);
  if (title.includes("attack")) return true;
  const text = normalize(rootElement?.textContent);
  return text.includes("attack") && text.includes("roll");
}

// Attack dialogs are expected to include a form.
function dialogHasForm(rootElement) {
  return Boolean(rootElement?.querySelector("form"));
}

// Locates the module checkbox if already injected.
function getCheckboxElement(rootElement) {
  return rootElement?.querySelector(`input[name="${MODULE_ID}.enabled"]`);
}

// Builds localized display strings for checkbox UI.
function getTemplateDataForState(state) {
  const modeLabel = game.i18n.localize(state.mode >= 3 ? `${MODULE_ID}.modeThree` : `${MODULE_ID}.modeTwo`);
  const usesLeft = Number.isFinite(state.dailyRemaining)
    ? game.i18n.format(`${MODULE_ID}.usesRemaining`, { remaining: state.dailyRemaining })
    : game.i18n.localize(`${MODULE_ID}.usesUnlimited`);
  return {
    modeLabel,
    usesLeft,
    checkboxLabel: game.i18n.localize(`${MODULE_ID}.checkboxLabel`),
    checkboxHint: game.i18n.localize(`${MODULE_ID}.checkboxHint`),
  };
}

// Renders checkbox via template, with inline fallback for robustness.
async function renderCheckboxHtml(state) {
  const tplData = getTemplateDataForState(state);
  if (globalThis.renderTemplate) {
    return renderTemplate("modules/jpreston-perfect-strike-pf1e/templates/perfect-strike-checkbox.hbs", tplData);
  }
  return `
    <div class="form-group perfect-strike-fieldset">
      <label>
        <input type="checkbox" name="${MODULE_ID}.enabled" />
        ${tplData.checkboxLabel}
      </label>
      <p class="notes">${tplData.checkboxHint} (${tplData.modeLabel}; ${tplData.usesLeft})</p>
    </div>
  `;
}

// Captures user checkbox selection right before dialog closes/submits.
function armIfChecked(rootElement, userId = game.user.id) {
  const state = getUserState(userId);
  if (!state || !state.pendingDialog) return;

  const checkbox = getCheckboxElement(rootElement);
  state.pendingDialog = false;
  state.armed = Boolean(checkbox?.checked);
  state.armedAt = nowMs();
  setUserState(state, userId);
}

// Heuristic for spotting critical confirmation d20 roll phase.
function looksLikeCriticalConfirmation(args = [], options = {}) {
  const haystacks = [options.flavor];
  for (const arg of args) {
    if (isPlainObject(arg)) haystacks.push(arg.flavor, arg.label, arg.type, arg?.subject?.type, arg?.subject?.name);
  }
  return haystacks.some((v) => /confirm|critical/i.test(String(v ?? "")));
}

// Rolls one d20 immediately and returns numeric total.
function rollD20Once() {
  const roll = new Roll("1d20").evaluateSync();
  return Number(roll.total) || 1;
}

// Executes 2d20/3d20 Perfect Strike roll set and returns sorted outcomes.
function buildPerfectStrikeRolls(mode) {
  const count = Number(mode) >= 3 ? 3 : 2;
  const rolls = Array.from({ length: count }, () => rollD20Once()).sort((a, b) => b - a);
  return {
    attack: rolls[0],
    confirmCandidate: rolls[1] ?? null,
    all: rolls,
  };
}

// Appends user-visible chat flavor tag indicating Perfect Strike roll mode.
function appendPerfectStrikeFlavor(options, mode) {
  const label = game.i18n.format(`${MODULE_ID}.chatTag`, { count: mode >= 3 ? 3 : 2 });
  options.flavor = `${options.flavor ?? ""} ${label}`.trim();
}

// Centralized warning display helper.
function notify(key, data) {
  ui.notifications?.warn(game.i18n.format(`${MODULE_ID}.${key}`, data));
}

// Validates that cached state still matches current actor/item and is not stale.
function isStateForRoll(state, actor, item) {
  if (!state) return false;
  if (!state.armed) return false;
  if (!actor || !item) return false;
  if (state.actorId !== actor.id) return false;
  if (state.itemId !== item.id) return false;
  if (nowMs() - state.armedAt > ARMED_MS) return false;
  return true;
}

/**
 * PF1 pre-attack hook:
 * - validates eligibility
 * - captures feat/weapon/mode metadata
 * - prepares pending state for dialog + d20 hooks
 */
export async function handlePreAttackRoll(...args) {
  const { actor, item } = findActorAndItem(args);
  const options = findOptionsObject(args) ?? {};
  if (!actor || !item) return;

  // Keep round map clean each time we begin attack flow.
  clearExpiredRoundUsage();
  const eligibility = getPerfectStrikeEligibility(actor, item);
  if (!eligibility.eligible) {
    clearUserState();
    return;
  }

  const feat = getPerfectStrikeFeat(actor);
  if (!feat) {
    clearUserState();
    return;
  }

  // Remaining feat uses shown to user in attack dialog checkbox notes.
  const dailyRemaining = getRemainingFeatUses(feat);
  const state = {
    actorId: actor.id,
    itemId: item.id,
    featId: feat.id,
    mode: eligibility.mode,
    dailyRemaining,
    pendingDialog: !options.skipDialog,
    armed: Boolean(options?.[MODULE_ID]?.enabled),
    armedAt: nowMs(),
    consumedForAttack: false,
    confirmDie: null,
  };

  setUserState(state);
}

/**
 * Foundry dialog render hook:
 * injects Perfect Strike checkbox only for pending eligible attack flows.
 */
export async function handleRenderDialog(app, html) {
  const root = unwrapHtml(html);
  if (!root) return;
  if (!dialogHasForm(root) || !isLikelyAttackDialog(app, root)) return;

  const state = getUserState();
  if (!state?.pendingDialog) return;

  const form = root.querySelector("form");
  if (!form || getCheckboxElement(root)) return;

  const container = document.createElement("div");
  container.innerHTML = await renderCheckboxHtml(state);
  form.append(container.firstElementChild);

  // Submit + button listeners capture final checkbox state before roll starts.
  const onSubmit = () => armIfChecked(root);
  form.addEventListener("submit", onSubmit, { once: true });

  root.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        setTimeout(() => armIfChecked(root), 0);
      },
      { once: true }
    );
  });
}

/**
 * PF1 pre-d20 hook:
 * - consumes feat charge on first attack d20 phase
 * - injects static roll for best-of outcome
 * - optionally injects second-best die as crit confirmation
 */
export async function handlePreD20Roll(...args) {
  const { actor, item } = findActorAndItem(args);
  const options = findOptionsObject(args);
  if (!options) return;

  const state = getUserState();
  if (!isStateForRoll(state, actor, item)) return;

  if (!state.consumedForAttack) {
    // Enforce once-per-round usage independently from per-day feat charges.
    if (!canUseInCurrentRound(actor)) {
      notify("oncePerRound", { actor: actor.name });
      clearUserState();
      return;
    }

    // Resolve feat by ID first, then fallback by name for resilience.
    const feat = actor?.items?.get?.(state.featId) ?? getPerfectStrikeFeat(actor);
    const consumed = await consumeFeatUse(feat);
    if (!consumed) {
      notify("noUsesLeft", { actor: actor.name });
      clearUserState();
      return;
    }

    const rolls = buildPerfectStrikeRolls(state.mode);
    const criticalThreshold = Number(options.critical ?? 20) || 20;

    // Replace attack d20 with best rolled result.
    options.staticRoll = rolls.attack;
    appendPerfectStrikeFlavor(options, state.mode);

    // Cache second-best die for potential critical confirmation phase.
    state.consumedForAttack = true;
    state.confirmDie = rolls.attack >= criticalThreshold ? rolls.confirmCandidate : null;
    markUsedInCurrentRound(actor);
    setUserState(state);
    return;
  }

  // If PF1 signals confirm roll phase, inject cached confirmation die once.
  if (state.confirmDie && looksLikeCriticalConfirmation(args, options)) {
    options.staticRoll = state.confirmDie;
    state.confirmDie = null;
    setUserState(state);
  }
}

// Clears ephemeral attack flow state after PF1 attack resolution event.
export function handleAttackRollFinished() {
  const state = getUserState();
  if (!state?.consumedForAttack) return;
  clearUserState();
}

// Resets one actor's Perfect Strike feat charges on rest.
export async function handleActorRest(actor) {
  if (!actor?.isOwner) return;
  const feat = getPerfectStrikeFeat(actor);
  await refreshFeatDailyUses(feat);
}

// Resets owned actors' Perfect Strike feat charges on party rest.
export async function handlePartyRest() {
  const actors = game.actors?.contents ?? [];
  const ownedActors = actors.filter((a) => a.isOwner);
  await Promise.all(
    ownedActors.map(async (actor) => {
      const feat = getPerfectStrikeFeat(actor);
      await refreshFeatDailyUses(feat);
    })
  );
}
