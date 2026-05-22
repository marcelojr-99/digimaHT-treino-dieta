// ──────────────────────────────────────────────
// State & Storage
// ──────────────────────────────────────────────
window.APP_LANG = localStorage.getItem('td_lang') || 'pt-br';
window.APP_CURRENCY = localStorage.getItem('td_currency') || 'BRL';

const DB = {
  get: k => { try { return JSON.parse(localStorage.getItem('td_' + k)) } catch { return null } },
  set: (k, v) => localStorage.setItem('td_' + k, JSON.stringify(v)),
};

function getWorkouts() { return DB.get('workouts') || []; }
function getMeals()    { return DB.get('meals')    || []; }
function getWeights()  { return DB.get('weights')  || []; }
function getDaily()    { return DB.get('daily')    || {}; }
function getGoals()    { return DB.get('goals')    || { weight:70, cal:2000, protein:150, carbs:250, fat:60, water:8, sleep:8, height:170 }; }
function getCustomCats()       { return DB.get('customCats')    || { food:[], exercise:[] }; }
function getWorkoutTemplates() { return DB.get('wt_templates') || []; }
function getWorkoutSessions()  { return DB.get('wt_sessions')  || []; }

// ── Workout sub-state ──
let wkView     = 'planos';   // planos | registrar | historico | evolucao
let wkEditId   = null;       // id do template em edição
let wkDraft    = null;       // sessão sendo registrada
let wkEvoName  = '';         // exercício selecionado na aba Evolução

function saveWorkout(w) { const a = getWorkouts(); a.unshift(w); DB.set('workouts', a); }
function saveMeal(m)    { const a = getMeals();    a.unshift(m); DB.set('meals', a); }
function saveWeight(w)  { const a = getWeights();  a.unshift(w); DB.set('weights', a); }

function todayKey() { return new Date().toISOString().slice(0,10); }

function getDailyEntry() {
  const d = getDaily();
  const k = todayKey();
  if (!d[k]) d[k] = { water: 0, sleep: 0 };
  return { daily: d, key: k };
}

function setDailyWater(n)  { const {daily,key} = getDailyEntry(); daily[key].water = n; DB.set('daily', daily); }
function setDailySleep(n)  { const {daily,key} = getDailyEntry(); daily[key].sleep = n; DB.set('daily', daily); }

// ──────────────────────────────────────────────
// Charts registry
// ──────────────────────────────────────────────
const CHARTS = {};
function destroyChart(id) { if (CHARTS[id]) { CHARTS[id].destroy(); delete CHARTS[id]; } }

// ──────────────────────────────────────────────
// Utilities
// ──────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString(window.APP_LANG === 'en' ? 'en-US' : 'pt-BR', { day:'2-digit', month:'2-digit' });
}
function calcBMI(weight, height) {
  if (!weight || !height) return null;
  return (weight / ((height/100)**2)).toFixed(1);
}
function bmiLabel(bmi) {
  if (!bmi) return '';
  const b = parseFloat(bmi);
  if (b < 18.5) return t('bmiBad');
  if (b < 25)   return t('bmiNorm');
  if (b < 30)   return t('bmiOver');
  return t('bmiObe');
}
function bmiClass(bmi) {
  if (!bmi) return '';
  const b = parseFloat(bmi);
  if (b < 18.5) return 'badge-blue';
  if (b < 25)   return 'badge-green';
  if (b < 30)   return 'badge-gold';
  return 'badge-red';
}

function trainDaysCount() {
  const days = new Set();
  getWorkoutSessions().forEach(s => s.date && days.add(s.date));
  getWorkouts().forEach(w => w.date && days.add(w.date.slice(0,10))); // backward compat
  return days.size;
}

function todayCalories() {
  const today = todayKey();
  return getMeals().filter(m => m.date?.slice(0,10) === today).reduce((s,m) => s + (parseFloat(m.calories)||0), 0);
}
function todayMacros() {
  const today = todayKey();
  return getMeals().filter(m => m.date?.slice(0,10) === today).reduce((acc,m) => {
    acc.protein += parseFloat(m.protein)||0;
    acc.carbs   += parseFloat(m.carbs)||0;
    acc.fat     += parseFloat(m.fat)||0;
    return acc;
  }, { protein:0, carbs:0, fat:0 });
}

function latestWeight() {
  const ws = getWeights();
  return ws.length ? ws[0] : null;
}

// ──────────────────────────────────────────────
// Render helpers
// ──────────────────────────────────────────────
function progressBar(val, max, cls='') {
  const pct = Math.min(100, max > 0 ? Math.round(val/max*100) : 0);
  return `<div class="progress-bar"><div class="progress-fill ${cls}" style="width:${pct}%"></div></div>`;
}

function noData() {
  return `<p class="text-dim text-sm" style="padding:12px 0;text-align:center">${t('noData')}</p>`;
}

// ──────────────────────────────────────────────
// TAB: Dashboard
// ──────────────────────────────────────────────
function renderDashboard() {
  const goals   = getGoals();
  const lw      = latestWeight();
  const weight  = lw ? lw.weight : '–';
  const bmi     = lw ? calcBMI(lw.weight, goals.height) : null;
  const calToday = todayCalories();
  const macros  = todayMacros();
  const trainDays = trainDaysCount();
  const { daily, key } = getDailyEntry();
  const water = daily[key]?.water || 0;
  const sleep = daily[key]?.sleep || 0;

  document.getElementById('panel-dashboard').innerHTML = `
    <div class="dash-grid">
      <div class="stat-card">
        <div class="stat-value">${weight}</div>
        <div class="stat-label">${t('weight')} (kg)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value gold">${goals.weight}</div>
        <div class="stat-label">${t('goal')} (kg)</div>
      </div>
      <div class="stat-card">
        <div class="stat-value ${calToday > goals.cal ? 'red' : ''}">${Math.round(calToday)}</div>
        <div class="stat-label">${t('calories')}</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${trainDays}</div>
        <div class="stat-label">${t('trainDays')}</div>
      </div>
    </div>

    ${bmi ? `
    <div class="card">
      <div class="card-title">⚖️ ${t('bmi')}</div>
      <div class="flex-between">
        <span style="font-size:2rem;font-weight:800;color:var(--green)">${bmi}</span>
        <span class="badge ${bmiClass(bmi)}">${bmiLabel(bmi)}</span>
      </div>
    </div>` : ''}

    <div class="card">
      <div class="card-title">🥗 ${t('todayMacros')}</div>
      <div class="progress-wrap">
        <div class="progress-label"><span>${t('calories')}</span><span>${Math.round(calToday)} / ${goals.cal} kcal</span></div>
        ${progressBar(calToday, goals.cal)}
      </div>
      <div class="progress-wrap">
        <div class="progress-label"><span>${t('protein')}</span><span>${Math.round(macros.protein)} / ${goals.protein}g</span></div>
        ${progressBar(macros.protein, goals.protein, 'gold')}
      </div>
      <div class="progress-wrap">
        <div class="progress-label"><span>${t('carbs')}</span><span>${Math.round(macros.carbs)} / ${goals.carbs}g</span></div>
        ${progressBar(macros.carbs, goals.carbs, 'blue')}
      </div>
      <div class="progress-wrap">
        <div class="progress-label"><span>${t('fat')}</span><span>${Math.round(macros.fat)} / ${goals.fat}g</span></div>
        ${progressBar(macros.fat, goals.fat)}
      </div>
    </div>

    <div class="card">
      <div class="card-title">💧 ${t('water')} & 😴 ${t('sleep')}</div>
      <div class="progress-wrap">
        <div class="progress-label"><span>${t('water')}</span><span>${water} / ${goals.water} copos</span></div>
        ${progressBar(water, goals.water, 'blue')}
      </div>
      <div class="progress-wrap">
        <div class="progress-label"><span>${t('sleep')}</span><span>${sleep} / ${goals.sleep}h</span></div>
        ${progressBar(sleep, goals.sleep, 'gold')}
      </div>
    </div>

    <div class="card">
      <div class="card-title">🏋️ ${t('recentWorkouts')}</div>
      ${renderRecentWorkouts(3)}
    </div>

    <div class="card">
      <div class="card-title">🍽️ ${t('recentMeals')}</div>
      ${renderRecentMeals(3)}
    </div>
  `;
}

function renderRecentWorkouts(n) {
  const ss = getWorkoutSessions().slice(0, n);
  if (ss.length) {
    return `<div class="item-list">${ss.map(s => {
      const totalSets = s.exercises?.reduce((a,e) => a+(e.sets?.length||0), 0) || 0;
      return `
      <div class="list-item">
        <div class="list-item-info">
          <div class="list-item-name">${s.templateName}</div>
          <div class="list-item-sub">${fmtDate(s.date)} · ${s.exercises?.length||0} exercícios</div>
        </div>
        <div class="list-item-meta">${totalSets} séries</div>
      </div>`;
    }).join('')}</div>`;
  }
  // backward compat — dados antigos
  const ws = getWorkouts().slice(0, n);
  if (!ws.length) return noData();
  return `<div class="item-list">${ws.map(w => `
    <div class="list-item">
      <div class="list-item-info">
        <div class="list-item-name">${w.exercise}</div>
        <div class="list-item-sub">${w.muscleGroup} · ${fmtDate(w.date)}</div>
      </div>
      <div class="list-item-meta">${w.sets}×${w.reps}${w.load?' · '+w.load+'kg':''}</div>
    </div>`).join('')}</div>`;
}

function renderRecentMeals(n) {
  const ms = getMeals().slice(0, n);
  if (!ms.length) return noData();
  return `<div class="item-list">${ms.map(m => `
    <div class="list-item">
      <div class="list-item-info">
        <div class="list-item-name">${m.food}</div>
        <div class="list-item-sub">${m.meal} · ${fmtDate(m.date)}</div>
      </div>
      <div class="list-item-meta">${m.calories} kcal</div>
    </div>`).join('')}</div>`;
}

