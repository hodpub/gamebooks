import { enrichTextFields } from "./utils.mjs";
import { systemId } from "../config/contants.mjs";

/**
 * Handles the system fields for the form-fields generic.
 */
export async function getFields(doc) {
  const prepared = doc;
  const systemFields = CONFIG[doc.documentName].dataModels[doc.type]?.schema.fields;
  const fieldSets = [];
  const debug = game.settings.get(systemId, "debug");
  // TODO: Find a clever way to handle enrichment
  for (const field of Object.values(systemFields ?? {})) {
    const path = `system.${field.name}`;
    if (field instanceof foundry.data.fields.SchemaField) {
      const fieldset = { fieldset: true, name: field.name, legend: field.label, fields: [] };
      await addSystemFields(fieldset, field.fields, prepared, path);
      fieldSets.push(fieldset);
    }
    else if (field instanceof foundry.data.fields.TypedObjectField ||
      (doc.type === "logEntry" && ["supplies", "encounter"].includes(field.name))) {
      continue;
    } else {
      const value = foundry.utils.getProperty(prepared, path);
      let enriched = value;
      let toggled = false;
      if (field instanceof foundry.data.fields.HTMLField) {
        enriched = await enrichTextFields(doc, value);
        toggled = true;
      }
      fieldSets.push({ outer: { field, value, enriched, toggled, hidden: field.gmOnly && !debug } });
    }
  }
  return fieldSets;
}

/**
 * Recursively add system model fields to the fieldset.
 */
async function addSystemFields(fieldset, schema, prepared, _path = "system") {
  for (const field of Object.values(schema)) {
    const path = `${_path}.${field.name}`;
    if (field instanceof foundry.data.fields.SchemaField) {
      addSystemFields(fieldset, field.fields, prepared, path);
    } else if (field.constructor.hasFormSupport) {
      fieldset.fields.push({ field, value: foundry.utils.getProperty(prepared, path) });
    }
  }
}
