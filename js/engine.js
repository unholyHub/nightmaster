// Чиста игрова логика без DOM, за да се тества с Node.
import { GAMES, NIGHT } from './data.js';

export function newState(game, names, composition, extraRole = null) {
  return {
    v: 1, game, composition: { ...composition }, extraRole,
    players: names.map((name, i) => ({ id: i, name, role: null, alive: true })),
    night: 0, day: 0, phase: 'ready',
    steps: [], stepIndex: 0, actions: {},
    lovers: [], charmed: [], mayor: null,
    used: {}, last: {},
    powersLost: false, wolvesSick: false, innkeeper: null, bite: null,
    pending: [], log: [], notes: {},
  };
}

export const roleOf = (st, p) => GAMES[st.game].roles[p.role || GAMES[st.game].filler];
export const byId = (st, id) => st.players.find((p) => p.id === id);
export const alive = (st) => st.players.filter((p) => p.alive);
export const withRole = (st, role) => st.players.filter((p) => p.role === role);
export const aliveWith = (st, role) => st.players.filter((p) => p.alive && p.role === role);
// Играчите се показват с номера на мястото си: "3. Вики".
export const label = (p) => `${p.id + 1}. ${p.name}`;
export const nameOf = (st, id) => (byId(st, id) ? label(byId(st, id)) : '?');
// ids са играчите, които засяга записът; по тях се прави дневникът на всеки играч.
export const addLog = (st, text, ids = []) => st.log.push({ at: st.phase === 'night' ? `Нощ ${st.night}` : `Ден ${st.day}`, text, ids: [...new Set(ids)] });

// Записва нощните действия в дневника, за да се виждат при участниците.
function logActions(st) {
  const stepRole = Object.fromEntries(NIGHT[st.game].map((s) => [s.id, s.role]));
  const names = (list) => list.map((id) => nameOf(st, id)).join(', ');
  for (const [id, v] of Object.entries(st.actions)) {
    const role = stepRole[id] || id;
    const title = GAMES[st.game].roles[role]?.name || id;
    const actors = st.players.filter((p) => p.role === role).map((p) => p.id);
    let targets = [];
    let text = '';
    if (id === 'sorceress') {
      const parts = [];
      if (v.heal != null) { parts.push(`лекува ${nameOf(st, v.heal)}`); targets.push(v.heal); }
      if (v.poison != null) { parts.push(`отравя ${nameOf(st, v.poison)}`); targets.push(v.poison); }
      text = parts.join(', ');
    } else if (id === 'hero') {
      if (v.save != null) { targets = [v.save]; text = `спасява ${nameOf(st, v.save)}`; }
    } else if (id === 'sword') {
      targets = [...v];
      text = `меч за ${nameOf(st, v[0])}, който убива ${nameOf(st, v[1])}`;
    } else if (Array.isArray(v) && v.length) {
      targets = v;
      text = names(v);
    }
    if (text) addLog(st, `${title}: ${text}`, [...actors, ...targets]);
  }
}

const isWolf = (p) => p.role === 'werewolf' || p.role === 'alpha';
export const isEvil = (st, p) => ['wolf', 'vamp'].includes(roleOf(st, p).side);

// Колко карти от роля още нямат собственик.
export function missingCount(st, role) {
  return Math.max(0, (st.composition[role] || 0) - withRole(st, role).length);
}

export function assignRole(st, id, role) {
  byId(st, id).role = role;
}

export function fillVillagers(st) {
  const filler = GAMES[st.game].filler;
  const othersAssigned = Object.keys(st.composition).every((k) => k === filler || missingCount(st, k) === 0);
  if (!othersAssigned) return false;
  st.players.forEach((p) => { if (!p.role) p.role = filler; });
  return true;
}

// Неразпознати специални роли (за тях няма нощна стъпка или тя е пропусната).
export function unidentified(st) {
  return Object.keys(st.composition).filter((k) => k !== GAMES[st.game].filler && missingCount(st, k) > 0);
}

export function passiveUnidentified(st) {
  return unidentified(st).filter((k) => !NIGHT[st.game].some((s) => s.id !== 'drunk' && (s.group || [s.role]).includes(k)));
}

export function bardCount(st) {
  return st.players.length > 10 ? 2 : 1;
}

