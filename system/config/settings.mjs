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

export function registerSettings() {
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
