import { systemId } from "../../config/contants.mjs";

/** Report a broken source reference using the provenance saved on the encounter. */
export async function reportMissingNpcSource(combatant, sourceActorUuid) {
  const combat = combatant.combat;
  const logEntryUuid = combat.getFlag(systemId, "logEntryUuid");
  const logEntrySourceUuid = combat.getFlag(systemId, "logEntrySourceUuid") ?? "unknown";
  const logEntry = logEntryUuid ? await fromUuid(logEntryUuid) : null;
  const book = logEntrySourceUuid.startsWith("Compendium.")
    ? logEntrySourceUuid.split(".")[1]
    : game.system.id;
  const details = [
    `Encounter: ${combat.name ?? combat.id}`,
    `Combatant: ${combatant.name ?? combatant.id}`,
    `Source Actor UUID: ${sourceActorUuid ?? "unknown"}`,
    `Book/module: ${book}`,
    `Triggering LogEntry: ${logEntry?.name ?? "unknown"}`,
    `Embedded LogEntry UUID: ${logEntryUuid ?? "unknown"}`,
    `Source compendium UUID: ${logEntrySourceUuid}`,
  ];
  const subject = `Gamebooks missing NPC source: ${book} - ${combatant.name ?? combatant.id}`;
  const draft = `mailto:support@hodpub.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(details.join("\n"))}`;
  const escape = foundry.utils.escapeHTML;
  await ChatMessage.create({
    content: `<p>NPC source Actor could not be found.</p><ul>${details.map(line => `<li>${escape(line)}</li>`).join("")}</ul><p><a href="${escape(draft)}">Email support@hodpub.com</a></p>`,
    whisper: [],
  });
}