export function vampiresHunt(st) {
  if (st.game !== 'wolfed') return true;
  if (aliveWith(st, 'butler').length) return true;
  return st.night % 2 === 0;
}

// Дали ролята реално действа тази нощ. Ако не, стъпката може да е "фалшиво" събуждане.
function stepStatus(st, step) {
  const first = st.night === 1;
  const holders = step.group
    ? st.players.filter((p) => step.group.includes(p.role))
    : withRole(st, step.role);
  const inGame = (step.group || [step.role]).some((k) => st.composition[k]) ||
    (st.game === 'nv' && st.extraRole === step.role);
  if (!inGame) return null;
  if (step.first && !first) return { fake: true, why: 'Умението е само за първата нощ' };

  const unknown = (step.group || [step.role]).some((k) => missingCount(st, k) > 0);
  const anyAlive = unknown || holders.some((p) => p.alive);
  if (!anyAlive && st.extraRole === step.role && st.night === 1) {
    return { fake: true, pretend: true, why: 'Картата е отделена за Пияницата. Преструвай се, че ролята играе' };
  }
  if (!anyAlive) return { fake: true, why: 'Ролята вече не е в играта' };

  const side = GAMES[st.game].roles[step.role].side;
  if (st.powersLost && side === 'good') return { fake: true, why: 'Добрите са изгубили уменията си' };

  switch (step.id) {
    case 'prophet': {
      const seerDead = withRole(st, 'seer').some((p) => !p.alive);
      if (!first && !seerDead) return { fake: true, why: 'Ясновидката е още жива' };
      if (first) return { fake: false, identifyOnly: true };
      break;
    }
    case 'werewolf':
      if (st.wolvesSick) return { fake: true, why: 'Върколаците са заразени от Прокажения' };
      break;
    case 'alpha':
      if (st.wolvesSick) return { fake: true, why: 'Заразен от Прокажения' };
      if (!unknown && !aliveWith(st, 'werewolf').length) return { fake: true, why: 'Няма жив Върколак, затова няма втора жертва' };
      break;
    case 'vampire':
      if (!vampiresHunt(st)) return { fake: !first, why: 'Тази нощ вампирите не нападат', identifyOnly: first };
      break;
    case 'sorceress':
      if (st.used.heal && st.used.poison) return { fake: true, why: 'Двете отвари са изразходвани' };
      break;
    case 'priest':
      if (st.used.bless !== undefined) return { fake: true, why: 'Благословията е използвана' };
      break;
    case 'investigator':
      if (st.used.investigate) return { fake: true, why: 'Разследването е използвано' };
      break;
    case 'slayer':
      if (st.used.slayerLost) return { fake: true, why: 'Убиецът е изгубил умението си' };
      break;
    case 'smith':
      if (st.used.sword) return { fake: true, why: 'Мечът вече е изкован' };
      break;
    default:
  }
  return { fake: false };
}

export function buildSteps(st) {
  const steps = [];
  for (const step of NIGHT[st.game]) {
    if (step.id === 'sword') continue; // добавя се динамично след ковача
    if (step.second) {
      const drunk = withRole(st, 'drunk')[0];
      if (st.night === 2 && drunk?.alive) steps.push({ id: 'drunk', fake: false });
      continue;
    }
    // Готвачът се буди само за да бъде разпознат.
    if (step.id === 'cook' && st.night > 1) continue;
    const status = stepStatus(st, step);
    if (!status) continue;
    // В Нощта на вампирите мъртвите и изчерпаните роли без шанс не се будят.
    if (st.game === 'nv' && status.fake && !status.pretend) {
      const dead = !aliveWith(st, step.role).length && !missingCount(st, step.role);
      if (dead || step.id === 'slayer' || step.id === 'smith') continue;
    }
    steps.push({ id: step.id, ...status });
  }
  return steps;
}

export function startNight(st) {
  st.night += 1;
  st.phase = 'night';
  st.actions = {};
  st.steps = buildSteps(st);
  st.stepIndex = -1; // -1 = обявяване на нощта
  addLog(st, 'Нощта настъпи.');
  // Пияницата получава ролята си в стъпката 'drunk'.
}

