import { prepareActiveEffectCategories } from "../../helpers/active-effects.mjs";
import { systemId, systemPath } from "../../config/contants.mjs";
import { enrichTextFields } from "../../helpers/utils.mjs";
import { getFields } from "../../helpers/schema-fields.mjs";
import BaseNPC from "../../models/actor/_base-npc.mjs";
import { createNpcEncounter } from "../combat/_module.mjs";

const { api, sheets } = foundry.applications;

function itemActionRequirements(control) {
  return control.dataset.requires?.split(",").map(name => name.trim()).filter(Boolean) ?? [];
}

/**
 * Extend the basic ActorSheet with some very simple modifications.
 */
export class GamebooksActorSheet extends api.HandlebarsApplicationMixin(sheets.ActorSheet) {
  /** @inheritdoc */
  static DEFAULT_OPTIONS = {
    classes: ["gamebooks", "actor", "standard-form"],
    position: {
      width: 1200,
      height: 800,
      left: 100,
      top: 0,
    },
    actions: {
      viewDoc: this.#viewDoc,
      openGameRules: this.#openGameRules,
      createDoc: this.#createDoc,
      deleteDoc: this.#deleteDoc,
      toggleEffect: this.#toggleEffect,
      turnTo: this.#turnTo,
      testRoll: this.#testRoll,
      collectSupply: this._collectSupply,
      startCombat: this.#startCombat,
      useHealingItem: this.#useHealingItem,
    },
    form: {
      submitOnChange: true,
    },
  };

  /* -------------------------------------------------- */

  static TABS = {
    primary: {
      tabs: [
        {
          id: "properties",
        },
        {
          id: "items",
        },
        {
          id: "effects",
        },
      ],
      initial: "properties",
      labelPrefix: "GAMEBOOKS.Sheets.Tabs",
    },
  };

  /* -------------------------------------------------- */

  /** @inheritdoc */
  static PARTS = {
    header: {
      template: systemPath("templates/shared/header.hbs"),
    },
    tabs: {
      template: "templates/generic/tab-navigation.hbs",
    },
    properties: {
      template: systemPath("templates/shared/properties.hbs"),
      scrollable: [""],
    },
    items: {
      template: systemPath("templates/actor/items.hbs"),
      scrollable: [""],
    },
    logEntries: {
      template: systemPath("templates/actor/logEntries.hbs"),
      scrollable: [""],
    },
    effects: {
      template: systemPath("templates/shared/effects.hbs"),
      scrollable: [""],
    },
  };

  /* -------------------------------------------------- */

  /** @inheritdoc */
  async _renderFrame(options) {
    const frame = await super._renderFrame(options);
    if (!this.actor.system.constructor.RULES_UUID) return frame;

    const button = frame.ownerDocument.createElement("button");
    button.type = "button";
    button.classList.add("header-control", "icon", "fa-solid", "fa-book-open-cover");
    button.dataset.action = "openGameRules";
    button.dataset.tooltip = "Game Rules";
    button.setAttribute("aria-label", "Game Rules");
    this.window.controls.before(button);
    return frame;
  }

  /* -------------------------------------------------- */

