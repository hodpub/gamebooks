import { runCombatantAction } from "./turn-flow.mjs";
import { resolveAttack } from "./resolve-attack.mjs";
import { isNpcCombatant } from "./targeting.mjs";

/** Run an NPC combatant's attack on its active turn. */
export async function runNpcAttack(attacker, { shouldAdvance } = {}) {
  const combat = attacker?.combat;
  return runCombatantAction(attacker, async () => {
    const defenders = combat.combatants.filter(combatant =>
      combatant.actor && !isNpcCombatant(combatant) &&
      !combatant.isDefeated && combatant.actor.system.health.value > 0);
    if (defenders.length !== 1) return false;

    const { roll, damage } = await attacker.system.attack();
    const outcome = await resolveAttack({ attacker, defender: defenders[0], roll, damage });
    if (!outcome) return false;
    if (outcome.defeated)
      await attacker.system.onDefenderDefeated(combat);
    return true;
  }, { shouldAdvance, onRoundEnd: (combat, round) => attacker.system.onRoundEnd(combat, round) });
}