// Сурови атаки и защити от записаните действия; не променя състоянието.
export function resolveNight(st) {
  const a = st.actions;
  const deaths = new Map();
  const notes = [];
  const effects = { oldmanHit: [], heroShield: null, wolvesSick: false, slayerLost: false };
  const kill = (id, cause) => { if (byId(st, id)?.alive && !deaths.has(id)) deaths.set(id, cause); };

  if (st.game === 'nv') {
    const blessed = st.used.bless ?? a.priest?.[0];
    for (const [key, cause] of [['slayer', 'Убиецът на вампири'], ['sword', 'Ковашкият меч']]) {
      const t = a[key === 'sword' ? 'sword' : 'slayer']?.[key === 'sword' ? 1 : 0];
      if (t === undefined) continue;
      if (t === blessed) { notes.push(`${cause}: целта е благословена, не го споменавай.`); continue; }
      kill(t, cause);
      if (key === 'slayer' && byId(st, t).role !== 'vampire') effects.slayerLost = true;
    }
    const bite = a.vampire?.[0];
    return { deaths: [...deaths].map(([id, cause]) => ({ id, cause })), notes, effects, bite: bite ?? null };
  }

  const guards = { herbalist: a.herbalist?.[0], bodyguard: a.bodyguard?.[0] };
  const attacks = [];
  if (a.werewolf?.length) attacks.push({ t: a.werewolf[0], by: 'wolf', label: 'Върколаци' });
  if (a.alpha?.length) attacks.push({ t: a.alpha[0], by: 'alpha', label: 'Алфа вълк' });
  if (a.vampire?.length) attacks.push({ t: a.vampire[0], by: 'vamp', label: 'Вампири' });

  const oldHits = {};
  for (const atk of attacks) {
    const p = byId(st, atk.t);
    if (!p?.alive) continue;
    const wolfish = atk.by === 'wolf' || atk.by === 'alpha';
    if (wolfish && p.role === 'leper') { effects.wolvesSick = true; notes.push('Прокаженият беше нападнат: следващата нощ върколаците не нападат.'); }
    if (p.role === 'miner') { notes.push(`${label(p)} е Миньор и не може да умре нощем.`); continue; }
    if (atk.by === 'wolf' && p.role === 'alpha') { notes.push('Върколаците не могат да убият Алфа вълка.'); continue; }
    if (atk.by === 'vamp' && isWolf(p)) { notes.push('Вампирите не могат да убият върколак.'); continue; }
    if (wolfish && guards.herbalist === p.id) { notes.push(`Лечителят опази ${label(p)}.`); continue; }
    if (guards.bodyguard === p.id) { notes.push(`Пазителят опази ${label(p)}.`); continue; }
    if (wolfish && p.role === 'oldman' && !st.powersLost) {
      oldHits[p.id] = (oldHits[p.id] || 0) + 1;
      effects.oldmanHit.push(p.id);
      if (!st.used.oldman && oldHits[p.id] === 1) { notes.push(`Старецът ${label(p)} губи първия си живот.`); continue; }
    }
    kill(p.id, atk.label);
  }

  const heal = a.sorceress?.heal;
  if (heal != null && deaths.delete(heal)) notes.push(`Магьосницата спаси ${nameOf(st, heal)}.`);
  const poison = a.sorceress?.poison;
  if (poison != null) kill(poison, 'Магьосницата');

  // Спасителят: жертва себе си за някого, иначе щитът му поема една атака.
  const hero = aliveWith(st, 'hero')[0];
  const saved = a.hero?.save;
  if (hero && saved != null && deaths.has(saved) && saved !== hero.id) {
    deaths.delete(saved);
    deaths.set(hero.id, 'Жертва се за ' + nameOf(st, saved));
  } else if (hero && deaths.has(hero.id) && !st.used.heroShield && !st.powersLost) {
    deaths.delete(hero.id);
    effects.heroShield = hero.id;
    notes.push(`Спасителят ${label(hero)} преживя атаката.`);
  }

  if (st.night === 1) {
    const artist = aliveWith(st, 'deadartist')[0];
    if (artist) kill(artist.id, 'Мъртвият писател умира след първата нощ');
  }
  return { deaths: [...deaths].map(([id, cause]) => ({ id, cause })), notes, effects, bite: null };
}

