// Авалон: записки на играч или водене на играта. Без DOM. Пазят се само предложенията; всичко друго се извежда от тях.

export const EVIL_COUNT = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };

export const TEAM_SIZES = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};

export const ROLES = {
  merlin: { name: 'Мерлин', side: 'good', desc: 'Вижда злите в началото (без Мордред). Ако злите го посочат накрая, печелят.' },
  percival: { name: 'Пърсивал', side: 'good', desc: 'Вижда Мерлин, а с него и Моргана, без да знае кой кой е.' },
  servant: { name: 'Последовател на Артур', side: 'good', desc: 'Няма умения. В мисия играе само „Успех“.' },
  assassin: { name: 'Убиец', side: 'wolf', desc: 'След три успешни мисии посочва кой е Мерлин.' },
  mordred: { name: 'Мордред', side: 'wolf', desc: 'Мерлин не го вижда.' },
  morgana: { name: 'Моргана', side: 'wolf', desc: 'Показва се на Пърсивал като Мерлин.' },
  oberon: { name: 'Оберон', side: 'wolf', desc: 'Не познава другите зли и те не го познават. Мерлин го вижда.' },
  minion: { name: 'Слуга на Мордред', side: 'wolf', desc: 'Познава другите зли (без Оберон). Може да играе „Провал“.' },
};

export const OPTIONAL = ['percival', 'mordred', 'morgana', 'oberon'];
export const defaultOptions = () => ({ percival: false, mordred: false, morgana: false, oberon: false, lady: false, targeting: false, leader: '', me: '', mySide: '', mode: 'player', roles: {} });

export function composition(n, opts) {
  const evil = EVIL_COUNT[n];
  const specials = ['mordred', 'morgana', 'oberon'].filter((k) => opts[k]);
  const minions = evil - 1 - specials.length;
  const servants = n - evil - 1 - (opts.percival ? 1 : 0);
  const list = { merlin: 1 };
  if (opts.percival) list.percival = 1;
  if (servants > 0) list.servant = servants;
  list.assassin = 1;
  specials.forEach((k) => { list[k] = 1; });
  if (minions > 0) list.minion = minions;
  return { good: n - evil, evil, list, valid: minions >= 0 };
}

export function revealScript(opts) {
  const oberon = opts.oberon ? ', без Оберон' : '';
  const lines = [
    'Всички затворете очи и протегнете напред свит юмрук.',
    `Злите${oberon}, отворете очи и се огледайте, за да се запомните.`,
    'Злите, затворете очи.',
    `${opts.mordred ? 'Злите, без Мордред' : 'Всички зли'}${opts.oberon ? ', включително Оберон' : ''}, вдигнете палец, за да ви види Мерлин.`,
    'Мерлин, отвори очи и запомни злите.',
    'Свалете палците и свийте юмруци.',
    'Мерлин, затвори очи.',
  ];
  if (opts.percival) {
    const who = opts.morgana ? 'Мерлин и Моргана' : 'Мерлин';
    lines.push(
      `${who}, вдигнете палец, за да ${opts.morgana ? 'ви' : 'те'} види Пърсивал.`,
      `Пърсивал, отвори очи и виж ${opts.morgana ? 'кои са Мерлин и Моргана' : 'кой е Мерлин'}.`,
      `${who}, ${opts.morgana ? 'свалете палците и свийте юмруци' : 'свали палеца и свий юмрук'}.`,
      'Пърсивал, затвори очи.',
    );
  }
  lines.push('Сега всички заедно отворете очи.');
  return lines;
}

export function newNotes(names, opts) {
  const host = opts.mode === 'host';
  return {
    v: 2, game: 'avalon', mode: host ? 'host' : 'player', opts: { ...opts, roles: undefined },
    roles: host ? Object.fromEntries(Object.entries(opts.roles || {}).map(([i, k]) => [Number(i), k])) : {},
    assassination: null,
    players: names.map((name, id) => ({ id, name })),
    me: host || opts.me === '' ? null : Number(opts.me),
    firstLeader: opts.leader === '' ? 0 : Number(opts.leader),
    rounds: [], draft: emptyDraft(), marks: {}, notes: {}, lady: [],
  };
}

// leader, mission и team са null, докато не бъдат сменени на ръка.
// Докато отборът не е пипан, в него е само лидерът (обикновено той ходи на мисията).
export function emptyDraft() { return { leader: null, mission: null, team: null, votes: {}, edit: null }; }

export const teamSize = (st, i) => TEAM_SIZES[st.players.length][i];
export const failsNeeded = (st, i) => (i === 3 && st.players.length >= 7 ? 2 : 1);

