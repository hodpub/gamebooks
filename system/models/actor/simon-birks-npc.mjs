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

}