// Прилага смъртните случаи заедно с верижните ефекти (влюбени, ловец и др.).
export function applyDeaths(st, deaths, how = 'night') {
  const queue = deaths.map((d) => ({ ...d, how: d.how || how }));
  const done = [];
  while (queue.length) {
    const { id, cause, how: h } = queue.shift();
    const p = byId(st, id);
    if (!p || !p.alive) continue;
    p.alive = false;
    done.push({ id, cause });
    addLog(st, `${label(p)} (${p.role ? roleOf(st, p).name : 'неизвестна роля'}) ${h === 'lynch' ? 'е прогонен' : 'умира'}: ${cause}.`, [id]);

    if (st.lovers.includes(id)) {
      const other = st.lovers.find((x) => x !== id);
      queue.push({ id: other, cause: 'Умира заедно с любимия си', how: 'love' });
    }
    if (st.mayor === id) { st.mayor = null; st.pending.push({ type: 'mayor', from: id }); }
    if (st.game !== 'wolfed') continue;
    if (p.role === 'hunter' && h !== 'lynch' && !st.powersLost) st.pending.push({ type: 'hunter', from: id });
    if (p.role === 'assassin' && h === 'lynch') st.pending.push({ type: 'assassin', from: id });
    if ((p.role === 'princess' || p.role === 'oldman') && h === 'lynch') {
      st.powersLost = true;
      addLog(st, 'Добрите роли губят специалните си умения.');
    }
    if (p.role === 'innkeeper' && !st.powersLost) {
      st.innkeeper = st.day + (h === 'lynch' ? 3 : 2);
      addLog(st, 'Ханджията умря: селото има 3 дни да прогони върколаците.');
    }
  }
  return done;
}

// Записва еднократните умения и ефектите, после прилага жертвите.
export function finishNight(st, deaths) {
  const a = st.actions;
  logActions(st);
  const res = resolveNight(st);
  st.last = { herbalist: a.herbalist?.[0], lawyer: a.lawyer?.[0], dentist: a.dentist?.[0] };
  if (a.gipsy?.length === 2) st.lovers = [...a.gipsy];
  if (a.bard?.length) st.charmed = [...new Set([...st.charmed, ...a.bard])];
  if (a.sorceress?.heal != null) st.used.heal = true;
  if (a.sorceress?.poison != null) st.used.poison = true;
  if (a.priest?.length) st.used.bless = a.priest[0];
  if (a.investigator?.length) st.used.investigate = true;
  if (a.sword?.length === 2) st.used.sword = true;
  if (res.effects.oldmanHit.length) st.used.oldman = true;
  if (res.effects.heroShield !== null) st.used.heroShield = true;
  if (res.effects.slayerLost) st.used.slayerLost = true;
  st.wolvesSick = res.effects.wolvesSick;
  st.bite = res.bite;
  st.day += 1;
  st.phase = 'day';
  st.lynchedToday = false;
  st.spared = [];
  const done = applyDeaths(st, deaths, 'night');
  st.dawn = done.map((d) => d.id);
  if (!done.length) addLog(st, 'Никой не умря през нощта.');
  return done;
}

// Край на деня в Нощта на вампирите: ухапаният умира.
export function resolveBite(st) {
  const id = st.bite;
  st.bite = null;
  if (id === null || id === undefined) return { id: null };
  const p = byId(st, id);
  if (!p.alive) return { id: null };
  if (p.role === 'cook' || st.used.bless === id) {
    addLog(st, `Ухапването на ${label(p)} не подейства.`, [id]);
    return { id: null };
  }
  applyDeaths(st, [{ id, cause: 'Ухапване от вампир' }], 'bite');
  return { id };
}

export function voters(st) {
  const dead = st.game === 'wolfed' ? st.players.filter((p) => !p.alive && p.role === 'deadman') : [];
  return [...alive(st), ...dead];
}

export const majority = (n) => Math.floor(n / 2) + 1;

// Нощта на вампирите: повече от половината от всички гласуващи, а не само от гласувалите.
// Номинираният не гласува за себе си.
export const trialVoters = (st) => Math.max(0, voters(st).length - 1);
export const canLynch = (st, up, down) => up + down <= trialVoters(st) && up >= majority(trialVoters(st));

// Колко гласа най-много може да има. Всеки гласува веднъж, а живият кмет
// получава втори глас само при равенство между двама.
export function voteCap(st, votes) {
  const base = voters(st).length;
  if (st.game !== 'wolfed' || st.mayor === null || !byId(st, st.mayor)?.alive) return base;
  const counts = Object.values(votes).filter((n) => n > 0);
  const total = counts.reduce((sum, n) => sum + n, 0);
  const max = Math.max(0, ...counts);
  const tie = counts.filter((n) => n === max).length === 2;
  return total === base && tie ? base + 1 : base;
}

