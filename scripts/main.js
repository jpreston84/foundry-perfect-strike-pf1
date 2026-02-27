// Runtime behavior handlers for Perfect Strike.
import {
  handleActorRest,
  handleAttackRollFinished,
  handlePartyRest,
  handlePreAttackRoll,
  handlePreD20Roll,
  handleRenderDialog,
} from "./perfect-strike-runtime.js";
// Compendium/bootstrap helpers for the seeded feat.
import { ensureCompendiumAndFeat } from "./feat-usage.js";

// Foundry module ID used for logs and namespacing.
const MODULE_ID = "jpreston-perfect-strike-pf1e";

// `init` runs before `ready`, and is the right place to preload templates.
Hooks.once("init", async () => {
  // Guard for environments where template loading API may be unavailable.
  if (globalThis.loadTemplates) {
    // Preload the attack-dialog checkbox partial used by render hook.
    await loadTemplates(["modules/jpreston-perfect-strike-pf1e/templates/perfect-strike-checkbox.hbs"]);
  }
});

// `ready` means world + system are initialized and hooks can safely bind.
Hooks.once("ready", () => {
  // This module is PF1-only; bail out early on any other system.
  if (game.system?.id !== "pf1") {
    console.warn(`${MODULE_ID} | Disabled: PF1e system is required.`);
    return;
  }

  // Seed compendium/feat once world is ready. Fire-and-forget keeps startup snappy.
  void ensureCompendiumAndFeat();

  // Track attack setup before roll construction.
  Hooks.on("pf1PreAttackRoll", (...args) => {
    void handlePreAttackRoll(...args);
  });

  // Inject checkbox UI into attack dialogs when current context is eligible.
  Hooks.on("renderDialog", (app, html) => {
    void handleRenderDialog(app, html);
  });
  // Foundry/PF1 may use alternative dialog classes/hook names in some builds.
  Hooks.on("renderDialogV2", (app, html) => {
    void handleRenderDialog(app, html);
  });
  Hooks.on("renderActionDialog", (app, html) => {
    void handleRenderDialog(app, html);
  });
  Hooks.on("renderAttackDialog", (app, html) => {
    void handleRenderDialog(app, html);
  });
  // Broad render hooks catch PF1/Foundry variants that don't use dialog-specific hooks.
  Hooks.on("renderApplication", (app, html) => {
    void handleRenderDialog(app, html);
  });
  Hooks.on("renderApplicationV2", (app, html) => {
    void handleRenderDialog(app, html);
  });

  // Replace d20 results and consume feat charges when Perfect Strike is enabled.
  Hooks.on("pf1PreD20Roll", (...args) => {
    void handlePreD20Roll(...args);
  });

  // Clear one-shot state after attack roll lifecycle completes.
  Hooks.on("pf1AttackRoll", () => {
    handleAttackRollFinished();
  });

  // Best-effort daily reset integration from PF1e rest hooks.
  Hooks.on("pf1ActorRest", (actor) => {
    void handleActorRest(actor);
  });
  Hooks.on("pf1PartyRest", () => {
    void handlePartyRest();
  });
});

