import { systemId } from "../../config/contants.mjs";
import { waitForDice } from "../../helpers/utils.mjs";
import { REQUIRED_INTEGER } from "../../helpers/data.mjs";
import BaseNPC from "./_base-npc.mjs";

/** Shared ordinary NPC attributes and initiative for the Simon Birks books. */
export default class SimonBirksNPC extends BaseNPC {
  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    "GAMEBOOKS.Actor.simonBirksNpc",
  ];

  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();

    schema.speed = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 7, min: 0 });
    schema.accuracy = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 7, min: 0 });
    schema.damage = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 1, min: 0 });
    return schema;
  }

  get initiative() {
    return this.speed * 100000 + this.accuracy * 1000 + this.health.max * 10;
  }

  /** Template path used by the combat tracker, or null for the system default. */
  get combatTrackerRowTemplate() {
    return null;
  }

  /** Resolve the ordinary Accuracy attack using the encounter's current combatant data. */
  async attack(attackerCombatant) {
    const combat = attackerCombatant?.combat;
    if (!combat) return false;
    const adventurerUuid = combat.getFlag(systemId, "adventurerUuid");
    if (!adventurerUuid) return false;
    const defenders = combat.combatants.filter(combatant =>
      combatant.actor?.uuid === adventurerUuid &&
      !combatant.isDefeated &&
      combatant.actor.system.health.value > 0);
    if (defenders.length !== 1) return false;
    const defenderCombatant = defenders[0];

    const attacker = attackerCombatant.system;
    const defender = defenderCombatant.actor?.system ?? defenderCombatant.system;
    if (!attacker || !defender?.health || defender.health.value <= 0 || defenderCombatant.isDefeated)
      return false;

    const roll = await new gamebooks.documents.GamebookRoll(
      "2d6", attacker.accuracy, CONFIG.GAMEBOOKS.ROLL.ROLL_TYPE.UNDER, {}
    ).roll();
    const damage = roll.rollResult > gamebooks.documents.GamebookRoll.ROLL_RESULT.FAIL
      ? attacker.damage
      : 0;
    const health = Math.max(0, defender.health.value - damage);
    const messageKey = damage ? (health === 0 ? "Kill" : "Hit") : "Miss";
    const flavor = game.i18n.format(`GAMEBOOKS.Combat.${messageKey}`, {
      attacker: attackerCombatant.name,
      defender: defenderCombatant.name,
      damage,
    });
    const message = await roll.toMessage({ speaker: { alias: attackerCombatant.name }, flavor });
    await waitForDice(message.id);

    if (damage > 0) {
      const defenderDocument = defenderCombatant.actor ?? defenderCombatant;
      await defenderDocument.update({ "system.health.value": health });
      if (health === 0) {
        await defenderCombatant.update({ defeated: true });
        await attackerCombatant.combat.endCombat();
      }
    }
    return true;
  }

  /** Apply resolved damage to an encounter-specific NPC combatant. */
  async attacked(defenderCombatant, damage) {
    const health = Math.max(0, defenderCombatant.system.health.value - damage);
    await defenderCombatant.update({
      "system.health.value": health,
      defeated: health === 0,
    });
  }
}