// Връща предложения за победител; водещият потвърждава.
export function checkWinner(st) {
  const out = [];
  const live = alive(st);
  if (!live.length) return [{ team: 'Никой', why: 'Няма оцелели.' }];
  const vamps = live.filter((p) => p.role === 'vampire');

  if (st.game === 'nv') {
    // Неразпознати играчи още могат да са вампири.
    if (missingCount(st, 'vampire')) return out;
    const drunkPending = st.extraRole === 'vampire' && st.night < 2 && live.some((p) => p.role === 'drunk');
    if (!vamps.length && !drunkPending) out.push({ team: 'Селяните', why: 'Последният вампир умря.' });
    if (vamps.length && vamps.length === live.length) out.push({ team: 'Вампирите', why: 'Останаха само вампири.' });
    return out;
  }

  if (unidentified(st).length) return out;
  const wolves = live.filter(isWolf);
  const alpha = live.find((p) => p.role === 'alpha');
  const helpers = live.filter((p) => ['assassin', 'darkseer', 'butler'].includes(p.role));
  const bard = live.find((p) => p.role === 'bard');

  if (bard && live.length > 1 && live.every((p) => p.id === bard.id || st.charmed.includes(p.id))) {
    out.push({ team: 'Бардът', why: 'Всички други живи са пленени.' });
  }
  if (alpha && live.length <= 2) out.push({ team: 'Алфа вълкът', why: 'Остана с най-много още един играч.' });
  if (!wolves.length && !vamps.length) {
    out.push({
      team: 'Селяните',
      why: helpers.length ? `Няма върколаци и вампири, но помощник е жив (${helpers.map((p) => roleOf(st, p).name).join(', ')}). Прецени дали играта продължава.` : 'Всички злодеи са прогонени или убити.',
    });
  }
  const wolfTeam = live.filter((p) => roleOf(st, p).side === 'wolf');
  if (wolves.length && !vamps.length && !alpha && wolfTeam.length >= live.length - wolfTeam.length) {
    out.push({ team: 'Върколаците', why: 'Те са поне колкото останалите.' });
  }
  const vampTeam = live.filter((p) => roleOf(st, p).side === 'vamp');
  if (vamps.length && !wolves.length && vamps.length >= live.length - vampTeam.length) {
    out.push({ team: 'Вампирите', why: 'Те са поне колкото останалите.' });
  }
  if (st.innkeeper !== null && st.phase === 'dayEnd' && st.day >= st.innkeeper && wolves.length && !alpha) {
    out.push({ team: 'Върколаците', why: 'Изтекоха трите дни след смъртта на Ханджията.' });
  }
  return out;
}

// Кой е взаимодействал с даден играч (за Наблюдателя).
export function visitorsOf(st, target) {
  const a = st.actions;
  const found = [];
  for (const [key, val] of Object.entries(a)) {
    if (key === 'watcher') continue;
    const targets = Array.isArray(val) ? val : Object.values(val);
    if (!targets.includes(target)) continue;
    const roles = key === 'werewolf' ? ['werewolf', 'alpha'] : [key];
    st.players.filter((p) => p.alive && roles.includes(p.role)).forEach((p) => found.push(p.id));
  }
  return [...new Set(found)];
}

function neighbour(st, index, dir) {
  const n = st.players.length;
  for (let k = 1; k < n; k += 1) {
    const p = st.players[(((index + dir * k) % n) + n) % n];
    if (p.alive) return p;
  }
  return null;
}

export function neighbours(st, id) {
  const i = st.players.findIndex((p) => p.id === id);
  return [neighbour(st, i, -1), neighbour(st, i, 1)].filter(Boolean);
}

export function insomniacSees(st, id) {
  const a = st.actions;
  return neighbours(st, id).some((p) =>
    p.role === 'vampire' || p.role === 'oracle' ||
    (p.role === 'investigator' && a.investigator?.length) ||
    (p.role === 'slayer' && a.slayer?.length) ||
    (p.role === 'priest' && a.priest?.length) ||
    (p.role === 'smith' && a.sword?.length) ||
    (a.sword?.length === 2 && a.sword[0] === p.id));
}
