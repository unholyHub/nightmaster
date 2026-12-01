// Авалон: записки на играч. Без DOM. Пазят се само предложенията; всичко друго се извежда от тях.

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
export const defaultOptions = () => ({ percival: false, mordred: false, morgana: false, oberon: false, lady: false, targeting: false, leader: '', me: '' });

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
  return {
    v: 2, game: 'avalon', opts: { ...opts },
    players: names.map((name, id) => ({ id, name })),
    me: opts.me === '' ? null : Number(opts.me),
    firstLeader: opts.leader === '' ? 0 : Number(opts.leader),
    rounds: [], draft: emptyDraft(), marks: {}, notes: {}, lady: [],
  };
}

// leader и mission са null, докато не бъдат сменени на ръка.
export function emptyDraft() { return { leader: null, mission: null, team: [], votes: {}, edit: null }; }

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

export function nextLeader(st) {
  const last = st.rounds[st.rounds.length - 1];
  return last ? (last.leader + 1) % st.players.length : st.firstLeader;
}

export const nextMission = (st) => Math.max(0, missions(st).findIndex((m) => !m));

export function current(st) {
  const d = st.draft;
  return { ...d, leader: d.leader ?? nextLeader(st), mission: d.mission ?? nextMission(st) };
}

// Одобрена мисия, за която още не са записани картите.
export const awaiting = (st) => st.rounds.findIndex((r) => r.approved && r.fails === null);
export const maxFails = (st, r) => Math.min(r.team.length, EVIL_COUNT[st.players.length]);

// Дали записаните гласове допускат този изход. Непълни гласове са позволени.
export function canSave(st, approved) {
  const d = current(st);
  if (d.team.length !== teamSize(st, d.mission)) return false;
  const n = st.players.length;
  const all = Object.values(d.votes);
  const yes = all.filter(Boolean).length;
  const no = all.length - yes;
  return approved ? n - no > n / 2 : yes <= n / 2;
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
