import { waitForDice } from "../../helpers/utils.mjs";

/** Report and apply one ordinary Health-damage attack. */
export async function resolveAttack({ attacker, defender, damage, roll, weapon, outrightKill = false }) {
  const document = defender.actor ?? defender;
  const model = defender.actor?.system ?? defender.system;

  const currentHealth = document.system.health.value;
  const result = await model.attacked({ attacker, defender, damage, currentHealth, weapon });
  if (result === null) return null;

  const finalDamage = result.damage;
  const remainingHealth = Math.max(0, currentHealth - finalDamage);
  const defeated = remainingHealth === 0;
  const finalOutrightKill = outrightKill && defeated;
  const key = finalOutrightKill ? "OutrightKill" : finalDamage === 0 ? "Miss" : defeated ? "Kill" : "Hit";
  const flavor = result.flavor ?? game.i18n.format(`GAMEBOOKS.Combat.${key}`, {
    attacker: attacker.name, defender: defender.name, damage: finalDamage,
  });

  if (roll) {
    const speaker = attacker.actor
      ? ChatMessage.getSpeaker({ actor: attacker.actor, token: attacker.token })
      : { alias: attacker.name };
    const message = await roll.toMessage({ speaker, flavor });
    await waitForDice(message.id);
  }
  else
    await ChatMessage.create({ content: flavor });
  if (result.afterMessage)
    await ChatMessage.create({ content: result.afterMessage });

  if (finalDamage > 0)
    await document.update({ "system.health.value": remainingHealth });
  if (defeated)
    await defender.update({ defeated: true });

  return { damage: finalDamage, remainingHealth, defeated, outrightKill: finalOutrightKill };
}
