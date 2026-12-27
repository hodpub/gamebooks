import { systemPath } from "../../config/contants.mjs";
import SimonBirksWeapon from "../../models/item/simon-birks-weapon.mjs";
import { getNpcTarget, isNpcCombatant, selectNpc } from "./targeting.mjs";
import { runNpcAttack } from "./attack.mjs";
const CoreCombatTracker = foundry.applications.sidebar.tabs.CombatTracker;
const STANDARD_ROW = systemPath("templates/combat/standard-row.hbs");
const NPC_ROW = systemPath("templates/combat/npc-row.hbs");
const ADVENTURER_ROW = systemPath("templates/combat/investigator-row.hbs");
const NATIVE_CONTROLS = systemPath("templates/combat/native-controls.hbs");

/** Shared Simon Birks encounter controls in the native combat tracker. */
export class GamebooksCombatTracker extends CoreCombatTracker {
  static DEFAULT_OPTIONS = {
    actions: {
      targetGamebooksNpc: GamebooksCombatTracker._onTargetNpc,
      attackGamebooksNpc: GamebooksCombatTracker._onAttackNpc,
      attackGamebooksWeapon: GamebooksCombatTracker._onAttackWeapon,
    },
  };

  static PARTS = {
    ...super.PARTS,
    tracker: {
      ...super.PARTS.tracker,
      template: systemPath("templates/combat/tracker.hbs"),
      templates: [STANDARD_ROW, NPC_ROW, ADVENTURER_ROW, NATIVE_CONTROLS],
    },
  };

  async _prepareTrackerContext(context, options) {
    await super._prepareTrackerContext(context, options);
    const combat = this.viewed;
    if (!combat) return;

    context.gamebooksCombat = combat.started && !!combat.getFlag(game.system.id, "adventurerUuid");
    const selectedNpcId = getNpcTarget(combat)?.id;
    const customRows = new Set();
    for (const turn of context.turns) {
      turn.rowTemplate = STANDARD_ROW;
      const combatant = combat.combatants.get(turn.id);
      if (!combatant) continue;
      turn.isActiveTurn = combat.combatantId === combatant.id || combat.combatant?.id === combatant.id;
      const isNpc = isNpcCombatant(combatant);
      turn.system = combatant.actor?.system ?? combatant.system;
      turn.isTargeted = combatant.id == selectedNpcId;
      if (!context.gamebooksCombat)
        continue;

      if (combatant.actor?.uuid === combat.getFlag(game.system.id, "adventurerUuid")) {
        turn.weapons = combatant.actor.items
          .filter(item => item.system instanceof SimonBirksWeapon && item.system.canAttack)
          .map(item => ({
            id: item.id, name: item.name, img: item.img,
            ammunition: item.system.ammunition,
            disabled: item.system.ammunition === 0,
          }));
        turn.rowTemplate = ADVENTURER_ROW;
      }
      else {
        const customRow = isNpc ? turn.system?.combatTrackerRowTemplate : null;
        turn.rowTemplate = customRow ?? (isNpc ? NPC_ROW : STANDARD_ROW);
        if (customRow) customRows.add(customRow);
      }
    }
    if (customRows.size)
      await foundry.applications.handlebars.loadTemplates([...customRows]);
  }

  static async _onTargetNpc(event, target) {
    event.stopPropagation();
    const combat = this.viewed;
    const combatant = combat?.combatants.get(target.closest("[data-combatant-id]")?.dataset.combatantId);
    if (combatant && await selectNpc(combat, combatant))
      await this.render({ parts: ["tracker"] });
  }

  static async _onAttackNpc(event, target) {
    event.stopPropagation();
    const combatant = this.viewed?.combatants.get(target.closest("[data-combatant-id]")?.dataset.combatantId);
    if (!combatant) return;

    if (await runNpcAttack(combatant))
      await this.render({ parts: ["tracker"] });
  }

  static async _onAttackWeapon(event, target) {
    event.stopPropagation();
    const combat = this.viewed;
    const attacker = combat?.combatants.get(target.closest("[data-combatant-id]")?.dataset.combatantId);
    const defender = getNpcTarget(combat);
    if (!defender) {
      ui.notifications.warn(game.i18n.localize("GAMEBOOKS.Combat.SelectTarget"));
      return;
    }
    const weapon = attacker?.actor?.items.get(target.dataset.weaponId);
    if (!(weapon?.system instanceof SimonBirksWeapon)) return;
    if (await weapon.system.attack(attacker, defender))
      await this.render({ parts: ["tracker"] });
  }
}