  /** @inheritdoc */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    parts.properties.template = this.actor.system.constructor.PROPERTIES_TEMPLATE ?? parts.properties.template;
    return parts;
  }

  /* -------------------------------------------------- */

  /** @inheritdoc */
  _initializeApplicationOptions(options) {
    const initialized = super._initializeApplicationOptions(options);

    initialized.classes.push(initialized.document.type);
    if (initialized.document.system instanceof BaseNPC) {
      initialized.classes.push("gamebooks-npc");
    }

    for (const [name, action] of Object.entries(initialized.actions)) {
      const handler = typeof action === "function" ? action : action.handler;
      const guarded = function(event, target) {
        if (target.closest(".item-custom-actions")) {
          if (this.actor.system.isAlive === false || !this._itemActionRequirementsPass(target)) return;
        }
        return handler.call(this, event, target);
      };
      initialized.actions[name] = typeof action === "function" ? guarded : { ...action, handler: guarded };
    }

    return initialized;
  }

  /* -------------------------------------------------- */

  /** @inheritdoc */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    Object.assign(context, {
      owner: this.document.isOwner,
      limited: this.document.limited,
      system: this.actor.system,
      flags: this.actor.flags,
      modelFields: this.actor.schema.fields,
      config: CONFIG,
      gamebooksDebug: await game.settings.get(systemId, "debug"),
    });

    return context;
  }

  /* -------------------------------------------------- */

  /** @inheritdoc */
  async _preparePartContext(partId, context) {
    switch (partId) {
      case "effects":
        context.effects = prepareActiveEffectCategories(this.actor.allApplicableEffects());
        context.tab = context.tabs[partId];
        break;
      case "properties":
        const fields = await getFields(this.actor);
        context.properties = {};
        for (const group of fields) {
          if (group.outer)
            context.properties[group.outer.field.name] = group.outer;
          else if (group.fieldset)
            context.properties[group.name] = Object.fromEntries(
              group.fields.map((field) => [field.field.name, field]),
            );
        }
        context.fields = fields.filter((group) => group.outer?.field.name !== "notedParagraph");
        if (!this.actor.system.constructor.PROPERTIES_TEMPLATE) {
          const descriptionIndex = context.fields.findIndex((group) => group.outer?.field.name === "description");
          if (descriptionIndex >= 0)
            context.fields.push(...context.fields.splice(descriptionIndex, 1));
        }
        context.canTest = this.actor.system.isAlive !== false;
        context.tab = context.tabs[partId];
        break;
      case "items":
        context.itemTypes = this._getItems();
        context.itemButtons = Object.fromEntries(this.actor.items.map(item => [
          item.id, this.actor.system.itemButtonsFor?.(item) ?? item.system.itemButtons,
        ]));
        context.showCarriedWeight = Number.isFinite(this.actor.system.carriedWeight);
        context.tab = context.tabs[partId];
        break;
      case "logEntries":
        context.logEntries = await Promise.all(this.actor.items.filter((item) => item.type === "logEntry")
          .sort((a, b) => a.sort - b.sort)
          .map(async (entry) => {
            const customActions = this.actor.system.logEntryActions?.(entry) ?? [];
            const hasEncounter = entry.system.encounter.size > 0 &&
              this.actor.system.canStartEncounter?.(entry) !== false;
            return {
              entry, customActions, hasEncounter,
              hasActions: entry.system.supplies.some(offer => offer.itemUuid) || hasEncounter || customActions.length > 0,
              answers: Object.values(entry.system.answers).filter(answer => answer.target || this.actor.system.notedParagraph),
              supplies: await Promise.all(entry.system.supplies
                .map((offer, index) => ({ offer, index }))
                .filter(({ offer }) => offer.itemUuid)
                .map(async ({ offer, index }) => {
                  const source = await fromUuid(offer.itemUuid);
                  const field = offer.field ?? "quantity";
                  return {
                    ...offer,
                    index,
                    name: field === "ammunition"
                      ? game.i18n.localize("GAMEBOOKS.Item.logEntry.FIELDS.supplies.ammunition")
                      : source?.name || game.i18n.localize("GAMEBOOKS.Sheets.MissingSupplyItem"),
                    available: Number.isFinite(source?.system?.[field]) &&
                      (field !== "ammunition" || this.actor.items.has(source.id)),
                  };
                })),
            };
          }));
        context.canProgress = this.actor.system.isAlive !== false;
        break;
    }
    return context;
  }

  /* -------------------------------------------------- */

  /**
   * Adapted from Actor#itemTypes.
   */
  _getItems() {
    const types = Object.fromEntries(game.documentTypes.Item.map((t) => {
      return [t, { label: game.i18n.localize(CONFIG.Item.typeLabels[t]), items: [] }];
    }));
    for (const item of this.actor.items) {
      types[item.type].items.push(item);
    }
    delete types.logEntry;
    // Only show Base if it's actually being used
    if (types.base.items.length === 0) delete types.base;
    return types;
  }

  /* -------------------------------------------------- */

  /**
   * Actions performed after any render of the Application.
   * Post-render steps are not awaited by the render process.
   * @param {ApplicationRenderContext} context      Prepared context data.
   * @param {RenderOptions} options                 Provided render options.
   * @protected
   * @inheritdoc
   */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#disableOverrides();

    this.element.querySelectorAll(".item-custom-actions [data-action], .item-custom-actions [data-requires]").forEach((control) => {
      const action = control.dataset.action;
      if (!action || !this.options.actions[action]) {
        control.remove();
        return;
      }
      if (!("requires" in control.dataset)) return;
      this._setActionControlState(control, action, this._itemActionRequirementsPass(control));
    });

    if (this.actor.system.isAlive === false) {
      const documentActions = new Set(["createDoc", "viewDoc", "deleteDoc", "toggleEffect"]);
      this.element.querySelectorAll("section[data-tab] [data-action]").forEach((control) => {
        if (documentActions.has(control.dataset.action)) return;
        control.removeAttribute("data-action");
        control.setAttribute("aria-disabled", "true");
        control.classList.add("disabled");
        if (control instanceof HTMLButtonElement)
          control.disabled = true;
      });
    }

    this.element.querySelectorAll("section[data-tab=\"logEntries\"] .log-entry-description img").forEach((image) => {
      image.addEventListener("click", (event) => {
        const src = image.currentSrc || image.src;
        if (!src) return;

        event.preventDefault();
        event.stopPropagation();

        const entry = image.closest(".entry");
        new foundry.applications.apps.ImagePopout({
          src,
          window: { title: image.alt || entry?.querySelector("h1")?.textContent || "Image" },
        }).render(true);
      });
    });
  }

  /** Sets the action state for an item-row link or a native button. */
  _setActionControlState(control, action, enabled) {
    if (control.tagName !== "A") {
      control.disabled = !enabled;
      return;
    }

    control.classList.toggle("disabled", !enabled);
    if (enabled) {
      control.dataset.action = action;
      control.removeAttribute("aria-disabled");
    }
    else {
      control.removeAttribute("data-action");
      control.setAttribute("aria-disabled", "true");
    }
  }

  /** Check the requirements declared by one custom item control. */
  _itemActionRequirementsPass(control) {
    const names = itemActionRequirements(control);
    for (const name of names) {
      if (name === "quantity") {
        const itemId = control.closest("[data-item-id]")?.dataset.itemId;
        const item = this.actor.items.get(itemId);
        if (!(item?.system?.quantity > 0)) return false;
      }
      else if (name === "no-combat") {
        if (this.actor.system.isInCombat) return false;
      }
      else {
        console.warn(`Unknown item action requirement: ${name}`);
        return false;
      }
    }
    return true;
  }

  /** @inheritdoc */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    if (options.initialLogEntryScroll !== "top") this._scrollToLatestLogEntry();
  }

  /** Scrolls the Log Entries panel to the latest entry. */
  _scrollToLatestLogEntry() {
    requestAnimationFrame(() => {
      const entries = this.element?.querySelector("section[data-tab=\"logEntries\"]");
      if (entries?.isConnected) entries.scrollTop = entries.scrollHeight;
    });
  }

  /* -------------------------------------------------- */
  /*   Event handlers                                   */
  /* -------------------------------------------------- */

  static async #useHealingItem(_event, target) {
    const itemId = target.dataset.itemId ?? target.closest("[data-item-id]")?.dataset.itemId;
    const item = this.actor.items.get(itemId);
    if (this.actor.system.isAlive === false || !item?.system.canUseHealing) return;
    this._setActionControlState(target, "useHealingItem", false);
    try {
      await item.system.useHealing();
    }
    finally {
      this._setActionControlState(target, "useHealingItem", this.actor.system.isAlive !== false && item.system.canUseHealing);
    }
  }

  /* -------------------------------------------------- */
  /* -------------------------------------------------- */

  static async #openGameRules() {
    const journal = await fromUuid(this.actor.system.constructor.RULES_UUID);
    if (!journal) return ui.notifications.warn("Game Rules could not be found.");

    if (journal.documentName === "JournalEntryPage")
      await journal.parent.sheet.render(true, { pageId: journal.id });
    else
      await journal.sheet.render(true);
  }

  /* -------------------------------------------------- */

  /**
   * Renders an embedded document's sheet.
   *
   * @this GamebooksActorSheet
   * @param {PointerEvent} event   The originating click event.
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action].
   * @protected
   */
  static async #viewDoc(event, target) {
    const doc = this._getEmbeddedDocument(target);
    doc.sheet.render(true);
  }

  /* -------------------------------------------------- */

  /**
   * Handles item deletion.
   *
   * @this GamebooksActorSheet
   * @param {PointerEvent} event   The originating click event.
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action].
   * @protected
   */
  static async #deleteDoc(event, target) {
    const doc = this._getEmbeddedDocument(target);
    doc.delete();
  }

  /* -------------------------------------------------- */

  /**
   * Handle creating a new Owned Item or ActiveEffect for the actor using initial data defined in the HTML dataset.
   *
   * @this GamebooksActorSheet
   * @param {PointerEvent} event   The originating click event.
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action].
   * @private
   */
  static async #createDoc(event, target) {
    const docCls = getDocumentClass(target.dataset.documentClass);
    const docData = {
      name: docCls.defaultName({
        type: target.dataset.type,
        parent: this.actor,
      }),
    };
    for (const [dataKey, value] of Object.entries(target.dataset)) {
      if (["action", "documentClass"].includes(dataKey)) continue;
      foundry.utils.setProperty(docData, dataKey, value);
    }
    docCls.create(docData, { parent: this.actor });
  }

  /* -------------------------------------------------- */

  /**
   * Determines effect parent to pass to helper.
   *
   * @this GamebooksActorSheet
   * @param {PointerEvent} event   The originating click event.
   * @param {HTMLElement} target   The capturing HTML element which defined a [data-action].
   * @private
   */
  static async #toggleEffect(event, target) {
    const effect = this._getEmbeddedDocument(target);
    effect.update({ disabled: !effect.disabled });
  }

  static async #turnTo(event, target) {
    const entry = this._getEmbeddedDocument(target);
    const destination = await entry.system.selectAnswer(target.dataset.answerId);
    if (!destination) return;
    await this.actor.system.onLogEntrySelected?.(destination);
    await this.render();
    this._scrollToLatestLogEntry();
  }

  static async #startCombat(_event, target) {
    if (this.actor.system.isAlive === false ||
      game.combats.some(combat => combat.started &&
        combat.getFlag(systemId, "adventurerUuid") === this.actor.uuid)) return;

    const logEntry = this._getEmbeddedDocument(target);
    const npcUuids = logEntry?.system.encounter;
    if (!npcUuids?.size || this.actor.system.canStartEncounter?.(logEntry) === false) return;
    try {
      const prepareNpcCombatant = this.actor.system.prepareNpcCombatant?.bind(this.actor.system);
      const combat = await createNpcEncounter(this.actor, [...npcUuids], { prepareNpcCombatant });
      if (!combat?.started) throw new Error("Encounter Combat did not start.");
      ui.combat.activate();
      try {
        const updated = await logEntry.update({ "system.encounter": [] });
        if (!updated) throw new Error("Encounter was not removed from its Log Entry.");
      }
      catch (error) {
        console.error(error);
        ui.notifications.error("Combat started, but its encounter could not be removed. Correct the Log Entry before trying again.");
      }
    }
    catch (error) {
      console.error(error);
      ui.notifications.error("Encounter could not be started.");
    }
  }

  static async #testRoll(_event, target) {
    if (this.actor.system.isAlive === false) return;

    const attribute = target.dataset.attribute;
    const rollData = this.actor.getRollData();
    const targetNumber = foundry.utils.getProperty(rollData, attribute);
    if (targetNumber === undefined || targetNumber === null) return;

    let formula = target.dataset.formula ?? "2d6";
    const bonus = this.actor.system.rollBonus?.[attribute] ?? 0;
    const rollModifier = Number(target.dataset.rollModifier ?? 0);
    const modifiers = [bonus, Number.isInteger(rollModifier) ? rollModifier : 0];
    for (const modifier of modifiers) {
      if (!modifier) continue;
      formula += modifier > 0 ? `+${modifier}` : String(modifier);
    }

    const direction = target.dataset.direction === "o" ? "o" : "u";
    const rollType = gamebooks.documents.GamebookRoll.getRollType(direction);
    const roll = new gamebooks.documents.GamebookRoll(formula, targetNumber, rollType, rollData);
    await this._rollTest(roll);

    const field = attribute.split(".").reduce(
      (fields, key) => fields?.[key]?.fields ?? fields?.[key],
      this.actor.system.schema.fields,
    );
    const label = game.i18n.localize(field?.label ?? attribute);
    const entryId = target.closest(".entry[data-item-id]")?.dataset.itemId;
    const entry = entryId ? this.actor.items.get(entryId) : null;
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flavor: entry?.type === "logEntry" ? `${label} [Entry ${entry.name}]` : label,
    });
  }

  /** Roll an ability test, allowing books to apply one-time effects. */
  async _rollTest(roll) {
    await roll.roll();
  }

  static async _collectSupply(event, target) {
    event.preventDefault();
    if (this.actor.system.isAlive === false) return;
    const entry = this._getEmbeddedDocument(target);
    const index = Number(target.dataset.offerIndex);
    const offer = entry?.system.supplies[index];
    if (!offer || offer.itemUuid !== target.dataset.itemUuid) return;
    const { itemUuid } = offer;
    const field = offer.field ?? "quantity";

    let collected = false;
    try {
      const source = await fromUuid(itemUuid);
      if (!Number.isFinite(source?.system?.[field])) {
        ui.notifications.error("Supply item could not be found.");
        return;
      }
      const item = this.actor.items.get(source.id);
      if (field === "ammunition" && !item) {
        ui.notifications.error("The weapon must be carried to collect its ammunition.");
        return;
      }
      if (item && !Number.isFinite(item.system[field])) {
        ui.notifications.error("The carried Item cannot receive this supply.");
        return;
      }
      const weight = this.actor.system.carriedWeight;
      if (field === "quantity" && !this.actor.system.canCarry(source, offer.quantity)) {
        ui.notifications.warn(game.i18n.format("GAMEBOOKS.Sheets.CarryingLimit", {
          item: source.name,
          weight,
          limit: this.actor.system.carryingLimit,
        }));
        return;
      }

      if (item)
        await item.update({ [`system.${field}`]: item.system[field] + offer.quantity });
      else {
        const data = source.toObject();
        data.system.quantity = offer.quantity;
        await this.actor.createEmbeddedDocuments("Item", [data], { keepId: true });
      }
      collected = true;
      await entry.update({
        "system.supplies": entry.system.supplies.filter((_supply, offerIndex) => offerIndex !== index),
      });
      target.remove();
    }
    catch (error) {
      console.error(error);
      ui.notifications.error(collected
        ? "Supply was added, but its offer could not be removed. Correct the Log Entry before trying again."
        : "Supply could not be collected.");
    }
  }

  async _onDropItem(event, item) {
    let currentItem = this.actor.items.get(item.id);
    if (item.system.hasOwnProperty("quantity") && currentItem) {
      await currentItem.update({ "system.quantity": currentItem.system.quantity + item.system.quantity });
    }
    else {
      const itemData = item.toObject();
      if (item.type === "logEntry" &&
        item.uuid?.startsWith("Compendium.") &&
        !itemData.flags?.core?.sourceId)
        foundry.utils.setProperty(itemData, "flags.core.sourceId", item.uuid);
      await Item.create(itemData, { parent: this.actor, keepId: item.type != "logEntry" });
    }
  }

  /* -------------------------------------------------- */
  /*   Helper functions                                 */
  /* -------------------------------------------------- */

  /**
   * Fetches the embedded document representing the containing HTML element.
   *
   * @param {HTMLElement} target      The element subject to search.
   * @returns {Item|ActiveEffect}     The embedded Item or ActiveEffect.
   */
  _getEmbeddedDocument(target) {
    const docRow = target.closest("[data-document-class]");
    if (docRow.dataset.documentClass === "Item") {
      return this.actor.items.get(docRow.dataset.itemId);
    } else if (docRow.dataset.documentClass === "ActiveEffect") {
      const parent = docRow.dataset.parentId === this.actor.id ?
        this.actor :
        this.actor.items.get(docRow?.dataset.parentId);
      return parent.effects.get(docRow.dataset.effectId);
    } else {
      console.warn("Could not find document class");
    }
  }

  /* -------------------------------------------------- */
  /*   Actor override handling                          */
  /* -------------------------------------------------- */

  /**
   * Submit a document update based on the processed form data.
   * @param {SubmitEvent} event                   The originating form submission event.
   * @param {HTMLFormElement} form                The form element that was submitted.
   * @param {object} submitData                   Processed and validated form data to be used for a document update.
   * @returns {Promise<void>}
   * @protected
   * @inheritdoc
   */
  async _processSubmitData(event, form, submitData) {
    const overrides = foundry.utils.flattenObject(this.actor.overrides);
    for (const k of Object.keys(overrides)) delete submitData[k];
    this.document.update(submitData);
  }

  /* -------------------------------------------------- */

  /**
   * Disables inpGamebooks subject to active effects.
   */
  #disableOverrides() {
    const flatOverrides = foundry.utils.flattenObject(this.actor.overrides);
    for (const override of Object.keys(flatOverrides)) {
      const input = this.element.querySelector(`[name="${override}"]`);
      if (input) input.disabled = true;
    }
  }
}
