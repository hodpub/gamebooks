/**
 * A simple extension that handles the default icon.
 */
export default class GamebookItem extends foundry.documents.Item {
  /** @inheritdoc */
  static async _onCreateOperation(documents, operation, user) {
    await super._onCreateOperation(documents, operation, user);
    for (const item of documents) {
      if (item.isEmbedded)
        await item.system?._onCustomCreate?.(item);
    }
  }
  /** @inheritdoc */
  static getDefaultArtwork(itemData) {
    const model = CONFIG.Item.dataModels[itemData.type];
    return { img: model?.DEFAULT_ICON ?? super.getDefaultArtwork(itemData).img };
  }

  /**
   * Prepare a data object which defines the data schema used by dice roll commands against this Item
   * @override
   */
  getRollData() {
    // Starts off by populating the roll data with a shallow copy of `this.system`
    const rollData = { ...this.system };

    // Quit early if there's no parent actor
    if (!this.actor) return rollData;

    foundry.utils.mergeObject(
      rollData,
      this.actor.getRollData(),
    );

    return rollData;
  }
}
