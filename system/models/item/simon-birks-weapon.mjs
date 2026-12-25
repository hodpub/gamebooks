import Equipment from "./equipment.mjs";
import { runCombatantAction } from "../../apps/combat/turn-flow.mjs";
import { resolveNpcSource } from "../../apps/combat/source-actor.mjs";
import { finishNpcEncounter } from "../../apps/combat/encounter.mjs";
import { getNpcTarget } from "../../apps/combat/targeting.mjs";
import { systemId } from "../../config/contants.mjs";

function tableDamage(result, remainingHealth) {
  const name = result?.name?.trim();
  if (/^miss$/i.test(name ?? "")) return { damage: 0, outrightKill: false };
  if (/^outright kill$/i.test(name ?? ""))
    return { damage: remainingHealth, outrightKill: true };
  if (/^\d+$/u.test(name ?? ""))
    return { damage: Number(name), outrightKill: false };
  throw new Error(`Invalid damage table result: ${name ?? "(missing)"}`);
}

/** Shared weapon fields for Simon Birks gamebooks. */
export default class SimonBirksWeapon extends Equipment {
  /** @inheritdoc */
  static defineSchema() {
    const fields = foundry.data.fields;
    const schema = super.defineSchema();

    schema.requiresAttackRoll = new fields.BooleanField({ initial: true });
    schema.fixedDamage = new fields.NumberField({ integer: true, min: 0, initial: null });
    schema.variableDamage = new fields.DocumentUUIDField();
    schema.ammunition = new fields.NumberField({ integer: true, min: 0, initial: null });

    return schema;
  }

  get quantityToShow() {
    if (this.ammunition != null)
      return this.ammunition;
    return this.quantity;
  }

  /** Whether this weapon is available for an ordinary combat attack. */
  get canAttack() {
    return true;
  }

  /** Resolve an embedded weapon attack during its owner's active turn. */
  async attack(attacker, defender) {
    const weapon = this.parent;
    if (!this.canAttack || !weapon || weapon.parent !== attacker?.actor || !attacker.actor?.isOwner ||
      !attacker.combat || defender?.combat !== attacker.combat ||
      getNpcTarget(attacker.combat) !== defender || defender.isDefeated ||
      (defender.actor?.system ?? defender.system)?.health?.value <= 0)
      return false;

    return runCombatantAction(attacker, async () => {
      if (this.ammunition != null && this.ammunition <= 0) {
        ui.notifications.warn(game.i18n.localize("GAMEBOOKS.Combat.NoAmmunition"));
        return false;
      }
      if ((this.requiresAttackRoll && this.fixedDamage == null) ||
        (this.fixedDamage == null && !this.variableDamage)) {
        ui.notifications.error(game.i18n.localize("GAMEBOOKS.Combat.NoDamageRule"));
        return false;
      }

      const defenderStats = defender.actor?.system ?? defender.system;
      const isSourceNpc = !!defender.getFlag?.(systemId, "sourceActorUuid");
      const source = isSourceNpc ? await resolveNpcSource(defender, "attacked") : null;
      if (isSourceNpc && !source) return false;

      let roll;
      let damage = 0;
      let outrightKill = false;
      try {
        if (this.requiresAttackRoll) {
          roll = await new gamebooks.documents.GamebookRoll(
            "2d6", attacker.actor.system.accuracy, CONFIG.GAMEBOOKS.ROLL.ROLL_TYPE.UNDER, {}
          ).roll();
          if (roll.rollResult > gamebooks.documents.GamebookRoll.ROLL_RESULT.FAIL)
            damage = this.fixedDamage ?? 0;
        }
        else if (this.variableDamage) {
          const table = await fromUuid(this.variableDamage);
          if (table?.documentName !== "RollTable")
            throw new Error(`Invalid damage table: ${this.variableDamage}`);
          const draw = await table.draw();
          ({ damage, outrightKill } = tableDamage(draw.results?.[0], defenderStats.health.value));
        }
        else
          damage = this.fixedDamage;
      }
      catch (error) {
        console.error("Weapon attack failed before resolution.", error);
        ui.notifications.error(error.message);
        return false;
      }

      const health = Math.max(0, defenderStats.health.value - damage);
      const key = outrightKill ? "OutrightKill" : damage === 0 ? "Miss" : health === 0 ? "Kill" : "Hit";
      const flavor = game.i18n.format(`GAMEBOOKS.Combat.${key}`, {
        attacker: attacker.name, defender: defender.name, damage,
      });
      if (roll) {
        const message = await roll.toMessage({
          speaker: ChatMessage.getSpeaker({ actor: attacker.actor, token: attacker.token }), flavor,
        });
        await gamebooks.helpers.utils.waitForDice(message.id);
      }
      else
        await ChatMessage.create({ content: flavor });

      if (damage > 0) {
        if (isSourceNpc)
          await source.attacked(defender, damage);
        else
          await defender.actor.update({ "system.health.value": health });
      }
      if (isSourceNpc && (defender.isDefeated || defender.system.health.value === 0))
        await finishNpcEncounter(attacker.combat);

      if (this.ammunition != null)
        await weapon.update({ "system.ammunition": this.ammunition - 1 });
      try {
        await this.postAttack(attacker, defender, { damage, outrightKill, hit: damage > 0 });
      }
      catch (error) {
        console.error("Post-attack effect failed.", error);
        ui.notifications.error(game.i18n.localize("GAMEBOOKS.Combat.PostAttackFailed"));
      }
      return true;
    }, { onRoundEnd: this.onRoundEnd?.bind(this) });
  }

  /** Extend a resolved attack with book-specific effects. */
  async postAttack(_attacker, _defender, _outcome) {}
}
