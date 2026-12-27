import { systemPath } from "../../config/contants.mjs";
import BaseItem from "./_base.mjs";
import LogEntryAnswer from "./logEntryAnswer.mjs";
import { reportLogEntryChangeErrors } from "../../helpers/log-entry-change-report.mjs";
import { REQUIRED_INTEGER } from "../../helpers/data.mjs";

/**
 * Log Entry item
 */
export default class LogEntry extends BaseItem {
  static #selecting = new WeakSet();

  /** @inheritdoc */
  static LOCALIZATION_PREFIXES = [
    ...super.LOCALIZATION_PREFIXES,
    "GAMEBOOKS.Item.logEntry",
  ];

  static DEFAULT_ICON = systemPath("assets/icons/logEntry.svg");

  /* -------------------------------------------------- */

  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();

    schema.answers = new fields.TypedObjectField(new fields.TypedSchemaField(LogEntryAnswer.TYPES));
    schema.resolved = new fields.BooleanField({ gmOnly: true });
    schema.actorChanges = new fields.JSONField({ required: false, nullable: true, initial: null, gmOnly: true });
    schema.supplies = new fields.ArrayField(new fields.SchemaField({
      itemUuid: new fields.DocumentUUIDField({
        type: "Item", required: false, nullable: true, initial: null,
        label: "GAMEBOOKS.Item.logEntry.FIELDS.supplies.itemUuid",
      }),
      quantity: new fields.NumberField({
        ...REQUIRED_INTEGER, min: 1,
        label: "GAMEBOOKS.Item.logEntry.FIELDS.supplies.quantity",
      }),
      field: new fields.StringField({
        required: true, initial: "quantity", choices: {
          quantity: "GAMEBOOKS.Item.logEntry.FIELDS.supplies.quantity",
          ammunition: "GAMEBOOKS.Item.logEntry.FIELDS.supplies.ammunition",
        },
        label: "GAMEBOOKS.Item.logEntry.FIELDS.supplies.field",
      }),
    }), {
      initial: [],
    });
    schema.encounter = new fields.SetField(new fields.DocumentUUIDField({ type: "Actor", nullable: false }), { initial: [] });

