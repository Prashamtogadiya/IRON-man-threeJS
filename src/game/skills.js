import { store } from '../core/save.js';
/** Three branches. A skill needs the one before it. Points: one for every two rifts closed, two for every story chapter, one for every rank. */
export const SKILLS = {
  hands: { name: 'Close combat', list: [
    ['fists', 'Weighted knuckles', 'Fists hit 25% harder and give back more energy', 1], ['execute', 'Field repair', 'Finishing moves restore 18% of your hull', 1], ['bulwark', 'Bulwark', 'Take 75% less damage in the middle of a blow', 2], ['quake', 'Aftershock', 'A slam from the air hits a second time, wider', 3]] },
  wings: { name: 'Flight', list: [
    ['slip', 'Quick step', 'Dodge again much sooner, for half the energy', 1], ['skim', 'Paint thinner', 'Skimming a wall fills Overdrive three times faster', 1], ['sonic', 'Sonic boom', 'Starting a boost throws back everything near you', 2], ['vector', 'Vectored thrust', 'Fly 10% faster and turn tighter', 3]] },
  core: { name: 'Reactor', list: [
    ['pierce', 'Overcharge', 'Every sixth pulse shot does four times the damage', 1], ['volley', 'Deep magazine', 'Two more missiles in every volley', 1], ['mirror', 'Mirror field', 'Aegis lasts longer and sends back every shot', 2], ['surge', 'Second heart', 'Overdrive lasts five seconds longer', 3]] },
};
export class Skills {
  constructor(game) { this.g = game; }
  on(id) { return this.g.save.skills.includes(id); }
  get earned() { const s = this.g.save; return Math.floor(s.wins / 2) + s.story.length * 2 + Math.floor(s.done.length / 3); }
  /** Points given by districts that trust you. */
  get gifts() { return this.g.save.gift ?? 0; }
  get spent() { return Object.values(SKILLS).flatMap((b) => b.list).reduce((a, [id, , , c]) => a + (this.on(id) ? c : 0), 0); }
  get free() { return this.earned + this.gifts - this.spent; }
  /** 'on', 'open', 'poor' (not enough points) or 'locked'. */
  state(id) { const b = Object.values(SKILLS).find((x) => x.list.some(([k]) => k === id)), i = b.list.findIndex(([k]) => k === id); return this.on(id) ? 'on' : i && !this.on(b.list[i - 1][0]) ? 'locked' : this.free >= b.list[i][3] ? 'open' : 'poor'; }
  buy(id) { if (this.state(id) !== 'open') return false; this.g.save.skills.push(id); store(this.g.save); this.g.player.st = this.g.player.stats(); return true; }
  refund() { this.g.save.skills = []; store(this.g.save); this.g.player.st = this.g.player.stats(); }
}