// Резултат на всяка от петте мисии: null или предложението, с което е изиграна.
export function missions(st) {
  const out = [null, null, null, null, null];
  st.rounds.forEach((r) => { if (r.approved && r.fails !== null) out[r.mission] = { ...r, success: r.fails < failsNeeded(st, r.mission) }; });
  return out;
}

export function rejects(st) {
  let n = 0;
  for (let i = st.rounds.length - 1; i >= 0 && !st.rounds[i].approved; i -= 1) n += 1;
  return n;
}

// Предложенията, групирани по мисия (по номер на мисията), без мисиите, за които още няма предложение.
// index е мястото в st.rounds, за поправка и изтриване.
export function byMission(st) {
  const done = missions(st);
  return done.map((result, mission) => {
    const all = st.rounds.map((r, index) => ({ ...r, index })).filter((r) => r.mission === mission);
    return { mission, result, approved: all.filter((r) => r.approved), rejected: all.filter((r) => !r.approved) };
  }).filter((m) => m.approved.length || m.rejected.length);
}

export function nextLeader(st) {
  const last = st.rounds[st.rounds.length - 1];
  return last ? (last.leader + 1) % st.players.length : st.firstLeader;
}

export const nextMission = (st) => Math.max(0, missions(st).findIndex((m) => !m));

export function current(st) {
  const d = st.draft;
  const leader = d.leader ?? nextLeader(st);
  return { ...d, leader, mission: d.mission ?? nextMission(st), team: d.team ?? [leader] };
}

// Одобрена мисия, за която още не са записани картите.
export const awaiting = (st) => st.rounds.findIndex((r) => r.approved && r.fails === null);
// Водещият знае ролите, затова „Провал“ могат да са най-много колкото са злите в отбора.
export const maxFails = (st, r) => (isHost(st) ? evilIn(st, r.team) : Math.min(r.team.length, EVIL_COUNT[st.players.length]));

// Изходът се записва чак когато всички са гласували, и само ако съвпада с гласовете.
export function canSave(st, approved) {
  const d = current(st);
  if (d.team.length !== teamSize(st, d.mission)) return false;
  const n = st.players.length;
  const all = Object.values(d.votes);
  if (all.length !== n) return false;
  return all.filter(Boolean).length > n / 2 === approved;
}

export function saveRound(st, approved) {
  if (!canSave(st, approved)) return false;
  const d = current(st);
  const old = d.edit === null ? null : st.rounds[d.edit];
  const round = { mission: d.mission, leader: d.leader, team: [...d.team].sort((a, b) => a - b), votes: { ...d.votes }, approved, fails: null };
  if (old && approved && old.fails !== null && old.fails <= maxFails(st, round)) round.fails = old.fails;
  if (old) st.rounds[d.edit] = round;
  else st.rounds.push(round);
  st.draft = emptyDraft();
  return true;
}

export function setFails(st, index, fails) {
  const r = st.rounds[index];
  if (!r?.approved || fails < 0 || fails > maxFails(st, r)) return false;
  r.fails = fails;
  return true;
}

export function editRound(st, index) {
  const r = st.rounds[index];
  st.draft = { leader: r.leader, mission: r.mission, team: [...r.team], votes: { ...r.votes }, edit: index };
}

export function removeRound(st, index) {
  st.rounds.splice(index, 1);
  st.draft = emptyDraft();
}

export function status(st) {
  const w = isHost(st) ? winner(st) : null;
  if (w) return w.text;
  const done = missions(st).filter(Boolean);
  if (done.filter((m) => !m.success).length >= 3) return 'Три провалени мисии – злите печелят.';
  if (done.filter((m) => m.success).length >= 3) return 'Три успешни мисии – Убиецът търси Мерлин.';
  if (rejects(st) >= 5) return 'Пет отхвърлени отбора поред – злите печелят.';
  return null;
}

export function playerStats(st, id) {
  const went = st.rounds.filter((r) => r.approved && r.team.includes(id));
  const failed = (r) => r.fails !== null && r.fails >= failsNeeded(st, r.mission);
  const voted = st.rounds.filter((r) => id in r.votes);
  const supported = {};
  const opposed = {};
  voted.forEach((r) => {
    const into = r.votes[id] ? supported : opposed;
    into[r.leader] = (into[r.leader] || 0) + 1;
  });
  return {
    went,
    successes: went.filter((r) => r.fails !== null && !failed(r)).length,
    fails: went.filter(failed).length,
    withFailCards: went.filter((r) => r.fails > 0).length,
    yes: voted.filter((r) => r.votes[id]).length,
    no: voted.filter((r) => !r.votes[id]).length,
    supported,
    opposed,
  };
}

