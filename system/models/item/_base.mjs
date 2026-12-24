/**
 * Simple data model for generic item.
 */
export default class BaseItem extends foundry.abstract.TypeDataModel {
  /** @inheritdoc */
  static LOCALIZATION_PREFIXES = ["GAMEBOOKS.Item.base"];

  /* -------------------------------------------------- */

  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = {};

    schema.description = new fields.HTMLField({});

    return schema;
  }

  get actor() {
    return this.parent.actor;
  }
}
