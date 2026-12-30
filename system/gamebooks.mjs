import GAMEBOOKS from "./config/config.mjs";
import * as apps from "./apps/_module.mjs";
import * as documents from "./documents/_module.mjs";
import * as dataModels from "./models/_module.mjs";
import * as helpers from "./helpers/_module.mjs";
import { systemId } from "./config/contants.mjs";
import registerHandlebarsHelpers from "./helpers/handlebars.mjs";
import { GamebooksCombatTracker } from "./apps/combat/combat-tracker.mjs";
import { configureCombatTracker, configureRolls, handleNewAdventures, registerSettings, updateDebugClass } from "./config/settings.mjs";

const permittedActorPaths = new Set();

/** Register stored Actor system paths that LogEntries may change. */
function registerLogEntryActorPaths(paths) {
  for (const path of paths) {
    if (typeof path !== "string" ||
      !path.startsWith("system.") ||
      path.split(".").some(part => !part))
      throw new TypeError(`Invalid Actor path: ${path}`);
    permittedActorPaths.add(path);
  }
}

/** Activate an adventure's scene and start its playlist when the selection changes. */
async function activateAdventure(id, sceneUuid, playlistId) {
  if (!game.user.isGM) return;
  const scene = await fromUuid(sceneUuid);
  const playlist = game.playlists.get(playlistId);
  if (game.scenes.active?.id !== scene.id)
    await scene.activate({ updateData: playlist ? { playlist: playlistId } : {} });
  else if (playlist && scene.playlist?.id !== playlistId)
    await scene.update({ playlist: playlistId });
  else if (playlist && !playlist.playing)
    await playlist.playAll();

  await game.settings.set(systemId, "lastAdventure", id);
}

globalThis.gamebooks = {
  apps,
  documents,
  dataModels,
  helpers,
  configureRolls,
  activateAdventure,
  registerLogEntryActorPaths,
  isAdventureSelected: id => game.settings.get(systemId, "adventure") === id,
  hasAdventureChanged: id => game.settings.get(systemId, "lastAdventure") !== id,
};

Hooks.once("init", function() {
  registerSettings(GAMEBOOKS.adventures);
  CONFIG.GAMEBOOKS = GAMEBOOKS;
  CONFIG.GAMEBOOKS.permittedActorPaths = permittedActorPaths;
  registerLogEntryActorPaths(["system.description", "system.notedParagraph", "system.health.value"]);

  for (const docCls of Object.values(documents)) {
    if (!docCls.documentName)
      continue;
    CONFIG[docCls.documentName].documentClass = docCls;
  }

  CONFIG.Dice.rolls.push(documents.GamebookRoll);
  CONFIG.ui.combat = GamebooksCombatTracker;

  Object.assign(CONFIG.Actor.dataModels, dataModels.Actor.config);
  Object.assign(CONFIG.Combatant.dataModels, dataModels.Combatant.config);
  Object.assign(CONFIG.Item.dataModels, dataModels.Item.config);

  // Document Sheets
  foundry.documents.collections.Actors.registerSheet(systemId, apps.Actor.GamebooksActorSheet, {
    makeDefault: true, label: "GAMEBOOKS.Sheets.Labels.ActorSheet",
  });
  foundry.documents.collections.Items.registerSheet(systemId, apps.Item.GamebookItemSheet, {
    makeDefault: true, label: "GAMEBOOKS.Sheets.Labels.ItemSheet",
  });
  foundry.documents.collections.Items.registerSheet(systemId, apps.Item.LogEntryItemSheet, {
    makeDefault: true, label: "GAMEBOOKS.Sheets.Labels.ItemSheet",
    types: ["logEntry"]
  });

  documents.GamebookRoll.registerChatCommand();
});

Hooks.once("ready", async function() {
  updateDebugClass(game.settings.get(systemId, "debug"));
  await configureCombatTracker();
  if (!game.settings.get(systemId, "adventure") && game.settings.get(systemId, "lastAdventure"))
    await game.settings.set(systemId, "lastAdventure", "");
  await handleNewAdventures(GAMEBOOKS.adventures);
});

registerHandlebarsHelpers();
