import BaseActor from "./_base.mjs";
import BaseNPC from "./_base-npc.mjs";
import SimonBirksNPC from "./simon-birks-npc.mjs";

const config = {
  generic: BaseActor,
  simonBirksNpc: SimonBirksNPC,
};

export { BaseActor, BaseNPC, SimonBirksNPC, config };
