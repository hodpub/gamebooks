import { systemPath } from "../../config/contants.mjs";
import { REQUIRED_INTEGER } from "../../helpers/data.mjs";
import Equipment from "../item/equipment.mjs";

/**
 * Simple data model for generic actor.
 */
export default class BaseActor extends foundry.abstract.TypeDataModel {
  /** @inheritdoc */
  static LOCALIZATION_PREFIXES = ["GAMEBOOKS.Actor.base"];
  static DEFAULT_ICON = systemPath("assets/icons/actor.svg");

  /* -------------------------------------------------- */

  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = {};

    schema.description = new fields.HTMLField({});
    schema.notedParagraph = new fields.DocumentUUIDField({ required: false, nullable: true, initial: null, gmOnly: true });
    const healthOptions = this.healthOptions;
    schema.health = new fields.SchemaField({
      value: new fields.NumberField({ ...REQUIRED_INTEGER, initial: 1, min: 0, ...healthOptions.value }),
      max: new fields.NumberField({ ...REQUIRED_INTEGER, initial: 1, min: 1, ...healthOptions.max }),
    });
    schema.carriedWeight = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 0, persisted: false });

    return schema;
  }

  /** @inheritdoc */
  prepareDerivedData() {
    let weight = 0;
    for (const item of this.parent.items) {
      if (item.system instanceof Equipment)
        weight += this.countedWeight(item);
    }
    this.carriedWeight = weight;
  }

  get carryingLimit() {
    return 40;
  }

  countedWeight(item, quantity = item.system.quantity ?? 1) {
    return (item.system.weight ?? 0) * quantity;
  }

  canCarry(item, quantity) {
    return this.carriedWeight + this.countedWeight(item, quantity) <= this.carryingLimit;
  }

  /** Let an Actor adjust an incoming attack before resolution. */
  attacked({ damage }) {
    return { damage };
  }

  /** Starting values and limits that a book may override. */
  static get healthOptions() {
    return { value: {}, max: {} };
  }

  /** @inheritdoc */
  static validateJoint(data) {
    super.validateJoint(data);
    if (data.health.value > data.health.max)
      throw new Error("Current health cannot exceed maximum health.");
  }

  get isAlive() {
    return this.health.value > 0;
  }

  get isInCombat() {
    return game.combats.some(combat =>
      combat.started && combat.combatants.some(combatant => combatant.actor?.id === this.parent.id)
    );
  }
}
