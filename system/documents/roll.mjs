import { systemId, systemPath } from "../config/contants.mjs";
import { ROLL_CONFIG } from "../config/roll.mjs";

const TextEditor = foundry.applications.ux.TextEditor.implementation;
export default class GamebookRoll extends foundry.dice.Roll {
  /**
   * @param {string} formula    The string formula to parse
   * @param {object} data       The data object against which to parse attributes within the formula
   * @param {foundry.dice.RollOptions} [options]  Options modifying or describing the Roll
   */
  constructor(formula, target, rollType = ROLL_CONFIG.ROLL_TYPE.NORMAL, data = {}, options = {}) {
    super(formula, data, options);
    this.target = target;
    this.rollType = rollType;
  }

  /**
   * The HTML template path used to render a complete Roll object to the chat log
   * @type {string}
   */
  static CHAT_TEMPLATE = systemPath("templates/dice/roll.hbs");

  /**
   * The HTML template used to render an expanded Roll tooltip to the chat log
   * @type {string}
   */
  static TOOLTIP_TEMPLATE = systemPath("templates/dice/tooltip.hbs");

  /**
   * Clone the Roll instance, returning a new Roll instance that has not yet been evaluated.
   * @returns {GamebookRoll}
   */
  clone() {
    return new this.constructor(this._formula, this.target, this.rollType, this.data, this.options);
  }

  /* -------------------------------------------- */
  /*  Static Class Methods                        */
  /* -------------------------------------------- */

  /**
   * A factory method which constructs a Roll instance using the default configured Roll class.
   * @param {string} formula        The formula used to create the Roll instance
   * @param {object} [data={}]      The data object which provides component data for the formula
   * @param {object} [options={}]   Additional options which modify or describe this Roll
   * @returns {foundry.dice.Roll}                The constructed Roll instance
   */
  static create(formula, target, rollType = ROLL_CONFIG.ROLL_TYPE.NORMAL, data = {}, options = {}) {
    const cls = CONFIG.Dice.rolls[1];
    return new cls(formula, target, rollType, data, options);
  }

  /* -------------------------------------------- */

  /**
   * Get the default configured Roll class.
   * @returns {typeof foundry.dice.Roll}
   */
  static get defaultImplementation() {
    return CONFIG.Dice.rolls[1];
  }

  /**
   * Represent the data of the Roll as an object suitable for JSON serialization.
   * @returns {object}     Structured data which can be serialized into JSON
   */
  toJSON() {
    return foundry.utils.mergeObject(
      super.toJSON(),
      {
        target: this.target,
        rollType: this.rollType,
      }
    );
  }

  /**
     * Recreate a Roll instance using a provided data object
     * @param {object} data   Unpacked data representing the Roll
     * @returns {foundry.dice.Roll}         A reconstructed Roll instance
     */
  static fromData(data) {
    const { DiceTerm, RollTerm } = foundry.dice.terms;

    // Redirect to the proper Roll class definition
    if (data.class && (data.class !== this.name)) {
      const cls = CONFIG.Dice.rolls.find(cls => cls.name === data.class);
      if (!cls) throw new Error(`Unable to recreate ${data.class} instance from provided data`);
      return cls.fromData(data);
    }

    // Create the Roll instance
    const roll = new this(data.formula, data.target, data.rollType, data.data, data.options);

    // Expand terms
    roll.terms = data.terms.map(t => {
      if (t.class) {
        if (t.class === "DicePool") t.class = "PoolTerm"; // Backwards compatibility
        if (t.class === "MathTerm") t.class = "FunctionTerm";
        return RollTerm.fromData(t);
      }
      return t;
    });

    // Repopulate evaluated state
    if (data.evaluated ?? true) {
      roll._total = data.total;
      roll._dice = (data.dice || []).map(t => DiceTerm.fromData(t));
      roll._evaluated = true;
    }
    return roll;
  }

  async _prepareChatRenderContext({ flavor, isPrivate = false, ...options } = {}) {
    const baseContext = await super._prepareChatRenderContext({ flavor, isPrivate, options });
    const rollType = this.rollType == ROLL_CONFIG.ROLL_TYPE.UNDER ? "roll-under" : "roll-higher";

    return foundry.utils.mergeObject(
      baseContext,
      {
        rollResult: this.rollResult,
        target: this.target,
        item: this.options.item,
        options: this.options,
        cssClass: this.options.values ? "" : rollType,
        isPrivate,
      }
    );
  }

