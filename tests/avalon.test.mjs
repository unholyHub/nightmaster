import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../js/avalon.js';

const game = (n, opts = {}) => V.newNotes(Array.from({ length: n }, (_, i) => `P${i}`), { ...V.defaultOptions(), ...opts });
const team = (st) => [...Array(V.teamSize(st, V.current(st).mission)).keys()];
const all = (st, yes) => Object.fromEntries(st.players.map((p) => [p.id, yes]));
const add = (st, approved, fails = null) => {
  st.draft.team = team(st);
  st.draft.votes = all(st, approved);
  assert.ok(V.saveRound(st, approved));
  if (fails !== null) V.setFails(st, st.rounds.length - 1, fails);
};

test('leader, mission and rejects follow the recorded proposals', () => {
  const st = game(5, { leader: '3' });
  add(st, false);
  add(st, false);
  assert.equal(V.rejects(st), 2);
  assert.equal(V.current(st).leader, 0);
  add(st, true, 0);
  assert.equal(V.rejects(st), 0);
  assert.equal(V.current(st).mission, 1);
});

test('outcome must agree with the known votes', () => {
  const st = game(6);
  assert.equal(V.canSave(st, true), false); // няма отбор
  st.draft.team = [0, 1];
  st.draft.votes = { 0: true, 1: true, 2: true, 3: true, 4: true }; // един без глас
  assert.equal(V.canSave(st, true) || V.canSave(st, false), false);
  st.draft.votes[5] = false;
  assert.ok(V.canSave(st, true));
  assert.equal(V.canSave(st, false), false);
  st.draft.votes = { 0: true, 1: true, 2: true, 3: false, 4: false, 5: false }; // равенство
  assert.equal(V.canSave(st, true), false);
  assert.ok(V.canSave(st, false));
});

test('two fails needed on mission 4 with 7+, stats count it', () => {
  const st = game(7);
  add(st, true, 0); add(st, true, 1); add(st, true, 1); add(st, true, 1);
  assert.equal(V.missions(st)[3].success, true);
  const x = V.playerStats(st, 0);
  assert.deepEqual([x.went.length, x.successes, x.fails, x.withFailCards], [4, 2, 2, 3]);
  assert.equal(V.setFails(st, 0, 4), false);
});

test('editing keeps fails, removing recalculates', () => {
  const st = game(5);
  add(st, true, 1);
  V.editRound(st, 0);
  st.draft.team = [2, 3];
  assert.ok(V.saveRound(st, true));
  assert.equal(st.rounds[0].fails, 1);
  assert.deepEqual(st.rounds[0].team, [2, 3]);
  V.removeRound(st, 0);
  assert.equal(V.current(st).mission, 0);
});

test('composition and reveal script', () => {
  assert.equal(V.composition(5, { mordred: true, morgana: true }).valid, false);
  assert.ok(!V.revealScript(V.defaultOptions()).join(' ').includes('Пърсивал'));
});

test('lady of the lake only after missions 2, 3 and 4', () => {
  const st = game(7, { lady: true });
  assert.equal(V.addLady(st, 6, 1, ''), false);
  add(st, true, 0);
  assert.equal(V.ladyState(st).available, false);
  add(st, true, 1);
  assert.ok(V.addLady(st, 6, 1, 'good'));
  assert.equal(V.ladyState(st).available, false); // една на мисия
  add(st, true, 0);
  assert.equal(V.addLady(st, 1, 6, ''), false); // вече е държал Дамата
  assert.equal(V.addLady(st, 2, 3, ''), false); // не е у него
  assert.ok(V.addLady(st, 1, 3, 'evil'));
});

test('analysis: failed team raises suspicion, probabilities sum to evil count', () => {
  const st = game(7);
  st.draft.team = [0, 1]; st.draft.votes = all(st, true); V.saveRound(st, true); V.setFails(st, 0, 1);
  const a = V.analyze(st);
  const p = (id) => a.players[id].p;
  assert.ok(Math.abs(a.players.reduce((s, x) => s + x.p, 0) - 3) < 1e-9);
  assert.ok(p(0) > a.prior && p(1) > a.prior && p(2) < a.prior);
  assert.ok(a.players[0].reasons[0].includes('М1'));
});

test('analysis: clean teams and own side are used, contradictions fall back', () => {
  const st = game(5, { me: '0', mySide: 'good' });
  assert.equal(V.analyze(st).players[0].p, 0);
  st.draft.team = [0, 1]; st.draft.votes = all(st, true); V.saveRound(st, true); V.setFails(st, 0, 2);
  const a = V.analyze(st);
  assert.ok(a.ignoredSide); // добър играч 0 е в отбор с 2 провала при само 2 зли: противоречие
});

test('analysis: opposing the only team that failed looks better than approving it', () => {
  const st = game(5);
  st.draft.team = [0, 1];
  st.draft.votes = { 0: true, 1: true, 2: true, 3: false, 4: false };
  V.saveRound(st, true); V.setFails(st, 0, 1);
  const a = V.analyze(st);
  assert.ok(a.players[3].p < a.players[2].p);
});
