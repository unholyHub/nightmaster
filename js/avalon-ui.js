// Екрани и действия на записките за Авалон. Общите помощни функции идват от app.js през ctx.
import * as V from './avalon.js';
import { OK, FAIL, UP, DOWN } from './icons.js';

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

  const chips = (selected, act, extra = () => '') => `<div class="grid">${ids().map((id) => `
    <button class="chip ${mark(id)} ${selected.includes(id) ? 'on' : ''}" data-act="${act}" data-arg="${id}"><b>${label(id)}</b>${extra(id)}</button>`).join('')}</div>`;

  const playerOptions = (names, value, empty) => `${empty ? `<option value="">${empty}</option>` : ''}${names.map((name, i) => `<option value="${i}" ${String(value) === String(i) ? 'selected' : ''}>${i + 1}. ${esc(name)}</option>`).join('')}`;

  function viewSetup() {
    const { names } = ctx.app().setup;
    const o = options();
    const n = names.length;
    const evil = V.EVIL_COUNT[n];
    const check = (key, text) => `<label class="check"><input type="checkbox" data-change="avOption" data-arg="${key}" ${o[key] ? 'checked' : ''}><span>${text}</span></label>`;
    return `<h2>Авалон · ${n} играчи</h2>
      <p>Добри: <b>${n - evil}</b> · Зли: <b>${evil}</b></p>
      <label class="field">Кой си ти<select data-change="avMe">${playerOptions(names, o.me, 'не отбелязвай')}</select></label>
      <label class="field">Първи лидер<select data-change="avLeader">${playerOptions(names, o.leader || 0)}</select></label>
      <h3>Персонажи в играта</h3>
      ${V.OPTIONAL.map((k) => check(k, V.ROLES[k].name)).join('')}
      <h3>Варианти</h3>
      ${check('lady', 'Дамата от езерото')}
      ${check('targeting', 'Планиране (мисиите са в произволен ред)')}
      <div class="nav">${btn('players', '← Играчи')}${btn('avBegin', 'Започни', 'primary')}</div>`;
  }

  function board() {
    const s = st();
    const done = V.missions(s);
    const now = V.current(s).mission;
    const r = V.rejects(s);
    return `<div class="quests">${done.map((m, i) => `<div class="quest ${m ? (m.success ? 'ok' : 'bad') : ''} ${!m && i === now ? 'current' : ''}">
        <b>${m ? (m.success ? OK : FAIL) : V.teamSize(s, i)}</b><small>${i + 1}${V.failsNeeded(s, i) === 2 ? ' · 2×' : ''}</small></div>`).join('')}</div>
      <p class="rejects">Отхвърлени поред: ${[0, 1, 2, 3, 4].map((i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('')} ${r}/5</p>
      ${V.status(s) ? `<p class="warnText">${V.status(s)}</p>` : ''}`;
  }

  function entry() {
    const s = st();
    const waiting = V.awaiting(s);
    if (waiting >= 0 && s.draft.edit === null) {
      const r = s.rounds[waiting];
      return `<div class="card"><h3>Мисия ${r.mission + 1}: колко карти „Провал“?</h3><p>${list(r.team)}</p>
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
      <div class="wrap">${btn('avAll', `Всички ${UP}`, 'small', 'yes')}${btn('avAll', `Всички ${DOWN}`, 'small', 'no')}${btn('avAll', 'Изчисти', 'small', '')}</div>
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
        <span>${btn('avEdit', '✎', 'small', i)}${btn('avRemove', '✕', 'small', i)}</span></li>`;
    }).reverse().join('')}</ul>`;
  }

  function ladySection() {
    const s = st();
    if (!s.opts.lady) return '';
    const names = s.players.map((p) => p.name);
    const x = V.ladyState(s);
    // Само последната проверка може да се изтрие, за да остане веригата вярна.
    const done = `<h3>🌊 Дамата от езерото</h3>
      <ul class="list">${s.lady.map((l, i) => `<li><span>${label(l.from)} провери ${label(l.to)}${l.said ? ` и каза: <b>${MARKS[l.said]}</b>` : ''}</span>${i === s.lady.length - 1 ? btn('avLadyRemove', '✕', 'small', i) : ''}</li>`).join('')}</ul>`;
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
      <label class="field">Какво обяви<select data-change="avLady" data-arg="said">${['', 'good', 'evil'].map((k) => `<option value="${k}" ${draft.said === k ? 'selected' : ''}>${k ? MARKS[k] : 'нищо'}</option>`).join('')}</select></label>
      ${btn('avLadyAdd', 'Запиши проверката', '', '', !ready)}`;
  }

  const gameTab = () => `${entry()}${roundList()}${ladySection()}
    <details><summary>Репликите за началото на играта</summary>${V.revealScript(st().opts).map(sayBox).join('')}</details>`;

  function tableTab() {
    const s = st();
    if (!s.rounds.length) return '<p class="muted">Още няма записани предложения.</p>';
    return `<p class="muted">Колона = предложение. Оцветено = бил е в отбора. ★ = лидер. ${UP}/${DOWN} = как е гласувал.</p>
      <div class="matrix"><table><tr><th>Играч</th>${s.rounds.map((r) => `<th>М${r.mission + 1}<br>${r.approved ? (r.fails === null ? '…' : r.fails >= V.failsNeeded(s, r.mission) ? FAIL : OK) : '—'}</th>`).join('')}</tr>
      ${ids().map((id) => `<tr><th class="${mark(id)}">${label(id)}</th>${s.rounds.map((r) => `<td class="${r.team.includes(id) ? 'team' : ''}">${r.leader === id ? '★' : ''}${id in r.votes ? (r.votes[id] ? UP : DOWN) : '·'}</td>`).join('')}</tr>`).join('')}
      </table></div><p class="muted">— отхвърлен отбор · ${OK} успех · ${FAIL} провал</p>`;
  }

  function playersTab() {
    const s = st();
    const per = (map) => Object.entries(map).map(([id, n]) => `${label(+id)}${n > 1 ? ` ×${n}` : ''}`).join(', ') || '–';
    return ids().map((id) => {
      const x = V.playerStats(s, id);
      return `<div class="player ${mark(id)}"><b>${label(id)}</b>
        <div class="wrap">${Object.entries(MARKS).map(([k, text]) => btn('avMark', text, `small ${s.marks[id] === k ? 'primary' : ''}`, `${id}:${k}`)).join('')}</div>
        <p>Мисии: <b>${x.went.length}</b> (${OK} ${x.successes} · ${FAIL} ${x.fails})${x.withFailCards ? ` · в отбор с „Провал“: ${x.withFailCards}` : ''}<br>
        Гласове: ${UP} ${x.yes} · ${DOWN} ${x.no}<br>
        <small>Подкрепил лидер: ${per(x.supported)}<br>Отхвърлил лидер: ${per(x.opposed)}</small></p>
        <textarea rows="2" data-note="${id}" placeholder="Бележка…">${esc(s.notes[id] || '')}</textarea></div>`;
    }).join('');
  }

  function view() {
    const tab = ui().tab || 'game';
    const tabs = { game: ['Игра', gameTab], table: ['Таблица', tableTab], players: ['Играчи', playersTab] };
    return `${board()}<div class="tabs">${Object.entries(tabs).map(([k, [text]]) => btn('avTab', text, k === tab ? 'primary' : '', k)).join('')}</div>
      ${tabs[tab][1]()}
      <div class="nav">${btn('back', '↶ Отмени', '', '', !ctx.app().history.length)}${btn('finish', 'Нова игра')}</div>`;
  }

  // Всяка промяна се записва за "Отмени"; избраният раздел остава.
  const change = (fn) => {
    ctx.snapshot();
    fn(st());
  };

  const actions = {
    avBegin() {
      const app = ctx.app();
      if (app.st && !confirm('Има незавършена игра. Да я заменя ли?')) return;
      const o = options();
      const n = app.setup.names.length;
      app.st = V.newNotes(app.setup.names, { ...o, me: Number(o.me) < n ? o.me : '', leader: Number(o.leader) < n ? o.leader : '' });
      app.history = [];
      app.screen = 'game';
      ctx.resetUi();
    },
    avTab(tab) { ui().tab = tab; },
    avTeam(id) {
      change((s) => {
        const d = V.current(s);
        const team = [...s.draft.team];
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
    avAll(which) { change((s) => { s.draft.votes = which ? Object.fromEntries(s.players.map((p) => [p.id, which === 'yes'])) : {}; }); },
    avSave(which) { change((s) => V.saveRound(s, which === 'yes')); },
    avCancel() { change((s) => { s.draft = V.emptyDraft(); }); },
    avFails(arg) { const [i, n] = arg.split(':').map(Number); change((s) => V.setFails(s, i, n)); },
    avEdit(i) { change((s) => V.editRound(s, +i)); window.scrollTo(0, 0); },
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
    avLadyRemove(i) { change((s) => s.lady.splice(+i, 1)); },
  };

  const changes = {
    avOption(_, el) { options()[el.dataset.arg] = el.checked; },
    avMe(v) { options().me = v; },
    avLeader(v) { options().leader = v; },
    avDraftLeader(v) { change((s) => { s.draft.leader = +v; }); },
    avDraftMission(v) { change((s) => { s.draft.mission = +v; s.draft.team = []; }); },
    avLady(v, el) { ui().lady[el.dataset.arg] = v; },
  };

  return { viewSetup, view, actions, changes };
}
