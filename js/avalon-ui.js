// Екрани и действия за Авалон: записки на играч и режим „водещ“. Общите помощни функции идват от app.js през ctx.
import * as V from './avalon.js';
import { OK, FAIL, UP, DOWN, ic } from './icons.js';

const MARKS = { good: 'Добър', sus: 'Съмнителен', evil: 'Зъл' };

export function createAvalon(ctx) {
  const { esc, btn, sayBox } = ctx;
  const st = () => ctx.app().st;
  const ui = () => ctx.ui();
  const options = () => (ctx.app().setup.avalon ||= V.defaultOptions());

  const label = (id) => `${id + 1}. ${esc(st().players[id].name)}${st().me === id ? ' (аз)' : ''}`;
  const list = (ids) => ids.map(label).join(', ');
  const ids = () => st().players.map((p) => p.id);
  const mark = (id) => (st().marks[id] ? `mark-${st().marks[id]}` : '');
  const host = () => V.isHost(st());
  const roleTag = (k) => (k ? `<span class="tag ${V.ROLES[k].side}">${V.ROLES[k].name}</span>` : '<span class="tag">?</span>');

  const chips = (selected, act, extra = () => '') => `<div class="grid">${ids().map((id) => `
    <button class="chip ${mark(id)} ${selected.includes(id) ? 'on' : ''}" data-act="${act}" data-arg="${id}"><b>${label(id)}</b>${extra(id)}</button>`).join('')}</div>`;

  const playerOptions = (names, value, empty) => `${empty ? `<option value="">${empty}</option>` : ''}${names.map((name, i) => `<option value="${i}" ${String(value) === String(i) ? 'selected' : ''}>${i + 1}. ${esc(name)}</option>`).join('')}`;

  function viewSetup() {
    const { names } = ctx.app().setup;
    const o = options();
    const n = names.length;
    const evil = V.EVIL_COUNT[n];
    const check = (key, text) => `<label class="check"><input type="checkbox" data-change="avOption" data-arg="${key}" ${o[key] ? 'checked' : ''}><span>${text}</span></label>`;
    const isHostMode = o.mode === 'host';
    const comp = V.composition(n, o);
    const ready = comp.valid && (!isHostMode || V.rolesValid(n, o, o.roles));
    return `<h2>Авалон · ${n} играчи</h2>
      <div class="tabs two">${btn('avMode', 'Играч: записки', isHostMode ? '' : 'primary', 'player')}${btn('avMode', 'Водещ', isHostMode ? 'primary' : '', 'host')}</div>
      <p class="muted">${isHostMode ? 'Знаеш ролите на всички: раздаваш ги, четеш репликите за началото, водиш мисиите и Убиеца.' : 'Играеш и си водиш записки за отборите, гласовете и мисиите.'}</p>
      <p>Добри: <b>${n - evil}</b> · Зли: <b>${evil}</b></p>
      ${isHostMode ? '' : `<label class="field">Кой си ти<select data-change="avMe">${playerOptions(names, o.me, 'не отбелязвай')}</select></label>
      ${o.me !== '' ? `<label class="field">Моят отбор<select data-change="avSide">${[['', 'не знам / не казвам'], ['good', 'добър'], ['evil', 'зъл']].map(([k, t]) => `<option value="${k}" ${o.mySide === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}`}
      <label class="field">Първи лидер<select data-change="avLeader">${playerOptions(names, o.leader || 0)}</select></label>
      <h3>Персонажи в играта</h3>
      ${V.OPTIONAL.map((k) => check(k, V.ROLES[k].name)).join('')}
      ${comp.valid ? '' : '<p class="warnText">Твърде много специални зли за този брой играчи.</p>'}
      <h3>Варианти</h3>
      ${check('lady', 'Дамата от езерото')}
      ${check('targeting', 'Планиране (мисиите са в произволен ред)')}
      ${isHostMode && comp.valid ? hostRoles(names, o) : ''}
      <div class="nav">${btn('players', '← Играчи')}${btn('avBegin', 'Започни', 'primary', '', !ready)}</div>`;
  }

  // Раздаване на ролите от водещия: на случаен принцип или на ръка, според картите, които са изтеглили.
  function hostRoles(names, o) {
    const n = names.length;
    const cards = V.composition(n, o).list;
    const roles = o.roles || {};
    const left = (k) => cards[k] - names.filter((_, i) => roles[i] === k).length;
    return `<h3>Роли</h3>
      <p class="muted">${Object.entries(cards).map(([k, c]) => `${V.ROLES[k].name}${c > 1 ? ` ×${c}` : ''}`).join(', ')}</p>
      <div class="wrap">${btn('avDeal', `${ic('dice')} Раздай на случаен принцип`, 'small')}${btn('avClearRoles', 'Изчисти', 'small')}</div>
      <ul class="list">${names.map((name, i) => `<li><span>${i + 1}. ${esc(name)}</span><select data-change="avRole" data-arg="${i}">
        <option value="">избери…</option>${Object.keys(cards).filter((k) => roles[i] === k || left(k) > 0).map((k) => `<option value="${k}" ${roles[i] === k ? 'selected' : ''}>${V.ROLES[k].name}</option>`).join('')}
      </select></li>`).join('')}</ul>
      ${V.rolesValid(n, o, roles) ? '' : '<p class="muted">Попълни ролите на всички, за да започнеш.</p>'}`;
  }

  function board() {
    const s = st();
    const done = V.missions(s);
    const now = V.current(s).mission;
    const r = V.rejects(s);
    // При водещия кръгчето отваря мисията в раздел „Мисии“.
    const link = (i) => host() && s.rounds.some((r) => r.mission === i);
    return `<div class="quests">${done.map((m, i) => `<${link(i) ? `button data-act="avMission" data-arg="${i}" aria-label="Виж мисия ${i + 1}"` : 'div'} class="quest ${m ? (m.success ? 'ok' : 'bad') : ''} ${!m && i === now ? 'current' : ''}">
        <b>${m ? (m.success ? OK : FAIL) : V.teamSize(s, i)}</b><small>${i + 1}${V.failsNeeded(s, i) === 2 ? ' · 2×' : ''}</small></${link(i) ? 'button' : 'div'}>`).join('')}</div>
      <p class="rejects">Отхвърлени поред: ${[0, 1, 2, 3, 4].map((i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('')} ${r}/5</p>
      ${V.status(s) ? `<p class="warnText">${V.status(s)}</p>` : ''}`;
  }

  function entry() {
    const s = st();
    const waiting = V.awaiting(s);
    if (waiting >= 0 && s.draft.edit === null) {
      const r = s.rounds[waiting];
      return `<div class="card"><h3>Мисия ${r.mission + 1}: колко карти „Провал“?</h3><p>${list(r.team)}</p>
        ${host() ? `<p class="muted">Зли в отбора: <b>${V.evilIn(s, r.team)}</b>${V.evilIn(s, r.team) ? '' : '. Мисията е успешна.'}</p>` : ''}
        <div class="wrap">${Array.from({ length: V.maxFails(s, r) + 1 }, (_, i) => btn('avFails', i, '', `${waiting}:${i}`)).join('')}</div></div>`;
    }
    const d = V.current(s);
    const size = V.teamSize(s, d.mission);
    const yes = Object.values(d.votes).filter(Boolean).length;
    const no = Object.values(d.votes).length - yes;
    return `<h3>${d.edit === null ? 'Ново предложение' : `Поправка на предложение ${d.edit + 1}`}</h3>
      <label class="field">Лидер<select data-change="avDraftLeader">${playerOptions(s.players.map((p) => p.name), d.leader)}</select></label>
      ${s.opts.targeting || d.edit !== null ? `<label class="field">Мисия<select data-change="avDraftMission">${[0, 1, 2, 3, 4].map((i) => `<option value="${i}" ${i === d.mission ? 'selected' : ''}>${i + 1} (${V.teamSize(s, i)} души)</option>`).join('')}</select></label>` : ''}
      <p><b>Отбор за мисия ${d.mission + 1}: ${d.team.length}/${size}</b></p>
      ${chips(d.team, 'avTeam')}
      <p><b>Гласове</b> <small class="muted">докосни: ${UP} → ${DOWN} → празно</small></p>
      <div class="tools">${btn('avAll', `Всички ${UP}`, 'small', 'yes')}${btn('avAll', `Всички ${DOWN}`, 'small', 'no')}${btn('avAll', `Отборът ${UP}`, 'small', 'team', !d.team.length)}${btn('avAll', `Останалите ${DOWN}`, 'small', 'others', !d.team.length)}${btn('avAll', 'Изчисти', 'small wide', '')}</div>
      <div class="grid">${ids().map((id) => `<button class="chip ${mark(id)}" data-act="avVote" data-arg="${id}"><b>${label(id)}</b><span class="vote">${id in d.votes ? (d.votes[id] ? UP : DOWN) : '–'}</span></button>`).join('')}</div>
      <p class="count">${UP} ${yes} · ${DOWN} ${no}${yes + no < s.players.length ? ` · без глас: ${s.players.length - yes - no}` : ''}</p>
      <div class="nav">${btn('avSave', 'Отхвърлен', 'danger', 'no', !V.canSave(s, false))}${btn('avSave', 'Одобрен', 'primary', 'yes', !V.canSave(s, true))}</div>
      ${d.edit !== null ? btn('avCancel', 'Откажи поправката') : ''}`;
  }

  function roundList() {
    const s = st();
    if (!s.rounds.length) return '';
    return `<h3>Предложения</h3><ul class="list">${s.rounds.map((r, i) => {
      const yes = ids().filter((id) => r.votes[id] === true);
      const no = ids().filter((id) => r.votes[id] === false);
      return `<li><span><b>${i + 1}) Мисия ${r.mission + 1}</b> · лидер ${label(r.leader)}<br>Отбор: ${list(r.team)}<br>
        ${r.approved ? 'Одобрен' : 'Отхвърлен'}${r.fails !== null ? ` · „Провал“: <b>${r.fails}</b>` : ''}
        ${yes.length ? `<br>${UP} ${list(yes)}` : ''}${no.length ? `<br>${DOWN} ${list(no)}` : ''}</span>
        <span>${btn('avEdit', ic('edit', 'Редактирай'), 'small', i)}${btn('avRemove', ic('close', 'Премахни'), 'small', i)}</span></li>`;
    }).reverse().join('')}</ul>`;
  }

  function ladySection() {
    const s = st();
    if (!s.opts.lady) return '';
    const names = s.players.map((p) => p.name);
    const x = V.ladyState(s);
    // Само последната проверка може да се изтрие, за да остане веригата вярна.
    const done = `<h3>${ic('wave')} Дамата от езерото</h3>
      <ul class="list">${s.lady.map((l, i) => `<li><span>${label(l.from)} провери ${label(l.to)}${l.said ? ` и каза: <b>${MARKS[l.said]}</b>` : ''}${host() ? ` <small class="muted">(всъщност: ${MARKS[V.sideOf(s.roles[l.to])]})</small>` : ''}</span>${i === s.lady.length - 1 ? btn('avLadyRemove', ic('close', 'Премахни'), 'small', i) : ''}</li>`).join('')}</ul>`;
    if (!x.available) {
      const wait = !V.status(s) && x.after ? `Следващата проверка е след приключена мисия ${x.after}.` : 'Няма повече проверки.';
      return `${done}<p class="muted">Дамата е у <b>${label(x.holder)}</b>. ${wait}</p>`;
    }
    const draft = (ui().lady ||= { from: null, to: '', said: '' });
    const from = x.fixed ? x.holder : Number(draft.from ?? x.holder);
    const targets = ids().filter((id) => id !== from && !x.held.includes(id));
    const ready = draft.to !== '' && targets.includes(Number(draft.to));
    return `${done}
      ${x.fixed ? `<p>Проверява: <b>${label(from)}</b></p>` : `<label class="field">Кой държи Дамата<select data-change="avLady" data-arg="from">${playerOptions(names, from)}</select></label>`}
      <label class="field">Кого проверява<select data-change="avLady" data-arg="to"><option value="">избери…</option>${targets.map((id) => `<option value="${id}" ${String(draft.to) === String(id) ? 'selected' : ''}>${label(id)}</option>`).join('')}</select></label>
      ${host() && ready ? `<p>Покажи на ${label(from)}: <b>${MARKS[V.sideOf(s.roles[+draft.to])]}</b></p>` : ''}
      <label class="field">Какво обяви<select data-change="avLady" data-arg="said">${['', 'good', 'evil'].map((k) => `<option value="${k}" ${draft.said === k ? 'selected' : ''}>${k ? MARKS[k] : 'нищо'}</option>`).join('')}</select></label>
      ${btn('avLadyAdd', 'Запиши проверката', '', '', !ready)}`;
  }

  const gameTab = () => `${host() ? hostTop() : `${entry()}${roundList()}`}${ladySection()}
    <details ${host() && !st().rounds.length ? 'open' : ''}><summary>Репликите за началото на играта</summary>${V.revealScript(st().opts).map(sayBox).join('')}${host() ? sightingsCard() : ''}</details>`;

  /* ---------- Режим „водещ“ ---------- */

  function hostTop() {
    const s = st();
    const w = V.winner(s);
    if (w) return finalCard(w);
    if (V.needsAssassin(s)) {
      const assassin = V.withRole(s, 'assassin')[0];
      const target = ui().target ?? null;
      return `<div class="card secret"><h3>Убиецът посочва Мерлин</h3>
        <p>Злите се съвещават. Убиецът ${assassin !== undefined ? label(assassin) : ''} посочва кого смята за Мерлин.</p>
        <div class="grid">${ids().filter((id) => id !== assassin).map((id) => `<button class="chip ${target === id ? 'on' : ''}" data-act="avTarget" data-arg="${id}"><b>${label(id)}</b></button>`).join('')}</div>
        ${btn('avAssassinate', 'Запиши избора', 'primary', '', target === null)}</div>`;
    }
    return entry();
  }

  // Мисиите поред: най-отгоре изиграният отбор, под него отхвърлените предложения, сгънати на по един ред.
  function missionsTab() {
    const s = st();
    const groups = V.byMission(s);
    if (!groups.length) return '<p class="muted">Още няма записани предложения.</p>';
    const now = V.winner(s) || V.needsAssassin(s) ? -1 : V.current(s).mission;
    const team = (r) => `<div class="wrap">${r.team.map((id) => `<span class="who ${V.sideOf(s.roles[id]) === 'evil' ? 'evil' : ''}">${label(id)}</span>`).join('')}</div>`;
    const votes = (r, yes) => ids().filter((id) => r.votes[id] === yes);
    const score = (r) => `<span class="score">${UP} ${votes(r, true).length} ${DOWN} ${votes(r, false).length}</span>`;
    const names = (r) => `<p>${UP} ${list(votes(r, true)) || '–'}</p><p>${DOWN} ${list(votes(r, false)) || '–'}</p>`;
    const tools = (r) => `<div class="wrap">${btn('avEdit', `${ic('edit')} Поправи`, 'small', r.index)}${btn('avRemove', `${ic('close')} Изтрий`, 'small', r.index)}</div>`;
    const result = ({ mission, result: m, approved }) => {
      if (m) return `${m.success ? 'Успех' : 'Провал'} · карти „Провал“: ${m.fails}`;
      if (approved.length) return 'Чака картите от мисията';
      return mission === now ? 'Сега се избира отбор' : 'Няма одобрен отбор';
    };
    return `<p class="muted"><span class="who evil">Червено</span> = зъл играч. Докосни ред, за да видиш кой как е гласувал.</p>
      ${groups.map((g) => `<section class="card mission" id="mission-${g.mission}">
        <div class="head">${g.result ? (g.result.success ? OK : FAIL) : ''}<div><h3>Мисия ${g.mission + 1}</h3><small>${result(g)}</small></div></div>
        ${g.approved.map((r) => `${team(r)}
          <details><summary><span>Лидер <b>${label(r.leader)}</b></span>${score(r)}${ic('chevDown')}</summary>${names(r)}${tools(r)}</details>`).join('')}
        ${g.rejected.length ? `<h4>Отхвърлени отбори: ${g.rejected.length}</h4>
          ${g.rejected.map((r) => `<details><summary><span>Лидер <b>${label(r.leader)}</b></span>${score(r)}${ic('chevDown')}</summary>${team(r)}${names(r)}${tools(r)}</details>`).join('')}` : ''}
      </section>`).join('')}`;
  }

  function finalCard(w) {
    const s = st();
    const a = s.assassination;
    return `<div class="card win"><h3>${w.side === 'good' ? 'Победа за добрите' : 'Победа за злите'}</h3><p>${w.text}</p>
      ${a ? `<p>Убиецът посочи ${label(a.target)}.</p>` : ''}
      <ul class="list">${ids().map((id) => `<li><span>${label(id)}</span>${roleTag(s.roles[id])}</li>`).join('')}</ul></div>`;
  }

  function sightingsCard() {
    const s = st();
    const x = V.sightings(s);
    const merlin = V.withRole(s, 'merlin');
    const percival = V.withRole(s, 'percival');
    const oberon = V.withRole(s, 'oberon');
    return `<div class="card secret"><h3>Кой кого вижда</h3>
      <p>Злите се виждат: <b>${list(x.evilTogether) || '–'}</b>${oberon.length ? `<br><small class="muted">Оберон (${list(oberon)}) не ги вижда.</small>` : ''}</p>
      <p>Мерлин (${list(merlin)}) вижда: <b>${list(x.merlinSees) || '–'}</b></p>
      ${percival.length ? `<p>Пърсивал (${list(percival)}) вижда: <b>${list(x.percivalSees)}</b></p>` : ''}</div>`;
  }

  function rolesTab() {
    const s = st();
    const group = (side, title) => `<h3>${title}</h3><ul class="list">${ids().filter((id) => V.sideOf(s.roles[id]) === side)
      .map((id) => `<li><span>${label(id)}</span>${roleTag(s.roles[id])}</li>`).join('')}</ul>`;
    return `<p class="muted">Скрий екрана с ${ic('eyeOff')}, когато го оставяш на масата.</p>${group('good', 'Добри')}${group('evil', 'Зли')}${sightingsCard()}`;
  }

  function tableTab() {
    const s = st();
    if (!s.rounds.length) return '<p class="muted">Още няма записани предложения.</p>';
    return `<p class="muted">Колона = предложение. Оцветено = бил е в отбора. ${ic('star')} = лидер. ${UP}/${DOWN} = как е гласувал.</p>
      <div class="matrix"><table><tr><th>Играч</th>${s.rounds.map((r) => `<th>М${r.mission + 1}<br>${r.approved ? (r.fails === null ? '…' : r.fails >= V.failsNeeded(s, r.mission) ? FAIL : OK) : '—'}</th>`).join('')}</tr>
      ${ids().map((id) => `<tr><th class="${mark(id)}">${label(id)}</th>${s.rounds.map((r) => `<td class="${r.team.includes(id) ? 'team' : ''}">${r.leader === id ? ic('star', 'лидер') : ''}${id in r.votes ? (r.votes[id] ? UP : DOWN) : '·'}</td>`).join('')}</tr>`).join('')}
      </table></div><p class="muted">— отхвърлен отбор · ${OK} успех · ${FAIL} провал</p>`;
  }

  function playersTab() {
    const s = st();
    const per = (map) => Object.entries(map).map(([id, n]) => `${label(+id)}${n > 1 ? ` ×${n}` : ''}`).join(', ') || '–';
    const a = s.rounds.length ? V.analyze(s) : null;
    return ids().map((id) => {
      const x = V.playerStats(s, id);
      const guess = a ? a.players[id] : null;
      return `<div class="player ${mark(id)}"><b>${label(id)}</b>
        ${guess ? `<small class="muted">Анализ: ${pct(guess.p)} зъл · ${guess.level.text}</small>` : ''}
        <div class="wrap">${Object.entries(MARKS).map(([k, text]) => btn('avMark', text, `small ${s.marks[id] === k ? 'primary' : ''}`, `${id}:${k}`)).join('')}</div>
        <p>Мисии: <b>${x.went.length}</b> (${OK} ${x.successes} · ${FAIL} ${x.fails})${x.withFailCards ? ` · в отбор с „Провал“: ${x.withFailCards}` : ''}<br>
        Гласове: ${UP} ${x.yes} · ${DOWN} ${x.no}<br>
        <small>Подкрепил лидер: ${per(x.supported)}<br>Отхвърлил лидер: ${per(x.opposed)}</small></p>
        <textarea rows="2" data-note="${id}" placeholder="Бележка…">${esc(s.notes[id] || '')}</textarea></div>`;
    }).join('');
  }

  const pct = (p) => `${Math.round(p * 100)}%`;

  function analysisTab() {
    const s = st();
    const a = V.analyze(s);
    if (!s.rounds.length) return '<p class="muted">Още няма данни. Анализът започва след първото записано предложение.</p>';
    if (!a) return '<p class="warnText">Данните си противоречат (например повече провали, отколкото зли в отбора). Провери записаните карти „Провал“.</p>';
    const sorted = [...a.players].sort((x, y) => y.p - x.p);
    return `${a.ignoredSide ? '<p class="warnText">Данните противоречат на избрания от теб отбор, затова го пренебрегнах.</p>' : ''}
      <p class="muted">Вероятност играчът да е зъл (без допълнителна информация е ${pct(a.prior)}). Оценка по ${a.evidence} предложения: кой е в отбор с „Провал“, кой как гласува и кой води. Това е подсказка, не доказателство.</p>
      ${sorted.map((x) => `<div class="player mark-${x.level.mark || 'none'}"><b>${label(x.id)}</b> <span class="tag">${x.level.text}</span>
        <div class="bar"><i style="width:${Math.round(x.p * 100)}%"></i><span>${pct(x.p)}</span></div>
        ${x.reasons.length ? `<small class="muted">${x.reasons.join('<br>')}</small>` : '<small class="muted">Няма достатъчно данни за него.</small>'}</div>`).join('')}
      ${btn('avApplyMarks', 'Сложи етикети по анализа', '', '')}
      <p class="muted">Презаписва етикетите „Добър / Съмнителен / Зъл“ в раздел „Играчи“. Неясните остават без етикет.</p>`;
  }

  function view() {
    const tabs = host()
      ? { game: ['Игра', gameTab], missions: ['Мисии', missionsTab], table: ['Таблица', tableTab], roles: ['Роли', rolesTab] }
      : { game: ['Игра', gameTab], table: ['Таблица', tableTab], players: ['Играчи', playersTab], analysis: ['Анализ', analysisTab] };
    const tab = tabs[ui().tab] ? ui().tab : 'game';
    return `${board()}<div class="tabs four">${Object.entries(tabs).map(([k, [text]]) => btn('avTab', text, k === tab ? 'primary' : '', k)).join('')}</div>
      ${tabs[tab][1]()}
      <div class="nav">${btn('back', `${ic('undo')} Отмени`, '', '', !ctx.app().history.length)}${btn('finish', 'Нова игра')}</div>`;
  }

  // Всяка промяна се записва за "Отмени"; избраният раздел остава.
  const change = (fn) => {
    ctx.snapshot();
    fn(st());
  };

  // Поправката при водещия започва от „Мисии“ и се връща там, освен ако играта чака карти „Провал“.
  const backToMissions = () => { if (host() && V.awaiting(st()) < 0) ui().tab = 'missions'; };

  const actions = {
    avBegin() {
      const app = ctx.app();
      if (app.st && !confirm('Има незавършена игра. Да я заменя ли?')) return;
      const o = options();
      const n = app.setup.names.length;
      if (o.mode === 'host' && !V.rolesValid(n, o, o.roles)) return;
      app.st = V.newNotes(app.setup.names, { ...o, me: Number(o.me) < n ? o.me : '', leader: Number(o.leader) < n ? o.leader : '' });
      app.history = [];
      app.screen = 'game';
      ctx.resetUi();
    },
    avTab(tab) { ui().tab = tab; },
    avMission(i) {
      ui().tab = 'missions';
      // Екранът се прерисува след действието, затова превъртаме в следващия кадър.
      requestAnimationFrame(() => document.getElementById(`mission-${i}`)?.scrollIntoView({ block: 'start' }));
    },
    avTeam(id) {
      change((s) => {
        const d = V.current(s);
        const team = [...d.team];
        ctx.toggle(team, +id, V.teamSize(s, d.mission));
        s.draft.team = team;
      });
    },
    avVote(id) {
      change((s) => {
        const votes = s.draft.votes;
        if (!(id in votes)) votes[id] = true;
        else if (votes[id]) votes[id] = false;
        else delete votes[id];
      });
    },
    avAll(which) {
      change((s) => {
        const { team } = V.current(s);
        if (which === 'team') team.forEach((id) => { s.draft.votes[id] = true; });
        else if (which === 'others') s.players.filter((p) => !team.includes(p.id)).forEach((p) => { s.draft.votes[p.id] = false; });
        else s.draft.votes = which ? Object.fromEntries(s.players.map((p) => [p.id, which === 'yes'])) : {};
      });
    },
    avSave(which) {
      const edited = V.current(st()).edit !== null;
      change((s) => V.saveRound(s, which === 'yes'));
      if (edited) backToMissions();
    },
    avCancel() { change((s) => { s.draft = V.emptyDraft(); }); backToMissions(); },
    avFails(arg) { const [i, n] = arg.split(':').map(Number); change((s) => V.setFails(s, i, n)); },
    avEdit(i) { change((s) => V.editRound(s, +i)); ui().tab = 'game'; window.scrollTo(0, 0); },
    avRemove(i) { if (confirm(`Да изтрия ли предложение ${+i + 1}?`)) change((s) => V.removeRound(s, +i)); },
    avMark(arg) {
      const [id, k] = arg.split(':');
      change((s) => { if (s.marks[id] === k) delete s.marks[id]; else s.marks[id] = k; });
    },
    avLadyAdd() {
      const { from, to, said } = ui().lady;
      change((s) => V.addLady(s, Number(from ?? V.ladyState(s).holder), +to, said));
      ui().lady = null;
    },
    avApplyMarks() {
      const a = V.analyze(st());
      if (!a || !confirm('Да презапиша ли етикетите на всички играчи?')) return;
      change((s) => {
        s.marks = {};
        a.players.forEach((x) => { if (x.level.mark) s.marks[x.id] = x.level.mark; });
      });
    },
    avLadyRemove(i) { change((s) => s.lady.splice(+i, 1)); },
    avMode(mode) { options().mode = mode; },
    avDeal() {
      const o = options();
      if (Object.values(o.roles || {}).some(Boolean) && !confirm('Да раздам ли ролите наново?')) return;
      o.roles = V.dealRoles(ctx.app().setup.names.length, o);
    },
    avClearRoles() { options().roles = {}; },
    avTarget(id) { ui().target = ui().target === +id ? null : +id; },
    avAssassinate() {
      const target = ui().target;
      if (target === null || target === undefined) return;
      change((s) => V.assassinate(s, target));
      ui().target = null;
    },
  };

  const changes = {
    avOption(_, el) {
      const o = options();
      o[el.dataset.arg] = el.checked;
      if (V.OPTIONAL.includes(el.dataset.arg)) o.roles = {}; // съставът се промени
    },
    avRole(v, el) { (options().roles ||= {})[el.dataset.arg] = v; },
    avMe(v) { options().me = v; if (v === '') options().mySide = ''; },
    avSide(v) { options().mySide = v; },
    avLeader(v) { options().leader = v; },
    avDraftLeader(v) { change((s) => { s.draft.leader = +v; }); },
    avDraftMission(v) { change((s) => { s.draft.mission = +v; s.draft.team = null; }); },
    avLady(v, el) { ui().lady[el.dataset.arg] = v; },
  };

  return { viewSetup, view, actions, changes };
}
