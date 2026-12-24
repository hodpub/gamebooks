import BaseItem from "./_base.mjs";
import LogEntry from "./logEntry.mjs";
import LogEntryAnswer from "./logEntryAnswer.mjs";
import Equipment from "./equipment.mjs";
import SimonBirksWeapon from "./simon-birks-weapon.mjs";

const config = {
  logEntry: LogEntry,
  equipment: Equipment,
};

export { LogEntry, LogEntryAnswer, BaseItem, Equipment, SimonBirksWeapon, config, };
