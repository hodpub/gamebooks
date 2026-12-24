import BaseItem from "./_base.mjs";
import { REQUIRED_INTEGER } from "../../helpers/data.mjs";

/** Shared carried item with quantity, weight, and healing. */
export default class Equipment extends BaseItem {
  /** @inheritdoc */
  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    "GAMEBOOKS.Item.Equipment",
  ];

  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();

    schema.quantity = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 1, min: 0 });
    schema.weight = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 1, min: 0 });
    schema.itemButtons = new fields.HTMLField({ initial: "" });
    schema.healing = new fields.NumberField({ ...REQUIRED_INTEGER, initial: 0, min: 0 });

    return schema;
  }

  get canUseHealing() {
    if (!this.actor || this.healing <= 0 || this.quantity <= 0) return false;
    const health = this.actor.system.health;
    return this.actor.system.isAlive && health.value < health.max && !this.isActorInCombat;
  }

  /** Consume this item and restore its owner's Health. */
  async useHealing() {
    if (!this.canUseHealing) return;

    const item = this.parent;
    const actor = item.parent;
    const health = actor.system.health;
    const recovered = Math.min(this.healing, health.max - health.value);

    if (this.quantity === 1)
      await item.delete();
    else
      await item.update({ "system.quantity": this.quantity - 1 });

    await actor.update({ "system.health.value": health.value + recovered });
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: game.i18n.format("GAMEBOOKS.Item.Equipment.UsedHealingItem", {
        name: actor.name,
        item: item.name,
        health: recovered,
      }),
    });
  }

  get quantityToShow() {
    return this.quantity;
  }

  get isActorInCombat() {
    return this.actor?.system.isInCombat;
  }
}
