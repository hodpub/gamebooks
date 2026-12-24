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
}
