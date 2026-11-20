// ──────────────────────────────────────────────
// State & Storage
// ──────────────────────────────────────────────
window.APP_LANG = localStorage.getItem('td_lang') || 'pt-br';
window.APP_CURRENCY = localStorage.getItem('td_currency') || 'BRL';
const APP_VERSION = '3.0';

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
        <div class="progress-label"><span>${t('water')}</span><span>${water} / ${goals.water} ${t('glasses')}</span></div>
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
          <div class="list-item-name">${esc(s.templateName)}</div>
          <div class="list-item-sub">${fmtDate(s.date)} · ${plural(s.exercises?.length||0,'exerciseLc','exercisesLc')}</div>
        </div>
        <div class="list-item-meta">${plural(totalSets,'setLc','setsLc')}</div>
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
    ['planos',    t('wkTabPlans')],
    ['registrar', t('wkTabLog')],
    ['historico', t('wkTabHistory')],
    ['evolucao',  t('wkTabEvo')],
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
// Helpers gerais (escape, URLs, locale, nomes de exercício)
// ─────────────────────────────────────────
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}
// Aceita só http/https. "youtube.com/..." sem esquema vira "https://youtube.com/..."
function safeUrl(u) {
  let s = String(u || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  try {
    const p = new URL(s);
    return (p.protocol === 'http:' || p.protocol === 'https:') &&
      (p.hostname.includes('.') || p.hostname === 'localhost') ? p.href : '';
  } catch { return ''; }
}
function appLocale() { return ({ 'pt-br':'pt-BR', 'pt-pt':'pt-PT', en:'en-US' })[window.APP_LANG] || 'pt-BR'; }
// Agrupa nomes ignorando maiúsculas e espaços extras
function normExName(n) { return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
function cleanExName(n) { return String(n || '').trim().replace(/\s+/g, ' '); }
function fmtNum(n) { return Number(n || 0).toLocaleString(appLocale(), { maximumFractionDigits: 1 }); }
function tf(key, vars) { return String(t(key)).replace(/\{(\w+)\}/g, (_, k) => vars?.[k] ?? ''); }

// ─────────────────────────────────────────
// IndexedDB — GIFs enviados do aparelho
// ─────────────────────────────────────────
const GIF_MAX_BYTES = 2 * 1024 * 1024; // 2MB
const MediaDB = {
  _db: null,
  open() {
    if (!this._db) {
      this._db = new Promise((res, rej) => {
        if (!('indexedDB' in window)) return rej(new Error('IndexedDB indisponível'));
        const r = indexedDB.open('treino-dieta-media', 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('gifs')) r.result.createObjectStore('gifs'); };
        r.onsuccess = () => res(r.result);
        r.onerror   = () => rej(r.error);
      });
      this._db.catch(() => { this._db = null; });
    }
    return this._db;
  },
  async _req(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx  = db.transaction('gifs', mode);
      const req = fn(tx.objectStore('gifs'));
      tx.oncomplete = () => res(req.result);
      tx.onerror    = () => rej(tx.error);
      tx.onabort    = () => rej(tx.error);
    });
  },
  put(id, blob) { return this._req('readwrite', s => s.put(blob, id)); },
  get(id)       { return this._req('readonly',  s => s.get(id)); },
  del(id)       { return this._req('readwrite', s => s.delete(id)); },
  keys()        { return this._req('readonly',  s => s.getAllKeys()); },
};

const GIF_OBJ_URLS = {};
async function gifObjectUrl(id) {
  if (!id) return '';
  if (GIF_OBJ_URLS[id]) return GIF_OBJ_URLS[id];
  const blob = await MediaDB.get(id).catch(() => null);
  if (!blob) return '';
  return (GIF_OBJ_URLS[id] = URL.createObjectURL(blob));
}

// Preenche <img data-gif-id> com o blob guardado no IndexedDB
function hydrateGifs(root = document) {
  root.querySelectorAll('img[data-gif-id]:not([src])').forEach(async img => {
    const url = await gifObjectUrl(img.dataset.gifId);
    if (url) img.src = url;
    else img.closest('.gif-box')?.replaceWith(Object.assign(document.createElement('div'),
      { className: 'gif-notice', textContent: t('gifMissing') }));
  });
}

// Remove do IndexedDB GIFs que nenhum plano (nem o formulário aberto) usa mais
async function mediaGC() {
  const tpls = DB.get('wt_templates');
  if (!Array.isArray(tpls)) return;
  const used = new Set();
  tpls.forEach(tp => (tp.exercises || []).forEach(ex => ex.gifId && used.add(ex.gifId)));
  document.querySelectorAll('.wk-ex-row[data-gif-id]').forEach(r => r.dataset.gifId && used.add(r.dataset.gifId));
  try {
    const keys = await MediaDB.keys();
    for (const k of keys) {
      if (used.has(k)) continue;
      await MediaDB.del(k);
      if (GIF_OBJ_URLS[k]) { URL.revokeObjectURL(GIF_OBJ_URLS[k]); delete GIF_OBJ_URLS[k]; }
    }
  } catch (e) { console.warn('mediaGC', e); }
}

// ─────────────────────────────────────────
// Mídia do exercício (vídeo + GIF) — visualização
// ─────────────────────────────────────────
function exVideoBtn(ex) {
  const v = safeUrl(ex?.videoUrl);
  return v ? `<a class="btn btn-secondary btn-sm btn-video" href="${esc(v)}" target="_blank"
      rel="noopener noreferrer">${t('watchExec')}</a>` : '';
}

function gifUrlSlotInner(url) {
  if (!navigator.onLine) return `<div class="gif-notice">${t('gifOffline')}</div>`;
  return `<div class="gif-box"><img src="${esc(url)}" alt="GIF" loading="lazy"
    referrerpolicy="no-referrer" onerror="gifLoadError(this)"></div>`;
}

function exGifHtml(ex) {
  if (ex?.gifId) return `<div class="gif-box"><img data-gif-id="${esc(ex.gifId)}" alt="GIF ${esc(ex.name)}"></div>`;
  const u = safeUrl(ex?.gifUrl);
  if (u) return `<div class="gif-slot" data-gif-url="${esc(u)}">${gifUrlSlotInner(u)}</div>`;
  return '';
}

function exMediaHtml(ex) {
  const v = exVideoBtn(ex), g = exGifHtml(ex);
  return (v || g) ? `<div class="ex-media">${v}${g}</div>` : '';
}

function gifLoadError(img) {
  const slot = img.closest('.gif-slot, .gif-box');
  if (!slot) return;
  const box = document.createElement('div');
  box.className = 'gif-notice';
  box.textContent = navigator.onLine ? t('gifError') : t('gifOffline');
  if (slot.classList.contains('gif-slot')) { slot.innerHTML = ''; slot.appendChild(box); }
  else slot.replaceWith(box);
}

// Atualiza só as prévias de GIF por URL quando a conexão muda (não perde formulários)
function refreshUrlGifs() {
  document.querySelectorAll('.gif-slot[data-gif-url]').forEach(el => {
    el.innerHTML = gifUrlSlotInner(el.dataset.gifUrl);
  });
}
window.addEventListener('online',  refreshUrlGifs);
window.addEventListener('offline', refreshUrlGifs);