    return schema;
  }

  /** Select an answer and add its destination to the owning Actor. */
  async selectAnswer(answerId) {
    const item = this.parent;
    const actor = item?.actor;
    if (!actor)
      throw new Error("Only an embedded LogEntry can select an answer.");
    if (!actor.system.isAlive) {
      ui.notifications.error(`This ${_loc(`TYPES.Actor.${actor.type}`)} died and can't progress.`);
      return null;
    }

    if (this.resolved || LogEntry.#selecting.has(item)) {
      ui.notifications.warn("This LogEntry has already been resolved or is being selected.");
      return null;
    }

    const answer = this.answers[answerId];
    if (!answer) {
      await this.#reportNavigationError(item, `Answer ${answerId} does not exist.`);
      return null;
    }
    const destination = answer.target || actor.system.notedParagraph;
    if (!destination) {
      await this.#reportNavigationError(item, `Answer ${answerId} has no target or noted paragraph.`);
      return null;
    }

    LogEntry.#selecting.add(item);
    let selected = false;
    try {
      const source = await fromUuid(destination);
      if (source?.type !== "logEntry") {
        await this.#reportNavigationError(item, `Destination ${destination} is not a LogEntry.`);
        return null;
      }
      const data = source.toObject();
      data.sort = item.sort + 1;
      data.flags ??= {};
      data.flags.core ??= {};
      data.flags.core.sourceId ??= source.uuid;
      await actor.system.prepareLogEntryData?.(data);
      const updated = await item.update({
        "system.resolved": true,
        [`system.answers.${answer._id}.selected`]: true,
      });
      if (!updated)
        throw new Error("Current LogEntry was not marked selected.");
      selected = true;
      const [created] = await actor.createEmbeddedDocuments("Item", [data]);
      if (!created)
        throw new Error("Destination was not created.");
      return created;
    }
    catch (error) {
      let restorationError;
      if (selected) {
        try {
          const restored = await item.update({
            "system.resolved": false,
            [`system.answers.${answer._id}.selected`]: false,
          });
          if (!restored)
            throw new Error("Current LogEntry was not restored.");
        }
        catch (failure) {
          restorationError = failure;
        }
      }
      const message = `Destination ${destination} failed: ${error.message ?? error}`;
      await this.#reportNavigationError(item, restorationError
        ? `${message} Selection restoration also failed: ${restorationError.message ?? restorationError}`
        : message);
      return null;
    }
    finally {
      LogEntry.#selecting.delete(item);
    }
  }

  async #reportNavigationError(item, message) {
    ui.notifications.error(message);
    await reportLogEntryChangeErrors(item, [message], "LogEntry navigation error");
  }

  async _onCustomCreate(item) {
    if (this.actorChanges == null) return;
    await this.#applyActorChanges(item);
  }

  async #applyActorChanges(item) {
    const changes = this.actorChanges;
    const errors = [];
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
      errors.push("Actor changes must be an object.");
      await reportLogEntryChangeErrors(item, errors);
      return;
    }
    const permitted = CONFIG.GAMEBOOKS.permittedActorPaths;
    const stored = item.actor.toObject();
    const fields = foundry.utils.flattenObject(stored);
    const update = {};
    const operations = ["add", "subtract", "set", "append"];
    for (const key of Object.keys(changes)) {
      if (!operations.includes(key))
        errors.push(`Unknown operation: ${key}`);
    }
    for (const operation of operations) {
      const entries = changes[operation];
      if (entries === undefined)
        continue;
      if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
        errors.push(`${operation} must map Actor paths to values.`);
        continue;
      }
      for (const [path, value] of Object.entries(entries)) {
        if (!permitted.has(path)) {
          errors.push(`${operation} ${path}: path is not registered.`);
          continue;
        }
        if (!Object.hasOwn(fields, path)) {
          errors.push(`${operation} ${path}: target is missing.`);
          continue;
        }
        const original = foundry.utils.getProperty(stored, path);
        if (operation === "set") {
          const assigned = value === "@self" ? item.getFlag("core", "sourceId") : value;
          if (value === "@self" && !assigned) {
            errors.push(`set ${path}: source UUID is missing for @self.`);
            continue;
          }
          const validType = assigned === null ||
            (["number", "string", "boolean"].includes(typeof assigned) &&
              (original === null || typeof assigned === typeof original) &&
              (typeof assigned !== "number" || Number.isFinite(assigned)));
          if (!validType) {
            errors.push(`${operation} ${path}: value must match the stored primitive type.`);
            continue;
          }
          update[path] = assigned;
        }
        else if (operation === "append") {
          if (typeof value !== "string" || typeof original !== "string") {
            errors.push(`${operation} ${path}: value and stored target must be strings.`);
            continue;
          }
          update[path] = (Object.hasOwn(update, path) ? update[path] : original) + value;
        }
        else if (typeof value === "number" &&
          Number.isFinite(value) &&
          typeof original === "number") {
          const current = Object.hasOwn(update, path) ? update[path] : original;
          if (typeof current === "number")
            update[path] = current + (operation === "add" ? value : -value);
        }
        else {
          errors.push(`${operation} ${path}: value and stored target must be numbers.`);
        }
      }
    }
    if (typeof update["system.health.value"] === "number") {
      const max = item.actor.system.health.max;
      update["system.health.value"] = Math.max(0, Math.min(max, update["system.health.value"]));
    }
    const pending = Object.fromEntries(Object.entries(update).filter(([path, value]) =>
      !Object.is(foundry.utils.getProperty(stored, path), value)));
    if (Object.keys(pending).length) {
      let applied = false;
      try {
        applied = Boolean(await item.actor.update(pending));
      }
      catch {
        // Retry each field below.
      }
      if (!applied) {
        for (const [path, value] of Object.entries(pending)) {
          try {
            if (!await item.actor.update({ [path]: value }))
              errors.push(`${path}: Actor update was not applied.`);
          }
          catch (individualError) {
            errors.push(`${path}: Actor update failed: ${individualError.message ?? individualError}`);
          }
        }
      }
    }
    if (errors.length)
      await reportLogEntryChangeErrors(item, errors);
  }
}