// Дамата от езерото: по една проверка след приключена 2-ра, 3-та и 4-та мисия (общо три).
export function ladyState(st) {
  const done = missions(st).filter(Boolean).length;
  const used = st.lady.length;
  const allowed = Math.min(Math.max(done - 1, 0), 3);
  const n = st.players.length;
  const last = st.lady[used - 1];
  return {
    available: !status(st) && used < allowed,
    after: used < 3 ? used + 2 : null, // след коя мисия е следващата проверка
    holder: last ? last.to : (st.firstLeader - 1 + n) % n, // в началото е вдясно от първия лидер
    fixed: used > 0,
    held: st.lady.flatMap((l) => [l.from, l.to]),
  };
}

export function addLady(st, from, to, said) {
  const x = ladyState(st);
  if (!x.available || from === to || x.held.includes(to) || (x.fixed && from !== x.holder)) return false;
  st.lady.push({ from, to, said });
  return true;
}

/* ---------- Режим „водещ“ ---------- */

export const isHost = (st) => st.mode === 'host';
export const sideOf = (role) => (ROLES[role]?.side === 'good' ? 'good' : 'evil');
export const evilIn = (st, team) => team.filter((id) => sideOf(st.roles[id]) === 'evil').length;
export const withRole = (st, role) => st.players.filter((p) => st.roles[p.id] === role).map((p) => p.id);

// Всички карти с роли за n играчи, по реда на composition.
export function roleCards(n, opts) {
  return Object.entries(composition(n, opts).list).flatMap(([k, c]) => Array(c).fill(k));
}

// Раздаване на случаен принцип: { индекс на играч: роля }.
export function dealRoles(n, opts, rnd = Math.random) {
  const cards = roleCards(n, opts);
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return Object.fromEntries(cards.map((k, i) => [i, k]));
}

// Ролите са пълни и съвпадат със състава.
export function rolesValid(n, opts, roles) {
  if (!composition(n, opts).valid) return false;
  const given = Array.from({ length: n }, (_, i) => roles?.[i]).filter(Boolean).sort();
  return given.length === n && given.join() === roleCards(n, opts).sort().join();
}

// Кой кого вижда в началото. Само за екрана на водещия.
export function sightings(st) {
  const evil = st.players.filter((p) => sideOf(st.roles[p.id]) === 'evil').map((p) => p.id);
  const merlin = withRole(st, 'merlin');
  return {
    evilTogether: evil.filter((id) => st.roles[id] !== 'oberon'),
    merlinSees: evil.filter((id) => st.roles[id] !== 'mordred'),
    percivalSees: [...merlin, ...withRole(st, 'morgana')].sort((a, b) => a - b),
  };
}

export const missionsDone = (st) => {
  const done = missions(st).filter(Boolean);
  return { ok: done.filter((m) => m.success).length, bad: done.filter((m) => !m.success).length };
};

export const needsAssassin = (st) => isHost(st) && missionsDone(st).ok >= 3 && missionsDone(st).bad < 3 && !st.assassination;

// Убиецът посочва кого смята за Мерлин; след това играта е приключила.
export function assassinate(st, target) {
  if (!needsAssassin(st) || !st.players[target]) return false;
  st.assassination = { target, hit: st.roles[target] === 'merlin' };
  return true;
}

// Победител в режим „водещ“: null, докато играта не е приключила.
export function winner(st) {
  const { ok, bad } = missionsDone(st);
  if (bad >= 3) return { side: 'evil', text: 'Три провалени мисии – злите печелят.' };
  if (rejects(st) >= 5) return { side: 'evil', text: 'Пет отхвърлени отбора поред – злите печелят.' };
  if (ok >= 3 && st.assassination) {
    return st.assassination.hit
      ? { side: 'evil', text: 'Убиецът позна Мерлин – злите печелят.' }
      : { side: 'good', text: 'Убиецът не позна Мерлин – добрите печелят.' };
  }
  return null;
}

/* ---------- Анализ на поведението ---------- */

const choose = (n, k) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i += 1) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

// Всички множества от e зли играчи като битови маски.
function evilSets(n, e) {
  const out = [];
  const walk = (start, left, mask) => {
    if (left === 0) { out.push(mask); return; }
    for (let i = start; i <= n - left; i += 1) walk(i + 1, left - 1, mask | (1 << i));
  };
  walk(0, e, 0);
  return out;
}