// ──────────────────────────────────────────────
// TAB: Workouts — 4 sub-abas
// ──────────────────────────────────────────────
function renderWorkouts() {
  const labels = [
    ['planos',    '📋 Planos'],
    ['registrar', '➕ Registrar'],
    ['historico', '🕐 Histórico'],
    ['evolucao',  '📈 Evolução'],
  ];
  document.getElementById('panel-workouts').innerHTML = `
    <div class="sub-nav">
      ${labels.map(([k,v]) =>
        `<button class="sub-nav-btn ${wkView===k?'active':''}" onclick="wkView='${k}';renderWorkouts()">${v}</button>`
      ).join('')}
    </div>
    <div id="wk-content"></div>
  `;
  ({ planos: renderWkPlanos, registrar: renderWkRegistrar,
     historico: renderWkHistorico, evolucao: renderWkEvolucao })[wkView]();
}

// ─────────────────────────────────────────
// Sub-aba: PLANOS
// ─────────────────────────────────────────
function renderWkPlanos() {
  const templates = getWorkoutTemplates();
  const cats      = getCustomCats();
  const groups    = [...t('muscleGroups'), ...cats.exercise];
  const editTpl   = wkEditId ? templates.find(tp => tp.id === wkEditId) : null;

  document.getElementById('wk-content').innerHTML = `
    <div class="card">
      <div class="card-title">${editTpl ? '✏️ Editar Plano' : '➕ Novo Plano de Treino'}</div>
      <div class="form-group mb-8">
        <label>Nome do Treino</label>
        <input id="tpl-name" type="text" placeholder="Ex: Treino A · Peito &amp; Tríceps"
          value="${editTpl?.name || ''}">
      </div>
      <div id="tpl-ex-list">
        ${(editTpl?.exercises || []).map((ex, i) => wkExRowHtml(ex.name, ex.muscleGroup, groups, i)).join('')}
      </div>
      <button class="btn btn-secondary btn-sm mt-8" onclick="wkAddExRow()">+ Exercício</button>
      <div class="flex gap-8 mt-12">
        <button class="btn btn-primary" onclick="wkSavePlan()">${editTpl ? '💾 Atualizar' : '✅ Criar Plano'}</button>
        ${editTpl ? `<button class="btn btn-secondary" onclick="wkEditId=null;renderWorkouts()">Cancelar</button>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="card-title">🏋️ Meus Planos (${templates.length})</div>
      ${templates.length ? templates.map(tpl => `
        <div style="border:1px solid var(--border);border-radius:10px;padding:14px;margin-bottom:10px">
          <div class="flex-between mb-8">
            <span style="font-weight:800;font-size:.95rem;color:var(--text)">${tpl.name}</span>
            <div class="flex gap-8">
              <button class="btn btn-secondary btn-sm" onclick="wkEditPlan('${tpl.id}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="wkDeletePlan('${tpl.id}')">✕</button>
            </div>
          </div>
          ${tpl.exercises?.length ? `
            <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px">
              ${tpl.exercises.map(ex => `
                <div class="flex-between">
                  <span class="text-sm">${ex.name}</span>
                  <span class="badge badge-green">${ex.muscleGroup}</span>
                </div>`).join('')}
            </div>` : `<p class="text-dim text-sm mb-8">Sem exercícios</p>`}
          <button class="btn btn-primary btn-sm btn-full" onclick="wkStartSession('${tpl.id}')">
            ▶️ Registrar Sessão
          </button>
        </div>`).join('') : noData()}
    </div>
  `;
}

function wkExRowHtml(name, muscleGroup, groups, idx) {
  const opts = (groups || t('muscleGroups')).map(g =>
    `<option${g === muscleGroup ? ' selected' : ''}>${g}</option>`).join('');
  return `
    <div class="wk-ex-row" style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
      <input class="ex-name" type="text" value="${name}" placeholder="Exercício"
        style="flex:1;background:var(--bg3);border:1px solid var(--border);border-radius:8px;
               color:var(--text);padding:8px 10px;font-size:.85rem">
      <select class="ex-group"
        style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;
               color:var(--text);padding:8px;font-size:.8rem;max-width:130px">
        ${opts}
      </select>
      <button class="btn btn-danger btn-sm" style="padding:8px 10px;flex-shrink:0"
        onclick="this.closest('.wk-ex-row').remove()">✕</button>
    </div>`;
}

function wkAddExRow() {
  const cats   = getCustomCats();
  const groups = [...t('muscleGroups'), ...cats.exercise];
  const wrap   = document.createElement('div');
  wrap.innerHTML = wkExRowHtml('', groups[0], groups, Date.now());
  document.getElementById('tpl-ex-list').appendChild(wrap.firstElementChild);
  wrap.querySelector('.ex-name')?.focus();
}

function wkSavePlan() {
  const name = document.getElementById('tpl-name').value.trim();
  if (!name) { alert('Dê um nome ao treino!'); return; }
  const exercises = [...document.querySelectorAll('#tpl-ex-list .wk-ex-row')]
    .map(row => ({
      name:        row.querySelector('.ex-name').value.trim(),
      muscleGroup: row.querySelector('.ex-group').value,
    }))
    .filter(e => e.name);

  if (wkEditId) {
    const tpls = getWorkoutTemplates();
    const idx  = tpls.findIndex(tp => tp.id === wkEditId);
    if (idx >= 0) { tpls[idx] = { ...tpls[idx], name, exercises }; DB.set('wt_templates', tpls); }
    wkEditId = null;
  } else {
    const tpls = getWorkoutTemplates();
    tpls.push({ id: 'tpl_' + Date.now(), name, exercises });
    DB.set('wt_templates', tpls);
  }
  renderWorkouts();
}

function wkEditPlan(id)   { wkEditId = id; wkView = 'planos'; renderWorkouts(); }

function wkDeletePlan(id) {
  if (!confirm('Excluir este plano de treino?')) return;
  DB.set('wt_templates', getWorkoutTemplates().filter(tp => tp.id !== id));
  if (wkEditId === id) wkEditId = null;
  renderWorkouts();
}

function wkStartSession(templateId) {
  const tpl = getWorkoutTemplates().find(tp => tp.id === templateId);
  if (!tpl) return;
  wkDraft = {
    templateId,
    templateName: tpl.name,
    date: todayKey(),
    exercises: tpl.exercises.map(ex => ({
      name: ex.name, muscleGroup: ex.muscleGroup,
      sets: [{ reps: '', load: '' }],
    })),
  };
  wkView = 'registrar';
  renderWorkouts();
}

// ─────────────────────────────────────────
// Sub-aba: REGISTRAR
// ─────────────────────────────────────────
function renderWkRegistrar() {
  const tpls = getWorkoutTemplates();

  if (!wkDraft) {
    // Picker inicial
    document.getElementById('wk-content').innerHTML = `
      <div class="card">
        <div class="card-title">▶️ Iniciar Sessão de Treino</div>
        ${!tpls.length ? `
          <p class="text-dim text-sm mb-8">Crie um <strong>Plano</strong> antes de registrar uma sessão.</p>
          <button class="btn btn-primary btn-sm" onclick="wkView='planos';renderWorkouts()">
            📋 Criar Plano
          </button>` : `
          <div class="form-group mb-8">
            <label>Plano de Treino</label>
            <select id="reg-tpl">
              ${tpls.map(tp => `<option value="${tp.id}">${tp.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group mb-12">
            <label>Data</label>
            <input id="reg-date" type="date" value="${todayKey()}">
          </div>
          <button class="btn btn-primary btn-full" onclick="wkInitDraft()">▶️ Iniciar</button>`}
      </div>`;
    return;
  }

  // Sessão activa
  const totalSets = wkDraft.exercises.reduce((a, e) => a + e.sets.length, 0);

  document.getElementById('wk-content').innerHTML = `
    <div class="card" style="border-color:var(--green-dim)">
      <div class="flex-between">
        <div>
          <div style="font-size:1.05rem;font-weight:800;color:var(--green)">${wkDraft.templateName}</div>
          <div class="text-dim text-xs">${wkDraft.date}</div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="wkDraft=null;renderWorkouts()">✕ Cancelar</button>
      </div>
    </div>

    ${wkDraft.exercises.map((ex, ei) => `
      <div class="card" id="wk-ex-${ei}">
        <div class="flex-between mb-10">
          <div>
            <div style="font-weight:700;font-size:.95rem">${ex.name}</div>
            <span class="badge badge-green" style="margin-top:4px">${ex.muscleGroup}</span>
          </div>
          <button class="btn btn-primary btn-sm" onclick="wkAddSet(${ei})">+ Série</button>
        </div>
        <div class="set-header">
          <span>#</span><span>Reps</span><span>Carga (kg)</span><span></span>
        </div>
        ${ex.sets.map((set, si) => `
          <div class="set-grid">
            <div class="set-num">${si + 1}</div>
            <input class="set-input" type="number" min="1" value="${set.reps}" placeholder="—"
              onchange="wkDraft.exercises[${ei}].sets[${si}].reps=this.value">
            <input class="set-input load" type="number" min="0" step="0.5" value="${set.load}" placeholder="—"
              onchange="wkDraft.exercises[${ei}].sets[${si}].load=this.value">
            <button class="btn btn-danger btn-sm" style="padding:6px 9px"
              onclick="wkRemoveSet(${ei},${si})">✕</button>
          </div>`).join('')}
      </div>`).join('')}

    <button class="btn btn-primary btn-full mt-8"
      style="font-size:.95rem;padding:14px;letter-spacing:.3px"
      onclick="wkSaveSession()">
      💾 Salvar Sessão · ${totalSets} série${totalSets !== 1 ? 's' : ''}
    </button>
  `;
}

function wkInitDraft() {
  const tplId = document.getElementById('reg-tpl').value;
  const date  = document.getElementById('reg-date').value || todayKey();
  const tpl   = getWorkoutTemplates().find(tp => tp.id === tplId);
  if (!tpl) return;
  wkDraft = {
    templateId: tplId, templateName: tpl.name, date,
    exercises: tpl.exercises.map(ex => ({
      name: ex.name, muscleGroup: ex.muscleGroup,
      sets: [{ reps: '', load: '' }],
    })),
  };
  renderWorkouts();
}

function wkAddSet(ei) {
  wkDraft.exercises[ei].sets.push({ reps: '', load: '' });
  renderWorkouts();
}

function wkRemoveSet(ei, si) {
  if (wkDraft.exercises[ei].sets.length > 1)
    wkDraft.exercises[ei].sets.splice(si, 1);
  renderWorkouts();
}

function wkSaveSession() {
  if (!wkDraft) return;
  const session = {
    id:           'ses_' + Date.now(),
    templateId:   wkDraft.templateId,
    templateName: wkDraft.templateName,
    date:         wkDraft.date,
    exercises:    wkDraft.exercises.map(ex => ({
      name:        ex.name,
      muscleGroup: ex.muscleGroup,
      sets:        ex.sets
        .filter(s => s.reps !== '' || s.load !== '')
        .map(s => ({ reps: parseFloat(s.reps) || 0, load: parseFloat(s.load) || 0 })),
    })).filter(ex => ex.sets.length > 0),
  };
  if (!session.exercises.length) { alert('Adicione pelo menos uma série!'); return; }
  const sessions = getWorkoutSessions();
  sessions.unshift(session);
  DB.set('wt_sessions', sessions);
  wkDraft = null;
  wkView  = 'historico';
  renderWorkouts();
  renderDashboard();
}

// ─────────────────────────────────────────
// Sub-aba: HISTÓRICO
// ─────────────────────────────────────────
function renderWkHistorico() {
  const sessions = getWorkoutSessions();

  if (!sessions.length) {
    document.getElementById('wk-content').innerHTML = `
      <div class="card">
        <p class="text-dim text-sm" style="text-align:center;padding:16px">${t('noData')}</p>
      </div>`;
    return;
  }

  // Agrupar por data
  const byDate = {};
  sessions.forEach(s => {
    if (!byDate[s.date]) byDate[s.date] = [];
    byDate[s.date].push(s);
  });

  document.getElementById('wk-content').innerHTML = Object.entries(byDate)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, daySessions]) => `
      <div style="margin-bottom:6px">
        <div style="font-size:.7rem;font-weight:800;text-transform:uppercase;letter-spacing:1px;
                    color:var(--text-dim);padding:6px 4px 4px">${date}</div>
        ${daySessions.map(s => {
          const totalSets = s.exercises?.reduce((a,e) => a+(e.sets?.length||0), 0) || 0;
          const muscles   = [...new Set(s.exercises?.map(e => e.muscleGroup) || [])];
          return `
          <div class="card" style="margin-bottom:8px">
            <div class="flex-between mb-8">
              <div>
                <div style="font-weight:800;color:var(--green)">${s.templateName}</div>
                <div class="text-dim text-xs">${s.exercises?.length||0} exercícios · ${totalSets} séries</div>
              </div>
              <button class="btn btn-danger btn-sm" onclick="wkDeleteSession('${s.id}')">✕</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px">
              ${muscles.map(g => `<span class="badge badge-green">${g}</span>`).join('')}
            </div>
            ${(s.exercises||[]).map(ex => `
              <div style="margin-bottom:10px">
                <div style="font-weight:600;font-size:.85rem;margin-bottom:6px">${ex.name}</div>
                <div style="display:flex;flex-wrap:wrap;gap:5px">
                  ${(ex.sets||[]).map((set, si) => `
                    <span style="background:var(--bg3);border:1px solid var(--border);
                                 border-radius:6px;padding:4px 10px;font-size:.78rem">
                      <span class="text-dim">${si+1}.</span>
                      ${set.reps} reps
                      ${set.load ? `· <strong style="color:var(--green)">${set.load}kg</strong>` : ''}
                    </span>`).join('')}
                </div>
              </div>`).join('')}
          </div>`;
        }).join('')}
      </div>
    `).join('');
}

