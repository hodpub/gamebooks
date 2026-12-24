/** Format one player-visible report and support draft for failed LogEntry changes. */
export async function reportLogEntryChangeErrors(item, errors, heading = "LogEntry Actor change errors") {
  const source = item.getFlag("core", "sourceId") ?? "unknown";
  const moduleId = source.startsWith("Compendium.") ? source.split(".")[1] : "unknown";
  const details = [`Book/module: ${moduleId}`, `LogEntry: ${item.name ?? "unknown"}`, `Embedded UUID: ${item.uuid ?? "unknown"}`, `Source compendium UUID: ${source}`, ...errors];
  const draft = `mailto:support@hodpub.com?subject=${encodeURIComponent(`Gamebooks LogEntry error: ${moduleId} - ${item.name ?? "unknown"}`)}&body=${encodeURIComponent(details.join("\n"))}`;
  const escape = foundry.utils.escapeHTML;
  await ChatMessage.create({
    content: `<p>${escape(heading)}</p><ul>${details.map(line => `<li>${escape(line)}</li>`).join("")}</ul><p><a href="${escape(draft)}">Email support@hodpub.com</a></p>`,
    whisper: [],
  });
}
