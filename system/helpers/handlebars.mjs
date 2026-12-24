export default function registerHandlebarsHelpers() {
  Handlebars.registerHelper({
    inc,
    getTypedObjectFieldName,
  });
}

function inc(number) {
  return number + 1;
}

function getTypedObjectFieldName(field, id) {
  return field.fieldPath.replace(`.element.${field.parent.name}.`, `.${id}.`);
}