function wkDeleteSession(id) {
  if (!confirm('Excluir esta sessão?')) return;
  DB.set('wt_sessions', getWorkoutSessions().filter(s => s.id !== id));
  renderWorkouts(); renderDashboard();
}

// ─────────────────────────────────────────
// Sub-aba: EVOLUÇÃO DE CARGA
// ─────────────────────────────────────────
function renderWkEvolucao() {
  const sessions = getWorkoutSessions();
  const names    = [...new Set(sessions.flatMap(s => s.exercises?.map(e => e.name) || []))].sort();
  if (!wkEvoName && names.length) wkEvoName = names[0];

  document.getElementById('wk-content').innerHTML = `
    <div class="card">
      <div class="card-title">📈 Evolução de Carga por Exercício</div>
      ${!names.length ? `<p class="text-dim text-sm" style="text-align:center;padding:16px">${t('noData')}</p>` : `
        <div class="form-group mb-12">
          <label>Exercício</label>
          <select onchange="wkEvoName=this.value;renderWkEvolucao()">
            ${names.map(n => `<option${n===wkEvoName?' selected':''}>${n}</option>`).join('')}
          </select>
        </div>
        <div class="chart-wrap"><canvas id="chart-evo"></canvas></div>
      `}
    </div>
    ${wkEvoName ? wkEvoStatsHtml(sessions, wkEvoName) : ''}
  `;

  if (wkEvoName && names.length) wkBuildEvoChart(sessions, wkEvoName);
}

function wkEvoPoints(sessions, exName) {
  return [...sessions]
    .reverse()
    .flatMap(s => {
      const ex = s.exercises?.find(e => e.name === exName);
      if (!ex?.sets?.length) return [];
      const loads   = ex.sets.map(st => parseFloat(st.load) || 0);
      const maxLoad = Math.max(...loads);
      const volume  = ex.sets.reduce((a, st) =>
        a + (parseFloat(st.reps)||0) * (parseFloat(st.load)||0), 0);
      return [{ date: s.date, maxLoad, volume, sets: ex.sets.length }];
    });
}

function wkEvoStatsHtml(sessions, exName) {
  const pts = wkEvoPoints(sessions, exName);
  if (!pts.length) return '';
  const allMax  = Math.max(...pts.map(p => p.maxLoad));
  const last    = pts[pts.length - 1];
  const prev    = pts.length > 1 ? pts[pts.length - 2] : null;
  const diff    = prev !== null ? (last.maxLoad - prev.maxLoad).toFixed(1) : null;
  const diffPos = diff !== null && parseFloat(diff) >= 0;

  return `
    <div class="card">
      <div class="card-title">📊 Estatísticas · ${exName}</div>
      <div class="evo-stats">
        <div class="stat-card">
          <div class="stat-value">${last.maxLoad}<span style="font-size:.7rem">kg</span></div>
          <div class="stat-label">Última Carga</div>
        </div>
        <div class="stat-card">
          <div class="stat-value gold">${allMax}<span style="font-size:.7rem">kg</span></div>
          <div class="stat-label">Recorde</div>
        </div>
        <div class="stat-card">
          <div class="stat-value ${diffPos?'':'red'}">
            ${diff !== null ? (diffPos?'+':'')+diff+'kg' : '—'}
          </div>
          <div class="stat-label">vs Anterior</div>
        </div>
      </div>
    </div>`;
}

function wkBuildEvoChart(sessions, exName) {
  destroyChart('chart-evo');
  const el  = document.getElementById('chart-evo');
  if (!el) return;
  const pts = wkEvoPoints(sessions, exName);
  if (!pts.length) return;

  CHARTS['chart-evo'] = new Chart(el, {
    type: 'line',
    data: {
      labels: pts.map(p => fmtDate(p.date)),
      datasets: [
        {
          label: 'Carga Máx (kg)',
          data: pts.map(p => p.maxLoad),
          borderColor: '#00E676', backgroundColor: 'rgba(0,230,118,0.12)',
          borderWidth: 2.5, pointBackgroundColor: '#00E676', pointRadius: 5,
          tension: 0.3, fill: true, yAxisID: 'y',
        },
        {
          label: 'Volume (reps×kg)',
          data: pts.map(p => p.volume),
          borderColor: '#FFD700', backgroundColor: 'transparent',
          borderWidth: 1.5, pointBackgroundColor: '#FFD700', pointRadius: 3,
          tension: 0.3, borderDash: [5, 4], yAxisID: 'y1',
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: true, labels: { color: '#E8F0FE', font: { size: 10 } } },
        tooltip: { backgroundColor:'#0D1321', borderColor:'#1E2D40', borderWidth:1,
                   titleColor:'#00E676', bodyColor:'#E8F0FE' },
      },
      scales: {
        x:  { ticks:{ color:'#8899AA', font:{size:10} }, grid:{ color:'#1E2D40' } },
        y:  { ticks:{ color:'#00E676', font:{size:10} }, grid:{ color:'#1E2D40' },
               position:'left', title:{ display:true, text:'kg', color:'#00E676', font:{size:10} } },
        y1: { ticks:{ color:'#FFD700', font:{size:10} }, grid:{ display:false },
               position:'right', title:{ display:true, text:'vol', color:'#FFD700', font:{size:10} } },
      },
    },
  });
}

// backward-compat stubs (dados antigos de treino individual)
function addWorkout() {}
function deleteWorkout() {}

