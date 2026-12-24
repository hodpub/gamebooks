/**
 * Enriches HTML text with Foundry links.
 * @param {Document} doc The document containing the text
 * @param {string} value The text to enrich
 */
export async function enrichTextFields(doc, value) {
  const options = {
    // Whether to show secret blocks in the finished html
    secrets: doc.owner,
    // Data to fill in for inline rolls
    rollData: doc.getRollData(),
    // Relative UUID resolution
    relativeTo: doc,
  };
  return foundry.applications.ux.TextEditor.enrichHTML(value, options);
}

export async function waitForDice(messageId) {
  if (!game.dice3d) return;

  const rolls = game.messages.get(messageId)?.rolls.filter(roll => roll.dice.length) ?? [];
  if (!rolls.length) return;

  if (game.settings.get("dice-so-nice", "disabledForManualRolls") &&
    rolls.every(roll => roll.dice.every(die => CONFIG.Dice.fulfillment.methods[die.method]?.interactive)))
    return;

  await game.dice3d.waitFor3DAnimationByMessageID(messageId);
}
