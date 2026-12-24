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
  if (game.dice3d && !game.settings.get("dice-so-nice", "disabledForManualRolls", true))
    await game.dice3d?.waitFor3DAnimationByMessageID(messageId);
}