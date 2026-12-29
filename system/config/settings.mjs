import { systemId, systemPath } from "./contants.mjs";

export const ROLL_SETTINGS = {
  under: {
    critical: {
      value: "min",
      check: false
    },
    fumble: {
      value: "max",
      check: false
    },
  },
  over: {
    critical: {
      value: "max",
      check: false
    },
    fumble: {
      value: "min",
      check: false
    },
  },
};

const FLAT_ROLL_SETTINGS = foundry.utils.flattenObject(ROLL_SETTINGS);

export function updateDebugClass(enabled) {
  document.body.classList.toggle("gamebooks-debug", enabled);
}

/** Enable defeated-turn skipping for Gamebooks worlds. */
export async function configureCombatTracker() {
  const setting = game.settings.get("core", "combatTrackerConfig");
  if (!setting.skipDefeated)
    await game.settings.set("core", "combatTrackerConfig", { ...setting, skipDefeated: true });
}

export function registerSettings(adventures) {
  game.settings.register(systemId, "adventure", {
    name: "GAMEBOOKS.Settings.adventure.Name",
    hint: "GAMEBOOKS.Settings.adventure.Hint",
    scope: "world",
    config: true,
    requiresReload: true,
    type: String,
    choices: adventures,
    default: "",
  });

  game.settings.register(systemId, "lastAdventure", {
    name: "Last selected adventure",
    scope: "world",
    config: false,
    type: String,
    default: "",
  });

  game.settings.register(systemId, "knownAdventures", {
    name: "Known adventures",
    scope: "world",
    config: false,
    type: Array,
    default: [],
  });

  game.settings.register(systemId, "debug", {
    name: "GAMEBOOKS.Settings.debug.Name",
    hint: "GAMEBOOKS.Settings.debug.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: updateDebugClass,
  });

  for (const [key, defaultValue] of Object.entries(FLAT_ROLL_SETTINGS)) {
    game.settings.register(systemId, key, {
      name: `GAMEBOOKS.Settings.${key}.Name`,
      hint: `GAMEBOOKS.Settings.${key}.Hint`,
      scope: "world",
      config: true,
      type: typeof defaultValue === "boolean" ? Boolean : String,
      default: defaultValue,
    });
  }
}

/** Select a sole new adventure or open settings for new adventure choices. */
export async function handleNewAdventures(adventures) {
  const known = game.settings.get(systemId, "knownAdventures");
  const available = Object.keys(adventures).filter(id => id !== "");
  const added = available.filter(id => !known.includes(id));
  if (!added.length) return;

  await game.settings.set(systemId, "knownAdventures", [...known, ...added]);

  if (available.length === 1 && !game.settings.get(systemId, "adventure")) {
    await game.settings.set(systemId, "adventure", available[0]);
    game.socket.emit("reload");
    foundry.utils.debouncedReload();
    return;
  }

  const settings = game.settings.sheet;
  await settings.render({ force: true });
  settings.changeTab("system", "categories");
}

/** Update roll settings and announce the resulting configuration if it changed. */
export async function configureRolls(config) {
  let settings = {};
  const flattenConfig = foundry.utils.flattenObject(config);

  for (const [key, value] of Object.entries(flattenConfig)) {
    const current = game.settings.get(systemId, key);
    if (current == value)
      continue;

    await game.settings.set(systemId, key, value);
    settings[key] = value;
  }

  if (!Object.keys(settings).length)
    return;

  foundry.utils.expandObjectInPlace(settings);

  const content = await foundry.applications.handlebars.renderTemplate(
    systemPath("templates/chat/roll-settings.hbs"),
    { settings }
  );
  await ChatMessage.create({
    content,
    speaker: { alias: "Gamebooks" },
  });
  return true;
}
