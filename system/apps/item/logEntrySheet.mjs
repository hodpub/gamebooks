import { systemPath } from "../../config/contants.mjs";
import LogEntryAnswer from "../../models/item/logEntryAnswer.mjs";
import { GamebookItemSheet } from "./itemSheet.mjs";

export class LogEntryItemSheet extends GamebookItemSheet {

  static DEFAULT_OPTIONS = foundry.utils.mergeObject(
    super.DEFAULT_OPTIONS,
    {
      actions: {
        createAnswer: this._createAnswer,
        deleteAnswer: this._deleteAnswer,
        createSupply: this._createSupply,
        deleteSupply: this._deleteSupply,
      }
    },
    { inplace: false }
  );

  static TABS = foundry.utils.mergeObject(super.TABS,
    {
      primary: {
        tabs: [
          ...super.TABS.primary.tabs,
          {
            id: "answers",
          },
          {
            id: "actions",
          }
        ]
      }
    },
    { inplace: false }
  );

  static PARTS = foundry.utils.mergeObject(
    super.PARTS,
    {
      answers: {
        template: systemPath("templates/item/answers.hbs"),
        scrollable: [""]
      },
      actions: {
        template: systemPath("templates/item/log-entry-actions.hbs"),
        scrollable: [""],
      },
    },
    { inplace: false }
  );

  /** @inheritdoc */
  async _preparePartContext(partId, context) {
    context = await super._preparePartContext(partId, context);
    if (partId === "actions") context.emptySupplyUuid = [];
    return context;
  }

  static async _createAnswer(event, target) {
    const answer = new LogEntryAnswer();
    return this.item.update({ [`system.answers.${answer._id}`]: answer });
  }
  static async _deleteAnswer(event, target) {
    const answerId = target.dataset.answerId;
    return foundry.applications.api.DialogV2.confirm({
      window: {
        icon: "fa-solid fa-trash",
        title: _loc("DOCUMENT.Delete", {
          type: _loc("GAMEBOOKS.Item.logEntry.FIELDS.answers.legend")
        })
      },
      yes: { callback: async () => await this.item.update({ [`system.answers.-=${answerId}`]: null }) },
      content: `<p>${_loc("COMMON.AreYouSure")}</p>`
    });
  }

  static async _createSupply() {
    await this.item.update({
      "system.supplies": [...this.item.system.supplies, { itemUuid: null, quantity: 1 }],
    });
  }

  static async _deleteSupply(_event, target) {
    const index = Number(target.dataset.index);
    await this.item.update({
      "system.supplies": this.item.system.supplies.filter((_supply, supplyIndex) => supplyIndex !== index),
    });
  }
}
