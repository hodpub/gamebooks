const actionsInProgress = new WeakSet();

function activeCombatant(combat) {
  return combat.combatants.get(combat.combatantId) ?? combat.combatant;
}

function combatIsCurrent(combat) {
  return combat?.started && game.combats.get(combat.id) === combat;
}

/** Resolve one active combatant action and advance when the action is complete. */
export async function runCombatantAction(combatant, action, { shouldAdvance = () => true, onRoundEnd } = {}) {
  const combat = combatant?.combat;
  if (!combatIsCurrent(combat) || activeCombatant(combat)?.id !== combatant.id || actionsInProgress.has(combatant))
    return false;

  actionsInProgress.add(combatant);
  try {
    const result = await action();
    if (result === false || !combatIsCurrent(combat) || activeCombatant(combat)?.id !== combatant.id)
      return result === false ? false : true;
    if (!await shouldAdvance(result, combatant, combat))
      return true;

    const round = combat.round;
    await combat.nextTurn();
    if (combatIsCurrent(combat) && combat.round !== round && onRoundEnd)
      await onRoundEnd(combat, round);
    return true;
  }
  finally {
    actionsInProgress.delete(combatant);
  }
}
