import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { GAMES, NIGHT } from '../js/data.js';

const make = (game, list, extra = null) => {
  const comp = {};
  list.forEach((r) => { comp[r] = (comp[r] || 0) + 1; });
  const st = E.newState(game, list.map((r, i) => `${r}${i}`), comp, extra);
  list.forEach((r, i) => E.assignRole(st, i, r));
  E.startNight(st);
  return st;
};
const dead = (st) => E.resolveNight(st).deaths.map((d) => d.id);

test('preset sizes match their names', () => {
  for (const g of Object.values(GAMES)) {
    for (const p of g.presets) {
      assert.equal(Object.values(p.roles).reduce((a, b) => a + b, 0), parseInt(p.name, 10), p.name);
      Object.keys(p.roles).forEach((k) => assert.ok(g.roles[k], k));
    }
  }
  for (const [game, steps] of Object.entries(NIGHT)) steps.forEach((s) => assert.ok(GAMES[game].roles[s.role], s.id));
});

test('protections', () => {
  const st = make('wolfed', ['werewolf', 'herbalist', 'bodyguard', 'miner', 'villager', 'alpha']);
  st.actions = { werewolf: [4] };
  assert.deepEqual(dead(st), [4]);
  st.actions.herbalist = [4];
  assert.deepEqual(dead(st), []);
  st.actions = { werewolf: [4], bodyguard: [4] };
  assert.deepEqual(dead(st), []);
  st.actions = { werewolf: [3], alpha: [3] };
  assert.deepEqual(dead(st), []);
  st.actions = { werewolf: [5] };
  assert.deepEqual(dead(st), []);
});

test('old man: first attack survives, double attack kills', () => {
  const st = make('wolfed', ['werewolf', 'alpha', 'oldman', 'villager', 'villager']);
  st.actions = { werewolf: [2] };
  assert.deepEqual(dead(st), []);
  st.actions = { werewolf: [2], alpha: [2] };
  assert.deepEqual(dead(st), [2]);
});

test('sorceress, hero shield and sacrifice', () => {
  const st = make('wolfed', ['werewolf', 'sorceress', 'hero', 'villager', 'villager']);
  st.actions = { werewolf: [3], sorceress: { heal: 3, poison: 4 } };
  assert.deepEqual(dead(st), [4]);
  st.actions = { werewolf: [3], hero: { save: 3 } };
  assert.deepEqual(dead(st), [2]);
  st.actions = { werewolf: [2] };
  assert.deepEqual(dead(st), []);
});

test('lovers, hunter, princess', () => {
  const st = make('wolfed', ['werewolf', 'hunter', 'villager', 'princess', 'villager']);
  st.lovers = [1, 2];
  E.applyDeaths(st, [{ id: 2, cause: 'x' }], 'night');
  assert.equal(E.byId(st, 1).alive, false);
  assert.equal(st.pending[0].type, 'hunter');
  E.applyDeaths(st, [{ id: 3, cause: 'x' }], 'lynch');
  assert.equal(st.powersLost, true);
});

test('wolfed winners and vampire rhythm', () => {
  const st = make('wolfed', ['werewolf', 'villager', 'villager', 'vampire']);
  assert.equal(E.vampiresHunt(st), false);
  E.byId(st, 3).alive = false;
  E.byId(st, 1).alive = false;
  assert.equal(E.checkWinner(st)[0].team, 'Върколаците');
});

test('leper stops wolves for one night', () => {
  const st = make('wolfed', ['werewolf', 'leper', 'villager', 'villager', 'villager']);
  st.actions = { werewolf: [1] };
  E.finishNight(st, E.resolveNight(st).deaths);
  E.startNight(st);
  assert.equal(st.steps.find((s) => s.id === 'werewolf').fake, true);
});

test('vampire night: bite, cook, blessing, slayer, insomniac', () => {
  const st = make('nv', ['vampire', 'cook', 'priest', 'slayer', 'villager', 'insomniac']);
  assert.equal(st.steps[0].id, 'priest');
  st.actions = { priest: [4], vampire: [1], slayer: [4] };
  assert.deepEqual(dead(st), []);
  assert.equal(E.insomniacSees(st, 5), true);
  E.finishNight(st, []);
  assert.equal(E.resolveBite(st).id, null);
  E.startNight(st);
  st.actions = { slayer: [5] };
  assert.equal(E.resolveNight(st).effects.slayerLost, true);
});

test('vampire night winners', () => {
  const st = make('nv', ['vampire', 'villager', 'oracle']);
  E.byId(st, 0).alive = false;
  assert.equal(E.checkWinner(st)[0].team, 'Селяните');
});

test('vote cap and mayor tie-break', () => {
  const st = make('wolfed', ['werewolf', 'villager', 'villager', 'villager']);
  assert.equal(E.voteCap(st, { 0: 2, 1: 2 }), 4);
  st.mayor = 1;
  assert.equal(E.voteCap(st, { 0: 2, 1: 2 }), 5);
  assert.equal(E.voteCap(st, { 0: 3, 1: 1 }), 4);
  assert.equal(E.voteCap(make('nv', ['vampire', 'villager', 'oracle']), {}), 3);
});

test('lynching needs a majority of all voters', () => {
  const st = make('nv', ['vampire', 'villager', 'villager', 'villager', 'villager', 'oracle', 'cook', 'villager']);
  assert.equal(E.trialVoters(st), 7);
  assert.equal(E.canLynch(st, 3, 0), false);
  assert.equal(E.canLynch(st, 4, 3), true);
  assert.equal(E.canLynch(st, 4, 4), false);
  assert.equal(E.canLynch(st, 8, 0), false);
});

test('log entries keep the players they concern, night actions included', () => {
  const st = E.newState('wolfed', ['A', 'B', 'C', 'D', 'E', 'F'], { werewolf: 1, seer: 1, villager: 4 });
  E.assignRole(st, 0, 'werewolf'); E.assignRole(st, 1, 'seer'); E.fillVillagers(st);
  E.startNight(st);
  st.actions.werewolf = [2];
  st.actions.seer = [0];
  E.finishNight(st, [{ id: 2, cause: 'Върколаци' }]);
  const of = (id) => st.log.filter((l) => l.ids.includes(id)).map((l) => l.text);
  assert.ok(of(2).some((t) => t.includes('Върколак') && t.includes('3. C')));
  assert.ok(of(2).some((t) => t.includes('умира')));
  assert.ok(of(1).some((t) => t.includes('Ясновидка') && t.includes('1. A')));
  assert.ok(of(0).some((t) => t.includes('Ясновидка')));
  assert.deepEqual(st.notes, {});
});
