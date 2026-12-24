import { systemId } from "../../config/contants.mjs";
import { finishNpcEncounter } from "./encounter.mjs";
import { reportMissingNpcSource } from "./missing-source.mjs";

/** Resolve an NPC combatant's source model, recovering the encounter when it is missing. */
export async function resolveNpcSource(combatant, method, { onComplete } = {}) {
  const sourceUuid = combatant.getFlag(systemId, "sourceActorUuid");
  const sourceActor = sourceUuid ? await fromUuid(sourceUuid) : null;
  if (typeof sourceActor?.system?.[method] === "function")
    return sourceActor.system;

  await recoverMissingNpcSource(combatant, sourceUuid, { onComplete });
  return null;
}

async function recoverMissingNpcSource(combatant, sourceUuid, { onComplete }) {
  const combat = combatant.combat;
  const wasActive = combat.combatantId === combatant.id;
  await combatant.update({ defeated: true });

  try {
    await reportMissingNpcSource(combatant, sourceUuid);
  }
  catch (error) {
    console.error("Failed to report a missing NPC source.", error);
    ui.notifications.error("An NPC source is missing. The combatant was marked defeated so combat can continue.");
  }

  try {
    await combat.deleteEmbeddedDocuments("Combatant", [combatant.id]);
  }
  catch (error) {
    console.error("Failed to remove a combatant with a missing NPC source.", error);
  }

  if (!combat.started || game.combats.get(combat.id) !== combat) return;
  const hasNextCombatant = combat.combatants.size > 0;
  if (wasActive && hasNextCombatant &&
    (!combat.combatantId || combat.combatantId === combatant.id)) {
    await combat.nextTurn();
  }
  await finishNpcEncounter(combat, { onComplete });
}
