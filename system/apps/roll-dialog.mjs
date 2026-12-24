import { default as GamebookRoll } from "../documents/roll.mjs";
import { systemPath } from "../config/contants.mjs";
import { ROLL_CONFIG } from "../config/roll.mjs";

const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;
export class GamebookRollDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor({ actor, item, target, rollType = GamebookRollDialog.rollTypeOptions.both, breakdown = {}, bonus = 0, rollTypeSelected = ROLL_CONFIG.ROLL_TYPE.UNDER, rollName }, options) {
    options ??= {};
    options.window ??= {};
    options.window.title = `GAMEBOOK: ${actor?.name}`;
    super(options);
    this.actor = actor;
    this.item = item;
    this.baseTarget = target;
    this.rollTypeOptions = rollType;
    this.bonus = bonus;
    this.breakdown = breakdown;
    this.rollTypeSelected = rollTypeSelected;
    this.rollName = rollName || this.item.name;
  }

  static rollTypeOptions = {
    under: 0,
    higher: 1,
    both: 2,
    values: 3
  };

  /** @inheritdoc */
  static DEFAULT_OPTIONS = {
    classes: ['roll-dialog', 'gamebooks', 'standard-form', 'sheet'],
    position: {
      width: 600,
    },
    window: {
      title: "GAMEBOOK",
      icon: "fa-solid fa-dice",
      resizable: false
    },
    actions: {
      setRollType: this._setRollType,
    },
    tag: "form",
    form: {
      handler: GamebookRollDialog.formHandler,
      submitOnChange: true,
    },
  };

  /** @inheritdoc */
  static PARTS = {
    form: {
      template: systemPath("templates/apps/roll-dialog.hbs"),
    },
    footer: {
      template: "templates/generic/form-footer.hbs",
    }
  };


  async _prepareContext() {
    const underClass = [];
    const higherClass = [];
    switch (this.rollTypeOptions) {
      case GamebookRollDialog.rollTypeOptions.higher:
        underClass.push("hidden");
        break;
      case GamebookRollDialog.rollTypeOptions.under:
        higherClass.push("hidden");
        break;
      case GamebookRollDialog.rollTypeOptions.values:
        underClass.push("hidden");
        higherClass.push("hidden");
        break;
    }

    if (this.rollTypeSelected == ROLL_CONFIG.ROLL_TYPE.UNDER) {
      higherClass.push("fa-regular");
      underClass.push("fa-solid");
    }
    else if (this.rollTypeSelected == ROLL_CONFIG.ROLL_TYPE.HIGHER) {
      higherClass.push("fa-solid");
      underClass.push("fa-regular");
    }

    this.target = this.baseTarget + this.bonus;
    const buttonsList = Object.keys(CONFIG.ChatMessage.modes).filter(it => it != "ic").map(key => {
      const mode = CONFIG.ChatMessage.modes[key];
      return {
        type: "submit",
        icon: mode.icon,
        label: mode.label,
        disabled: !this.hideAttribute && this.requireAttribute && !this.attribute,
        action: key,
      };
    });
    const context = {
      buttons: buttonsList,
      actor: this.actor,
      item: this.item,
      target: this.target,
      underClass: underClass.join(" "),
      higherClass: higherClass.join(" "),
      breakdown: this.breakdown,
      bonus: this.bonus,
      rollName: this.rollName,
    };

    this.context = context;

    return context;
  }

  /**
   * Process form submission for the sheet
   * @this {GamebookRollDialog}                        The handler is called with the application as its bound scope
   * @param {SubmitEvent} event                   The originating form submission event
   * @param {HTMLFormElement} form                The form element that was submitted
   * @param {FormDataExtended} formData           Processed data for the submitted form
   * @returns {Promise<void>}
   */
  static async formHandler(event, form, formData) {
    return this._formHandler(event, form, formData);
  }

  async _formHandler(event, form, formData) {
    if (event.type == "change")
      return this._updateDialog(formData);

    if (event.type == "submit")
      return this._roll(event, form, formData);

    console.error("Unhandled event type in GamebookRollDialog:", event.type);
    return;
  }

  async _updateDialog(formData) {
    const formValues = formData.object;
    this.bonus = formValues.bonus || 0;
    this.render(true);
  }

  getBreakdownForTooltip() {
    const breakdown = Object.keys(this.breakdown).map(key => {
      return { name: key, value: this.breakdown[key] };
    });
    if (this.bonus)
      breakdown.push({ name: game.i18n.localize("GAMEBOOKS.Roll.bonus"), value: this.bonus });
    return breakdown;
  }

  async _roll(event, form, formData) {
    if (this.rollTypeOptions == GamebookRollDialog.rollTypeOptions.values)
      return this._rollValues(event, form, formData);

    let formula = "2d6";
    let target = this.target;
    const breakdown = this.getBreakdownForTooltip();

    const roll = await new GamebookRoll(formula, target, this.rollTypeSelected, {}, { item: this.item, breakdown }).roll();
    const speaker = ChatMessage.getSpeaker({ actor: this.actor });
    const newMessage = await roll.toMessage({
      speaker,
      flavor: this.rollName
    }, { messageMode: event.submitter?.dataset.action ?? game.settings.get('core', 'messageMode') });
    this.result = newMessage;

    this.close();

    await waitForDice(newMessage.id);

    if (this.underSelected)
      await this.item.system?.handleRollUnder?.(roll, this.target);
    else
      await this.item.system?.handleRollHigher?.(roll, this.target);

    return this.result;
  }


  async _rollValues(event, form, formData) {
    let formula = "1d6";
    const bonus = this.target;
    if (bonus > 0)
      formula += ` + ${bonus}`;
    else if (bonus < 0)
      formula += ` - ${Math.abs(bonus)}`;
    const breakdown = this.getBreakdownForTooltip();
    const roll = await new GamebookRoll(formula, null, {}, { item: this.item, breakdown }).roll();
    roll.options.values = this.item.system.values;
    roll.options.icon = this.item.system.icon;
    const speaker = ChatMessage.getSpeaker({ actor: this.actor });
    const newMessage = await roll.toMessage({
      speaker,
      flavor: this.item.name
    }, { rollMode: event.submitter?.dataset.action ?? game.settings.get('core', 'rollMode') });
    this.result = newMessage;

    this.close();

    await waitForDice(newMessage.id);

    return newMessage;
  }

  async wait(event) {
    if (event?.shiftKey) {
      event.submitter = {
        dataset: { action: game.settings.get('core', 'rollMode') }
      };
      await this._prepareContext();
      return this._roll({}, undefined, undefined);
    }

    return new Promise((resolve, _reject) => {
      this.addEventListener("close", async _event => {
        resolve(await this.result);
      }, { once: true });
      this.render(true);
    });
  }

  static async _setRollType() {
    if (this.rollTypeOptions == GamebookRollDialog.rollTypeOptions.both)
      this.rollTypeSelected *= -1;
    this.render(true);
  }
}
