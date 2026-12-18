import { GAMES, SIDE_NAMES, NIGHT, SCRIPT } from './data.js';
import * as E from './engine.js';
import * as A from './audio.js';
import { UP, DOWN, ic } from './icons.js';
import * as V from './avalon.js';
import { createAvalon } from './avalon-ui.js';

const KEY = 'nightmaster.v1';
const root = document.getElementById('app');

const defaults = () => ({
  screen: 'home',
  setup: { game: 'wolfed', names: [], comp: {}, extra: null, roles: {} },
  groups: {},
  st: null,
  history: [],
  settings: { fakeCalls: true, autoSpeak: false, timer: 300, theme: 'light' },
});

let app = load();
let ui = freshUi();       // временно състояние на екрана
let timer = { left: 0, id: null };
let wakeLock = null;

function freshUi() { return { sel: [], assign: [], modal: null, votes: {}, checked: null, hidden: false, up: 0, down: 0 }; }

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) {
      // Старият формат на Авалон (с водещ) вече не се поддържа.
      if (saved.st?.game === 'avalon' && saved.st.v !== 2) Object.assign(saved, { st: null, history: [], screen: 'home' });
      return { ...defaults(), ...saved };
    }
  } catch { /* повредени или недостъпни данни */ }
  return defaults();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(app)); } catch { /* пълна памет или частен режим */ }
}
// Снимка преди всяка промяна, за да работи "Отмени".
function snapshot() {
  if (!app.st) return;
  app.history.push(JSON.stringify({ st: app.st, screen: app.screen }));
  if (app.history.length > 100) app.history.shift();
}
function undo() {
  const prev = app.history.pop();
  if (!prev) return;
  const notes = app.st?.notes;
  Object.assign(app, JSON.parse(prev));
  if (notes && app.st) app.st.notes = notes;
  ui = freshUi();
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const btn = (act, label, cls = '', arg = '', disabled = false) =>
  `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const roles = () => GAMES[app.st ? app.st.game : app.setup.game].roles;
const P = (id) => E.byId(app.st, id);
const N = (id) => esc(E.nameOf(app.st, id));
const roleTag = (p) => (p.role ? `<span class="tag ${E.roleOf(app.st, p).side}">${E.roleOf(app.st, p).name}</span>` : '<span class="tag">?</span>');

function chips(players, selected, act, { disabled = [], showRole = true } = {}) {
  return `<div class="grid">${players.map((p) => `
    <button class="chip ${selected.includes(p.id) ? 'on' : ''} ${p.alive ? '' : 'dead'}" data-act="${act}" data-arg="${p.id}" ${disabled.includes(p.id) ? 'disabled' : ''}>
      <b>${esc(E.label(p))}</b>${showRole && app.st ? roleTag(p) : ''}
    </button>`).join('')}</div>`;
}

function toggle(list, id, max) {
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1);
  else {
    list.push(id);
    if (list.length > max) list.shift();
  }
}

const GAME_TITLES = { wolfed: GAMES.wolfed.title, nv: GAMES.nv.title, avalon: 'Авалон' };
const isAvalon = () => (app.st && app.screen === 'game' ? app.st.game : app.setup.game) === 'avalon';

/* ---------- Начало и подготовка ---------- */

function viewHome() {
  return `<section class="hero"><div class="moon"></div><h1>NightMaster</h1><p>Помощник на водещия</p></section>
    ${app.st ? btn('resume', `${ic('play')} Продължи играта`, 'primary big') : ''}
    ${[...Object.entries(GAMES), ['avalon', { title: 'Авалон', subtitle: 'Записки за играч или водене на играта' }]].map(([id, g]) => `<button class="card pick" data-act="game" data-arg="${id}"><b>${g.title}</b><small>${g.subtitle}</small></button>`).join('')}
    ${btn('modal', `${ic('book')} Справка за ролите`, '', 'help')}`;
}

function viewPlayers() {
  const { names } = app.setup;
  const groups = Object.keys(app.groups);
  return `<h2>Играчи (${names.length})</h2>
    <p class="muted">Подреди ги по часовниковата стрелка, както седят. Плъзни за ${ic('grip')}, за да преместиш.</p>
    <form class="row" data-form="addName"><input name="name" placeholder="Име" autocomplete="off" maxlength="20">
      <button class="btn primary">Добави</button></form>
    <ol class="list players">${names.map((n, i) => `<li data-name="${esc(n)}"><span class="handle" aria-label="Премести">${ic('grip')}</span><span class="name">${i + 1}. ${esc(n)}</span>
      <span>${btn('up', ic('chevUp', 'Нагоре'), 'small', i)}${btn('down', ic('chevDown', 'Надолу'), 'small', i)}${btn('del', ic('close', 'Премахни'), 'small', i)}</span></li>`).join('')}</ol>
    <p class="muted">Примерни играчи за проба:</p>
    <div class="wrap">${(isAvalon() ? [5, 7, 8, 10] : [6, 8, 11, 12, 15]).map((n) => btn('sample', n, 'small', n)).join('')}</div>
    ${groups.length ? `<h3>Запазени компании</h3><div class="wrap">${groups.map((g) => btn('loadGroup', `${esc(g)} (${app.groups[g].length})`, '', g) + btn('delGroup', ic('close', 'Изтрий'), 'small', g)).join('')}</div>` : ''}
    <form class="row" data-form="saveGroup"><input name="group" placeholder="Запази компанията като…" maxlength="20"><button class="btn">Запази</button></form>
    ${isAvalon() && (names.length < 5 || names.length > 10) ? '<p class="warnText">Авалон се играе от 5 до 10 души.</p>' : ''}
    <div class="nav">${btn('home', '← Назад')}${btn('toComp', 'Състав →', 'primary', '', isAvalon() ? names.length < 5 || names.length > 10 : names.length < 4)}</div>`;
}

const compTotal = () => Object.values(app.setup.comp).reduce((a, b) => a + b, 0);

function viewComp() {
  const g = GAMES[app.setup.game];
  const { comp, names, extra } = app.setup;
  const total = compTotal();
  const balance = app.setup.game === 'nv'
    ? Object.entries(comp).reduce((sum, [k, n]) => sum + n * g.roles[k].value, 0) : null;
  const needExtra = comp.drunk && !extra;
  return `<h2>Състав</h2>
    <p class="count ${total === names.length ? 'ok' : 'bad'}">Карти ${total} / играчи ${names.length}</p>
    ${balance !== null ? `<p class="muted">Баланс: <b>${balance > 0 ? '+' : ''}${balance}</b> (около 0; новаци +1…+3, опитни −1…−3)</p>` : ''}
    <div class="wrap">${g.presets.map((p, i) => btn('preset', p.name, 'small', i)).join('')}</div>
    <ul class="list">${Object.entries(g.roles).map(([k, role]) => `<li><span>${role.name}${role.value !== undefined ? ` <small>(${role.value > 0 ? '+' : ''}${role.value})</small>` : ''}</span>
      <span>${btn('minus', '−', 'small', k, !comp[k])}<b class="num">${comp[k] || 0}</b>${btn('plus', '+', 'small', k, k === 'drunk' && comp[k] >= 1)}</span></li>`).join('')}</ul>
    ${comp.drunk ? `<label class="field">Допълнителна карта за Пияницата
      <select data-change="extra"><option value="">избери…</option>${Object.entries(g.roles).filter(([k]) => k !== 'drunk').map(([k, role]) => `<option value="${k}" ${extra === k ? 'selected' : ''}>${role.name}</option>`).join('')}</select></label>` : ''}
    <div class="nav">${btn('players', '← Играчи')}${btn('toRoles', 'Напред →', 'primary', '', total !== names.length || needExtra)}</div>`;
}

function viewRoles() {
  const { names, comp } = app.setup;
  const picked = app.setup.roles;
  const g = GAMES[app.setup.game];
  const left = (k) => comp[k] - Object.values(picked).filter((v) => v === k).length;
  return `<h2>Роли (по желание)</h2>
    <p class="muted">Попълни каквото знаеш. Останалите ще посочиш при събуждането през първата нощ.</p>
    <ul class="list">${names.map((n, i) => `<li><span>${i + 1}. ${esc(n)}</span><select data-change="role" data-arg="${i}">
      <option value="">неизвестна</option>${Object.keys(comp).filter((k) => comp[k] && (picked[i] === k || left(k) > 0)).map((k) => `<option value="${k}" ${picked[i] === k ? 'selected' : ''}>${g.roles[k].name}</option>`).join('')}
    </select></li>`).join('')}</ul>
    <div class="nav">${btn('toComp', '← Състав')}${btn('begin', `${ic('moon')} Започни`, 'primary')}</div>`;
}

/* ---------- Нощ ---------- */

const currentStep = () => app.st.steps[app.st.stepIndex];
const stepDef = (id) => NIGHT[app.st.game].find((s) => s.id === id);
const sayBox = (text) => `<div class="say"><p>„${text}“</p>${btn('speak', ic('speaker', 'Прочети на глас'), 'small', text)}</div>`;

function holdersOf(def) {
  return app.st.players.filter((p) => (def.group || [def.role]).includes(p.role));
}

// Кои роли от тази стъпка още трябва да се посочат.
function toIdentify(def) {
  if (def.id === 'sword') return null;
  return (def.group || [def.role]).find((k) => E.missingCount(app.st, k) > 0) || null;
}

function identifyPanel(role, prompt) {
  const need = E.missingCount(app.st, role);
  const free = app.st.players.filter((p) => !p.role);
  return `<div class="card"><h3>${prompt || `Кой е ${roles()[role].name}?`}</h3>
    <p class="muted">Посочи ${need}.</p>
    ${chips(free, ui.assign, 'assignSel', { showRole: false })}
    ${btn('assign', 'Запиши ролята', 'primary', role, ui.assign.length !== Math.min(need, free.length))}</div>`;
}

function answer(text, kind) { return `<div class="answer ${kind}">${text}</div>`; }

function stepBody(def, step) {
  const st = app.st;
  const live = E.alive(st);
  const holders = holdersOf(def);
  const self = holders[0]?.id;
  const sel = ui.sel;
  const a = st.actions;

  if (def.id === 'drunk') {
    return answer(`Покажи картата: <b>${roles()[st.extraRole].name}</b>`, 'warn')
      + '<p class="muted">След „Напред“ Пияницата поема тази роля.</p>';
  }
  if (def.id === 'mastervillager') {
    if (E.missingCount(st, 'villager')) return identifyPanel('villager', 'Кои са обикновените Селяни?');
    return `<p>Обикновени селяни:</p>${chips(E.withRole(st, 'villager'), [], 'noop')}`;
  }
  if (def.id === 'missrose') {
    const unsure = E.unidentified(st).filter((k) => ['wolf', 'vamp'].includes(roles()[k].side));
    return `${unsure.length ? `<p class="warnText">Първо посочи злите: ${unsure.map((k) => roles()[k].name).join(', ')}.</p>${identifyPanel(unsure[0])}` : ''}
      <p>Злите:</p>${chips(st.players.filter((p) => p.role && E.isEvil(st, p)), [], 'noop')}`;
  }
  if (def.id === 'cook') return '<p class="muted">Само отбележи кой е. Не казвай дали е ухапан.</p>';
  if (def.id === 'insomniac') {
    if (self === undefined) return '';
    const yes = E.insomniacSees(st, self);
    return `<p>Съседи: ${E.neighbours(st, self).map((p) => esc(E.label(p))).join(' и ')}</p>`
      + answer(yes ? `${UP} Имало е активност` : `${DOWN} Нямало е активност`, yes ? 'warn' : 'ok')
      + (E.missingCount(st, 'vampire') ? '<p class="warnText">Не всички вампири са посочени.</p>' : '');
  }

  if (def.pick === 'sorceress') {
    const dead = E.resolveNight({ ...st, actions: { ...a, sorceress: undefined, hero: undefined } }).deaths;
    const cur = a.sorceress || {};
    return `<p>Жертви тази нощ: ${dead.length ? dead.map((d) => N(d.id)).join(', ') : 'няма'}</p>
      <h3>${ic('flask')} Спаси ${st.used.heal ? '(използвано)' : ''}</h3>
      ${st.used.heal || !dead.length ? '' : chips(dead.map((d) => P(d.id)), [cur.heal], 'heal')}
      <h3>${ic('skull')} Убий ${st.used.poison ? '(използвано)' : ''}</h3>
      ${st.used.poison ? '' : chips(live, [cur.poison], 'poison')}`;
  }
  if (def.pick === 'hero') {
    const dead = E.resolveNight({ ...st, actions: { ...a, hero: undefined } }).deaths.filter((d) => d.id !== self);
    return dead.length
      ? `<p>Загиващи. Докосни, ако се жертва за някого:</p>${chips(dead.map((d) => P(d.id)), [a.hero?.save], 'heroSave')}`
      : '<p class="muted">Тази нощ няма кого да спаси.</p>';
  }

  if (def.id === 'sword') {
    const receiver = a.smith?.[0];
    return `<p>Мечът е у <b>${N(receiver)}</b>. Кого убива?</p>${chips(live.filter((p) => p.id !== receiver), sel, 'sel')}`;
  }

  const disabled = [];
  if (['gipsy', 'bodyguard', 'bard', 'smith', 'slayer', 'investigator'].includes(def.id) && self !== undefined) disabled.push(self);
  if (def.id === 'gipsy') E.withRole(st, 'deadartist').forEach((p) => disabled.push(p.id));
  if (['herbalist', 'lawyer'].includes(def.id) && st.last[def.id] !== undefined) disabled.push(st.last[def.id]);
  if (def.id === 'vampire') holders.forEach((p) => disabled.push(p.id));

  let result = '';
  const target = sel.length ? P(sel[0]) : null;
  if (target) {
    if (['seer', 'prophet', 'darkseer'].includes(def.id)) {
      result = target.role ? answer(`${esc(E.label(target))}: <b>${E.roleOf(st, target).name}</b>`, 'info')
        : answer(`${esc(E.label(target))}: ролята още не е въведена. Виж картата на играча.`, 'warn');
    }
    if (def.id === 'witchhunter') {
      const evil = target.role && E.isEvil(st, target);
      const unknown = !target.role && E.unidentified(st).some((k) => ['wolf', 'vamp'].includes(roles()[k].side));
      result = unknown ? answer('Виж картата: злите още не са посочени всички.', 'warn') : answer(evil ? `${DOWN} Зъл` : `${UP} Добър`, evil ? 'warn' : 'ok');
    }
    if (def.id === 'oracle') {
      result = !target.role && E.missingCount(st, 'vampire')
        ? answer('Виж картата: не всички вампири са посочени.', 'warn')
        : answer(target.role === 'vampire' ? `${UP} Вампир (имитирай захапване)` : `${DOWN} Не е вампир`, target.role === 'vampire' ? 'warn' : 'ok');
    }
    if (def.id === 'investigator') {
      const around = E.neighbours(st, target.id);
      const trio = [around[0], target, around[1]];
      const hit = trio.some((p) => p.role === 'vampire');
      result = `<p>Тримата: ${trio.map((p) => esc(E.label(p))).join(', ')}</p>`
        + (trio.some((p) => p.id === self) ? '<p class="warnText">Групата не бива да включва Следователката.</p>' : '')
        + (!hit && E.missingCount(st, 'vampire') ? answer('Виж картите: не всички вампири са посочени.', 'warn')
          : answer(hit ? `${UP} Има поне един вампир` : `${DOWN} Няма вампир`, hit ? 'warn' : 'ok'));
    }
    if (def.id === 'watcher') {
      const seen = E.visitorsOf(st, target.id);
      result = answer(seen.length ? `Взаимодействали: ${seen.map(N).join(', ')}` : 'Никой не е взаимодействал', 'info');
    }
  }
  const count = def.pick === 'bard' ? E.bardCount(st) : def.pick;
  const charmed = def.id === 'bard' && st.charmed.length ? `<p class="muted">Вече пленени: ${st.charmed.map(N).join(', ')}</p>` : '';
  const extra = def.id === 'werewolf' && st.composition.darkseer && st.night === 1 ? '<p class="warnText">Първата нощ очи отварят и Черният ясновидец (за да го познаят).</p>' : '';
  const extra2 = def.id === 'werewolf' && st.composition.assassin && st.night === 1 ? '<p class="warnText">Първата нощ очи отваря и Наемният убиец.</p>' : '';
  const extra3 = def.id === 'vampire' && st.composition.butler && st.night === 1 ? '<p class="warnText">Първата нощ очи отваря и Икономът.</p>' : '';
  const picker = step.identifyOnly ? `<p class="muted">${step.why || 'Тази нощ само се разпознава.'}</p>`
    : count ? `${result}${charmed}<p class="muted">Избери ${count}${def.optional ? ' или „Напред“ без избор' : ''}.</p>${chips(live, sel, 'sel', { disabled })}` : '';
  return extra + extra2 + extra3 + picker;
}

function viewNight() {
  const st = app.st;
  if (st.stepIndex < 0) {
    const passive = st.night === 1 ? E.passiveUnidentified(st) : [];
    if (passive.length) {
      const k = passive[0];
      return `<h2>${ic('moon')} Нощ 1: кой кой е</h2>${sayBox(SCRIPT.night[st.game])}
        <p class="muted">Тези роли нямат собствена нощна стъпка. Събуди ги една по една.</p>
        ${sayBox(`${roles()[k].name}, отвори очи.`)}${identifyPanel(k)}
        <div class="nav">${btn('back', '← Назад', '', '', !app.history.length)}${btn('skipIdentify', 'Тази карта не е раздадена', '', k)}</div>`;
    }
    return `<h2>${ic('moon')} Нощ ${st.night}</h2>${sayBox(SCRIPT.night[st.game])}
      ${st.game === 'wolfed' ? `<p class="muted">${SCRIPT.noise}</p>` : ''}
      ${btn('next', 'Всички спят →', 'primary big')}`;
  }
  if (st.stepIndex >= st.steps.length) return viewDawn();

  const step = currentStep();
  const def = stepDef(step.id);
  const role = roles()[def.role];
  const identify = toIdentify(def);
  const holders = holdersOf(def);
  const head = `<div class="progress"><i style="width:${(100 * (st.stepIndex + 1)) / st.steps.length}%"></i></div>
    <h2>${role.name} <small>${st.stepIndex + 1}/${st.steps.length}</small></h2>
    ${holders.length ? `<p class="holders">${holders.map((p) => `<span class="${p.alive ? '' : 'dead'}">${esc(E.label(p))}</span>`).join(', ')}</p>` : ''}
    <details><summary>Какво прави</summary><p>${role.desc}</p></details>
    ${sayBox(def.say)}`;
  const foot = `${sayBox(`${role.name}, затвори очи.`)}
    <div class="nav">${btn('back', '← Назад', '', '', !app.history.length)}${btn('next', 'Напред →', 'primary', '', !step.fake && (Boolean(identify) || (def.id === 'gipsy' && ui.sel.length !== 2)))}</div>`;

  if (step.fake) {
    return `${head}<div class="card fake"><h3>Фалшиво събуждане</h3><p>${step.why}. Кажи репликата, изчакай и продължи.</p></div>${foot}`;
  }
  return `${head}${def.hint ? `<p class="muted">${ic('bulb')} ${def.hint}</p>` : ''}
    ${identify ? identifyPanel(identify) : stepBody(def, step)}${foot}`;
}

function viewDawn() {
  const st = app.st;
  const pendingIds = E.unidentified(st);
  if (st.night === 1 && pendingIds.length) {
    const role = pendingIds[0];
    return `<h2>Преди да се съмне</h2><p class="muted">Остават роли без нощно действие. Събуди ги една по една, за да ги отбележиш.</p>
      ${sayBox(`${roles()[role].name}, отвори очи.`)}${identifyPanel(role)}
      <div class="nav">${btn('back', '← Назад')}${btn('skipIdentify', 'Пропусни', '', role)}</div>`;
  }
  const res = E.resolveNight(st);
  if (!ui.checked) ui.checked = res.deaths.map((d) => d.id);
  const cause = Object.fromEntries(res.deaths.map((d) => [d.id, d.cause]));
  const silenced = st.actions.dentist?.[0];
  return `<h2>${ic('sunrise')} Разсъмване</h2>
    <p class="muted">Предложени жертви. Докосни играч, за да коригираш.</p>
    ${chips(E.alive(st), ui.checked, 'check')}
    <ul>${ui.checked.map((id) => `<li><b>${N(id)}</b>: ${cause[id] || 'Решение на водещия'}</li>`).join('') || '<li>Никой не умира.</li>'}</ul>
    <div class="card secret"><h3>Само за теб</h3><ul>
      ${res.notes.map((n) => `<li>${esc(n)}</li>`).join('')}
      ${res.bite !== null ? `<li>Ухапан: <b>${N(res.bite)}</b> (умира в края на деня)</li>` : ''}
      ${silenced !== undefined ? `<li>Мълчи днес: <b>${N(silenced)}</b></li>` : ''}
      ${st.actions.gipsy?.length === 2 ? `<li>Влюбени: ${st.actions.gipsy.map(N).join(` ${ic('heart', 'и')} `)}</li>` : ''}
    </ul></div>
    <div class="nav">${btn('back', '← Назад')}${btn('dawn', 'Обяви деня →', 'primary')}</div>`;
}

/* ---------- Ден ---------- */

function pendingPanel() {
  const st = app.st;
  const task = st.pending[0];
  const title = { hunter: 'Ловецът стреля. Кого?', assassin: 'Наемният убиец взема някого със себе си. Кого?', mayor: 'Кметът умря. Кого посочва за наследник?' }[task.type];
  return `<h2>${title}</h2><p class="muted">${N(task.from)}</p>${chips(E.alive(st), ui.sel, 'sel')}
    <div class="nav">${btn('pendingSkip', 'Без избор')}${btn('pendingDo', 'Потвърди', 'primary', '', !ui.sel.length)}</div>`;
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function timerCard() {
  return `<div class="card timer"><div id="clock">${fmt(timer.id || timer.left ? timer.left : app.settings.timer)}</div><div class="wrap">
      ${btn('timerToggle', timer.id ? `${ic('pause')} Пауза` : `${ic('play')} Старт`, 'primary')}${btn('timerReset', ic('reset', 'Нулирай'))}${btn('timerAdd', '−1 мин', 'small', -60)}${btn('timerAdd', '+1 мин', 'small', 60)}</div></div>`;
}

function statusBar() {
  const st = app.st;
  const v = st.game === 'nv' ? E.trialVoters(st) : E.voters(st).length;
  return `<div class="stats">
    <div><b>${E.alive(st).length}/${st.players.length}</b><small>живи</small></div>
    <div><b>${v}</b><small>гласуват</small></div>
    <div><b>${E.majority(v)}</b><small>мнозинство</small></div></div>`;
}

function viewDay() {
  const st = app.st;
  if (st.pending.length) return pendingPanel();
  const wins = E.checkWinner(st);
  const silenced = st.last.dentist;
  const innk = st.innkeeper !== null ? `<p class="warnText">Ханджия: остават ${Math.max(0, st.innkeeper - st.day + 1)} дни.</p>` : '';
  const lost = st.dawn || [];
  const v = E.voters(st).length;
  const spared = st.spared || [];

  let vote;
  if (st.lynchedToday) vote = '<p class="muted">Гласуването за днес приключи.</p>';
  else if (st.game === 'nv') {
    const cast = ui.up + ui.down;
    const n = E.trialVoters(st);
    const full = cast >= n;
    const none = ui.sel[0] === undefined;
    const thumb = (act, icon, count) => `<div>${btn(act, `${icon} ${count}`, 'big', '', none || full)}${btn(`${act}Minus`, '−1', 'small', '', !count)}</div>`;
    vote = `<p class="muted">Номинация + подкрепа, защита, после палци. Номинираният не гласува. Нужни са поне ${E.majority(n)} ${UP} от ${n}.</p>
      <label class="field">Номиниран<select data-change="nominee"><option value="">избери…</option>${E.alive(st).filter((p) => !spared.includes(p.id)).map((p) => `<option value="${p.id}" ${ui.sel[0] === p.id ? 'selected' : ''}>${esc(E.label(p))}</option>`).join('')}</select></label>
      <div class="tally">${thumb('upVote', UP, ui.up)}${thumb('downVote', DOWN, ui.down)}${btn('resetVotes', ic('reset', 'Нулирай'), 'small')}</div>
      <p class="${cast > n ? 'warnText' : 'muted'}">Гласували ${cast} от ${n}${full ? ' · всички са гласували' : ''}</p>
      ${spared.length ? `<p class="muted">Вече номинирани днес: ${spared.map(N).join(', ')}</p>` : ''}
      ${btn('lynch', 'Линчувай', 'danger big', ui.sel[0] ?? '', none || !E.canLynch(st, ui.up, ui.down))}
      ${!none && ui.up < E.majority(n) ? `<p class="muted">Още ${E.majority(n) - ui.up} ${UP} до мнозинство.</p>` : ''}
      ${btn('spare', 'Оправдан', 'big', '', none || !cast || cast > n || ui.up >= E.majority(n))}`;
  } else {
    const entries = Object.entries(ui.votes).filter(([, n]) => n > 0);
    const max = Math.max(0, ...entries.map(([, n]) => n));
    const top = entries.filter(([, n]) => n === max).map(([id]) => Number(id));
    const total = entries.reduce((s, [, n]) => s + n, 0);
    const cap = E.voteCap(st, ui.votes);
    vote = `<p class="muted">Най-много гласове → защита → второ гласуване. Равен вот: никой не напуска. Всички са длъжни да гласуват, но не за себе си.</p>
      <ul class="list">${E.alive(st).map((p) => `<li class="${top.includes(p.id) ? 'lead' : ''}"><span>${esc(E.label(p))}${st.mayor === p.id ? ` ${ic('medal', 'кмет')}` : ''}</span>
        <span>${btn('voteMinus', '−', 'small', p.id, !ui.votes[p.id])}<b class="num">${ui.votes[p.id] || 0}</b>${btn('votePlus', '+', 'small', p.id, total >= cap || (ui.votes[p.id] || 0) >= v - 1 || (cap > v && total === v && !top.includes(p.id)))}</span></li>`).join('')}</ul>
      <p class="${total > v + 1 ? 'warnText' : 'muted'}">Подадени ${total} от ${v}${cap > v && total === v ? ' · равенство: кметът дава втори глас' : total >= v ? ' · всички са гласували' : ` · остават ${v - total}`}${total > v + 1 ? ` ${ic('alert')} твърде много, нулирай` : ''}</p>
      <div class="nav">${btn('resetVotes', `${ic('reset')} Ново гласуване`)}${btn('lynch', top.length === 1 ? `Прогони ${N(top[0])}` : top.length > 1 ? 'Равен вот' : 'Прогони', 'danger', top[0] ?? '', top.length !== 1 || total < v || total > v + 1)}</div>`;
  }

  return `<h2>${ic('sun')} Ден ${st.day}</h2>${statusBar()}
    ${wins.map((w) => `<div class="card win"><b>${ic('trophy')} ${w.team}?</b><p>${esc(w.why)}</p>${btn('end', 'Край на играта', 'primary', w.team)}</div>`).join('')}
    ${sayBox(SCRIPT.day[st.game])}
    ${lost.length ? `<ul>${lost.map((id) => `<li>${N(id)} напуска и разкрива картата си</li>`).join('')}</ul>` : '<p>Тази нощ никой не умря.</p>'}
    ${silenced !== undefined && P(silenced).alive ? `<p class="warnText">${ic('hush')} ${N(silenced)} не участва в дискусията.</p>` : ''}
    ${innk}
    ${st.game === 'wolfed' ? `<label class="field">Кмет<select data-change="mayor"><option value="">няма</option>${E.alive(st).map((p) => `<option value="${p.id}" ${st.mayor === p.id ? 'selected' : ''}>${esc(E.label(p))}</option>`).join('')}</select></label>` : ''}
    ${timerCard()}
    <h3>${ic('scales')} Гласуване</h3>${vote}
    <h3>Играчи</h3><p class="muted">Докосни за ръчна корекция.</p>
    ${chips(st.players, [], 'edit')}
    <div class="nav">${btn('back', `${ic('undo')} Отмени`)}${btn('endDay', `${ic('moon')} Край на деня`, 'primary')}</div>`;
}

function viewDayEnd() {
  const st = app.st;
  if (st.pending.length) return pendingPanel();
  const wins = E.checkWinner(st);
  return `<h2>Край на ден ${st.day}</h2>${statusBar()}
    ${st.game === 'nv' ? sayBox(ui.biteText || 'Никой не умря от ухапване през изминалата нощ.') : ''}
    ${wins.map((w) => `<div class="card win"><b>${ic('trophy')} ${w.team}?</b><p>${esc(w.why)}</p>${btn('end', 'Край на играта', 'primary', w.team)}</div>`).join('')}
    <div class="nav">${btn('back', `${ic('undo')} Отмени`)}${btn('night', `${ic('moon')} Следваща нощ`, 'primary')}</div>`;
}

function viewOver() {
  const st = app.st;
  return `<h2>${ic('trophy')} ${esc(st.winner)}</h2>
    <ul class="list">${st.players.map((p) => `<li class="${p.alive ? '' : 'dead'}"><span>${esc(E.label(p))}</span>${roleTag(p)}</li>`).join('')}</ul>
    <h3>Дневник</h3>${logList()}
    <div class="nav">${btn('back', `${ic('undo')} Отмени`)}${btn('finish', 'Нова игра', 'primary')}</div>`;
}

const logItems = (list) => `<ul>${list.map((l) => `<li><small>${l.at}</small> ${esc(l.text)}</li>`).join('')}</ul>`;
const logList = () => logItems(app.st.log);

function playersLog() {
  const st = app.st;
  return st.players.map((p) => {
    const events = st.log.filter((l) => l.ids?.includes(p.id));
    const role = p.role ? E.roleOf(st, p) : null;
    return `<div class="player ${p.alive ? '' : 'dead'}"><b>${esc(E.label(p))}</b>
      ${role ? `<span class="tag ${role.side}">${role.name}</span>` : ''}${p.alive ? '' : ' <span class="tag">мъртъв</span>'}
      ${events.length ? `<details><summary>Събития (${events.length})</summary>${logItems(events)}</details>` : '<p class="muted">Няма записани събития.</p>'}
      <textarea rows="2" data-note="${p.id}" placeholder="Бележка…">${esc(st.notes?.[p.id] || '')}</textarea></div>`;
  }).join('');
}

/* ---------- Прозорци ---------- */

function viewModal() {
  const m = ui.modal;
  if (!m) return '';
  let body = '';
  if (m.type === 'help') {
    const current = app.screen === 'home' ? null : (app.screen === 'game' ? app.st.game : app.setup.game);
    const avalon = !current || current === 'avalon'
      ? `<h3>Авалон</h3>${Object.values(V.ROLES).map((x) => `<details><summary>${x.name} <span class="tag ${x.side}">${x.side === 'good' ? 'Добър' : 'Зъл'}</span></summary><p>${x.desc}</p></details>`).join('')}` : '';
    const games = current === 'avalon' ? [] : current ? [current] : Object.keys(GAMES);
    body = games.map((g) => `<h3>${GAMES[g].title}</h3>${Object.entries(GAMES[g].roles)
      .filter(([k]) => app.screen !== 'game' || app.st.composition[k] || app.st.extraRole === k)
      .map(([, x]) => `<details><summary>${x.name} <span class="tag ${x.side}">${SIDE_NAMES[x.side]}</span></summary><p>${x.desc}</p></details>`).join('')}`).join('') + avalon;
  }
  if (m.type === 'log') {
    const tab = m.tab || 'all';
    body = `<h3>Дневник</h3><div class="tabs two">${btn('logTab', 'Общ', tab === 'all' ? 'primary' : '', 'all')}${btn('logTab', 'По играчи', tab === 'players' ? 'primary' : '', 'players')}</div>
      ${tab === 'all' ? logList() : playersLog()}`;
  }
  if (m.type === 'settings') {
    const s = app.settings;
    body = `<h3>Настройки</h3>
      <label class="field">Тема<select data-change="theme">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}" ${(s.theme || 'light') === k ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" data-change="fakeCalls" ${s.fakeCalls ? 'checked' : ''}> Фалшиви събуждания</label>
      <label class="check"><input type="checkbox" data-change="autoSpeak" ${s.autoSpeak ? 'checked' : ''}> Чети репликите автоматично</label>
      <label class="field">Таймер (минути)<input type="number" min="1" max="30" value="${s.timer / 60}" data-change="timerLen"></label>
      <p class="muted">${A.bulgarianVoice() ? `Български глас: ${esc(A.bulgarianVoice().name)}` : 'Не е открит български глас в този браузър.'}</p>
      ${btn('speak', `${ic('voice')} Проба на гласа`, '', 'Нощта настъпва. Всички затворете очи.')}
      ${btn('ambient', A.ambientOn() ? `${ic('mute')} Спри нощния вятър` : `${ic('wind')} Нощен вятър`)}${btn('howl', `${ic('howl')} Вой`)}
      ${app.st ? btn('finish', 'Прекрати играта', 'danger') : ''}`;
  }
  if (m.type === 'edit') {
    const p = P(m.id);
    body = `<h3>${esc(E.label(p))}</h3>
      <label class="field">Роля<select data-change="editRole"><option value="">неизвестна</option>${Object.entries(roles()).map(([k, x]) => `<option value="${k}" ${p.role === k ? 'selected' : ''}>${x.name}</option>`).join('')}</select></label>
      ${p.alive ? btn('editKill', `${ic('skull')} Убий (с последиците)`, 'danger') : btn('editRevive', `${ic('plus')} Върни в играта`)}`;
  }
  return `<div class="overlay"><div class="sheet">${body}${btn('close', 'Затвори', 'primary')}</div></div>`;
}

/* ---------- Рендиране ---------- */

const THEMES = {
  light: { name: 'Светла', bar: '#f5f1e8' },
  dusk: { name: 'Здрач', bar: '#34385a' },
  dark: { name: 'Тъмна', bar: '#0b0d17' },
};

function applyTheme() {
  const key = THEMES[app.settings.theme] ? app.settings.theme : 'light';
  document.documentElement.dataset.theme = key;
  document.querySelector('meta[name="theme-color"]').content = THEMES[key].bar;
}

const SAMPLE_NAMES = ['Ани', 'Боби', 'Вики', 'Гошо', 'Деси', 'Ели', 'Жоро', 'Зори', 'Иво', 'Катя', 'Любо', 'Мими', 'Нети', 'Оги', 'Пепи'];

const avalon = createAvalon({
  app: () => app, ui: () => ui, resetUi: () => { ui = freshUi(); },
  esc, btn, sayBox, toggle, snapshot,
});

const VIEWS = { home: viewHome, players: viewPlayers, comp: viewComp, roles: viewRoles, avalon: avalon.viewSetup };

let lastKey = '';
function render() {
  applyTheme();
  if (app.st && app.st.game !== 'avalon' && !app.settings.fakeCalls && app.screen === 'game' && app.st.phase === 'night') {
    while (app.st.steps[app.st.stepIndex]?.fake) app.st.stepIndex += 1;
  }
  const st = app.st;
  let body;
  if (app.screen === 'game' && st?.game === 'avalon') body = avalon.view();
  else if (app.screen === 'game' && st) {
    body = { night: viewNight, day: viewDay, dayEnd: viewDayEnd, over: viewOver }[st.phase]();
  } else body = (VIEWS[app.screen] || viewHome)();

  const header = `<header>${btn('home', ic('home', 'Начало'), 'small')}<span>${st && app.screen === 'game' ? GAME_TITLES[st.game] + (st.mode === 'host' ? ' · водещ' : '') : ''}</span><span>
    ${st && app.screen === 'game' ? btn('hide', ic('eyeOff', 'Скрий екрана'), 'small') + (st.game === 'avalon' ? '' : btn('modal', ic('scroll', 'Дневник'), 'small', 'log')) : ''}
    ${btn('modal', ic('book', 'Справка'), 'small', 'help')}${btn('modal', ic('gear', 'Настройки'), 'small', 'settings')}</span></header>`;
  const cover = ui.hidden ? `<button class="cover" data-act="hide">${ic('moon')}<small>Докосни, за да покажеш</small></button>` : '';
  const y = window.scrollY;
  root.innerHTML = `${header}<main>${body}</main>${viewModal()}${cover}`;
  const key = `${app.screen}|${st?.phase}|${st?.history?.length}|${st?.night}|${st?.stepIndex}|${st?.pending?.length}`;
  window.scrollTo(0, key === lastKey ? y : 0);
  if (key !== lastKey && app.settings.autoSpeak && app.screen === 'game' && st?.phase === 'night' && currentStep()) {
    A.speak(stepDef(currentStep().id).say);
  }
  lastKey = key;
  save();
}

/* ---------- Действия ---------- */

async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } } catch { /* отказано от системата */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.screen === 'game') keepAwake(); });

function stopTimer() { clearInterval(timer.id); timer.id = null; }
function startTimer() {
  if (!timer.left) timer.left = app.settings.timer;
  let end = Date.now() + timer.left * 1000;
  timer.id = setInterval(() => {
    timer.left = Math.max(0, Math.round((end - Date.now()) / 1000));
    const clock = document.getElementById('clock');
    if (clock) clock.textContent = fmt(timer.left);
    if (!timer.left) { stopTimer(); A.alarm(); navigator.vibrate?.([300, 150, 300]); render(); }
  }, 250);
}

function goNext() {
  const st = app.st;
  snapshot();
  if (st.stepIndex >= 0) {
    const step = currentStep();
    const def = stepDef(step.id);
    if (!step.fake && !step.identifyOnly) {
      if (def.id === 'sword') { if (ui.sel.length) st.actions.sword = [st.actions.smith[0], ui.sel[0]]; }
      else if (typeof def.pick === 'number' && def.pick > 0 || def.pick === 'bard') {
        if (ui.sel.length) st.actions[def.id] = [...ui.sel];
        else delete st.actions[def.id];
      }
      if (def.id === 'drunk') {
        const drunk = E.withRole(st, 'drunk')[0];
        const role = st.extraRole;
        drunk.role = role;
        st.composition.drunk = 0;
        st.composition[role] = (st.composition[role] || 0) + 1;
        st.extraRole = null;
        E.addLog(st, `Пияницата ${E.label(drunk)} вече е ${roles()[role].name}.`, [drunk.id]);
        st.steps = E.buildSteps(st).filter((x) => x.id !== 'drunk');
        st.stepIndex = -1;
      }
      // Мечът добавя стъпка веднага след ковача.
      if (def.id === 'smith') {
        st.steps = st.steps.filter((x) => x.id !== 'sword');
        if (st.actions.smith) st.steps.splice(st.stepIndex + 1, 0, { id: 'sword', fake: false });
        else delete st.actions.sword;
      }
    }
  }
  st.stepIndex += 1;
  if (st.stepIndex >= st.steps.length) E.fillVillagers(st);
  ui = freshUi();
  const next = currentStep();
  if (next) ui.sel = [...(st.actions[next.id] || [])].slice(next.id === 'sword' ? 1 : 0);
}

const ACTIONS = {
  noop() {},
  home() { app.screen = 'home'; stopTimer(); ui = freshUi(); },
  resume() { app.screen = 'game'; ui = freshUi(); keepAwake(); },
  game(id) {
    if (app.setup.game !== id) app.setup = { ...app.setup, game: id, comp: {}, extra: null, roles: {} };
    app.screen = 'players';
  },

  players() { app.screen = 'players'; },
  up(i) { const n = app.setup.names; i = +i; if (i > 0) [n[i - 1], n[i]] = [n[i], n[i - 1]]; app.setup.roles = {}; },
  down(i) { const n = app.setup.names; i = +i; if (i < n.length - 1) [n[i + 1], n[i]] = [n[i], n[i + 1]]; app.setup.roles = {}; },
  del(i) { app.setup.names.splice(+i, 1); app.setup.roles = {}; },
  sample(n) {
    const { names } = app.setup;
    if (names.some((x) => !SAMPLE_NAMES.includes(x)) && !confirm('Да заменя ли въведените имена с примерни?')) return;
    app.setup.names = SAMPLE_NAMES.slice(0, +n);
    app.setup.roles = {};
  },
  loadGroup(g) { app.setup.names = [...app.groups[g]]; app.setup.roles = {}; },
  delGroup(g) { if (confirm(`Да изтрия ли „${g}“?`)) delete app.groups[g]; },
  toComp() { app.screen = app.setup.game === 'avalon' ? 'avalon' : 'comp'; },
  preset(i) { app.setup.comp = { ...GAMES[app.setup.game].presets[i].roles }; app.setup.roles = {}; app.setup.extra = null; },
  plus(k) { app.setup.comp[k] = (app.setup.comp[k] || 0) + 1; },
  minus(k) { app.setup.comp[k] -= 1; app.setup.roles = {}; if (!app.setup.comp[k]) delete app.setup.comp[k]; },
  toRoles() { app.screen = 'roles'; },
  begin() {
    if (app.st && !confirm('Има незавършена игра. Да я заменя ли?')) return;
    const { game, names, comp, extra, roles: picked } = app.setup;
    app.st = E.newState(game, names, comp, comp.drunk ? extra : null);
    Object.entries(picked).forEach(([i, role]) => { if (role) E.assignRole(app.st, +i, role); });
    app.history = [];
    E.startNight(app.st);
    app.screen = 'game';
    ui = freshUi();
    timer.left = 0;
    keepAwake();
  },
  next() { goNext(); },
  back() {
    stopTimer();
   
    undo();
    const step = app.st?.phase === 'night' ? currentStep() : null;
    if (step) ui.sel = [...(app.st.actions[step.id] || [])].slice(step.id === 'sword' ? 1 : 0);
  },
  sel(id) {
    const step = app.st.phase === 'night' && !app.st.pending.length ? currentStep() : null;
    const def = step && stepDef(step.id);
    const max = def ? (def.pick === 'bard' ? E.bardCount(app.st) : def.pick) : 1;
    toggle(ui.sel, +id, max);
  },
  assignSel(id) {
    const st = app.st;
    const step = currentStep();
    const def = step && stepDef(step.id);
    let role = def && toIdentify(def);
    if (!role && def?.id === 'missrose') role = E.unidentified(st).find((k) => ['wolf', 'vamp'].includes(roles()[k].side));
    if (!role && def?.id === 'mastervillager') role = 'villager';
    if (!role) role = (st.stepIndex < 0 ? E.passiveUnidentified(st) : E.unidentified(st))[0];
    toggle(ui.assign, +id, E.missingCount(st, role));
  },
  assign(role) {
    snapshot();
    ui.assign.forEach((id) => E.assignRole(app.st, id, role));
    ui.assign = [];
  },
  skipIdentify(role) { snapshot(); app.st.composition[role] -= E.missingCount(app.st, role); E.fillVillagers(app.st); },
  heal(id) { const s = app.st.actions.sorceress ||= {}; s.heal = s.heal === +id ? null : +id; },
  poison(id) { const s = app.st.actions.sorceress ||= {}; s.poison = s.poison === +id ? null : +id; ui.checked = null; },
  heroSave(id) { const s = app.st.actions.hero ||= {}; s.save = s.save === +id ? null : +id; },
  check(id) { toggle(ui.checked, +id, 99); },
  dawn() {
    snapshot();
    E.fillVillagers(app.st);
    const res = E.resolveNight(app.st);
    const cause = Object.fromEntries(res.deaths.map((d) => [d.id, d.cause]));
    E.finishNight(app.st, ui.checked.map((id) => ({ id, cause: cause[id] || 'Решение на водещия' })));
    ui = freshUi();
    timer.left = 0;
    A.morning();
  },
  pendingDo() {
    snapshot();
    const st = app.st;
    const task = st.pending.shift();
    const id = ui.sel[0];
    if (task.type === 'mayor') { st.mayor = id; E.addLog(st, `Нов кмет: ${E.nameOf(st, id)}.`, [id]); }
    else E.applyDeaths(st, [{ id, cause: task.type === 'hunter' ? 'Изстрелът на Ловеца' : 'Наемният убиец' }], 'shot');
    ui = freshUi();
  },
  pendingSkip() { snapshot(); app.st.pending.shift(); ui = freshUi(); },
  votePlus(id) { ui.votes[id] = (ui.votes[id] || 0) + 1; },
  voteMinus(id) { ui.votes[id] -= 1; },
  upVote() { if (ui.up + ui.down < E.trialVoters(app.st)) ui.up += 1; },
  downVote() { if (ui.up + ui.down < E.trialVoters(app.st)) ui.down += 1; },
  upVoteMinus() { ui.up = Math.max(0, ui.up - 1); },
  downVoteMinus() { ui.down = Math.max(0, ui.down - 1); },
  spare() {
    const st = app.st;
    snapshot();
    const id = ui.sel[0];
    (st.spared ||= []).push(id);
    E.addLog(st, `${E.nameOf(st, id)} е оправдан (за ${ui.up} / против ${ui.down}).`, [id]);
    ui = freshUi();
  },
  resetVotes() { ui.votes = {}; ui.up = 0; ui.down = 0; },
  lynch(id) {
    const st = app.st;
    const p = P(+id);
    if (!confirm(`Да напусне ли ${E.label(p)} играта?`)) return;
    snapshot();
    if (st.game === 'nv') E.addLog(st, `Гласуване за ${E.label(p)}: за ${ui.up} / против ${ui.down}.`, [p.id]);
    else {
      const votes = Object.entries(ui.votes).filter(([, n]) => n > 0);
      if (votes.length) E.addLog(st, `Гласуване: ${votes.map(([i, n]) => `${E.nameOf(st, +i)} – ${n}`).join(', ')}.`, votes.map(([i]) => +i));
    }
    if (st.game === 'wolfed' && st.last.lawyer === p.id && !st.powersLost) {
      E.addLog(st, `Адвокатът спаси ${E.label(p)}. Никой не е прогонен.`, [p.id]);
      alert('Обяви: никой не е прогонен.');
    } else E.applyDeaths(st, [{ id: p.id, cause: 'Гласуване' }], 'lynch');
    st.lynchedToday = true;
    ui = freshUi();
  },
  endDay() {
    const st = app.st;
    snapshot();
    stopTimer();
    ui = freshUi();
    st.phase = 'dayEnd';
    if (st.game === 'nv') {
      const { id } = E.resolveBite(st);
      if (id !== null) ui.biteText = `${E.nameOf(st, id)} умира от ухапване на вампир.`;
    }
  },
  night() { snapshot(); E.startNight(app.st); ui = freshUi(); A.howl(); },
  end(team) { snapshot(); stopTimer(); app.st.winner = `Победа: ${team}`; app.st.phase = 'over'; },
  finish() {
    if (!confirm('Да приключа ли тази игра?')) return;
    app.st = null; app.history = []; app.screen = 'home'; ui = freshUi(); stopTimer();
  },
  timerToggle() { if (timer.id) stopTimer(); else startTimer(); },
  timerReset() { stopTimer(); timer.left = app.settings.timer; },
  timerAdd(sec) {
    const run = Boolean(timer.id);
    stopTimer();
    timer.left = Math.max(30, (timer.left || app.settings.timer) + +sec);
    if (run) startTimer();
  },
  speak(text) {
    const result = A.speak(text);
    if (result === 'novoice') alert('Този браузър няма български глас, затова не се чува нищо. Пробвай с Microsoft Edge или инсталирай български глас в системата.');
    if (result === 'unsupported') alert('Този браузър не поддържа четене на глас.');
  },
  ambient() { A.toggleAmbient(); },
  howl() { A.howl(); },
  hide() { ui.hidden = !ui.hidden; },
  modal(type) { ui.modal = { type }; },
  logTab(tab) { ui.modal.tab = tab; },
  edit(id) { ui.modal = { type: 'edit', id: +id }; },
  editKill() { snapshot(); E.applyDeaths(app.st, [{ id: ui.modal.id, cause: 'Решение на водещия' }], 'manual'); ui.modal = null; },
  editRevive() {
    snapshot();
    const p = P(ui.modal.id);
    p.alive = true;
    app.st.pending = app.st.pending.filter((t) => t.from !== p.id);
    E.addLog(app.st, `${E.label(p)} е върнат в играта.`, [p.id]);
    ui.modal = null;
  },
  close() { ui.modal = null; },
};

const CHANGES = {
  theme(v) { app.settings.theme = v; },
  extra(v) { app.setup.extra = v || null; },
  role(v, el) { app.setup.roles[el.dataset.arg] = v; },
  nominee(v) { ui.sel = v === '' ? [] : [+v]; ui.up = 0; ui.down = 0; },
  mayor(v) { snapshot(); app.st.mayor = v === '' ? null : +v; },
  fakeCalls(_, el) { app.settings.fakeCalls = el.checked; },
  autoSpeak(_, el) { app.settings.autoSpeak = el.checked; },
  timerLen(v) { app.settings.timer = Math.min(30, Math.max(1, +v || 5)) * 60; timer.left = 0; },
  editRole(v) { snapshot(); P(ui.modal.id).role = v || null; },
};

Object.assign(ACTIONS, avalon.actions);
Object.assign(CHANGES, avalon.changes);

root.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  ACTIONS[el.dataset.act]?.(el.dataset.arg);
  render();
});
// Бележките се пазят при писане, без прерисуване, за да не се губи следващият допир.
root.addEventListener('input', (e) => {
  const id = e.target.dataset.note;
  if (id === undefined) return;
  (app.st.notes ||= {})[id] = e.target.value;
  save();
});
root.addEventListener('change', (e) => {
  const key = e.target.dataset.change;
  if (!key) return;
  CHANGES[key](e.target.value, e.target);
  render();
});
root.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target.dataset.form;
  const input = e.target.querySelector('input');
  const value = input.value.trim();
  if (!value) return;
  if (form === 'addName') {
    const names = app.setup.names;
    if (names.includes(value)) { alert('Вече има играч с това име.'); return; }
    names.push(value);
    app.setup.roles = {};
  } else app.groups[value] = [...app.setup.names];
  render();
  if (form === 'addName') root.querySelector('[data-form="addName"] input').focus();
});

/* ---------- Пренареждане с плъзгане (мишка и допир) ---------- */

root.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('.handle');
  if (!handle || e.button !== 0) return;
  e.preventDefault();
  const item = handle.closest('li');
  const list = item.parentElement;
  item.classList.add('dragging');

  // Местят се съседите, а не влаченият ред, за да не се прекъсне допирът.
  const move = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    let prev = item.previousElementSibling;
    while (prev && ev.clientY < prev.getBoundingClientRect().top + prev.offsetHeight / 2) {
      list.insertBefore(prev, item.nextElementSibling);
      prev = item.previousElementSibling;
    }
    let next = item.nextElementSibling;
    while (next && ev.clientY > next.getBoundingClientRect().top + next.offsetHeight / 2) {
      list.insertBefore(next, item);
      next = item.nextElementSibling;
    }
    if (ev.clientY < 90) window.scrollBy(0, -12);
    else if (ev.clientY > window.innerHeight - 60) window.scrollBy(0, 12);
  };
  const end = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    const order = [...list.children].map((li) => li.dataset.name);
    if (order.join('\n') !== app.setup.names.join('\n')) {
      app.setup.names = order;
      app.setup.roles = {};
    }
    render();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
