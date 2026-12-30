/** Everything anybody says. tools/voices.py records these into public/assets/vo; a line without a recording is read by the computer's own voice. */
export const LINES = {
  suit: {
    boot: ['Suit online. All systems ready.', 'Good to have you back. Systems green.'], rift: ['Rift opening. Marking it now.', 'I am reading a new rift.', 'Contact. Something is coming through.'], boss: ['Warning. Something very large is coming through.'],
    low: ['Hull below thirty percent. Break away.', 'Armor is failing. Get clear.'], crit: ['Hull critical.'], power: ['Overdrive is ready.'], over: ['Overdrive engaged.'], win: ['Rift closed. Nice work.', 'Area clear. Bounty received.', 'That was the last of them.', 'All quiet. For now.'],
    hunter: ['Hunter inbound. Find a corner.', 'You have a hunter on your tail.'], shaken: ['It hit the wall. Nice flying.', 'Hunter lost.'], rescue: ['Escape pods falling. Catch them.'], runner: ['A courier drone is running. Stay on it.'], saved: ['Pod secured.'], done: ['Everyone is safe.'], fail: ['We lost that one.'], energy: ['Energy depleted.'], down: ['Suit offline. Rebooting.'], perfect: ['Perfect timing.'], stagger: ['It is off balance. Go in now.'], storm: ['Storm front moving in. Mind the lightning.'], base: ['Welcome home.'],
    flares: ['Flares away.'], scan: ['Targets marked.', 'I see them. Weak points are lit.'], colossus: ['Colossus is on its way down. Stand still.'], colossusout: ['Colossus is spent. Getting you out.'], legion: ['Calling every suit we have.', 'All suits, on me.'],
  },
  vael: { crash: ['Clumsy.', 'Hm. A wall.'], learn: ['I know that one.', 'You always do that.', 'Again? I was ready for it.', 'I have watched you. That will not work twice.'], two: ['Enough. Now I stop being polite.'], three: ['You will not take this from me!'] },
  vesper: { call: ['On my way.', 'Right beside you.'], hit: ['Nice one.', 'Got it.'], bye: ['Refuelling. Call me again.'] },
};
/** Six chapters. Each step: do, then what it needs. say: [who, line] pairs, spoken as the step begins. */
export const CHAPTERS = [
  { id: 'c1', world: 'prime', name: 'First light', text: 'A rift opens over Meridian in broad daylight, and there are people on the roof.', pay: 800, steps: [
    { do: 'film', scene: 'c1_open' },
    { do: 'go', at: 'roof', name: 'Burning roof', say: [['juno', 'This is Juno, Meridian rescue. There is a fire on a tower roof and three people cannot get down.'], ['juno', 'You are the only one here who can fly. Please hurry.']] },
    { do: 'rescue', n: 3, name: 'Carry them down', say: [['juno', 'Take them one at a time. The medics are waiting at the green light.']] },
    { do: 'fight', type: 'skitter', say: [['suit', 'The fire was not an accident. A rift is opening right above it.']] },
    { do: 'fight', type: 'brute', say: [['juno', 'Something bigger is behind them!']] },
    { do: 'film', scene: 'c1_end' }] },
  { id: 'c2', world: 'neon', name: 'Midnight courier', text: 'In Neon Umbra somebody is selling keys that open rifts.', pay: 1100, steps: [
    { do: 'film', scene: 'c2_open' },
    { do: 'runner', name: 'Catch the courier', say: [['vesper', 'You must be the one from Meridian. I am Vesper. I have been hunting these couriers for weeks.'], ['vesper', 'That drone carries a rift key. Do not let it get away.']] },
    { do: 'fight', type: 'choir', say: [['vesper', 'It called for help. Break the shield carrier first.']] },
    { do: 'fight', type: 'haunt', say: [['vesper', 'Two more. Look out for the harpoon.']] },
    { do: 'film', scene: 'c2_meet' },
    { do: 'lose', type: 'vael', secs: 42, name: 'Hold out', say: [['suit', 'I do not have a match for this suit. Be careful.']] },
    { do: 'film', scene: 'c2_lost' },
    { do: 'talk', say: [['vesper', 'The key has a maker\'s mark. One name. Vael.'], ['vael', 'She is quick, your friend. Quick things break.'], ['vesper', 'Call me when you need another pair of hands. I mean it.'], ['suit', 'We lost. But I have recorded every move he made.']] }] },
  { id: 'c3', world: 'cinder', name: 'The furnace', text: 'Cinder Reach burned because its rift was never closed. The machine that can close it still works.', pay: 1500, steps: [
    { do: 'film', scene: 'c3_open' },
    { do: 'go', at: 'street', name: 'Rift anchor', say: [['vesper', 'There is an old rift anchor in the ruins. If we can start it, this world can finally cool down.']] },
    { do: 'defend', waves: ['skitter', 'rams', 'guard'], name: 'Protect the anchor', say: [['suit', 'Anchor starting. It will need time, and it is very loud.']] },
    { do: 'fight', type: 'titan', say: [['vesper', 'The ground is shaking. That is not the anchor!']] },
    { do: 'talk', say: [['vael', 'Do you know what this city was called before it burned? No. Nobody does.'], ['vael', 'I was its guardian. I wore the armor before you.'], ['suit', 'That is not possible. This suit has had only one pilot in my records.']] }] },
  { id: 'c4', world: 'cryon', name: 'Cold trail', text: 'A survey team went looking for Vael in Cryon Drift. Their beacons are still blinking.', pay: 1900, steps: [
    { do: 'film', scene: 'c4_open' },
    { do: 'go', at: 'far', name: 'Survey beacon', say: [['juno', 'Our survey team stopped answering an hour ago. The cold will not give them much longer.']] },
    { do: 'rescue', n: 4, name: 'Bring them to the shelter', say: [['suit', 'I read four heartbeats. Their shelter is close.']] },
    { do: 'fight', type: 'snare', say: [['suit', 'We were followed.']] },
    { do: 'film', scene: 'c4_meet' },
    { do: 'fight', type: 'vael', until: 0.6 },
    { do: 'film', scene: 'c4_end' }] },
  { id: 'c5', world: 'dune', name: 'Buried throne', text: 'Four pylons under the sand feed every rift in the six worlds.', pay: 2400, steps: [
    { do: 'film', scene: 'c5_open' },
    { do: 'pylons', n: 4, name: 'Destroy the pylons', say: [['vesper', 'Four pylons. Each one feeds rifts in a different world. Take them all down.']] },
    { do: 'fight', type: 'hunt', say: [['suit', 'The pylons are gone. Something noticed.']] },
    { do: 'fight', type: 'leviathan', say: [['vesper', 'Look at the sky.']] },
    { do: 'talk', say: [['vael', 'Six worlds, and every one of them will burn like mine did. I am not opening the rifts. I am moving everyone out before it happens.'], ['vesper', 'By dropping monsters on them?'], ['vael', 'People do not leave their homes when you ask nicely.']] }] },
  { id: 'c6', world: 'xanthe', name: 'The Rift King', text: 'Xanthe Veil. The last rift, and the one who holds it open.', pay: 6000, steps: [
    { do: 'film', scene: 'c6_open' },
    { do: 'fight', type: 'snare', say: [['vesper', 'He knows we are here. His guards are coming.']] },
    { do: 'fight', type: 'choir', say: [['vesper', 'I will hold the ones on the ground. You go up.']] },
    { do: 'fight', type: 'vael', say: [['vael', 'I could not save my city. I will not watch it happen six more times.'], ['suit', 'His shield stops every shot. You will have to do this by hand.']] },
    { do: 'film', scene: 'c6_end' },
    { do: 'talk', say: [['vesper', 'Someone still has to keep watch. I know a good roof in Meridian.']] }] },
];
export const lineId = (who, t) => { let h = 5381; for (const c of who + '|' + t) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return who[0] + h.toString(36); };
export const allLines = () => [...Object.entries(LINES).flatMap(([w, o]) => Object.values(o).flat().map((t) => [w, t])), ...CHAPTERS.flatMap((c) => c.steps.flatMap((s) => s.say ?? []))];