  /**
     * Render the tooltip HTML for a Roll instance
     * @returns {Promise<string>}     The rendered HTML tooltip as a string
     */
  async getTooltip() {
    const parts = this.dice.map(d => d.getTooltipData());
    const description = this.options.item?.system?.description || "";
    return foundry.applications.handlebars.renderTemplate(this.constructor.TOOLTIP_TEMPLATE, {
      parts,
      description: await TextEditor.enrichHTML(description),
      item: this.options.item,
      breakdown: this.options.breakdown
    });
  }

  /* -------------------------------------------- */
  /*  Roll Results                                */
  /* -------------------------------------------- */

  static ROLL_RESULT = {
    FUMBLE: -1,
    FAIL: 0,
    SUCCESS: 1,
    CRITICAL: 2,
    HIGHER: 99,
  };

  get rollResult() {
    if (this.target == null)
      return this._higherResult();

    const fumble = this._configuredResult("fumble");
    if (fumble !== null)
      return fumble ? GamebookRoll.ROLL_RESULT.FUMBLE : GamebookRoll.ROLL_RESULT.FAIL;

    const critical = this._configuredResult("critical");
    if (critical !== null)
      return critical ? GamebookRoll.ROLL_RESULT.CRITICAL : GamebookRoll.ROLL_RESULT.SUCCESS;

    return this._isSuccess() ? GamebookRoll.ROLL_RESULT.SUCCESS : GamebookRoll.ROLL_RESULT.FAIL;
  }

  _isSuccess() {
    return this.rollType == ROLL_CONFIG.ROLL_TYPE.UNDER ? this.total <= this.target : this.total >= this.target;
  }

  _higherResult() {
    if (this._configuredResult("fumble", false))
      return GamebookRoll.ROLL_RESULT.FUMBLE;
    if (this._configuredResult("critical", false))
      return GamebookRoll.ROLL_RESULT.CRITICAL;
    return GamebookRoll.ROLL_RESULT.HIGHER;
  }

  _configuredResult(kind, checkTarget = true) {
    const under = this.rollType == ROLL_CONFIG.ROLL_TYPE.UNDER;
    const setting = `${under ? "under" : "over"}.${kind}`;
    const threshold = this._resolveThreshold(game.settings.get(systemId, `${setting}.value`));
    if (threshold === null || this.total !== threshold)
      return null;

    if (!checkTarget || !game.settings.get(systemId, `${setting}.check`))
      return true;
    if (kind === "critical")
      return under ? this.target >= threshold : this.target <= threshold;
    return under ? this.target <= threshold : this.target >= threshold;
  }

  _resolveThreshold(configuredValue) {
    const value = configuredValue.trim().toLowerCase();
    if (value === "min") return this.clone().evaluateSync({ minimize: true }).total;
    if (value === "max") return this.clone().evaluateSync({ maximize: true }).total;
    if (value === "" || value === "off") return null;
    return Number(value);
  }

  /* ======= CHAT COMMAND  ======= */

  static async createRoll({ rollType, target, formula, chatData, createOptions, }) {
    const actor =
      ChatMessage.getSpeakerActor(chatData?.speaker) ??
      game.user.character;
    const rollData = actor?.getRollData() ?? {};

    const targetText = target;
    if (typeof target === "string" && target.startsWith("@")) {
      target = foundry.utils.getProperty(rollData, target.slice(1));
    }
    target = Number(target);
    if (!Number.isFinite(target)) {
      ui.notifications.error(`Invalid roll target: ${targetText}`);
      return;
    }

    const roll = new GamebookRoll(formula, target, rollType, rollData);
    await roll.evaluate();
    if (!chatData)
      return roll;

    chatData.rolls = [roll];
    chatData.content = String(roll.total);
    createOptions.messageMode = game.settings.get("core", "messageMode");
  }

  static getRollType = (direction) => direction == "u" ? ROLL_CONFIG.ROLL_TYPE.UNDER : ROLL_CONFIG.ROLL_TYPE.HIGHER;

  static registerChatCommand() {
    CONFIG.ui.chat.CHAT_COMMANDS.foo = {
      rgx: /^\/r([uo])(\d+|@[\w.]+)\s+(.+)$/i,
      fn: async function(_command, match, chatData, createOptions) {
        const [, direction, targetText, formula] = match;

        const rollType = GamebookRoll.getRollType(direction);
        return await GamebookRoll.createRoll({ rollType, target: targetText, formula, chatData, createOptions });
      }
    };
  }
}
