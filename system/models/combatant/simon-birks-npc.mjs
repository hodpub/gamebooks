import { REQUIRED_INTEGER } from "../../helpers/data.mjs";

/** Encounter-specific stats for an ordinary Simon Birks NPC. */
export default class SimonBirksNPCCombatant extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      speed: new fields.NumberField({ ...REQUIRED_INTEGER, min: 0 }),
      accuracy: new fields.NumberField({ ...REQUIRED_INTEGER, min: 0 }),
      damage: new fields.NumberField({ ...REQUIRED_INTEGER, min: 0 }),
      health: new fields.SchemaField({
        value: new fields.NumberField({ ...REQUIRED_INTEGER, min: 0 }),
        max: new fields.NumberField({ ...REQUIRED_INTEGER, min: 1 }),
      }),
    };
  }

  /** Row partial for this encounter, or null for the shared NPC row. */
  get combatTrackerRowTemplate() {
    return null;
  }

  /** Roll this combatant's ordinary Accuracy attack. */
  async attack() {
    const roll = await new gamebooks.documents.GamebookRoll(
      "2d6", this.accuracy, CONFIG.GAMEBOOKS.ROLL.ROLL_TYPE.UNDER, {}
    ).roll();
    const damage = roll.rollResult > gamebooks.documents.GamebookRoll.ROLL_RESULT.FAIL
      ? this.damage
      : 0;
    return { roll, damage };
  }

  /** Accept ordinary incoming damage before resolution. */
  attacked({ damage }) {
    return { damage };
  }

  /** Extend the end of a completed combat round. */
  async onRoundEnd(_combat, _round) {}

  /** End an ordinary encounter when the adventurer is defeated. */
  async onDefenderDefeated(combat) {
    await combat.endCombat();
  }
}