// ──────────────────────────────────────────────
// TAB: Meals
// ──────────────────────────────────────────────
function renderMeals() {
  const ms = getMeals();
  const cats = getCustomCats();
  const mealTypes = [...t('mealTypes'), ...cats.food];

  document.getElementById('panel-meals').innerHTML = `
    <div class="card">
      <div class="card-title">➕ ${t('addMeal')}</div>
      <div class="form-grid">
        <div class="form-group" style="grid-column:1/-1">
          <label>${t('food')}</label>
          <input id="m-food" type="text" placeholder="Ex: Frango grelhado">
        </div>
        <div class="form-group">
          <label>${t('meal')}</label>
          <select id="m-meal">
            ${mealTypes.map(m => `<option>${m}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>${t('date')}</label>
          <input id="m-date" type="date" value="${todayKey()}">
        </div>
      </div>
      <div class="form-grid" style="grid-template-columns:repeat(4,1fr);margin-top:10px">
        <div class="form-group">
          <label>${t('calories')}</label>
          <input id="m-cal" type="number" min="0" placeholder="0">
        </div>
        <div class="form-group">
          <label>${t('protein')} (g)</label>
          <input id="m-protein" type="number" min="0" step="0.1" placeholder="0">
        </div>
        <div class="form-group">
          <label>${t('carbs')} (g)</label>
          <input id="m-carbs" type="number" min="0" step="0.1" placeholder="0">
        </div>
        <div class="form-group">
          <label>${t('fat')} (g)</label>
          <input id="m-fat" type="number" min="0" step="0.1" placeholder="0">
        </div>
      </div>
      <button class="btn btn-primary btn-full mt-8" onclick="addMeal()">🍽️ ${t('save')}</button>
    </div>

    <div class="card">
      <div class="card-title">📋 ${t('recentMeals')}</div>
      ${renderMealList(ms)}
    </div>
  `;
}

function renderMealList(ms) {
  if (!ms.length) return noData();
  return `<div class="item-list">${ms.map((m, i) => `
    <div class="list-item">
      <div class="list-item-info">
        <div class="list-item-name">${m.food}</div>
        <div class="list-item-sub">
          <span class="badge badge-gold">${m.meal}</span>
          <span style="margin-left:6px">${fmtDate(m.date)}</span>
        </div>
        <div class="list-item-sub mt-8">P:${m.protein||0}g · C:${m.carbs||0}g · G:${m.fat||0}g</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        <div class="list-item-meta">${m.calories} kcal</div>
        <button class="btn btn-danger btn-sm" onclick="deleteMeal(${i})">✕</button>
      </div>
    </div>`).join('')}</div>`;
}

function addMeal() {
  const food = document.getElementById('m-food').value.trim();
  if (!food) return alert(t('food') + '?');
  saveMeal({
    food,
    meal: document.getElementById('m-meal').value,
    date: document.getElementById('m-date').value || todayKey(),
    calories: parseFloat(document.getElementById('m-cal').value) || 0,
    protein:  parseFloat(document.getElementById('m-protein').value) || 0,
    carbs:    parseFloat(document.getElementById('m-carbs').value) || 0,
    fat:      parseFloat(document.getElementById('m-fat').value) || 0,
    id: Date.now()
  });
  renderMeals();
  renderDashboard();
}

function deleteMeal(i) {
  const ms = getMeals(); ms.splice(i, 1); DB.set('meals', ms);
  renderMeals(); renderDashboard();
}

// ──────────────────────────────────────────────
// TAB: Weight
// ──────────────────────────────────────────────
function renderWeight() {
  const ws = getWeights();
  const goals = getGoals();

  document.getElementById('panel-weight').innerHTML = `
    <div class="card">
      <div class="card-title">➕ ${t('addWeight')}</div>
      <div class="form-grid">
        <div class="form-group">
          <label>${t('weight')} (kg)</label>
          <input id="wt-val" type="number" min="20" max="300" step="0.1" placeholder="70.0">
        </div>
        <div class="form-group">
          <label>${t('weightDate')}</label>
          <input id="wt-date" type="date" value="${todayKey()}">
        </div>
      </div>
      <button class="btn btn-primary btn-full mt-8" onclick="addWeight()">⚖️ ${t('save')}</button>
    </div>

    <div class="card">
      <div class="card-title">📈 ${t('weightEvolution')}</div>
      <div class="chart-wrap"><canvas id="chart-weight-tab"></canvas></div>
    </div>

    <div class="card">
      <div class="card-title">📋 Histórico</div>
      ${renderWeightList(ws, goals)}
    </div>
  `;

  renderWeightChart('chart-weight-tab', ws);
}

function renderWeightList(ws, goals) {
  if (!ws.length) return noData();
  return `<div class="item-list">${ws.map((w, i) => {
    const bmi = calcBMI(w.weight, goals.height);
    return `
    <div class="list-item">
      <div class="list-item-info">
        <div class="list-item-name">${w.weight} kg</div>
        <div class="list-item-sub">${fmtDate(w.date)}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        ${bmi ? `<span class="badge ${bmiClass(bmi)}">${t('bmi')} ${bmi}</span>` : ''}
        <button class="btn btn-danger btn-sm" onclick="deleteWeight(${i})">✕</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}

function addWeight() {
  const val = parseFloat(document.getElementById('wt-val').value);
  if (!val || val < 20) return;
  saveWeight({ weight: val, date: document.getElementById('wt-date').value || todayKey(), id: Date.now() });
  renderWeight();
  renderDashboard();
}

function deleteWeight(i) {
  const ws = getWeights(); ws.splice(i, 1); DB.set('weights', ws);
  renderWeight(); renderDashboard();
}

function renderWeightChart(canvasId, data) {
  destroyChart(canvasId);
  const el = document.getElementById(canvasId);
  if (!el || !data.length) return;
  const sorted = [...data].reverse().slice(-20);
  CHARTS[canvasId] = new Chart(el, {
    type: 'line',
    data: {
      labels: sorted.map(w => fmtDate(w.date)),
      datasets: [{
        label: 'kg',
        data: sorted.map(w => w.weight),
        borderColor: '#00E676',
        backgroundColor: 'rgba(0,230,118,0.1)',
        borderWidth: 2,
        pointBackgroundColor: '#00E676',
        tension: 0.3,
        fill: true,
      }]
    },
    options: chartDefaults()
  });
}

// ──────────────────────────────────────────────
// TAB: Water & Sleep
// ──────────────────────────────────────────────
function renderWaterSleep() {
  const goals = getGoals();
  const { daily, key } = getDailyEntry();
  const water = daily[key]?.water || 0;
  const sleep = daily[key]?.sleep || 0;

  const glasses = Array.from({length: goals.water}, (_, i) => `
    <div class="water-glass ${i < water ? 'filled' : ''}" onclick="setWater(${i+1})"></div>
  `).join('');

  const stars = Array.from({length: 12}, (_, i) => `
    <span class="sleep-star ${i < sleep ? 'lit' : ''}" onclick="setSleep(${i+1})">⭐</span>
  `).join('');

  document.getElementById('panel-water').innerHTML = `
    <div class="card">
      <div class="card-title">💧 ${t('water')} — ${todayKey()}</div>
      <p class="text-sm text-dim mb-8">${water} / ${goals.water} ${t('waterGoal')} água</p>
      <div class="water-track">${glasses}</div>
      <div class="flex gap-8 mt-12">
        <button class="btn btn-secondary btn-sm" onclick="setWater(Math.max(0, ${water}-1))">−</button>
        <button class="btn btn-primary btn-sm" onclick="setWater(Math.min(${goals.water+4}, ${water}+1))">+ Copo</button>
        <button class="btn btn-secondary btn-sm" onclick="setWater(0)">Reset</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">😴 ${t('sleep')} — ${todayKey()}</div>
      <p class="text-sm text-dim mb-8">${sleep} / ${goals.sleep} ${t('sleepHours')}</p>
      <div class="sleep-stars">${stars}</div>
      <div class="flex gap-8 mt-12">
        <button class="btn btn-secondary btn-sm" onclick="setSleep(Math.max(0, ${sleep}-1))">−1h</button>
        <button class="btn btn-primary btn-sm" onclick="setSleep(Math.min(24, ${sleep}+1))">+1h</button>
        <button class="btn btn-secondary btn-sm" onclick="setSleep(0)">Reset</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">📊 Histórico Semanal</div>
      <div class="chart-wrap"><canvas id="chart-water-sleep"></canvas></div>
    </div>
  `;

  renderWaterSleepChart();
}

function setWater(n) { setDailyWater(Math.max(0, n)); renderWaterSleep(); renderDashboard(); }
function setSleep(n) { setDailySleep(Math.max(0, n)); renderWaterSleep(); renderDashboard(); }

function renderWaterSleepChart() {
  destroyChart('chart-water-sleep');
  const el = document.getElementById('chart-water-sleep');
  if (!el) return;
  const daily = getDaily();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = d.toISOString().slice(0,10);
    days.push({ label: fmtDate(k), water: daily[k]?.water || 0, sleep: daily[k]?.sleep || 0 });
  }
  CHARTS['chart-water-sleep'] = new Chart(el, {
    type: 'bar',
    data: {
      labels: days.map(d => d.label),
      datasets: [
        { label: t('water'), data: days.map(d => d.water), backgroundColor: 'rgba(66,165,245,0.7)', borderRadius: 4 },
        { label: t('sleep'), data: days.map(d => d.sleep), backgroundColor: 'rgba(255,215,0,0.7)', borderRadius: 4 }
      ]
    },
    options: chartDefaults()
  });
}

// ──────────────────────────────────────────────
// TAB: Goals
// ──────────────────────────────────────────────
function renderGoals() {
  const g = getGoals();
  document.getElementById('panel-goals').innerHTML = `
    <div class="card">
      <div class="card-title">🎯 ${t('goals')}</div>
      <div class="form-grid">
        <div class="form-group">
          <label>${t('height')}</label>
          <input id="g-height" type="number" value="${g.height}" min="100" max="250">
        </div>
        <div class="form-group">
          <label>${t('targetWeight')}</label>
          <input id="g-weight" type="number" value="${g.weight}" min="30" max="300" step="0.5">
        </div>
        <div class="form-group">
          <label>${t('targetCal')}</label>
          <input id="g-cal" type="number" value="${g.cal}" min="500">
        </div>
        <div class="form-group">
          <label>${t('targetProtein')}</label>
          <input id="g-protein" type="number" value="${g.protein}" min="0">
        </div>
        <div class="form-group">
          <label>${t('targetCarbs')}</label>
          <input id="g-carbs" type="number" value="${g.carbs}" min="0">
        </div>
        <div class="form-group">
          <label>${t('targetFat')}</label>
          <input id="g-fat" type="number" value="${g.fat}" min="0">
        </div>
        <div class="form-group">
          <label>${t('targetWater')}</label>
          <input id="g-water" type="number" value="${g.water}" min="1" max="20">
        </div>
        <div class="form-group">
          <label>${t('targetSleep')}</label>
          <input id="g-sleep" type="number" value="${g.sleep}" min="1" max="24">
        </div>
      </div>
      <button class="btn btn-primary btn-full mt-8" onclick="saveGoals()">✅ ${t('save')}</button>
    </div>

    <div class="card">
      <div class="card-title">💾 Backup</div>
      <p class="text-sm text-dim mb-8">Exporte todos os seus dados como JSON para backup.</p>
      <button class="btn btn-gold btn-full" onclick="exportData()">📦 ${t('export')}</button>
    </div>
  `;
}

function saveGoals() {
  const g = {
    height:  parseFloat(document.getElementById('g-height').value)  || 170,
    weight:  parseFloat(document.getElementById('g-weight').value)  || 70,
    cal:     parseFloat(document.getElementById('g-cal').value)     || 2000,
    protein: parseFloat(document.getElementById('g-protein').value) || 150,
    carbs:   parseFloat(document.getElementById('g-carbs').value)   || 250,
    fat:     parseFloat(document.getElementById('g-fat').value)     || 60,
    water:   parseFloat(document.getElementById('g-water').value)   || 8,
    sleep:   parseFloat(document.getElementById('g-sleep').value)   || 8,
  };
  DB.set('goals', g);
  renderDashboard();
  renderWaterSleep();
  alert('✅ ' + t('save'));
}

function exportData() {
  const data = {
    workouts:       getWorkouts(),
    wt_templates:   getWorkoutTemplates(),
    wt_sessions:    getWorkoutSessions(),
    meals:          getMeals(),
    weights:        getWeights(),
    daily:          getDaily(),
    goals:          getGoals(),
    customCats:     getCustomCats(),
    appVersion:     'v2',
    exportedAt:     new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `treino-dieta-backup-${todayKey()}.json`;
  a.click();
}

function importData() {
  const input = document.createElement('input');
  input.type   = 'file';
  input.accept = '.json,application/json';
  input.onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const d = JSON.parse(ev.target.result);
        // Valida que é um backup do app
        if (!d.exportedAt && !d.goals && !d.meals) {
          alert('❌ Ficheiro inválido. Use um backup JSON exportado por este app.');
          return;
        }
        const restore = (key, getter) => {
          if (d[key] !== undefined) DB.set(key, d[key]);
        };
        restore('workouts',     getWorkouts);
        restore('wt_templates', getWorkoutTemplates);
        restore('wt_sessions',  getWorkoutSessions);
        restore('meals',        getMeals);
        restore('weights',      getWeights);
        restore('daily',        getDaily);
        restore('goals',        getGoals);
        restore('customCats',   getCustomCats);
        alert('✅ Dados importados com sucesso!\nA página será recarregada.');
        location.reload();
      } catch {
        alert('❌ Erro ao ler o ficheiro. Verifique se é um JSON válido.');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ──────────────────────────────────────────────
// TAB: Reports
// ──────────────────────────────────────────────
let reportPeriod = 7;

function renderReports() {
  document.getElementById('panel-reports').innerHTML = `
    <div class="report-period">
      <button class="period-btn ${reportPeriod===1?'active':''}" onclick="setReportPeriod(1)">${t('today')}</button>
      <button class="period-btn ${reportPeriod===7?'active':''}" onclick="setReportPeriod(7)">${t('week')}</button>
      <button class="period-btn ${reportPeriod===30?'active':''}" onclick="setReportPeriod(30)">${t('month')}</button>
      <button class="period-btn ${reportPeriod===9999?'active':''}" onclick="setReportPeriod(9999)">${t('all')}</button>
    </div>

    <div class="card">
      <div class="card-title">⚖️ ${t('weightEvolution')}</div>
      <div class="chart-wrap"><canvas id="r-chart-weight"></canvas></div>
    </div>

    <div class="card">
      <div class="card-title">🔥 ${t('calChart')}</div>
      <div class="chart-wrap"><canvas id="r-chart-cal"></canvas></div>
    </div>

    <div class="card">
      <div class="card-title">💪 ${t('muscleChart')}</div>
      <div class="chart-wrap"><canvas id="r-chart-muscle"></canvas></div>
    </div>

    <div class="card">
      <div class="card-title">🥗 ${t('macroChart')}</div>
      <div class="chart-wrap" style="height:220px"><canvas id="r-chart-macro"></canvas></div>
    </div>
  `;

  buildReportCharts();
}

function setReportPeriod(p) { reportPeriod = p; renderReports(); }

function filterByPeriod(arr, dateKey) {
  if (reportPeriod === 9999) return arr;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - reportPeriod + 1);
  return arr.filter(i => new Date(i[dateKey] + 'T00:00:00') >= cutoff);
}

function buildReportCharts() {
  // Weight chart
  destroyChart('r-chart-weight');
  const wData = filterByPeriod([...getWeights()].reverse(), 'date');
  if (wData.length && document.getElementById('r-chart-weight')) {
    CHARTS['r-chart-weight'] = new Chart(document.getElementById('r-chart-weight'), {
      type: 'line',
      data: {
        labels: wData.map(w => fmtDate(w.date)),
        datasets: [{
          label: 'kg', data: wData.map(w => w.weight),
          borderColor: '#00E676', backgroundColor: 'rgba(0,230,118,0.1)',
          borderWidth: 2, pointBackgroundColor: '#00E676', tension: 0.3, fill: true
        }]
      },
      options: chartDefaults()
    });
  }

  // Calories chart
  destroyChart('r-chart-cal');
  const goals = getGoals();
  const mData = filterByPeriod(getMeals(), 'date');
  const calByDay = {};
  mData.forEach(m => { calByDay[m.date] = (calByDay[m.date]||0) + (parseFloat(m.calories)||0); });
  const calDays = Object.entries(calByDay).sort(([a],[b]) => a.localeCompare(b));
  if (calDays.length && document.getElementById('r-chart-cal')) {
    CHARTS['r-chart-cal'] = new Chart(document.getElementById('r-chart-cal'), {
      type: 'bar',
      data: {
        labels: calDays.map(([d]) => fmtDate(d)),
        datasets: [
          { label: t('calories'), data: calDays.map(([,v]) => v), backgroundColor: 'rgba(0,230,118,0.7)', borderRadius: 4 },
          { label: t('goal'), data: calDays.map(() => goals.cal), type: 'line', borderColor: '#FFD700', borderDash: [4,4], borderWidth: 1.5, pointRadius: 0 }
        ]
      },
      options: chartDefaults()
    });
  }

  // Muscle group chart
  destroyChart('r-chart-muscle');
  const muscleCnt = {};
  // sessões novas
  filterByPeriod(getWorkoutSessions(), 'date').forEach(s =>
    s.exercises?.forEach(ex => { muscleCnt[ex.muscleGroup] = (muscleCnt[ex.muscleGroup]||0) + 1; })
  );
  // dados antigos (backward compat)
  filterByPeriod(getWorkouts(), 'date').forEach(w => {
    muscleCnt[w.muscleGroup] = (muscleCnt[w.muscleGroup]||0) + 1;
  });
  const muscleEntries = Object.entries(muscleCnt).sort(([,a],[,b]) => b-a);
  if (muscleEntries.length && document.getElementById('r-chart-muscle')) {
    const neonColors = ['#00E676','#FFD700','#42A5F5','#FF4444','#AA00FF','#FF6D00','#00E5FF','#76FF03','#FF80AB','#FFEB3B'];
    CHARTS['r-chart-muscle'] = new Chart(document.getElementById('r-chart-muscle'), {
      type: 'bar',
      data: {
        labels: muscleEntries.map(([k]) => k),
        datasets: [{
          label: 'Treinos', data: muscleEntries.map(([,v]) => v),
          backgroundColor: muscleEntries.map((_, i) => neonColors[i % neonColors.length] + 'BB'),
          borderColor: muscleEntries.map((_, i) => neonColors[i % neonColors.length]),
          borderWidth: 1, borderRadius: 4
        }]
      },
      options: { ...chartDefaults(), indexAxis: 'y' }
    });
  }

  // Macro doughnut
  destroyChart('r-chart-macro');
  const macros = todayMacros();
  if ((macros.protein + macros.carbs + macros.fat) > 0 && document.getElementById('r-chart-macro')) {
    CHARTS['r-chart-macro'] = new Chart(document.getElementById('r-chart-macro'), {
      type: 'doughnut',
      data: {
        labels: [t('protein'), t('carbs'), t('fat')],
        datasets: [{
          data: [macros.protein, macros.carbs, macros.fat],
          backgroundColor: ['rgba(0,230,118,0.8)', 'rgba(66,165,245,0.8)', 'rgba(255,215,0,0.8)'],
          borderColor: ['#00E676','#42A5F5','#FFD700'],
          borderWidth: 1
        }]
      },
      options: {
        ...chartDefaults(),
        plugins: { ...chartDefaults().plugins, legend: { display: true, labels: { color: '#E8F0FE', font: { size: 11 } } } }
      }
    });
  }
}

function chartDefaults() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0D1321',
        borderColor: '#1E2D40',
        borderWidth: 1,
        titleColor: '#00E676',
        bodyColor: '#E8F0FE',
      }
    },
    scales: {
      x: { ticks: { color: '#8899AA', font: { size: 10 } }, grid: { color: '#1E2D40' } },
      y: { ticks: { color: '#8899AA', font: { size: 10 } }, grid: { color: '#1E2D40' } }
    }
  };
}

// ──────────────────────────────────────────────
// TAB: Categories
// ──────────────────────────────────────────────
function renderCategories() {
  const cats = getCustomCats();
  document.getElementById('panel-categories').innerHTML = `
    <div class="card">
      <div class="card-title">🍎 ${t('foodCats')}</div>
      <div class="flex gap-8 mb-8">
        <input id="fc-name" class="form-group input" type="text" placeholder="${t('newCatName')}"
          style="flex:1;background:var(--bg3);border:1px solid var(--border);border-radius:8px;color:var(--text);padding:9px 11px;font-size:.88rem">
        <button class="btn btn-primary" onclick="addFoodCat()">+ ${t('add')}</button>
      </div>
      <div class="item-list" id="food-cat-list">
        ${cats.food.length ? cats.food.map((c,i) => `
          <div class="list-item">
            <span>${c}</span>
            <button class="btn btn-danger btn-sm" onclick="deleteFoodCat(${i})">✕</button>
          </div>`).join('') : noData()}
      </div>
    </div>

    <div class="card">
      <div class="card-title">🏋️ ${t('exerciseCats')}</div>
      <div class="flex gap-8 mb-8">
        <input id="ec-name" type="text" placeholder="${t('newCatName')}"
          style="flex:1;background:var(--bg3);border:1px solid var(--border);border-radius:8px;color:var(--text);padding:9px 11px;font-size:.88rem">
        <button class="btn btn-primary" onclick="addExerciseCat()">+ ${t('add')}</button>
      </div>
      <div class="item-list" id="exercise-cat-list">
        ${cats.exercise.length ? cats.exercise.map((c,i) => `
          <div class="list-item">
            <span>${c}</span>
            <button class="btn btn-danger btn-sm" onclick="deleteExerciseCat(${i})">✕</button>
          </div>`).join('') : noData()}
      </div>
    </div>
  `;
}

function addFoodCat() {
  const name = document.getElementById('fc-name').value.trim();
  if (!name) return;
  const cats = getCustomCats(); cats.food.push(name); DB.set('customCats', cats);
  renderCategories();
}
function deleteFoodCat(i) {
  const cats = getCustomCats(); cats.food.splice(i,1); DB.set('customCats', cats);
  renderCategories();
}
function addExerciseCat() {
  const name = document.getElementById('ec-name').value.trim();
  if (!name) return;
  const cats = getCustomCats(); cats.exercise.push(name); DB.set('customCats', cats);
  renderCategories();
}
function deleteExerciseCat(i) {
  const cats = getCustomCats(); cats.exercise.splice(i,1); DB.set('customCats', cats);
  renderCategories();
}

// ──────────────────────────────────────────────
// TAB: Install
// ──────────────────────────────────────────────
let installOS = 'android';

function renderInstall() {
  const T = window.APP_LANG === 'en' ? 'en' : (window.APP_LANG === 'pt-pt' ? 'pt-pt' : 'pt-br');
  const steps = installOS === 'android' ? I18N[T].installAndroid : I18N[T].installIOS;

  document.getElementById('panel-install').innerHTML = `
    <div class="card">
      <div class="card-title">📱 ${t('installTitle')}</div>
      <p class="text-sm text-dim mb-8">${t('installMsg')}</p>
      <div class="os-tabs">
        <div class="os-tab ${installOS==='android'?'active':''}" onclick="switchOS('android')">🤖 ${t('android')}</div>
        <div class="os-tab ${installOS==='ios'?'active':''}" onclick="switchOS('ios')">🍎 ${t('ios')}</div>
      </div>
      <div>
        ${steps.map(([title, desc], i) => `
          <div class="install-step">
            <div class="install-num">${i+1}</div>
            <div class="install-text">
              <strong>${title}</strong><br>
              <span>${desc}</span>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-title">ℹ️ Sobre o App</div>
      <p class="text-sm" style="line-height:1.7">
        <strong class="text-green">Treino & Dieta</strong> é um app PWA que funciona 100% offline.<br>
        Todos os dados ficam salvos no seu dispositivo.<br><br>
        <span class="text-dim">Versão 1.0 · ${t('footer')}</span>
      </p>
    </div>
  `;
}

function switchOS(os) { installOS = os; renderInstall(); }

// ──────────────────────────────────────────────
// TAB: Ajuda / Help
// ──────────────────────────────────────────────
function renderHelp() {
  const lang = window.APP_LANG || 'pt-br';
  const isEN = lang === 'en';

  /* ── conteúdo por idioma ── */
  const content = {
    'pt-br': {
      startTitle:  'Como começar',
      startSteps: [
        ['⚙️ Configure as Metas',     'Vá à aba <strong>Metas</strong> e defina o seu peso alvo, altura, metas calóricas e de macros.'],
        ['📋 Crie os Planos de Treino','Na aba <strong>Treinos → Planos</strong>, crie os seus treinos (ex: Treino A, Treino B) com os exercícios de cada um.'],
        ['➕ Registe a Primeira Sessão','Em <strong>Treinos → Registrar</strong>, selecione um plano, escolha a data e preencha séries, reps e carga.'],
        ['🍽️ Adicione Refeições',      'Na aba <strong>Refeições</strong>, registe o que comeu com calorias e macronutrientes.'],
        ['⚖️ Registe o Peso',          'Na aba <strong>Peso</strong>, adicione o seu peso regularmente para acompanhar a evolução e o IMC.'],
        ['💧 Acompanhe Água e Sono',   'Na aba <strong>Água & Sono</strong>, marque os copos de água e as horas dormidas diariamente.'],
        ['📊 Veja os Relatórios',      'Na aba <strong>Relatórios</strong> encontrará gráficos de evolução de peso, calorias vs meta e muito mais.'],
      ],
      tabsTitle: 'Guia das Abas',
      tabsData: [
        ['🏠', 'Dashboard',    'Visão geral do dia: peso actual, meta, calorias consumidas, macros, água, sono e resumo dos treinos e refeições recentes.'],
        ['🏋️', 'Treinos',      'Crie planos de treino com múltiplos exercícios, registe sessões com séries/reps/carga e acompanhe a evolução de carga ao longo do tempo.'],
        ['🍽️', 'Refeições',    'Registe os alimentos consumidos com calorias, proteína, carboidratos e gordura. Os totais do dia aparecem no Dashboard.'],
        ['⚖️', 'Peso',         'Historial de peso com cálculo automático do IMC. Inclui gráfico de evolução semanal/mensal.'],
        ['💧', 'Água & Sono',  'Controlo diário de hidratação (copos) e horas de sono. Toque nos copos para marcar e nas estrelas para registar o sono.'],
        ['🎯', 'Metas',        'Configure todos os seus objetivos: peso alvo, altura, meta calórica, macros e metas de água e sono. Também contém o botão de exportar backup.'],
        ['📊', 'Relatórios',   'Gráficos detalhados: evolução do peso, calorias diárias vs meta, treinos por grupo muscular e distribuição de macros de hoje.'],
        ['🗂️', 'Categorias',   'Crie categorias personalizadas de alimentos e de exercícios que aparecerão nos formulários de registo.'],
        ['📱', 'Instalar',     'Instruções passo a passo para instalar o app na tela inicial do Android (Chrome) ou iOS (Safari) e usar offline.'],
        ['❓', 'Ajuda',        'Esta página — guia de utilização, FAQ e informações de backup.'],
      ],
      faqTitle: 'Perguntas Frequentes',
      faqs: [
        ['Os dados somem se fechar o app?',
         'Não. Todos os dados ficam guardados no <strong>localStorage</strong> do seu browser/dispositivo. Fechar o app, desligar o telemovel ou reiniciar o browser <em>não</em> apaga os seus dados. Os dados só desaparecem se limpar manualmente os dados do site nas definições do browser.'],
        ['Funciona sem internet?',
         'Sim, 100% offline. Após a primeira abertura, o app instala um Service Worker que guarda todos os ficheiros em cache. Pode usar o app completamente sem ligação à internet.'],
        ['Os dados ficam na nuvem ou no meu dispositivo?',
         'Apenas no seu dispositivo. Não existe servidor, não existe conta, não existe sincronização. Os dados estão exclusivamente no localStorage do browser onde o app foi aberto.'],
        ['Se mudar de browser ou dispositivo, perco os dados?',
         'Sim, porque cada browser tem o seu próprio localStorage. Para transferir dados, use a função <strong>Exportar JSON</strong> (aba Metas) para criar um backup e depois <strong>Importar</strong> (aba Ajuda) no novo browser/dispositivo.'],
        ['Posso instalar o app no iPhone?',
         'Sim. Abra o app no <strong>Safari</strong> (obrigatório no iOS), toque no ícone de partilha (⎙) e selecione "Adicionar ao Ecrã Principal". O app ficará como ícone na tela inicial.'],
        ['Como adiciono os meus próprios grupos musculares ou categorias de alimentos?',
         'Vá à aba <strong>Categorias</strong> e adicione as suas categorias personalizadas. Elas aparecerão automaticamente nos formulários de treino e refeições.'],
        ['Os dados do backup incluem os treinos e sessões?',
         'Sim. O ficheiro JSON de backup inclui absolutamente tudo: planos de treino, sessões registadas, refeições, pesos, objetivos, categorias personalizadas e o histórico diário de água e sono.'],
        ['Como apago todos os dados e começar do zero?',
         'Nas <strong>Definições do Browser → Privacidade → Dados de sites</strong>, procure "localhost" (ou o domínio onde o app está) e elimine os dados. Ou manualmente pelo DevTools (F12 → Application → Local Storage → Clear).'],
      ],
      dataTitle: 'Sobre os Seus Dados',
      dataItems: [
        ['🔒', 'Privacidade total',       'Os seus dados ficam guardados <strong>apenas neste dispositivo e neste navegador</strong>. Não são enviados para nenhum servidor nem partilhados com ninguém.'],
        ['⚠️', 'Cuidado com o cache',     'Se limpar o cache ou os dados do navegador, <strong>os dados do app serão apagados permanentemente</strong>. Isso inclui "Limpar dados de navegação", "Limpar histórico" e reinstalar o navegador.'],
        ['📦', 'Faça backup regularmente','Use o botão <strong>Exportar JSON</strong> (aba Metas) regularmente para guardar uma cópia dos seus dados no dispositivo ou na cloud (Google Drive, iCloud, etc.).'],
        ['📱', 'Trocar de dispositivo',   'Se trocar de telemóvel ou computador, exporte o backup primeiro e depois importe-o em <strong>Ajuda → Importar Backup</strong> no novo dispositivo.'],
      ],
      backupTitle:    'Backup & Restauro',
      backupDesc:     'Exporte os seus dados regularmente para não os perder ao trocar de dispositivo ou limpar o browser.',
      exportLabel:    '📦 Exportar Backup (JSON)',
      importLabel:    '📂 Importar Backup (JSON)',
      importWarning:  '⚠️ Importar substitui todos os dados actuais pelos do ficheiro.',
      exportHint:     'Cria um ficheiro <code>.json</code> com todos os dados do app.',
      importHint:     'Restaura todos os dados a partir de um ficheiro de backup exportado por este app.',
      authorTitle:    'Sobre o Autor',
    },
    'pt-pt': {
      startTitle:  'Como começar',
      startSteps: [
        ['⚙️ Configure os Objetivos',    'Vá ao separador <strong>Objetivos</strong> e defina o seu peso alvo, altura e metas calóricas.'],
        ['📋 Crie os Planos de Treino',  'Em <strong>Treinos → Planos</strong>, crie os seus treinos com os exercícios respetivos.'],
        ['➕ Registe a Primeira Sessão', 'Em <strong>Treinos → Registar</strong>, selecione um plano e preencha séries, reps e carga.'],
        ['🍽️ Adicione Refeições',        'Em <strong>Refeições</strong>, registe o que comeu com as calorias e macronutrientes.'],
        ['⚖️ Registe o Peso',            'No separador <strong>Peso</strong>, adicione o seu peso regularmente.'],
        ['💧 Acompanhe Água e Sono',     'Em <strong>Água & Sono</strong>, marque os copos e as horas dormidas.'],
        ['📊 Veja os Relatórios',        'Em <strong>Relatórios</strong> encontrará gráficos de evolução detalhados.'],
      ],
      tabsTitle: 'Guia dos Separadores',
      tabsData: [
        ['🏠', 'Painel',        'Visão geral do dia com peso, meta, calorias, macros, água e sono.'],
        ['🏋️', 'Treinos',      'Planos de treino, registo de sessões com séries/reps/carga e evolução de carga.'],
        ['🍽️', 'Refeições',    'Registo de alimentos com calorias e macronutrientes.'],
        ['⚖️', 'Peso',         'Histórico de peso com IMC automático e gráfico de evolução.'],
        ['💧', 'Água & Sono',  'Controlo diário de hidratação e horas de sono.'],
        ['🎯', 'Objetivos',    'Configure metas de peso, calorias, macros, água e sono.'],
        ['📊', 'Relatórios',   'Gráficos de evolução de peso, calorias vs objetivo e grupos musculares.'],
        ['🗂️', 'Categorias',   'Categorias personalizadas de alimentos e exercícios.'],
        ['📱', 'Instalar',     'Instruções para instalar o app no Android ou iOS.'],
        ['❓', 'Ajuda',        'Esta página — guia, FAQ e informações de backup.'],
      ],
      faqTitle: 'Perguntas Frequentes',
      faqs: [
        ['Os dados desaparecem ao fechar o app?',
         'Não. Os dados ficam guardados no <strong>localStorage</strong> do browser. Fechar o app não apaga nada. Só são eliminados se limpar manualmente os dados do site.'],
        ['Funciona sem internet?',
         'Sim, 100% offline após a primeira abertura, graças ao Service Worker que guarda todos os ficheiros em cache.'],
        ['Os dados ficam na cloud ou no dispositivo?',
         'Apenas no dispositivo. Não existe servidor nem conta. Os dados estão exclusivamente no localStorage do browser.'],
        ['Se mudar de browser ou dispositivo, perco os dados?',
         'Sim. Use <strong>Exportar JSON</strong> para criar um backup e depois <strong>Importar</strong> no novo browser.'],
        ['Posso instalar no iPhone?',
         'Sim. Abra no <strong>Safari</strong>, toque em Partilhar (⎙) e selecione "Adicionar ao Ecrã Principal".'],
        ['Como adiciono categorias personalizadas?',
         'Vá ao separador <strong>Categorias</strong> e adicione as suas categorias de alimentos ou exercícios.'],
        ['O backup inclui as sessões de treino?',
         'Sim, o JSON de backup inclui tudo: planos, sessões, refeições, pesos, objetivos e categorias.'],
        ['Como apagar todos os dados?',
         'Nas Definições do Browser, procure os dados do site e elimine-os. Ou via DevTools (F12 → Application → Local Storage).'],
      ],
      dataTitle: 'Sobre os Seus Dados',
      dataItems: [
        ['🔒', 'Privacidade total',       'Os seus dados ficam guardados <strong>apenas neste dispositivo e neste browser</strong>. Não são enviados para nenhum servidor nem partilhados com ninguém.'],
        ['⚠️', 'Cuidado com a cache',     'Se limpar a cache ou os dados do browser, <strong>os dados do app serão eliminados permanentemente</strong>. Isso inclui "Limpar dados de navegação" e reinstalar o browser.'],
        ['📦', 'Faça backup regularmente','Use o botão <strong>Exportar JSON</strong> (separador Objetivos) regularmente para guardar uma cópia dos dados no dispositivo ou na cloud.'],
        ['📱', 'Mudar de dispositivo',    'Se mudar de telemóvel ou computador, exporte o backup primeiro e depois importe-o em <strong>Ajuda → Importar Backup</strong> no novo dispositivo.'],
      ],
      backupTitle:    'Backup & Restauro',
      backupDesc:     'Exporte os dados regularmente para não os perder ao mudar de dispositivo.',
      exportLabel:    '📦 Exportar Backup (JSON)',
      importLabel:    '📂 Importar Backup (JSON)',
      importWarning:  '⚠️ Importar substitui todos os dados atuais pelos do ficheiro.',
      exportHint:     'Cria um ficheiro <code>.json</code> com todos os dados.',
      importHint:     'Restaura os dados a partir de um ficheiro de backup deste app.',
      authorTitle:    'Sobre o Autor',
    },
    'en': {
      startTitle:  'Getting Started',
      startSteps: [
        ['⚙️ Set Your Goals',         'Go to the <strong>Goals</strong> tab and set your target weight, height, calorie and macro goals.'],
        ['📋 Create Workout Plans',    'In <strong>Workouts → Plans</strong>, create your workout routines with exercises.'],
        ['➕ Log Your First Session',  'In <strong>Workouts → Log</strong>, select a plan, pick a date, and fill in sets, reps and load.'],
        ['🍽️ Add Meals',              'In the <strong>Meals</strong> tab, log what you eat with calories and macronutrients.'],
        ['⚖️ Log Your Weight',        'In the <strong>Weight</strong> tab, regularly log your weight to track progress and BMI.'],
        ['💧 Track Water & Sleep',    'In <strong>Water & Sleep</strong>, tap the glasses and stars to log daily hydration and rest.'],
        ['📊 Check Reports',          'In <strong>Reports</strong>, see charts for weight evolution, calories vs goal, and more.'],
      ],
      tabsTitle: 'Tab Guide',
      tabsData: [
        ['🏠', 'Dashboard',    'Daily overview: current weight, goal, calories, macros, water, sleep and recent workout/meal summaries.'],
        ['🏋️', 'Workouts',    'Create workout plans, log sessions with sets/reps/load and track load progression over time.'],
        ['🍽️', 'Meals',       'Log food with calories, protein, carbs and fat. Daily totals appear on the Dashboard.'],
        ['⚖️', 'Weight',      'Weight history with automatic BMI calculation and evolution chart.'],
        ['💧', 'Water & Sleep','Daily hydration (glasses) and sleep (hours) tracking. Tap to log.'],
        ['🎯', 'Goals',       'Set all your targets: goal weight, height, calories, macros, water and sleep. Also has the export backup button.'],
        ['📊', 'Reports',     'Detailed charts: weight evolution, daily calories vs goal, workouts by muscle group and today\'s macro split.'],
        ['🗂️', 'Categories',  'Create custom food and exercise categories that appear in the log forms.'],
        ['📱', 'Install',     'Step-by-step instructions to install the app on Android (Chrome) or iOS (Safari) home screen.'],
        ['❓', 'Help',        'This page — usage guide, FAQ and backup information.'],
      ],
      faqTitle: 'Frequently Asked Questions',
      faqs: [
        ['Do my data disappear when I close the app?',
         'No. All data is stored in your browser\'s <strong>localStorage</strong>. Closing the app, rebooting your phone or restarting the browser does <em>not</em> delete your data. Data is only lost if you manually clear the site data in your browser settings.'],
        ['Does it work offline?',
         'Yes, 100% offline. After the first load, a Service Worker caches all files so the app works completely without an internet connection.'],
        ['Is my data stored in the cloud or on my device?',
         'Only on your device. There is no server, no account, no sync. Data lives exclusively in the browser localStorage where the app was opened.'],
        ['If I switch browsers or devices, will I lose my data?',
         'Yes, because each browser has its own localStorage. To transfer data, use <strong>Export JSON</strong> (Goals tab) to create a backup, then <strong>Import</strong> (Help tab) on the new browser/device.'],
        ['Can I install it on iPhone?',
         'Yes. Open the app in <strong>Safari</strong> (required on iOS), tap the Share icon (⎙) and select "Add to Home Screen".'],
        ['How do I add custom muscle groups or food categories?',
         'Go to the <strong>Categories</strong> tab and add your custom categories. They will appear automatically in the workout and meal forms.'],
        ['Does the backup include workout sessions?',
         'Yes. The JSON backup file includes everything: workout plans, logged sessions, meals, weights, goals, custom categories and the daily water/sleep history.'],
        ['How do I delete all data and start fresh?',
         'In Browser Settings → Privacy → Site Data, find "localhost" (or the domain) and clear it. Or use DevTools (F12 → Application → Local Storage → Clear).'],
      ],
      dataTitle: 'About Your Data',
      dataItems: [
        ['🔒', 'Complete privacy',        'Your data is stored <strong>only on this device and browser</strong>. It is never sent to any server or shared with anyone.'],
        ['⚠️', 'Cache warning',           'If you clear your browser cache or site data, <strong>your app data will be permanently deleted</strong>. This includes "Clear browsing data", "Clear history" and reinstalling the browser.'],
        ['📦', 'Back up regularly',       'Use the <strong>Export JSON</strong> button (Goals tab) regularly to save a copy of your data to your device or cloud storage (Google Drive, iCloud, etc.).'],
        ['📱', 'Switching devices',       'If you switch phone or computer, export a backup first, then import it under <strong>Help → Import Backup</strong> on your new device.'],
      ],
      backupTitle:    'Backup & Restore',
      backupDesc:     'Export your data regularly to avoid losing it when switching devices or clearing the browser.',
      exportLabel:    '📦 Export Backup (JSON)',
      importLabel:    '📂 Import Backup (JSON)',
      importWarning:  '⚠️ Importing replaces all current data with the file contents.',
      exportHint:     'Creates a <code>.json</code> file with all your app data.',
      importHint:     'Restores all data from a backup file exported by this app.',
      authorTitle:    'About the Author',
    },
  };

  const c = content[lang] || content['pt-br'];

  document.getElementById('panel-help').innerHTML = `

    <!-- ── Como Começar ── -->
    <div class="card">
      <div class="card-title">🚀 ${c.startTitle}</div>
      ${c.startSteps.map(([title, desc], i) => `
        <div class="install-step">
          <div class="install-num">${i + 1}</div>
          <div class="install-text">
            <strong>${title}</strong><br>
            <span>${desc}</span>
          </div>
        </div>`).join('')}
    </div>

    <!-- ── Guia das Abas ── -->
    <div class="card">
      <div class="card-title">🗺️ ${c.tabsTitle}</div>
      <div style="display:flex;flex-direction:column;gap:0">
        ${c.tabsData.map(([icon, name, desc]) => `
          <div style="display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border)">
            <span style="font-size:1.3rem;flex-shrink:0;width:28px;text-align:center">${icon}</span>
            <div>
              <div style="font-weight:700;font-size:.88rem;color:var(--green);margin-bottom:2px">${name}</div>
              <div class="text-sm text-dim">${desc}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <!-- ── FAQ ── -->
    <div class="card">
      <div class="card-title">❓ ${c.faqTitle}</div>
      <div id="faq-list">
        ${c.faqs.map(([ q, a ], i) => `
          <div style="border-bottom:1px solid var(--border)">
            <button onclick="toggleFaq(${i})"
              style="width:100%;background:none;border:none;color:var(--text);
                     cursor:pointer;display:flex;justify-content:space-between;
                     align-items:center;padding:12px 4px;gap:10px;text-align:left">
              <span style="font-size:.88rem;font-weight:600">${q}</span>
              <span id="faq-icon-${i}" style="color:var(--green);font-size:1.1rem;flex-shrink:0">▾</span>
            </button>
            <div id="faq-body-${i}" style="display:none;padding:0 4px 14px">
              <p class="text-sm" style="color:var(--text-dim);line-height:1.7">${a}</p>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <!-- ── Sobre os Dados ── -->
    <div class="card">
      <div class="card-title">🔒 ${c.dataTitle}</div>
      <div style="display:flex;flex-direction:column;gap:0">
        ${c.dataItems.map(([icon, title, desc]) => `
          <div style="display:flex;gap:14px;align-items:flex-start;
                      padding:12px 0;border-bottom:1px solid var(--border)">
            <span style="font-size:1.25rem;flex-shrink:0;width:26px;text-align:center;
                         margin-top:1px">${icon}</span>
            <div>
              <div style="font-weight:700;font-size:.85rem;color:var(--text);
                          margin-bottom:3px">${title}</div>
              <p class="text-sm text-dim" style="line-height:1.65">${desc}</p>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <!-- ── Backup ── -->
    <div class="card">
      <div class="card-title">💾 ${c.backupTitle}</div>
      <p class="text-sm text-dim mb-8" style="line-height:1.6">${c.backupDesc}</p>

      <div style="display:flex;flex-direction:column;gap:10px">
        <div style="background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:14px">
          <div style="font-weight:700;font-size:.85rem;margin-bottom:4px">📤 Export</div>
          <p class="text-xs text-dim mb-8" style="line-height:1.6">${c.exportHint}</p>
          <button class="btn btn-gold btn-full" onclick="exportData()">${c.exportLabel}</button>
        </div>

        <div style="background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:14px">
          <div style="font-weight:700;font-size:.85rem;margin-bottom:4px">📥 Import</div>
          <p class="text-xs text-dim mb-8" style="line-height:1.6">${c.importHint}</p>
          <div style="background:rgba(255,68,68,0.08);border:1px solid rgba(255,68,68,0.25);
                      border-radius:8px;padding:8px 12px;margin-bottom:10px">
            <p class="text-xs" style="color:var(--red)">${c.importWarning}</p>
          </div>
          <button class="btn btn-secondary btn-full" onclick="importData()">${c.importLabel}</button>
        </div>
      </div>
    </div>

    <!-- ── Autor ── -->
    <div class="card" style="border-color:var(--green-dim)">
      <div class="card-title">👤 ${c.authorTitle}</div>
      <div style="display:flex;gap:16px;align-items:center">
        <div style="width:56px;height:56px;border-radius:50%;background:rgba(0,230,118,0.12);
                    border:2px solid var(--green);display:flex;align-items:center;
                    justify-content:center;font-size:1.6rem;flex-shrink:0">MV</div>
        <div>
          <div style="font-weight:800;font-size:1rem;color:var(--text)">Marcelo Vieira</div>
          <div style="font-size:.78rem;color:var(--green);font-weight:600;margin:2px 0">
            DiGIMA — Soluções Digitais Inteligentes
          </div>
          <div class="text-xs text-dim" style="margin-top:4px">
            marcelojuniorandradevieira@gmail.com
          </div>
        </div>
      </div>
      <hr class="section-divider">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <div class="text-xs text-dim">Treino &amp; Dieta PWA</div>
          <div class="text-xs text-dim">Versão 2.0 · 2026</div>
        </div>
        <span class="badge badge-green">100% Offline</span>
      </div>
      <p class="text-xs text-dim mt-8" style="line-height:1.7">
        App desenvolvido para acompanhamento pessoal de treino e dieta,
        funciona completamente offline, sem registo, sem servidor,
        sem custos — os seus dados são exclusivamente seus.
      </p>
    </div>

  `;
}

function toggleFaq(i) {
  const body = document.getElementById('faq-body-' + i);
  const icon = document.getElementById('faq-icon-' + i);
  if (!body) return;
  const open = body.style.display !== 'none';
  body.style.display = open ? 'none' : 'block';
  if (icon) icon.textContent = open ? '▾' : '▴';
  if (!open) body.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ──────────────────────────────────────────────
// Tab navigation
// ──────────────────────────────────────────────
const TAB_PANELS = ['dashboard','workouts','meals','weight','water','goals','reports','categories','install','help'];
const TAB_RENDERERS = {
  dashboard:  renderDashboard,
  workouts:   renderWorkouts,
  meals:      renderMeals,
  weight:     renderWeight,
  water:      renderWaterSleep,
  goals:      renderGoals,
  reports:    renderReports,
  categories: renderCategories,
  install:    renderInstall,
  help:       renderHelp,
};

function switchTab(tab) {
  TAB_PANELS.forEach(p => {
    document.getElementById('panel-'+p)?.classList.toggle('active', p === tab);
    document.getElementById('tab-'+p)?.classList.toggle('active', p === tab);
  });
  TAB_RENDERERS[tab]?.();
  // scroll tab into view
  document.getElementById('tab-'+tab)?.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' });
}

// ──────────────────────────────────────────────
// Language & Currency
// ──────────────────────────────────────────────
function changeLang(lang) {
  window.APP_LANG = lang;
  localStorage.setItem('td_lang', lang);
  rebuildApp();
}
function changeCurrency(cur) {
  window.APP_CURRENCY = cur;
  localStorage.setItem('td_currency', cur);
}

function rebuildApp() {
  buildTabBar();
  buildFooter();
  const active = document.querySelector('.tab-btn.active')?.id?.replace('tab-','') || 'dashboard';
  renderDashboard(); // always refresh dash
  switchTab(active);
}

// ──────────────────────────────────────────────
// App shell builders
// ──────────────────────────────────────────────
function buildTabBar() {
  const tabs = t('tabs');
  const ids = TAB_PANELS;
  document.getElementById('tab-bar').innerHTML = ids.map((id, i) => `
    <button class="tab-btn" id="tab-${id}" onclick="switchTab('${id}')">${tabs[i]}</button>
  `).join('');
}

function buildFooter() {
  document.getElementById('footer-text').textContent = t('footer');
}

// ──────────────────────────────────────────────
// PWA install prompt
// ──────────────────────────────────────────────
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const banner = document.getElementById('install-banner');
  if (banner) banner.classList.remove('hidden');
});

function triggerInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(() => {
      deferredInstallPrompt = null;
      document.getElementById('install-banner')?.classList.add('hidden');
    });
  } else {
    switchTab('install');
  }
}

// ──────────────────────────────────────────────
// Boot
// ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(console.warn);
  }

  buildTabBar();
  buildFooter();

  // Create tab panel containers
  const content = document.getElementById('main-content');
  TAB_PANELS.forEach(id => {
    const div = document.createElement('div');
    div.id = 'panel-' + id;
    div.className = 'tab-panel';
    content.appendChild(div);
  });

  switchTab('dashboard');
});
