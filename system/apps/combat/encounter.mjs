import { systemId } from "../../config/contants.mjs";
import BaseNPC from "../../models/actor/_base-npc.mjs";
import { isNpcCombatant } from "./targeting.mjs";

/** Create and start an ordinary encounter from NPC Actor templates. */
export async function createNpcEncounter(adventurer, npcUuids, logEntry, { prepareNpcCombatant } = {}) {
  if (!adventurer?.id || !Number.isFinite(adventurer.system?.initiative))
    throw new TypeError("An adventurer with a finite model initiative is required.");
  if (!Array.isArray(npcUuids) || npcUuids.length === 0)
    throw new TypeError("At least one NPC Actor UUID is required.");

  const npcs = await Promise.all(npcUuids.map(uuid => fromUuid(uuid)));
  const combatants = [{
    actorId: adventurer.id,
    initiative: adventurer.system.initiative,
  }];

  for (let index = 0; index < npcs.length; index++) {
    const npc = npcs[index];
    if (npc?.documentName !== "Actor" || !(npc.system instanceof BaseNPC) ||
      !Number.isFinite(npc.system.initiative))
      throw new TypeError(`NPC template ${npcUuids[index]} must use a BaseNPC model with finite initiative.`);

    const system = foundry.utils.deepClone(npc.system.toObject());
    system.health.value = system.health.max;
    let data = {
      type: npc.type,
      name: npc.name,
      img: npc.img,
      initiative: npc.system.initiative,
      system,
      flags: { [systemId]: { sourceActorUuid: npc.uuid } },
    };
    if (prepareNpcCombatant) {
      const adjusted = await prepareNpcCombatant(data, npc, index);
      if (adjusted)
        data = adjusted;
    }
    combatants.push(data);
  }

  const combat = await Combat.create({
    scene: null,
    combatants,
    flags: {
      [systemId]: {
        adventurerUuid: adventurer.uuid,
        logEntryUuid: logEntry?.uuid ?? null,
        logEntrySourceUuid: logEntry?.getFlag("core", "sourceId") ?? null,
      },
    },
  });
  await combat.activate();
  await combat.startCombat();
  return combat;
}

/** End an ordinary source-backed encounter once no NPC combatants remain alive. */
export async function finishNpcEncounter(combat, { onComplete } = {}) {
  if (!combat?.started || game.combats.get(combat.id) !== combat)
    return false;

  const npcs = combat.combatants.filter(isNpcCombatant);
  if (npcs.some(combatant =>
    !combatant.isDefeated && (combatant.actor?.system ?? combatant.system).health.value > 0))
    return false;

  await combat.endCombat();
  if (game.combats.get(combat.id) === combat)
    return false;
  if (onComplete)
    await onComplete(combat);
  else {
    const adventurerUuid = combat.getFlag(systemId, "adventurerUuid");
    const adventurer = adventurerUuid
      ? await fromUuid(adventurerUuid)
      : combat.combatants.find(combatant => combatant.actor &&
        !(combatant.actor.system instanceof BaseNPC))?.actor;
    await ChatMessage.create({
      content: game.i18n.format("GAMEBOOKS.Combat.AllNpcsDefeated", { name: adventurer?.name ?? "" }),
    });
  }
  return true;
}
