/**
 * Log Entry item
 */
export default class LogEntryAnswer extends foundry.abstract.DataModel {
  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      _id: new fields.DocumentIdField({ initial: () => foundry.utils.randomID() }),
      text: new fields.HTMLField(),
      target: new fields.DocumentUUIDField({}),
      selected: new fields.BooleanField({}),
      type: new fields.StringField({ initial: "logEntryAnswer", required: true, blank: false }),
    };
  }

  get cssClass() {
    if (this.selected)
      return "selected";
    if (this.parent.resolved)
      return "unselected";

    return "rollable";
  }

  get fullText() {
    if (!this.target) return this.text;

    const turnTo = _loc("GAMEBOOKS.Sheets.TurnTo", { target: fromUuidSync(this.target).name });
    if (!this.text)
      return turnTo;

    return `<span class="answer-turn">${turnTo}</span>${this.text}`;
  }

  static #TYPES;

  /**
   * The subtypes of this pseudo-document.
   * @type {Record<string, typeof PseudoDocument>}
   */
  static get TYPES() {
    return LogEntryAnswer.#TYPES ??= Object.freeze({
      ["logEntryAnswer"]: LogEntryAnswer,
    });
  }
}