import { systemId } from "../../config/contants.mjs";
import BaseNPC from "../../models/actor/_base-npc.mjs";
import SimonBirksNPCCombatant from "../../models/combatant/simon-birks-npc.mjs";

/** Identify linked and tokenless NPC combatants by their current model. */
export function isNpcCombatant(combatant) {
  if (!combatant) return false;
  return combatant.actor?.system instanceof BaseNPC ||
    combatant.system instanceof SimonBirksNPCCombatant;
}

function isLivingNpc(combatant) {
  if (!isNpcCombatant(combatant) || combatant.isDefeated) return false;
  const health = (combatant.actor?.system ?? combatant.system).health;
  return health == null || health.value > 0;
}

/** Select a living NPC combatant as the encounter target. */
export async function selectNpc(combat, combatant) {
  if (!isLivingNpc(combatant)) return false;
  await combat.setFlag(systemId, "targetCombatantId", combatant.id);
  return true;
}

/** Return the selected living NPC, or the sole living NPC. */
export function getNpcTarget(combat) {
  if (!combat) return null;
  const selectedId = combat.getFlag(systemId, "targetCombatantId");
  const selected = combat.combatants.get(selectedId);
  if (isLivingNpc(selected)) return selected;
  const living = combat.combatants.filter(isLivingNpc);
  return living.length === 1 ? living[0] : null;
}
