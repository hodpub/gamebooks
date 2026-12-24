import { runCombatantAction } from "./turn-flow.mjs";
import { resolveNpcSource } from "./source-actor.mjs";

/** Run an NPC source model's attack on its active turn. */
export async function runNpcAttack(attacker, { onComplete } = {}) {
  return runCombatantAction(attacker, async () => {
    const source = await resolveNpcSource(attacker, "attack", { onComplete });
    if (!source) return true;
    return source.attack(attacker);
  });
}
