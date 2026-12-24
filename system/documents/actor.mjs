/**
 * A simple extension that handles the default icon.
 */
export default class GamebookActor extends foundry.documents.Actor {
  /** @inheritdoc */
  static getDefaultArtwork(itemData) {
    const model = CONFIG.Actor.dataModels[itemData.type];
    const img = model?.DEFAULT_ICON ?? super.getDefaultArtwork(itemData).img;
    return {
      img: img,
      texture: {
        src: img
      }
    };
  }
}