// Допускания на модела. Това е оценка, не доказателство.
const MODEL = {
  failChance: 0.6, // зъл в отбор играе „Провал“
  evilYesWithEvil: 0.85, // зъл одобрява отбор със зъл
  evilYesClean: 0.35, // зъл одобрява отбор без зъл
  goodYes: 0.6, // добър одобрява отбор
  evilLeaderBias: 3, // зъл лидер предпочита отбор със зъл
  ladyTruthGood: 0.98,
  ladyEvil: 0.5,
};

const binom = (m, f, p) => choose(m, f) * p ** f * (1 - p) ** (m - f);

export const LEVELS = [
  { key: 'good', text: 'вероятно добър', mark: 'good' },
  { key: 'lean-good', text: 'по-скоро добър', mark: 'good' },
  { key: 'unknown', text: 'неясен', mark: null },
  { key: 'sus', text: 'съмнителен', mark: 'sus' },
  { key: 'evil', text: 'вероятно зъл', mark: 'evil' },
];

export function levelOf(p, prior) {
  const d = p - prior;
  if (d <= -0.2 || p <= 0.05) return LEVELS[0];
  if (d <= -0.07) return LEVELS[1];
  if (d < 0.07) return LEVELS[2];
  if (d < 0.2 && p < 0.75) return LEVELS[3];
  return LEVELS[4];
}

function reasons(st, id) {
  const M = (rs) => rs.map((r) => `М${r.mission + 1}`).join(', ');
  const rounds = st.rounds.filter((r) => r.approved && r.fails !== null);
  const groups = [
    ['в отбор с карта „Провал“', rounds.filter((r) => r.fails > 0 && r.team.includes(id))],
    ['одобрил отбор с „Провал“', rounds.filter((r) => r.fails > 0 && !r.team.includes(id) && r.votes[id] === true)],
    ['водил отбор с „Провал“', rounds.filter((r) => r.fails > 0 && r.leader === id && !r.team.includes(id))],
    ['в чист отбор', rounds.filter((r) => r.fails === 0 && r.team.includes(id))],
    ['против отбор, който се оказа чист', rounds.filter((r) => r.fails === 0 && !r.team.includes(id) && r.votes[id] === false)],
  ];
  return groups.filter(([, rs]) => rs.length).map(([text, rs]) => `${text} (${M(rs)})`);
}

// Вероятност всеки играч да е зъл: претегля всички възможни подредби на злите
// според гласовете, водачите и картите „Провал“. Връща null при противоречиви данни.
export function analyze(st, { useMySide = true } = {}) {
  const n = st.players.length;
  const e = EVIL_COUNT[n];
  const sets = evilSets(n, e);
  const at = (mask, i) => (mask >> i) & 1;
  const side = useMySide && st.me !== null ? st.opts.mySide : '';

  const weights = sets.map((mask) => {
    if (side === 'good' && at(mask, st.me)) return 0;
    if (side === 'evil' && !at(mask, st.me)) return 0;
    let w = 1;
    for (const r of st.rounds) {
      const k = r.team.length;
      const evilIn = r.team.filter((i) => at(mask, i)).length;
      const total = choose(n, k);
      const z = total + (MODEL.evilLeaderBias - 1) * (total - choose(n - e, k));
      if (at(mask, r.leader)) w *= ((evilIn > 0 ? MODEL.evilLeaderBias : 1) * total) / z;
      for (const [id, yes] of Object.entries(r.votes)) {
        if (at(mask, +id)) {
          const pYes = evilIn > 0 ? MODEL.evilYesWithEvil : MODEL.evilYesClean;
          w *= yes ? pYes : 1 - pYes;
        } else w *= yes ? MODEL.goodYes : 1 - MODEL.goodYes;
      }
      if (r.approved && r.fails !== null) w *= binom(evilIn, r.fails, MODEL.failChance);
    }
    for (const l of st.lady) {
      if (!l.said) continue;
      if (at(mask, l.from)) w *= MODEL.ladyEvil;
      else w *= (l.said === 'evil') === Boolean(at(mask, l.to)) ? MODEL.ladyTruthGood : 1 - MODEL.ladyTruthGood;
    }
    return w;
  });

  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) {
    // Данните противоречат на избраната от теб страна: пробвай без нея.
    const without = side ? analyze(st, { useMySide: false }) : null;
    return without && { ...without, ignoredSide: true };
  }
  const prior = e / n;
  const players = st.players.map((p) => {
    const prob = sets.reduce((a, mask, i) => a + (at(mask, p.id) ? weights[i] : 0), 0) / sum;
    return { id: p.id, p: prob, level: levelOf(prob, prior), reasons: reasons(st, p.id) };
  });
  return { prior, players, evidence: st.rounds.length, side };
}