function exTargetsTxt(ex) {
  const parts = [];
  if (ex.sets && ex.reps) parts.push(`${esc(ex.sets)}×${esc(ex.reps)}`);
  else if (ex.sets) parts.push(`${esc(ex.sets)} ${t('sets').toLowerCase()}`);
  else if (ex.reps) parts.push(`${esc(ex.reps)} ${t('reps').toLowerCase()}`);
  if (ex.load) parts.push(`${fmtNum(ex.load)} kg`);
  return parts.join(' · ');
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
      <div class="card-title">${editTpl ? t('planEdit') : t('planNew')}</div>
      <div class="form-group mb-8">
        <label>${t('planName')}</label>
        <input id="tpl-name" type="text" placeholder="${esc(t('planNamePh'))}"
          value="${esc(editTpl?.name || '')}">
      </div>
      <div id="tpl-ex-list">
        ${(editTpl?.exercises || []).map(ex => wkExRowHtml(ex, groups)).join('')}
      </div>
      <button class="btn btn-secondary btn-sm mt-8" onclick="wkAddExRow()">${t('addExercise')}</button>
      <div class="flex gap-8 mt-12">
        <button class="btn btn-primary" onclick="wkSavePlan()">${editTpl ? t('updatePlan') : t('createPlan')}</button>
        ${editTpl ? `<button class="btn btn-secondary" onclick="wkEditId=null;renderWorkouts()">${t('cancel')}</button>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="card-title">${t('myPlans')} (${templates.length})</div>
      ${templates.length ? templates.map(tpl => `
        <div style="border:1px solid var(--border);border-radius:10px;padding:14px;margin-bottom:10px">
          <div class="flex-between mb-8 gap-8">
            <span style="font-weight:800;font-size:.95rem;color:var(--text);min-width:0;overflow-wrap:anywhere">${esc(tpl.name)}</span>
            <div class="flex gap-8" style="flex-shrink:0">
              <button class="btn btn-secondary btn-sm" onclick="wkExportPlanPdf('${esc(tpl.id)}')"
                title="${esc(t('exportPdf'))}" aria-label="${esc(t('exportPdf'))}">📄 PDF</button>
              <button class="btn btn-secondary btn-sm" onclick="wkEditPlan('${esc(tpl.id)}')">✏️</button>
              <button class="btn btn-danger btn-sm" onclick="wkDeletePlan('${esc(tpl.id)}')">✕</button>
            </div>
          </div>
          ${tpl.exercises?.length ? `
            <div class="wk-plan-ex-list">
              ${tpl.exercises.map(ex => {
                const tg = exTargetsTxt(ex);
                return `
                <div class="wk-plan-ex">
                  <div class="flex-between gap-8">
                    <div style="min-width:0">
                      <div class="text-sm" style="font-weight:600;overflow-wrap:anywhere">${esc(ex.name)}</div>
                      ${tg ? `<div class="text-dim text-xs">${tg}</div>` : ''}
                    </div>
                    <span class="badge badge-green" style="flex-shrink:0">${esc(ex.muscleGroup)}</span>
                  </div>
                  ${exMediaHtml(ex)}
                </div>`;
              }).join('')}
            </div>` : `<p class="text-dim text-sm mb-8">${t('noExercises')}</p>`}
          <button class="btn btn-primary btn-sm btn-full" onclick="wkStartSession('${esc(tpl.id)}')">
            ${t('logSession')}
          </button>
        </div>`).join('') : noData()}
    </div>
  `;
  hydrateGifs(document.getElementById('wk-content'));
}

function wkGifPreviewHtml(gifId) {
  if (!gifId) return '';
  return `
    <div class="gif-box"><img data-gif-id="${esc(gifId)}" alt="GIF"></div>
    <div class="flex-between gap-8 mt-8">
      <span class="text-xs text-green">✓ ${t('gifSaved')}</span>
      <button type="button" class="btn btn-danger btn-sm" onclick="wkGifRemove(this)">${t('gifRemove')}</button>
    </div>`;
}

function wkExRowHtml(ex, groups) {
  ex = ex || {};
  const opts = (groups || t('muscleGroups')).map(g =>
    `<option${g === ex.muscleGroup ? ' selected' : ''}>${esc(g)}</option>`).join('');
  const hasMedia = ex.videoUrl || ex.gifUrl || ex.gifId;
  return `
    <div class="wk-ex-row" data-gif-id="${esc(ex.gifId || '')}">
      <div class="wk-ex-main">
        <input class="ex-name wk-in" type="text" value="${esc(ex.name || '')}" placeholder="${esc(t('exercise'))}" style="flex:1;min-width:0">
        <select class="ex-group wk-in" style="max-width:130px">${opts}</select>
        <button type="button" class="btn btn-danger btn-sm" style="padding:8px 10px;flex-shrink:0"
          onclick="this.closest('.wk-ex-row').remove()">✕</button>
      </div>
      <div class="wk-ex-targets wk-ex-targets-lbl">
        <span>${esc(t('sets'))}</span><span>${esc(t('reps'))}</span><span>${esc(t('load'))}</span>
      </div>
      <div class="wk-ex-targets" style="margin-top:2px">
        <input class="ex-sets wk-in" type="number" min="0" inputmode="numeric" value="${esc(ex.sets || '')}"
          placeholder="${esc(t('sets'))}" aria-label="${esc(t('sets'))}">
        <input class="ex-reps wk-in" type="text" inputmode="numeric" value="${esc(ex.reps || '')}"
          placeholder="${esc(t('reps'))}" aria-label="${esc(t('reps'))}">
        <input class="ex-load wk-in" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(ex.load || '')}"
          placeholder="${esc(t('load'))}" aria-label="${esc(t('load'))}">
      </div>
      <details class="wk-ex-media"${hasMedia ? ' open' : ''}>
        <summary>${t('mediaSection')}</summary>
        <div class="form-group mt-8">
          <label>${t('videoLink')}</label>
          <input class="ex-video" type="url" inputmode="url" value="${esc(ex.videoUrl || '')}"
            placeholder="https://youtube.com/watch?v=…">
        </div>
        <div class="form-group mt-8">
          <label>${t('gifLabel')}</label>
          <input class="ex-gif-url" type="url" inputmode="url" value="${esc(ex.gifUrl || '')}"
            placeholder="${esc(t('gifUrlPh'))}">
          <div class="gif-upload-row">
            <label class="btn btn-secondary btn-sm" style="cursor:pointer">${t('gifUpload')}
              <input type="file" accept="image/gif,.gif" hidden onchange="wkGifFileChosen(this)">
            </label>
            <span class="text-dim text-xs">${t('gifLimit')}</span>
          </div>
          <div class="ex-gif-preview">${wkGifPreviewHtml(ex.gifId)}</div>
        </div>
      </details>
    </div>`;
}

function wkAddExRow() {
  const cats   = getCustomCats();
  const groups = [...t('muscleGroups'), ...cats.exercise];
  const wrap   = document.createElement('div');
  wrap.innerHTML = wkExRowHtml({ muscleGroup: groups[0] }, groups);
  const row = wrap.firstElementChild;
  document.getElementById('tpl-ex-list').appendChild(row);
  row.querySelector('.ex-name')?.focus();
}

async function wkGifFileChosen(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const row = input.closest('.wk-ex-row');
  if (file.size > GIF_MAX_BYTES) { alert(t('gifTooBig')); return; }
  try {
    const buf = await file.arrayBuffer();
    const sig = String.fromCharCode(...new Uint8Array(buf.slice(0, 4)));
    if (sig !== 'GIF8') { alert(t('gifInvalid')); return; }
    const id = 'gif_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    await MediaDB.put(id, new Blob([buf], { type: 'image/gif' }));
    row.dataset.gifId = id;
    const prev = row.querySelector('.ex-gif-preview');
    prev.innerHTML = wkGifPreviewHtml(id);
    hydrateGifs(prev);
  } catch (e) {
    console.warn(e);
    alert(t('gifStoreError'));
  }
}

function wkGifRemove(btn) {
  const row = btn.closest('.wk-ex-row');
  row.dataset.gifId = '';
  row.querySelector('.ex-gif-preview').innerHTML = '';
}

function wkSavePlan() {
  const name = document.getElementById('tpl-name').value.trim();
  if (!name) { alert(t('planNameRequired')); return; }
  const rows = [...document.querySelectorAll('#tpl-ex-list .wk-ex-row')];
  const exercises = [];
  for (const row of rows) {
    const exName = row.querySelector('.ex-name').value.trim();
    if (!exName) continue;
    const ex = { name: exName, muscleGroup: row.querySelector('.ex-group').value };
    const sets = row.querySelector('.ex-sets').value.trim();
    const reps = row.querySelector('.ex-reps').value.trim();
    const load = row.querySelector('.ex-load').value.trim();
    if (sets) ex.sets = parseInt(sets, 10) || '';
    if (reps) ex.reps = reps;
    if (load) ex.load = parseFloat(load) || '';
    const vRaw = row.querySelector('.ex-video').value.trim();
    const gRaw = row.querySelector('.ex-gif-url').value.trim();
    const v = safeUrl(vRaw), g = safeUrl(gRaw);
    if ((vRaw && !v) || (gRaw && !g)) {
      alert(`${t('invalidUrl')}\n\n${exName}`);
      row.querySelector('details').open = true;
      row.querySelector(vRaw && !v ? '.ex-video' : '.ex-gif-url').focus();
      return;
    }
    if (v) ex.videoUrl = v;
    if (g) ex.gifUrl = g;
    if (row.dataset.gifId) ex.gifId = row.dataset.gifId;
    Object.keys(ex).forEach(k => ex[k] === '' && delete ex[k]);
    exercises.push(ex);
  }

  const tpls = getWorkoutTemplates();
  if (wkEditId) {
    const idx = tpls.findIndex(tp => tp.id === wkEditId);
    if (idx >= 0) tpls[idx] = { ...tpls[idx], name, exercises };
    wkEditId = null;
  } else {
    tpls.push({ id: 'tpl_' + Date.now(), name, exercises });
  }
  DB.set('wt_templates', tpls);
  renderWorkouts();
  mediaGC();
}

function wkEditPlan(id)   { wkEditId = id; wkView = 'planos'; renderWorkouts(); }

function wkDeletePlan(id) {
  if (!confirm(t('confirmDeletePlan'))) return;
  DB.set('wt_templates', getWorkoutTemplates().filter(tp => tp.id !== id));
  if (wkEditId === id) wkEditId = null;
  renderWorkouts();
  mediaGC();
}

// Cria o rascunho de sessão a partir do plano (séries-alvo viram linhas com placeholder)
function wkMakeDraft(tpl, date) {
  return {
    templateId: tpl.id, templateName: tpl.name, date,
    exercises: (tpl.exercises || []).map(ex => {
      const n = Math.min(Math.max(parseInt(ex.sets, 10) || 1, 1), 20);
      return {
        name: ex.name, muscleGroup: ex.muscleGroup,
        targetReps: ex.reps || '', targetLoad: ex.load || '',
        videoUrl: ex.videoUrl || '', gifUrl: ex.gifUrl || '', gifId: ex.gifId || '',
        sets: Array.from({ length: n }, () => ({ reps: '', load: '' })),
      };
    }),
  };
}

function wkStartSession(templateId) {
  const tpl = getWorkoutTemplates().find(tp => tp.id === templateId);
  if (!tpl) return;
  wkDraft = wkMakeDraft(tpl, todayKey());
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
        <div class="card-title">${t('startSessionTitle')}</div>
        ${!tpls.length ? `
          <p class="text-dim text-sm mb-8">${t('needPlanFirst')}</p>
          <button class="btn btn-primary btn-sm" onclick="wkView='planos';renderWorkouts()">
            ${t('createPlanShort')}
          </button>` : `
          <div class="form-group mb-8">
            <label>${t('workoutPlan')}</label>
            <select id="reg-tpl">
              ${tpls.map(tp => `<option value="${esc(tp.id)}">${esc(tp.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group mb-12">
            <label>${t('date')}</label>
            <input id="reg-date" type="date" value="${todayKey()}">
          </div>
          <button class="btn btn-primary btn-full" onclick="wkInitDraft()">${t('startBtn')}</button>`}
      </div>`;
    return;
  }

  // Sessão activa
  const totalSets = wkDraft.exercises.reduce((a, e) => a + e.sets.length, 0);

  document.getElementById('wk-content').innerHTML = `
    <div class="card" style="border-color:var(--green-dim)">
      <div class="flex-between">
        <div>
          <div style="font-size:1.05rem;font-weight:800;color:var(--green)">${esc(wkDraft.templateName)}</div>
          <div class="text-dim text-xs">${wkDraft.date}</div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="wkDraft=null;renderWorkouts()">✕ ${t('cancel')}</button>
      </div>
    </div>

    ${wkDraft.exercises.map((ex, ei) => `
      <div class="card" id="wk-ex-${ei}">
        <div class="flex-between mb-10">
          <div>
            <div style="font-weight:700;font-size:.95rem">${esc(ex.name)}</div>
            <span class="badge badge-green" style="margin-top:4px">${esc(ex.muscleGroup)}</span>
          </div>
          <button class="btn btn-primary btn-sm" onclick="wkAddSet(${ei})">${t('addSet')}</button>
        </div>
        ${exMediaHtml(ex)}
        <div class="set-header">
          <span>#</span><span>${t('reps')}</span><span>${t('load')}</span><span></span>
        </div>
        ${ex.sets.map((set, si) => `
          <div class="set-grid">
            <div class="set-num">${si + 1}</div>
            <input class="set-input" type="number" min="1" value="${esc(set.reps)}" placeholder="${esc(ex.targetReps || '—')}"
              onchange="wkDraft.exercises[${ei}].sets[${si}].reps=this.value">
            <input class="set-input load" type="number" min="0" step="0.5" value="${esc(set.load)}" placeholder="${esc(ex.targetLoad || '—')}"
              onchange="wkDraft.exercises[${ei}].sets[${si}].load=this.value">
            <button class="btn btn-danger btn-sm" style="padding:6px 9px"
              onclick="wkRemoveSet(${ei},${si})">✕</button>
          </div>`).join('')}
      </div>`).join('')}

    <button class="btn btn-primary btn-full mt-8"
      style="font-size:.95rem;padding:14px;letter-spacing:.3px"
      onclick="wkSaveSession()">
      ${t('saveSession')} · ${plural(totalSets,'setLc','setsLc')}
    </button>
  `;
  hydrateGifs(document.getElementById('wk-content'));
}

function wkInitDraft() {
  const tplId = document.getElementById('reg-tpl').value;
  const date  = document.getElementById('reg-date').value || todayKey();
  const tpl   = getWorkoutTemplates().find(tp => tp.id === tplId);
  if (!tpl) return;
  wkDraft = wkMakeDraft(tpl, date);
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
  if (!session.exercises.length) { alert(t('needOneSet')); return; }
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
            <div class="flex-between mb-8 gap-8">
              <div style="min-width:0">
                <div style="font-weight:800;color:var(--green);overflow-wrap:anywhere">${esc(s.templateName)}</div>
                <div class="text-dim text-xs">${plural(s.exercises?.length||0,'exerciseLc','exercisesLc')} · ${plural(totalSets,'setLc','setsLc')}</div>
              </div>
              <div class="flex gap-8" style="flex-shrink:0">
                <button class="btn btn-secondary btn-sm" onclick="wkExportSessionPdf('${esc(s.id)}')"
                  title="${esc(t('exportPdf'))}" aria-label="${esc(t('exportPdf'))}">📄 PDF</button>
                <button class="btn btn-danger btn-sm" onclick="wkDeleteSession('${esc(s.id)}')">✕</button>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px">
              ${muscles.map(g => `<span class="badge badge-green">${esc(g)}</span>`).join('')}
            </div>
            ${(s.exercises||[]).map(ex => `
              <div style="margin-bottom:10px">
                <div style="font-weight:600;font-size:.85rem;margin-bottom:6px">${esc(ex.name)}</div>
                <div style="display:flex;flex-wrap:wrap;gap:5px">
                  ${(ex.sets||[]).map((set, si) => `
                    <span style="background:var(--bg3);border:1px solid var(--border);
                                 border-radius:6px;padding:4px 10px;font-size:.78rem">
                      <span class="text-dim">${si+1}.</span>
                      ${set.reps} ${t('repsLc')}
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
  if (!confirm(t('confirmDeleteSession'))) return;
  DB.set('wt_sessions', getWorkoutSessions().filter(s => s.id !== id));
  renderWorkouts(); renderDashboard();
}

// ─────────────────────────────────────────
// Sub-aba: EVOLUÇÃO DE CARGA
// Agrupa por nome (ignora maiúsculas/espaços extras), inclui sessões e
// registros antigos de treino individual.
// ─────────────────────────────────────────
function wkEvoGroups() {
  const groups = {};
  const add = (rawName, date, maxLoad, volume) => {
    const key = normExName(rawName);
    if (!key || !date) return;
    const g = groups[key] || (groups[key] = { key, name: cleanExName(rawName), nameDate: '', byDate: {} });
    if (date >= g.nameDate) { g.name = cleanExName(rawName); g.nameDate = date; }
    const e = g.byDate[date] || (g.byDate[date] = { date, maxLoad: 0, volume: 0 });
    e.maxLoad = Math.max(e.maxLoad, maxLoad);
    e.volume += volume;
  };
  getWorkoutSessions().forEach(s => (s.exercises || []).forEach(ex => {
    if (!ex.sets?.length) return;
    const loads = ex.sets.map(st => parseFloat(st.load) || 0);
    const vol   = ex.sets.reduce((a, st) => a + (parseFloat(st.reps) || 0) * (parseFloat(st.load) || 0), 0);
    add(ex.name, s.date, Math.max(...loads), vol);
  }));
  getWorkouts().forEach(w => {   // backward compat
    if (!w?.exercise) return;
    const load = parseFloat(w.load) || 0;
    add(w.exercise, String(w.date || '').slice(0, 10), load,
        (parseFloat(w.sets) || 0) * (parseFloat(w.reps) || 0) * load);
  });
  // Rótulo: prefere a grafia usada nos planos; senão, a do registro mais recente
  const tplNames = {};
  getWorkoutTemplates().forEach(tp => (tp.exercises || []).forEach(ex => {
    const k = normExName(ex.name);
    if (k && !tplNames[k]) tplNames[k] = cleanExName(ex.name);
  }));
  return Object.values(groups)
    .map(g => ({ key: g.key, name: tplNames[g.key] || g.name,
                 points: Object.values(g.byDate).sort((a, b) => a.date.localeCompare(b.date)) }))
    .sort((a, b) => a.name.localeCompare(b.name, appLocale()));
}

function evoSinceLabel(iso) {
  const d = new Date(iso + 'T00:00:00');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(appLocale(), sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

function wkEvoSummary(pts) {
  const first = pts[0], last = pts[pts.length - 1];
  let pr = pts[0];
  pts.forEach(p => { if (p.maxLoad > pr.maxLoad) pr = p; });
  const diff = Math.round((last.maxLoad - first.maxLoad) * 10) / 10;
  return { first, last, pr, diff };
}

function renderWkEvolucao() {
  const groups = wkEvoGroups();
  if (!groups.some(g => g.key === wkEvoName)) wkEvoName = groups[0]?.key || '';
  const g = groups.find(x => x.key === wkEvoName);

  let statsHtml = '';
  if (g) {
    const { first, last, pr, diff } = wkEvoSummary(g.points);
    const multi = g.points.length > 1;
    const sign  = diff > 0 ? '+' : diff < 0 ? '−' : '±';
    const cls   = diff > 0 ? 'up' : diff < 0 ? 'down' : '';
    const diffTxt = `${sign}${fmtNum(Math.abs(diff))}kg`;
    statsHtml = `
      <div class="evo-headline ${cls}">
        ${multi ? `${diff >= 0 ? '📈' : '📉'} ${esc(tf('evoSince', { diff: diffTxt, date: evoSinceLabel(first.date) }))}`
                : `<span class="text-dim text-sm">${t('evoOneRecord')}</span>`}
      </div>
      <div class="evo-stats">
        <div class="stat-card">
          <div class="stat-value">${fmtNum(last.maxLoad)}<span style="font-size:.7rem">kg</span></div>
          <div class="stat-label">${t('evoLast')}</div>
          <div class="text-dim text-xs">${fmtDate(last.date)}</div>
        </div>
        <div class="stat-card evo-pr">
          <div class="stat-value gold">🏆 ${fmtNum(pr.maxLoad)}<span style="font-size:.7rem">kg</span></div>
          <div class="stat-label">${t('evoRecord')}</div>
          <div class="text-dim text-xs">${fmtDate(pr.date)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-value ${diff < 0 ? 'red' : ''}">${multi ? diffTxt : '—'}</div>
          <div class="stat-label">${t('evoSinceFirst')}</div>
          <div class="text-dim text-xs">${fmtDate(first.date)}</div>
        </div>
      </div>
      <p class="text-dim text-xs mt-8" style="text-align:right">${plural(g.points.length,'evoRecordLc','evoRecords')}</p>`;
  }

  document.getElementById('wk-content').innerHTML = `
    <div class="card">
      <div class="card-title">📈 ${t('evoTitle')}</div>
      ${!groups.length ? `<p class="text-dim text-sm" style="text-align:center;padding:16px">${t('noData')}</p>` : `
        <div class="form-group mb-12">
          <label>${t('exercise')}</label>
          <select onchange="wkEvoName=this.value;renderWkEvolucao()">
            ${groups.map(x => `<option value="${esc(x.key)}"${x.key === wkEvoName ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}
          </select>
        </div>
        ${statsHtml}
        <div class="chart-wrap"><canvas id="chart-evo"></canvas></div>
      `}
    </div>
  `;

  if (g) wkBuildEvoChart(g.points);
}

function wkBuildEvoChart(pts) {
  destroyChart('chart-evo');
  const el = document.getElementById('chart-evo');
  if (!el || !pts.length || typeof Chart === 'undefined') return;
  const prIdx = pts.reduce((best, p, i) => p.maxLoad > pts[best].maxLoad ? i : best, 0);
  const hasVolume = pts.some(p => p.volume > 0);

  const datasets = [{
    label: t('evoMaxLoad'),
    data: pts.map(p => p.maxLoad),
    borderColor: '#00E676', backgroundColor: 'rgba(0,230,118,0.12)',
    borderWidth: 2.5, tension: 0.3, fill: true, yAxisID: 'y',
    pointBackgroundColor: pts.map((_, i) => i === prIdx ? '#FFD700' : '#00E676'),
    pointBorderColor:     pts.map((_, i) => i === prIdx ? '#FFD700' : '#00E676'),
    pointRadius:          pts.map((_, i) => i === prIdx ? 8 : 4),
    pointHoverRadius:     pts.map((_, i) => i === prIdx ? 10 : 6),
  }];
  if (hasVolume) datasets.push({
    label: t('evoVolume'),
    data: pts.map(p => p.volume),
    borderColor: '#42a5f5', backgroundColor: 'transparent',
    borderWidth: 1.5, pointBackgroundColor: '#42a5f5', pointRadius: 3,
    tension: 0.3, borderDash: [5, 4], yAxisID: 'y1',
  });

  CHARTS['chart-evo'] = new Chart(el, {
    type: 'line',
    data: { labels: pts.map(p => fmtDate(p.date)), datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: true, labels: { color: '#E8F0FE', font: { size: 10 } } },
        tooltip: {
          backgroundColor:'#0D1321', borderColor:'#1E2D40', borderWidth:1,
          titleColor:'#00E676', bodyColor:'#E8F0FE',
          callbacks: {
            label: ctx => `${ctx.dataset.label}: ${fmtNum(ctx.parsed.y)}`
              + (ctx.datasetIndex === 0 && ctx.dataIndex === prIdx ? ` 🏆 ${t('evoRecord')}` : ''),
          },
        },
      },
      scales: {
        x:  { ticks:{ color:'#8899AA', font:{size:10} }, grid:{ color:'#1E2D40' } },
        y:  { ticks:{ color:'#00E676', font:{size:10} }, grid:{ color:'#1E2D40' }, beginAtZero: false,
              position:'left', title:{ display:true, text:'kg', color:'#00E676', font:{size:10} } },
        ...(hasVolume ? { y1: { ticks:{ color:'#42a5f5', font:{size:10} }, grid:{ display:false },
              position:'right', title:{ display:true, text:'vol', color:'#42a5f5', font:{size:10} } } } : {}),
      },
    },
  });
}

// ─────────────────────────────────────────
// Exportar treino em PDF (jsPDF local → funciona offline)
// ─────────────────────────────────────────
let _jsPDFPromise = null;
function loadJsPDF() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (!_jsPDFPromise) {
    _jsPDFPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'vendor/jspdf.umd.min.js?v=6';
      s.onload  = () => window.jspdf?.jsPDF ? res(window.jspdf.jsPDF) : rej(new Error('jsPDF'));
      s.onerror = () => rej(new Error('jsPDF load'));
      document.head.appendChild(s);
    });
    _jsPDFPromise.catch(() => { _jsPDFPromise = null; });
  }
  return _jsPDFPromise;
}

// Última sessão registrada de um exercício (por nome normalizado)
function wkLastSessionEx(name) {
  const key = normExName(name);
  for (const s of getWorkoutSessions()) {
    const ex = (s.exercises || []).find(e => normExName(e.name) === key && e.sets?.length);
    if (ex) return ex;
  }
  return null;
}

function wkFindExMedia(name, templateId) {
  const key = normExName(name);
  const tpls = getWorkoutTemplates();
  const ordered = [...tpls.filter(tp => tp.id === templateId), ...tpls.filter(tp => tp.id !== templateId)];
  for (const tp of ordered) {
    const ex = (tp.exercises || []).find(e => normExName(e.name) === key && e.videoUrl);
    if (ex) return ex.videoUrl;
  }
  return '';
}

function pdfSlug(s) {
  return String(s || 'treino').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'treino';
}

function wkPdfRowsFromPlan(tpl) {
  return (tpl.exercises || []).map(ex => {
    const last = (!ex.sets || !ex.reps || !ex.load) ? wkLastSessionEx(ex.name) : null;
    const lastReps  = last ? [...new Set(last.sets.map(s => s.reps).filter(Boolean))].join('/') : '';
    const lastLoad  = last ? Math.max(...last.sets.map(s => parseFloat(s.load) || 0)) : 0;
    return {
      name:  ex.name,
      group: ex.muscleGroup || '',
      sets:  ex.sets ? String(ex.sets) : (last ? String(last.sets.length) : ''),
      reps:  ex.reps ? String(ex.reps) : lastReps,
      load:  ex.load ? `${fmtNum(ex.load)} kg` : (lastLoad ? `${fmtNum(lastLoad)} kg` : ''),
      video: safeUrl(ex.videoUrl),
    };
  });
}

function wkPdfRowsFromSession(s) {
  return (s.exercises || []).map(ex => {
    const loads = (ex.sets || []).map(st => parseFloat(st.load) || 0);
    return {
      name:  ex.name,
      group: ex.muscleGroup || '',
      sets:  String(ex.sets?.length || ''),
      reps:  (ex.sets || []).map(st => st.reps || 0).join(' / '),
      load:  loads.some(Boolean) ? loads.map(fmtNum).join(' / ') + ' kg' : '',
      video: safeUrl(wkFindExMedia(ex.name, s.templateId)),
    };
  });
}

// Desenha o PDF com o visual da marca. Não depende do DOM (testável).
function buildWorkoutPdf(JsPDF, { title, subtitle, rows }) {
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  const W = 210, H = 297, M = 14, FOOT = 18;
  const C = { bg:[8,12,20], bg2:[13,19,33], green:[0,230,118], link:[0,150,80], gold:[255,215,0],
              text:[20,28,40], dim:[110,124,140], row:[243,247,250], line:[220,228,236], white:[232,240,254] };
  const fill = c => doc.setFillColor(...c), color = c => doc.setTextColor(...c);
  const cols = [
    { k:'n',     x: M,       w: 8,  label: '#' },
    { k:'name',  x: M + 8,   w: 60, label: t('exercise') },
    { k:'group', x: M + 68,  w: 38, label: t('muscleGroup') },
    { k:'sets',  x: M + 106, w: 18, label: t('sets'),  c: true },
    { k:'reps',  x: M + 124, w: 24, label: t('reps'),  c: true },
    { k:'load',  x: M + 148, w: 34, label: t('load'),  c: true },
  ];

  function header(compact) {
    const h = compact ? 16 : 36;
    fill(C.bg); doc.rect(0, 0, W, h, 'F');
    fill(C.gold); doc.rect(0, h, W, 1, 'F');
    if (compact) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); color(C.green);
      doc.text('Treino & Dieta', M, 10.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); color(C.dim);
      doc.text(String(title).slice(0, 60), W - M, 10.5, { align: 'right' });
      return h + 8;
    }
    // Marca: quadrado verde com "T&D"
    fill(C.green); doc.roundedRect(M, 9, 18, 18, 3, 3, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); color(C.bg);
    doc.text('T&D', M + 9, 19.4, { align: 'center' });
    doc.setFontSize(21); color(C.green);
    doc.text('Treino & Dieta', M + 24, 18.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); color(C.dim);
    doc.text(t('brandTagline'), M + 24, 25);
    doc.setFontSize(8.5);
    doc.text(new Date().toLocaleDateString(appLocale()), W - M, 18.5, { align: 'right' });
    return h + 12;
  }

  function tableHeader(y) {
    fill(C.bg2); doc.rect(M, y, W - 2 * M, 8, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); color(C.green);
    cols.forEach(c => {
      const lbl = String(c.label).toUpperCase();
      doc.text(lbl, c.c ? c.x + c.w / 2 : c.x + 2, y + 5.3, c.c ? { align: 'center' } : undefined);
    });
    return y + 8;
  }

  let y = header(false);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); color(C.text);
  const titleLines = doc.splitTextToSize(String(title), W - 2 * M);
  doc.text(titleLines, M, y);
  y += titleLines.length * 6.5;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); color(C.dim);
  doc.text(subtitle, M, y);
  y += 6;
  y = tableHeader(y);

  if (!rows.length) {
    doc.setFontSize(10); color(C.dim);
    doc.text(t('noData'), M + 2, y + 8);
  }

  rows.forEach((r, i) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
    const nameLines = doc.splitTextToSize(String(r.name || '—'), cols[1].w - 3);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    const groupLines = doc.splitTextToSize(String(r.group || '—'), cols[2].w - 3);
    const repsLines  = doc.splitTextToSize(String(r.reps || '—'), cols[4].w - 2);
    const loadLines  = doc.splitTextToSize(String(r.load || '—'), cols[5].w - 2);
    doc.setFontSize(7.5);
    const vidLines   = r.video ? doc.splitTextToSize(`${t('video')}: ${r.video}`, W - 2 * M - 12) : [];
    const lines = Math.max(nameLines.length, groupLines.length, repsLines.length, loadLines.length);
    const rowH  = 5 + lines * 4.2 + (vidLines.length ? vidLines.length * 3.6 + 1.5 : 0) + 1.5;

    if (y + rowH > H - FOOT - 4) { doc.addPage(); y = tableHeader(header(true)); }

    if (i % 2 === 0) { fill(C.row); doc.rect(M, y, W - 2 * M, rowH, 'F'); }
    fill(C.green); doc.rect(M, y, 1, rowH, 'F');
    doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.line(M, y + rowH, W - M, y + rowH);

    const ty = y + 5.5;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); color(C.dim);
    doc.text(String(i + 1), cols[0].x + 3, ty);
    doc.setFontSize(9.5); color(C.text);
    doc.text(nameLines, cols[1].x + 2, ty, { lineHeightFactor: 1.25 });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); color(C.dim);
    doc.text(groupLines, cols[2].x + 2, ty, { lineHeightFactor: 1.25 });
    color(C.text);
    doc.setFont('helvetica', 'bold');
    doc.text(String(r.sets || '—'), cols[3].x + cols[3].w / 2, ty, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(repsLines, cols[4].x + cols[4].w / 2, ty, { align: 'center', lineHeightFactor: 1.25 });
    doc.setFont('helvetica', 'bold'); color(C.link);
    doc.text(loadLines, cols[5].x + cols[5].w / 2, ty, { align: 'center', lineHeightFactor: 1.25 });

    if (vidLines.length) {
      const vy = y + 5 + lines * 4.2 + 1;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); color(C.link);
      doc.text(vidLines, cols[1].x + 2, vy, { lineHeightFactor: 1.2 });
      doc.link(cols[1].x + 2, vy - 3, W - 2 * M - 12, vidLines.length * 3.6 + 1, { url: r.video });
    }
    y += rowH;
  });

  // Rodapé em todas as páginas
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    fill(C.bg); doc.rect(0, H - FOOT + 4, W, FOOT - 4, 'F');
    fill(C.green); doc.rect(0, H - FOOT + 4, W, 0.8, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); color(C.white);
    doc.text(t('footer'), M, H - 6.5);
    color(C.dim);
    doc.text(`${p}/${pages}`, W - M, H - 6.5, { align: 'right' });
  }
  return doc;
}

async function wkExportPdf(title, subtitle, rows, filename) {
  try {
    const JsPDF = await loadJsPDF();
    const doc = buildWorkoutPdf(JsPDF, { title, subtitle, rows });
    doc.save(filename);
  } catch (e) {
    console.warn(e);
    alert(t('pdfError'));
  }
}

function wkExportPlanPdf(id) {
  const tpl = getWorkoutTemplates().find(tp => tp.id === id);
  if (!tpl) return;
  const rows = wkPdfRowsFromPlan(tpl);
  const sub  = `${plural(rows.length,'exerciseLc','pdfExercises')} · ${t('pdfGenerated')} ${new Date().toLocaleDateString(appLocale())}`;
  wkExportPdf(tpl.name, sub, rows, `treino-${pdfSlug(tpl.name)}-${todayKey()}.pdf`);
}

function wkExportSessionPdf(id) {
  const s = getWorkoutSessions().find(x => x.id === id);
  if (!s) return;
  const rows = wkPdfRowsFromSession(s);
  const d    = new Date(s.date + 'T00:00:00').toLocaleDateString(appLocale());
  const sub  = `${t('pdfSession')} ${d} · ${plural(rows.length,'exerciseLc','pdfExercises')}`;
  wkExportPdf(s.templateName, sub, rows, `treino-${pdfSlug(s.templateName)}-${s.date}.pdf`);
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
          <input id="m-food" type="text" placeholder="${esc(t('mealFoodPh'))}">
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
        <div class="list-item-sub mt-8">${t('macroP')}:${m.protein||0}g · ${t('macroC')}:${m.carbs||0}g · ${t('macroF')}:${m.fat||0}g</div>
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
      <div class="card-title">📋 ${t('historyTitle')}</div>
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
      <p class="text-sm text-dim mb-8">${water} / ${goals.water} ${t('waterGoal')} ${t('water').toLowerCase()}</p>
      <div class="water-track">${glasses}</div>
      <div class="flex gap-8 mt-12">
        <button class="btn btn-secondary btn-sm" onclick="setWater(Math.max(0, ${water}-1))">−</button>
        <button class="btn btn-primary btn-sm" onclick="setWater(Math.min(${goals.water+4}, ${water}+1))">${t('addGlass')}</button>
        <button class="btn btn-secondary btn-sm" onclick="setWater(0)">${t('reset')}</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">😴 ${t('sleep')} — ${todayKey()}</div>
      <p class="text-sm text-dim mb-8">${sleep} / ${goals.sleep} ${t('sleepHours')}</p>
      <div class="sleep-stars">${stars}</div>
      <div class="flex gap-8 mt-12">
        <button class="btn btn-secondary btn-sm" onclick="setSleep(Math.max(0, ${sleep}-1))">−1h</button>
        <button class="btn btn-primary btn-sm" onclick="setSleep(Math.min(24, ${sleep}+1))">+1h</button>
        <button class="btn btn-secondary btn-sm" onclick="setSleep(0)">${t('reset')}</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title">📊 ${t('weeklyHistory')}</div>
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
      <div class="card-title">💾 ${t('backupTitle')}</div>
      <p class="text-sm text-dim mb-8">${t('backupGoalsDesc')}</p>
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
  alert(t('savedOk'));
}

async function exportMediaData() {
  const out = {};
  try {
    for (const id of await MediaDB.keys()) {
      const blob = await MediaDB.get(id);
      if (!blob) continue;
      out[id] = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result); r.onerror = () => rej(r.error);
        r.readAsDataURL(blob);
      });
    }
  } catch (e) { console.warn('exportMediaData', e); }
  return out;
}

async function importMediaData(media) {
  if (!media || typeof media !== 'object') return;
  for (const [id, dataUrl] of Object.entries(media)) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
    try { await MediaDB.put(id, await (await fetch(dataUrl)).blob()); }
    catch (e) { console.warn('importMediaData', id, e); }
  }
}

async function exportData() {
  const data = {
    workouts:       getWorkouts(),
    wt_templates:   getWorkoutTemplates(),
    wt_sessions:    getWorkoutSessions(),
    meals:          getMeals(),
    weights:        getWeights(),
    daily:          getDaily(),
    goals:          getGoals(),
    customCats:     getCustomCats(),
    media:          await exportMediaData(),   // GIFs enviados (IndexedDB)
    appVersion:     'v3',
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
    reader.onload = async ev => {
      try {
        const d = JSON.parse(ev.target.result);
        // Valida que é um backup do app
        if (!d.exportedAt && !d.goals && !d.meals) {
          alert(t('importInvalid'));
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
        await importMediaData(d.media);
        alert(t('importOk'));
        location.reload();
      } catch {
        alert(t('importError'));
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
          label: t('chartWorkouts'), data: muscleEntries.map(([,v]) => v),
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
      <div class="card-title">${t('aboutApp')}</div>
      <p class="text-sm" style="line-height:1.7">
        ${t('aboutAppText')}<br><br>
        <span class="text-dim">${t('version')} ${APP_VERSION} · ${t('footer')}</span>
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

  /* ── conteúdo por idioma ── */
  const content = {
    'pt-br': {
      startTitle:  'Como começar',
      startSteps: [
        ['⚙️ Configure as Metas',     'Vá à aba <strong>Metas</strong> e defina o seu peso alvo, altura, metas calóricas e de macros.'],
        ['📋 Crie os Planos de Treino','Na aba <strong>Treinos → Planos</strong>, crie os seus treinos (ex: Treino A, Treino B) com os exercícios de cada um.'],
        ['➕ Registre a Primeira Sessão','Em <strong>Treinos → Registrar</strong>, selecione um plano, escolha a data e preencha séries, reps e carga.'],
        ['🍽️ Adicione Refeições',      'Na aba <strong>Refeições</strong>, registre o que comeu com calorias e macronutrientes.'],
        ['⚖️ Registre o Peso',          'Na aba <strong>Peso</strong>, adicione o seu peso regularmente para acompanhar a evolução e o IMC.'],
        ['💧 Acompanhe Água e Sono',   'Na aba <strong>Água & Sono</strong>, marque os copos de água e as horas dormidas diariamente.'],
        ['📊 Veja os Relatórios',      'Na aba <strong>Relatórios</strong> encontrará gráficos de evolução de peso, calorias vs meta e muito mais.'],
      ],
      tabsTitle: 'Guia das Abas',
      tabsData: [
        ['🏠', 'Dashboard',    'Visão geral do dia: peso atual, meta, calorias consumidas, macros, água, sono e resumo dos treinos e refeições recentes.'],
        ['🏋️', 'Treinos',      'Crie planos de treino com múltiplos exercícios, registre sessões com séries/reps/carga e acompanhe a evolução de carga ao longo do tempo.'],
        ['🍽️', 'Refeições',    'Registre os alimentos consumidos com calorias, proteína, carboidratos e gordura. Os totais do dia aparecem no Dashboard.'],
        ['⚖️', 'Peso',         'Histórico de peso com cálculo automático do IMC. Inclui gráfico de evolução semanal/mensal.'],
        ['💧', 'Água & Sono',  'Controle diário de hidratação (copos) e horas de sono. Toque nos copos para marcar e nas estrelas para registrar o sono.'],
        ['🎯', 'Metas',        'Configure todos os seus objetivos: peso alvo, altura, meta calórica, macros e metas de água e sono. Também contém o botão de exportar backup.'],
        ['📊', 'Relatórios',   'Gráficos detalhados: evolução do peso, calorias diárias vs meta, treinos por grupo muscular e distribuição de macros de hoje.'],
        ['🗂️', 'Categorias',   'Crie categorias personalizadas de alimentos e de exercícios que aparecerão nos formulários de registro.'],
        ['📱', 'Instalar',     'Instruções passo a passo para instalar o app na tela inicial do Android (Chrome) ou iOS (Safari) e usar offline.'],
        ['❓', 'Ajuda',        'Esta página — guia de uso, FAQ e informações de backup.'],
      ],
      faqTitle: 'Perguntas Frequentes',
      faqs: [
        ['Os dados somem se fechar o app?',
         'Não. Todos os dados ficam salvos no <strong>localStorage</strong> do seu navegador/dispositivo. Fechar o app, desligar o celular ou reiniciar o navegador <em>não</em> apaga os seus dados. Os dados só desaparecem se limpar manualmente os dados do site nas configurações do navegador.'],
        ['Funciona sem internet?',
         'Sim, 100% offline. Após a primeira abertura, o app instala um Service Worker que salva todos os arquivos em cache. Você pode usar o app completamente sem conexão com a internet.'],
        ['Os dados ficam na nuvem ou no meu dispositivo?',
         'Apenas no seu dispositivo. Não existe servidor, não existe conta, não existe sincronização. Os dados estão exclusivamente no localStorage do navegador onde o app foi aberto.'],
        ['Se mudar de navegador ou dispositivo, perco os dados?',
         'Sim, porque cada navegador tem o seu próprio localStorage. Para transferir dados, use a função <strong>Exportar JSON</strong> (aba Metas) para criar um backup e depois <strong>Importar</strong> (aba Ajuda) no novo navegador/dispositivo.'],
        ['Posso instalar o app no iPhone?',
         'Sim. Abra o app no <strong>Safari</strong> (obrigatório no iOS), toque no ícone de compartilhamento (⎙) e selecione "Adicionar à Tela de Início". O app ficará como ícone na tela inicial.'],
        ['Como adiciono os meus próprios grupos musculares ou categorias de alimentos?',
         'Vá à aba <strong>Categorias</strong> e adicione as suas categorias personalizadas. Elas aparecerão automaticamente nos formulários de treino e refeições.'],
        ['Como adiciono vídeo ou GIF a um exercício?',
         'Em <strong>Treinos → Planos</strong>, ao adicionar ou editar um exercício, toque em <strong>🎬 Vídeo / GIF</strong>. Cole o link do vídeo (YouTube ou qualquer site) e, se quiser, a URL de um GIF ou envie um GIF do aparelho (até 2MB — fica salvo no próprio aparelho, no IndexedDB). Na lista de planos aparece o botão <strong>▶ Ver execução</strong> e a prévia do GIF. Sem internet, GIFs por link mostram um aviso; GIFs enviados continuam a aparecer.'],
        ['Como vejo a evolução de carga de um exercício?',
         'Em <strong>Treinos → Evolução</strong>, escolha o exercício para ver o gráfico da carga máxima ao longo do tempo, o recorde pessoal 🏆 e quanto evoluiu desde o primeiro registro. Nomes como "Supino Reto" e "supino  reto" são agrupados automaticamente.'],
        ['Como exporto um treino em PDF?',
         'Toque em <strong>📄 PDF</strong> num plano (Treinos → Planos) ou numa sessão (Treinos → Histórico). O PDF traz nome, grupo muscular, séries, reps, carga e link do vídeo de cada exercício — e é gerado no próprio aparelho, mesmo offline.'],
        ['Os dados do backup incluem os treinos e sessões?',
         'Sim. O arquivo JSON de backup inclui absolutamente tudo: planos de treino, sessões registradas, refeições, pesos, objetivos, categorias personalizadas e o histórico diário de água e sono.'],
        ['Como apagar todos os dados e começar do zero?',
         'Nas <strong>Configurações do Navegador → Privacidade → Dados de sites</strong>, procure "localhost" (ou o domínio onde o app está) e apague os dados. Ou manualmente pelo DevTools (F12 → Application → Local Storage → Clear).'],
      ],
      dataTitle: 'Sobre os Seus Dados',
      dataItems: [
        ['🔒', 'Privacidade total',       'Os seus dados ficam salvos <strong>apenas neste dispositivo e neste navegador</strong>. Não são enviados para nenhum servidor nem compartilhados com ninguém.'],
        ['⚠️', 'Cuidado com o cache',     'Se você limpar o cache ou os dados do navegador, <strong>os dados do app serão apagados permanentemente</strong>. Isso inclui "Limpar dados de navegação", "Limpar histórico" e reinstalar o navegador.'],
        ['📦', 'Faça backup regularmente','Use o botão <strong>Exportar JSON</strong> (aba Metas) regularmente para salvar uma cópia dos seus dados no dispositivo ou na nuvem (Google Drive, iCloud, etc.).'],
        ['📱', 'Trocar de dispositivo',   'Se trocar de celular ou computador, exporte o backup primeiro e depois importe-o em <strong>Ajuda → Importar Backup</strong> no novo dispositivo.'],
      ],
      backupTitle:    'Backup & Restauração',
      backupDesc:     'Exporte os seus dados regularmente para não os perder ao trocar de dispositivo ou limpar o navegador.',
      exportLabel:    '📦 Exportar Backup (JSON)',
      importLabel:    '📂 Importar Backup (JSON)',
      importWarning:  '⚠️ Importar substitui todos os dados atuais pelos do arquivo.',
      exportHint:     'Cria um arquivo <code>.json</code> com todos os dados do app.',
      importHint:     'Restaura todos os dados a partir de um arquivo de backup exportado por este app.',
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
        ['Como adiciono vídeo ou GIF a um exercício?',
         'Em <strong>Treinos → Planos</strong>, ao adicionar ou editar um exercício, toque em <strong>🎬 Vídeo / GIF</strong>. Cole a ligação do vídeo (YouTube ou qualquer site) e, se quiser, o URL de um GIF ou carregue um GIF do dispositivo (até 2 MB — fica guardado no próprio dispositivo, no IndexedDB). Na lista de planos aparece o botão <strong>▶ Ver execução</strong> e a pré-visualização do GIF. Sem internet, GIFs por ligação mostram um aviso; GIFs carregados continuam a aparecer.'],
        ['Como vejo a evolução de carga de um exercício?',
         'Em <strong>Treinos → Evolução</strong>, escolha o exercício para ver o gráfico da carga máxima ao longo do tempo, o recorde pessoal 🏆 e quanto evoluiu desde o primeiro registo. Nomes como "Supino Reto" e "supino  reto" são agrupados automaticamente.'],
        ['Como exporto um treino em PDF?',
         'Toque em <strong>📄 PDF</strong> num plano (Treinos → Planos) ou numa sessão (Treinos → Histórico). O PDF inclui nome, grupo muscular, séries, reps, carga e ligação do vídeo de cada exercício — e é gerado no próprio dispositivo, mesmo offline.'],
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
        ['How do I add a video or GIF to an exercise?',
         'In <strong>Workouts → Plans</strong>, when adding or editing an exercise, tap <strong>🎬 Video / GIF</strong>. Paste a video link (YouTube or any site) and, optionally, a GIF URL or upload a GIF from your device (up to 2MB — stored on the device itself, in IndexedDB). The plan list then shows a <strong>▶ Watch form</strong> button and a GIF preview. Offline, GIFs from links show a notice; uploaded GIFs keep working.'],
        ['How do I see the load progression of an exercise?',
         'In <strong>Workouts → Progress</strong>, pick an exercise to see a chart of its max load over time, your personal record 🏆 and how much you progressed since the first log. Names like "Bench Press" and "bench  press" are grouped automatically.'],
        ['How do I export a workout as PDF?',
         'Tap <strong>📄 PDF</strong> on a plan (Workouts → Plans) or on a session (Workouts → History). The PDF lists each exercise\'s name, muscle group, sets, reps, load and video link — and it is generated on your device, even offline.'],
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
          <div style="font-weight:700;font-size:.85rem;margin-bottom:4px">${t('helpExport')}</div>
          <p class="text-xs text-dim mb-8" style="line-height:1.6">${c.exportHint}</p>
          <button class="btn btn-gold btn-full" onclick="exportData()">${c.exportLabel}</button>
        </div>

        <div style="background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:14px">
          <div style="font-weight:700;font-size:.85rem;margin-bottom:4px">${t('helpImport')}</div>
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
            ${t('brandTagline')}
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
          <div class="text-xs text-dim">${t('version')} ${APP_VERSION} · 2026</div>
        </div>
        <span class="badge badge-green">100% Offline</span>
      </div>
      <p class="text-xs text-dim mt-8" style="line-height:1.7">
        ${t('authorDesc')}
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
  const active = document.querySelector('.tab-btn.active')?.id?.replace('tab-','') || 'dashboard';
  buildTabBar();
  buildFooter();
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
  applyStaticI18n();
}

// Textos que vivem no index.html (fora dos painéis renderizados)
function applyStaticI18n() {
  const lang = window.APP_LANG || 'pt-br';
  document.documentElement.lang = ({ 'pt-br':'pt-BR', 'pt-pt':'pt-PT', en:'en' })[lang] || 'pt-BR';
  const set = (id, prop, key) => { const el = document.getElementById(id); if (el) el[prop] = t(key); };
  set('brand-tagline',        'textContent', 'brandTagline');
  set('install-banner-title', 'textContent', 'installBannerTitle');
  set('install-banner-msg',   'textContent', 'installBannerMsg');
  set('install-banner-btn',   'textContent', 'installBtn');
  set('lang-select',          'title',       'langTitle');
  set('currency-select',      'title',       'currencyTitle');
  document.getElementById('tab-bar')?.setAttribute('aria-label', t('mainNav'));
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
