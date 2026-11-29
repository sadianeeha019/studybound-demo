import {countries, programs, demoProfile, fields, skillNames, defaultDocs, statuses} from './data.js';
import {parseCV, extractRequirements, assess, buildRoadmap, money, prettyDate} from './logic.js';

import {calendarEvent, deadlineConflict, exampleEmail, extractEmailTasks, suggestProgram, taskKinds} from './inbox.js';

import {api,createSync,readLocal,writeLocal} from './cloud.js';
import {createStudio,studioDefaults,syncLabel} from './studio.js';
import {applicationDates} from './planning.js';

const shapes = {
  studio:'<path d="M4 20V9m5 11V5m6 15v-8m5 8V7M3 20h18"/>',
  inbox:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  route:'<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10"/>',
  user:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  spark:'<path d="M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3L12 3Z"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  book:'<path d="M4 19V5a2 2 0 0 1 2-2h14v18H6a2 2 0 1 1 0-4h14"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  university:'<path d="m3 9 9-6 9 6H3zm2 11h14M7 10v7m5-7v7m5-7v7"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[name] || ''}</svg>`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const text = escape;
const checked = value => value ? 'checked' : '';
const selected = value => value ? 'selected' : '';
const dateText = value => value ? prettyDate(value) : 'Check official page';
const safeUrl = value => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};
const sourceLink = (label, url) => safeUrl(url) ? `<a href="${escape(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : '';
const storeKey = 'studybound-pages-demo-v1';
const baseState = () => ({profile:{},applications:{},custom:[],roadmap:{},target:'',demo:false,inbox:[],studio:studioDefaults()});
const restore = raw => ({...baseState(),...raw,studio:{...studioDefaults(),...raw?.studio}});
let legacy = readLocal(storeKey);
let state = baseState();
let session = null;
let accountReady = false;
const offlineGuest = true;
let catalog = {};
const sync = createSync(refreshSyncStatus);
let country = '';
let compare = new Set();
let toastTimer;
let inboxDraft = '';
let drafts = [];
const prepSteps = [['format','Confirm the format, time zone and meeting link'], ['examples','Prepare two relevant project or experience examples'], ['questions','Prepare questions for the interview panel']];
const view = document.querySelector('#view');
const dialog = document.querySelector('#dialog');
const today = () => new Intl.DateTimeFormat('sv-SE', {year:'numeric',month:'2-digit',day:'2-digit', timeZone:'Asia/Dhaka'}).format(new Date());
const allPrograms = () => [...programs.map(program=>({...program,...catalog[program.id]?.patch,checkedAt:catalog[program.id]?.checkedAt,pending:catalog[program.id]?.pending})), ...state.custom];
const lookup = id => allPrograms().find(program => program.id === id);
const getTarget = () => lookup(state.target) || (state.profile.field ? ranked()[0]?.program : undefined);
const roadmapKey = () => getTarget()?.id || 'general';
const trackCount = () => Object.keys(state.applications).length;
const ranked = (profile = state.profile) => allPrograms().map(program => ({program, fit:assess(program, profile, today())}))
  .sort((first, second) => second.fit.rank - first.fit.rank);
const roadmap = () => {
  const target = getTarget();
  if (!target) return buildRoadmap(null,state.profile);
  const dates = applicationDates(target,state.applications[target.id] || {});
  return buildRoadmap({...target,deadline:dates.application,documentDeadline:dates.document},state.profile);
};

function announce(message) {
  document.querySelector('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelector('#toast').textContent = '', 4400);
}
function refreshSyncStatus() {
  const summary = document.querySelector('[data-workspace-sync]');
  if (summary) summary.textContent = accountReady ? session || offlineGuest ? syncLabel(sync) : 'Workspace unavailable. Refresh to retry.' : 'Connecting workspace…';
  document.querySelectorAll('[data-sync-status]').forEach(item=>item.textContent = syncLabel(sync));
}
function save() {
  if (session) return sync.save(state);
  if (!offlineGuest) return false;
  legacy = structuredClone(state);
  return writeLocal(storeKey,legacy);
}
async function refreshCatalog() {
  if (!session) return;
  const {entries} = await api('catalog');
  catalog = Object.fromEntries(entries.map(item=>[item.programId,item]));
}
function discardLegacy() {
  legacy = null;
  writeLocal(storeKey,null);
}
function importLegacy() {
  if (!legacy) return;
  const existing = state;
  const source = restore(legacy);
  const tasks = new Map([...source.inbox,...existing.inbox].map(item=>[item.id,item]));
  state = {...source,...existing,profile:{...source.profile,...existing.profile},
    applications:{...source.applications,...existing.applications},
    custom:[...new Map([...source.custom,...existing.custom].map(item=>[item.id,item])).values()],
    roadmap:{...source.roadmap,...existing.roadmap},inbox:[...tasks.values()]};
  if (!Object.keys(existing.profile).length) state.demo = source.demo;
  update('Demo data added to your signed-in workspace.');
}
async function reloadWorkspace() {
  if (sync.status() === 'saving') throw new Error('Wait for the current save to finish.');
  state = restore(await sync.load());
  updateView('Loaded your cloud workspace.');
}
async function clearWorkspace() {
  if (sync.status() === 'saving') throw new Error('Wait for the current save to finish.');
  await api('workspace',{method:'DELETE',body:{confirmation:'DELETE'}});
  sync.reset();
  discardLegacy();
  inboxDraft = '';
  state = baseState();
  studio.clearCache();
  updateView('Workspace data removed.');
}
function updateView(message) {
  render();
  if (message) announce(message);
}
function initialize() {
  state = restore(legacy);
  accountReady = true;
  refreshSyncStatus();
  render();
}
function update(message) {
  const saved = save();
  render();
  if (!saved && !session) announce('Storage is unavailable. Changes will last until you leave this page.');
  else if (message) announce(message);
}
function ensureTracked(program) {
  if (state.applications[program.id]) return false;
  state.applications[program.id] = {
    status:'Shortlisted', docs:Object.fromEntries((program.docs?.length ? program.docs : defaultDocs).map(doc => [doc, false]))
  };
  return true;
}
function track(program) {
  if (ensureTracked(program)) update('Added to your applications.');
}

const action = (label, name, symbol, cls = '', id = '') => `<button type="button" class="button ${cls}" data-action="${name}" data-id="${escape(id)}">${symbol ? icon(symbol) : ''}${label}</button>`;
const fitTag = fit => `<span class="tag ${fit.tone}">${fit.label}</span>`;
const flag = countryName => `<span class="flag" aria-hidden="true">${countries[countryName] || '🌐'}</span>`;
const degrees = program => `<div><h3>${text(program.university)}</h3><p>${text(program.name)} · ${text(program.country)}</p></div>`;
const heading = (title, description, actions = '') => `<div class="section-head page-heading"><div><h1>${title}</h1><p>${description}</p></div>${actions}</div>`;
const tuition = program => program.feeLabel || (typeof program.tuition === 'number' ? money(program.tuition, program.currency) : 'Check official page');
const ielts = program => program.ielts ? `${program.ielts.toFixed(1)} overall` : program.englishNote || 'Check official page';

function overview() {
  const complete = state.roadmap[roadmapKey()] || {};
  const steps = roadmap();
  const done = steps.filter(step => complete[step.id]).length;
  const nextEmailTask = tasksFor().find(task => !task.done);
  const rows = (state.profile.field ? ranked() : allPrograms().map(program => ({program, fit: {label:'Explore',tone:'gray'}}))).slice(0,3);
  return `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">${icon('spark')} Study abroad planner · Demo</p>
        <h1>${state.profile.name ? 'Plan your next step, ' + text(state.profile.name) + '.' : 'Plan your next step abroad.'}</h1>
        <p>Find programs that fit your goals, see what’s missing, and keep every application in one place.</p>
        <div class="actions">${action(state.profile.field ? 'Update my profile' : 'Build my profile', 'profile','user','white')}
          ${state.profile.field ? '<a class="button outline" href="#matches">Explore programs</a>' : action('Try sample profile','demo','','outline')}</div>
      </div>
      <div class="art" aria-hidden="true"><div class="globe-art"><i></i><b></b></div><div class="orbit"></div><span class="star">✦</span></div>
    </section>
    <div class="metrics">
      <div class="card metric"><div class="icon-box">${icon('university')}</div><div><strong>${allPrograms().length}</strong><span>Programs to explore</span></div></div>
      <div class="card metric"><div class="icon-box mint">${icon('folder')}</div><div><strong>${trackCount()}</strong><span>Applications tracked</span></div></div>
      <div class="card metric"><div class="icon-box violet">${icon('route')}</div><div><strong>${done} of ${steps.length}</strong><span>Roadmap tasks completed</span></div></div>
    </div>
    ${state.demo ? '<p class="notice">You’re using a sample student profile. Use My profile to replace it with your details.</p>' : ''}
    <section class="studio-banner card panel"><div class="icon-box violet">${icon('studio')}</div><div><h2>Planning Studio</h2><p>Compare application readiness, link evidence, and work out your funding timeline.</p></div><a class="button outline small" href="#studio">Open Studio</a></section>
    ${nextEmailTask ? `<section class="card panel"><div class="section-head"><h2>Next admissions task</h2><a href="#inbox">Open Inbox</a></div>${taskCard(nextEmailTask)}</section>` : ''}
    <div class="two-columns">
      <section><div class="section-head"><h2>${state.profile.field ? 'Suggested programs' : 'Explore programs'}</h2><a href="#matches">View all programs</a></div>
        <div class="list">${rows.map(({program,fit}) => `<article class="program-row">${flag(program.country)}${degrees(program)}${fitTag(fit)}${action('Details','details','','outline small',program.id)}</article>`).join('')}</div>
      </section>
      <section><div class="section-head"><h2>Next steps</h2><a href="#roadmap">View roadmap</a></div>
        <div class="card next-card">${steps.filter(step => !complete[step.id]).slice(0,3).map((step,index) => `<div class="item"><span class="step-icon">${icon(['book','route','calendar'][index])}</span><div><h3>${text(step.title)}</h3><p>${text(step.time)}</p></div></div>`).join('') || '<p class="muted">Your current roadmap is complete.</p>'}</div>
      </section>
    </div>`;
}

function facts(program) {
  return `<dl class="facts"><div><dt>Annual tuition</dt><dd>${text(tuition(program))}</dd></div><div><dt>IELTS Academic</dt><dd>${text(ielts(program))}</dd></div><div><dt>Intake</dt><dd>${text(program.intake || 'Check official page')}</dd></div><div><dt>Application deadline</dt><dd>${text(dateText(program.deadline))}</dd></div><div><dt>Application fee</dt><dd>${text(program.applicationFee || 'Check official page')}</dd></div></dl>`;
}
function criteria(fit) {
  return `<ul class="fit-list">${fit.criteria.map(item => `<li>${{met:'Met',gap:'Gap',check:'Verify'}[item.status]} · ${text(item.text)}</li>`).join('')}</ul>`;
}
function matches() {
  const groups = [...new Set(allPrograms().map(program => program.country))];
  const matches = ranked().filter(({program}) => !country || country === program.country);
  return heading('Find programs', 'Explore options based on your field, English scores and tuition budget.') +
    `<div class="panel card"><div class="section-head"><div><h2>Country shortlist</h2><p class="muted">${state.profile.field ? 'Countries are ordered by the fit of their highest-ranked program in this catalog.' : 'Add your profile to rank countries and programs by your preferences.'}</p></div>${action('Import a program','import','upload','outline small')}</div>
    <div class="countries" aria-label="Filter by country"><button type="button" class="country" data-action="country" data-id="" aria-pressed="${!country}">All countries</button>
    ${(state.profile.field ? [...new Set(ranked().map(item => item.program.country))] : groups).map(name => `<button type="button" class="country" data-action="country" data-id="${escape(name)}" aria-pressed="${name === country}">${countries[name] || '🌐'} ${text(name)}</button>`).join('')}</div>
    <div class="actions">${action('Try an IELTS scenario','scenario','spark','outline small')}${action(`Compare selected (${compare.size})`,'compare','','outline small')}</div></div>
    <p class="notice">Fit reflects the checks shown below. Admission depends on the university’s full review. Catalog focus: AI and Computer Science master’s programs.</p>
    <div class="programs">${matches.map(({program,fit}) => `<article class="card program">
      <div class="program-top"><div class="item">${flag(program.country)}<span>${text(program.country)}</span></div>${state.profile.field ? fitTag(fit) : ''}</div>
      <h2>${text(program.name)}</h2><p class="university">${text(program.university)}</p>${facts(program)}
      ${program.funding ? `<p class="hint">${text(program.funding)} · ${sourceLink('Funding source',program.fundingSource)}</p>` : ''}
      ${program.pending ? '<p class="notice">A change to the official source is awaiting review.</p>' : ''}
      ${program.checkedAt ? `<p class="hint">Official source checked ${text(prettyDate(program.checkedAt.slice(0,10)))}</p>` : ''}${state.profile.field ? criteria(fit) : ''}
      <div class="program-actions">${action(state.applications[program.id] ? 'View application' : 'Track program','track',state.applications[program.id] ? 'folder' : 'plus','small',program.id)}
      ${action('Details','details','','outline small',program.id)}
      <label class="check"><input type="checkbox" data-change="compare" data-id="${escape(program.id)}" ${checked(compare.has(program.id))}>Compare</label></div>
    </article>`).join('')}</div>`;
}
function roadmapPage() {
  const target = getTarget();
  const done = state.roadmap[roadmapKey()] || {};
  const steps = roadmap();
  const count = steps.filter(step => done[step.id]).length;
  const emailTasks = target ? tasksFor(target.id) : [];
  return heading('Your roadmap','Turn English scores, documents and portfolio gaps into a plan you can work through.') +
    `<section class="panel card"><div class="fields"><label>Target program<select data-change="target">
      <option value="">Automatic match</option>${allPrograms().map(program => `<option value="${escape(program.id)}" ${selected(program.id === state.target)}>${text(program.university)} · ${text(program.name)}</option>`).join('')}
      </select></label><div><div class="road-head"><strong>Progress</strong><span>${count} of ${steps.length} complete</span></div><progress aria-label="Roadmap progress" value="${count}" max="${steps.length}"></progress></div></div>
      ${target ? `<p class="hint">Planning for ${text(target.university)} · ${text(target.intake || 'verify intake')}. ${sourceLink('Official program page',target.source)}</p>` : ''}
    </section>${emailTasks.length ? `<section class="card panel"><div class="section-head"><h2>Tasks from admissions emails</h2><a href="#inbox">Open Inbox</a></div><div class="list">${emailTasks.map(task => taskCard(task)).join('')}</div></section>` : ''}
    ${target ? studio.readinessPanel(target,true) : ''}${steps.map(step => `<article class="card road-step"><input type="checkbox" aria-label="${escape(step.title)}" data-change="step" data-id="${step.id}" ${checked(done[step.id])}><div><h3>${text(step.title)}</h3><p>${text(step.detail)}</p><span class="hint">${text(step.time)}</span></div></article>`).join('')}`;
}
function tracker() {
  const cards = Object.entries(state.applications).flatMap(([id,record]) => {
    const program = lookup(id);
    if (!program) return [];
    const docs = Object.entries(record.docs);
    const emailTasks = tasksFor(id);
    const dates = applicationDates(program,record);
    const done = docs.filter(([, value]) => value).length;
    return `<article class="card tracker-card">
      <div class="tracker-top"><span class="tag gray">${text(program.country)}</span><span class="tag">${text(record.status)}</span></div>
      <h2>${text(program.name)}</h2><p class="university">${text(program.university)} · Apply by ${text(dateText(dates.application))}${record.confirmedDates?.application ? ' · Confirmed by admissions' : ''}</p>
      ${record.confirmedDates?.document ? `<p class="hint">Confirmed document deadline · ${text(dateText(dates.document))}</p>` : ''}
      <label>Application status<select data-change="status" data-id="${escape(id)}">${statuses.map(status => `<option ${selected(status === record.status)}>${status}</option>`).join('')}</select></label>
      <div class="checks"><strong>Document checklist · ${done} of ${docs.length} ready</strong>${docs.map(([doc,ready]) => `<label class="check"><input type="checkbox" data-change="doc" data-id="${escape(id)}" data-doc="${escape(doc)}" ${checked(ready)}>${text(doc)}</label>`).join('')}</div>
      ${emailTasks.length ? `<div class="checks"><strong>Tasks from admissions emails</strong>${emailTasks.map(task => taskCard(task)).join('')}</div>` : ''}
      ${studio.receiptSummary(record)}
      ${record.clarification ? `<details><summary>Admissions clarification</summary><blockquote>${text(record.clarification.source)}</blockquote></details>` : ''}
      <div class="program-actions">${action('Ask Admissions','studio-ask','inbox','outline small',id)}${action('Review receipt','studio-receipt','','outline small',id)}
      ${action('Program details','details','','outline small',id)}${sourceLink('Official page',program.source)}<button class="text-button danger" type="button" data-action="remove" data-id="${escape(id)}">Remove</button></div>
      </article>`;
  });
  return heading('Applications','Track deadlines, documents and decisions for every program on your shortlist.',action('Import a program','import','upload','small')) +
    (cards.length ? `<div class="programs">${cards.join('')}</div>` : `<section class="card empty"><h2>No applications yet</h2><p>Track a program from the shortlist or add one from an admissions guide.</p><a class="button" href="#matches">Explore programs</a></section>`);
}
function render() {
  const key = location.hash.slice(1) || 'overview';
  const tabs = {overview,matches,roadmap:roadmapPage,tracker,inbox:inboxPage,studio:studio.page};
  const current = Object.hasOwn(tabs,key) ? key : 'overview';
  document.querySelectorAll('[data-tab]').forEach(link => {
    if (link.dataset.tab === current) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  view.innerHTML = accountReady ? tabs[current]() : '<section class="card"><p role="status">Connecting your workspace…</p></section>';
  refreshSyncStatus();
}

function open(title, contents) {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button type="button" class="close" data-action="close" aria-label="Close">${icon('x')}</button></div>${contents}`;
  if (!dialog.open) dialog.showModal();
}
const label = (title, name, value, attrs = '') => `<label>${title}<input name="${name}" value="${escape(value || '')}" ${attrs}></label>`;
const bandAttributes = 'type="number" min="1" max="9" step=".5" placeholder="e.g. 6.5"';
function bandFields(profile) {
  return `<div class="fields bands">${skillNames.map(skill => label(skill[0].toUpperCase() + skill.slice(1), skill, profile[skill],bandAttributes)).join('')}</div>`;
}
function docLabel(title, name, value) {
  return `<label class="check"><input name="${name}" type="checkbox" ${checked(value)}>${title}</label>`;
}
function profile() {
  const p = state.profile;
  open('My profile', `<form data-form="profile">
    <div class="upload"><label>Upload a CV or portfolio PDF<input type="file" accept=".pdf,.txt,text/plain,application/pdf" data-change="cv"><small>PDF or TXT · up to 10 MB · reviewed fields stay in your browser.</small></label></div>
    <label>Or paste your CV / portfolio text<textarea id="cv-text" placeholder="Paste your degree, GPA, IELTS scores, project notes or skills"></textarea></label>
    <div class="actions">${action('Extract profile details','parse-cv','spark','outline small')}<span class="hint" id="cv-status" role="status"></span></div>
    <div class="fields">${label('First name','name',p.name,'maxlength="45" autocomplete="given-name"')}
      <label>Intended field<select name="field" required><option value="">Select a field</option>${fields.map(field => `<option ${selected(field === p.field)}>${field}</option>`).join('')}</select></label>
      <label>Undergraduate background<select name="background"><option value="">Select a background</option>${['Computing / engineering','Other discipline'].map(item => `<option ${selected(item === p.background)}>${item}</option>`).join('')}</select></label>
      ${label('GPA / CGPA','gpa',p.gpa,'type="number" min="0" max="100" step=".001"')}
      ${label('Grading scale','scale',p.scale,'type="number" min="1" max="100" step=".5" placeholder="e.g. 4"')}
      ${label('IELTS overall','ielts',p.ielts,bandAttributes)}
    </div>${bandFields(p)}
    <div class="fields">${['EUR','GBP','AUD','CAD','USD'].map(currency => label(`Annual tuition budget (${currency})`,currency,p[currency],'type="number" min="0" step="1"')).join('')}
    ${label('IELTS study hours per week','hours',p.hours,'type="number" min="1" max="70" placeholder="5"')}</div>
    ${label('Portfolio link','portfolio',p.portfolio,'type="url" maxlength="300" placeholder="https://"')}
    ${label('Skills from your portfolio','skills',p.skills,'maxlength="200"')}
    <label>Project or experience summary<textarea name="summary" maxlength="600">${text(p.summary)}</textarea></label>
    <div class="checks">${docLabel('Transcript ready','transcript',p.transcript)}${docLabel('Statement of purpose ready','sop',p.sop)}${docLabel('Referees confirmed','references',p.references)}</div>
    <div class="actions"><button type="submit" class="button">Save profile</button>${state.demo ? '<button type="button" class="text-button" data-action="clear-profile">Clear sample details</button>' : ''}</div>
  </form>`);
}

function details(program) {
  if (!program) return;
  const fit = assess(program,state.profile,today());
  const bibliography = program.links || [];
  open(text(program.university), `<h3>${text(program.name)}</h3>${facts(program)}
    ${state.profile.field ? `<div class="road-head"><strong>Profile fit · ${fit.met} tracked checks met</strong>${fitTag(fit)}</div>${criteria(fit)}` : ''}
    ${program.academics ? `<p>${text(program.academics)}</p>` : ''}
    ${state.profile.gpa ? `<p class="hint">Your recorded GPA is ${text(state.profile.gpa)}${state.profile.scale ? ' / ' + text(state.profile.scale) : ''}. Ask the university to confirm grading equivalency.</p>` : ''}
    ${state.profile.skills || state.profile.summary ? `<div class="notice"><strong>Portfolio evidence to use in your application</strong><div>${text(state.profile.summary || state.profile.skills)}</div>${sourceLink('Your portfolio',state.profile.portfolio)}</div>` : ''}
    ${program.proofs?.length ? `<details><summary>Admissions guide excerpts</summary><ul class="fit-list">${program.proofs.map(proof => `<li>Page ${proof.page} · ${text(proof.excerpt)}</li>`).join('')}</ul></details>` : ''}
    <div class="program-actions">${sourceLink('Official program page',program.source)}${bibliography.map(([title,url]) => sourceLink(title,url)).join(' ')}</div>
    <div class="actions" style="margin-top:14px">${action(state.applications[program.id] ? 'View application' : 'Track program','track','folder','',program.id)}${action('Plan for this program','plan','route','outline',program.id)}</div>`);
}
function scenario() {
  open('Try an IELTS scenario',`<p class="muted">Enter a target result to see which listed IELTS checks would change. Your saved profile stays as entered.</p>
    <form data-form="scenario">${label('Target overall score','ielts',state.profile.ielts || '6.5',bandAttributes + ' required')}${bandFields(state.profile)}
    <div><button type="submit" class="button">Compare with my profile</button></div><div id="scenario-results" role="status"></div></form>`);
}
function comparePage() {
  const selection = allPrograms().filter(program => compare.has(program.id));
  if (selection.length < 2) {
    announce('Select at least two programs to compare.');
    return;
  }
  const rows = [
    ['Country',program => program.country],['Annual tuition',tuition],['Intake',program => program.intake || 'Check official page'],['Application deadline',program => dateText(program.deadline)],
    ['Application fee',program => program.applicationFee || 'Check official page'],['IELTS Academic',ielts]
  ];
  open('Compare programs', `<div class="table-scroll"><table><thead><tr><th scope="col">Program</th>${selection.map(p => `<th scope="col">${text(p.university)}<span class="hint">${text(p.name)}</span></th>`).join('')}</tr></thead>
    <tbody>${rows.map(([name,value]) => `<tr><th scope="row">${name}</th>${selection.map(p => `<td>${text(value(p))}</td>`).join('')}</tr>`).join('')}
    <tr><th scope="row">Source</th>${selection.map(p => `<td>${sourceLink('Program page',p.source) || 'Guide or manual entry'}</td>`).join('')}</tr></tbody></table></div>`);
}
let pendingImport = [];
function importProgram() {
  pendingImport = [];
  open('Add a program',`<form data-form="import">
    <div class="upload"><label>Upload an admissions guide<input type="file" accept=".pdf,.txt,text/plain,application/pdf" data-change="guide"><small>Optional · PDF or TXT · up to 10 MB. Review extracted values against the guide.</small></label></div>
    <div id="guide-status" class="hint" role="status"></div>
    <div class="fields">${label('University','university','','required maxlength="100"')}${label('Program name','name','','required maxlength="150"')}
      <label>Country<select name="country">${Object.keys(countries).map(item => `<option>${item}</option>`).join('')}</select></label>
      <label>Field<select name="field"><option value="">Select a field</option>${fields.map(item => `<option>${item}</option>`).join('')}</select></label>
      ${label('Intake','intake','','maxlength="50" placeholder="e.g. Autumn 2027"')}${label('Application deadline','deadline','','type="date"')}
      ${label('IELTS overall','ielts','',bandAttributes)}${label('Application fee','applicationFee','','maxlength="60" placeholder="e.g. EUR 50"')}
      ${label('Annual tuition','tuition','','type="number" min="0" step="1"')}
      <label>Tuition currency<select name="currency"><option>EUR</option><option>GBP</option><option>AUD</option><option>CAD</option><option>USD</option></select></label>
    </div>
    ${label('Official program URL','source','','type="url" maxlength="300" placeholder="https://"')}
    <label>Document checklist<textarea name="docs" maxlength="600" placeholder="One document per line"></textarea><small class="hint">Leave blank to use a general checklist.</small></label>
    <div><button type="submit" class="button">Save and track program</button></div>
  </form>`);
}
async function readDocument(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose a file under 10 MB.');
  if (/\.txt$/i.test(file.name)) return [{page:1,text:await file.text()}];
  if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF or TXT file.');
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
  const loading = pdfjs.getDocument({data:await file.arrayBuffer(), isEvalSupported:false});
  try {
    const pdf = await loading.promise;
    if (pdf.numPages > 40) throw new Error('Choose a PDF with 40 pages or fewer.');
    const pages = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const pdfPage = await pdf.getPage(page);
      const content = await pdfPage.getTextContent();
      const text = content.items.map(item => item.str ? item.str + (item.hasEOL ? '\n' : ' ') : item.hasEOL ? '\n' : '').join('');
      pages.push({page,text});
    }
    return pages;
  } finally {
    await loading.destroy();
  }
}
function fill(form, values) {
  for (const [key,value] of Object.entries(values)) {
    if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  }
}
function extractCV(form, value) {
  if (!value.trim()) {
    form.querySelector('#cv-status').textContent = 'Add text or upload a readable CV first.';
    return;
  }
  const values = parseCV(value);
  fill(form,values);
  form.querySelector('#cv-status').textContent = Object.keys(values).length ?
    'Details filled in. Review and correct them before saving.' : 'No standard profile fields found. Enter your details below.';
}
async function useFile(input) {
  const file = input.files[0];
  if (!file) return;
  const form = input.form;
  const cv = input.dataset.change === 'cv';
  const status = form.querySelector(cv ? '#cv-status' : '#guide-status');
  const submit = form.querySelector('button[type=submit]');
  submit.disabled = true;
  input.disabled = true;
  status.textContent = 'Reading document…';
  try {
    const pages = await readDocument(file);
    if (!form.isConnected) return;
    if (!pages.some(page => page.text.trim())) throw new Error('No selectable text found. Paste the text or use a text-based PDF.');
    if (cv) {
      const content = pages.map(page => page.text).join('\n');
      form.querySelector('#cv-text').value = content;
      extractCV(form,content);
    } else {
      const result = extractRequirements(pages);
      pendingImport = Object.values(result);
      const docs = defaultDocs.filter(doc => result[doc]);
      fill(form,{deadline:result.deadline?.value || '',ielts:result.ielts?.value || '',applicationFee:result.applicationFee?.value || '',docs:docs.join('\n')});
      status.innerHTML = pendingImport.length ? `<p>Review the extracted fields and document mentions before saving.</p><ul class="fit-list">${pendingImport.map(proof => `<li>Page ${proof.page} · ${text(proof.excerpt)}</li>`).join('')}</ul>` : 'No supported fields found. Enter the program details below.';
    }
  } catch (error) {
    status.textContent = error.message || 'Could not read this document.';
  } finally {
    submit.disabled = false;
    input.disabled = false;
  }
}

function tasksFor(programId) {
  return state.inbox.filter(task => !programId || task.programId === programId)
    .sort((a,b) => Number(a.done) - Number(b.done) || (a.date || '9999').localeCompare(b.date || '9999'));
}

function programOptions(programId) {
  return '<option value="">Select a program</option>' + allPrograms().map(program =>
    `<option value="${escape(program.id)}" ${selected(program.id === programId)}>${text(program.university)} · ${text(program.name)}</option>`).join('');
}

function taskDate(task) {
  if (!task.date) return 'Date to confirm';
  if (task.start) {
    const formatted = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(new Date(task.start));
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return formatted + ' · ' + timezone + (!task.done && Date.parse(task.start) < Date.now() ? ' · past due' : '');
  }
  const date = prettyDate(task.date);
  return !task.done && task.date < today() ? date + ' · past due' : date;
}

function taskCard(task, expanded = false) {
  const program = lookup(task.programId);
  const conflict = deadlineConflict(task,program);
  return `<article class="${expanded ? 'card' : ''} email-task">
    <div class="task-line"><input type="checkbox" aria-label="${escape('Complete ' + task.title)}" data-change="inbox-task" data-id="${escape(task.id)}" ${checked(task.done)}>
      <div><h3>${text(task.title)}</h3><p class="hint">${expanded && program ? text(program.university) + ' · ' : ''}${taskKinds[task.kind]} · ${text(taskDate(task))}${task.done ? ' · Complete' : ''}</p></div></div>
    ${expanded ? `
      ${conflict ? `<div class="notice task-conflict"><strong>Dates differ</strong><div>Task date · ${text(prettyDate(task.date))}</div><div>${text(conflict.label)} · ${text(prettyDate(conflict.date))}</div>${programDateSource(program,task.kind)}<div>Confirm which date applies in your university portal or with admissions.</div></div>` : ''}
      ${task.source ? `<details><summary>Source excerpt</summary><blockquote>${text(task.source)}</blockquote></details>` : ''}
      ${task.kind === 'interview' ? `<details><summary>Interview prep · ${Object.values(task.prep || {}).filter(Boolean).length} of ${prepSteps.length} complete</summary><div class="checks">${prepSteps.map(([key,label]) =>
        `<label class="check"><input type="checkbox" data-change="inbox-prep" data-id="${escape(task.id)}" data-doc="${key}" ${checked(task.prep?.[key])}>${label}</label>`).join('')}</div></details>` : ''}
      <div class="program-actions">${task.date ? action('Download calendar event','inbox-calendar','calendar','outline small',task.id) : ''}
        ${action('Edit task','inbox-edit','','outline small',task.id)}
        ${conflict ? action('Ask Admissions','studio-ask-task','inbox','outline small',task.id) : ''}
        <button class="text-button danger" type="button" data-action="inbox-remove" data-id="${escape(task.id)}">Remove task</button></div>`
      : `<a class="hint" href="#inbox">Open Admissions Inbox</a>`}
    </article>`;
}

function inboxPage() {
  const tasks = tasksFor();
  return heading('Admissions Inbox','Turn university emails into tasks and keep the original wording for reference.') +
    `<div class="two-columns inbox-layout"><section class="card panel inbox-compose">
      <h2>Paste an admissions email</h2>
      <form data-form="inbox-extract">
        <label>Email text<textarea name="email" rows="9" maxlength="24000" required placeholder="Paste the subject and relevant email text">${text(inboxDraft)}</textarea></label>
        <small class="hint">The email is processed in this browser. Saving a task keeps its source excerpt.</small>
        <div class="actions"><button type="submit" class="button" name="mode" value="local">${icon('spark')} Find tasks</button>
        ${session?.ai ? '<button type="submit" class="button outline" name="mode" value="ai">Analyze with OpenAI</button>' : ''}${action('Try example email','inbox-example','','outline')}${action('Add task manually','inbox-manual','','outline')}</div>
        ${session?.ai ? '<p class="hint">Analyze with OpenAI sends only the email text shown in this editor.</p>' : ''}
      </form>
    </section><section aria-label="Saved email tasks"><div class="section-head"><h2>Saved tasks</h2><span class="tag gray">${tasks.filter(task => !task.done).length} open</span></div>
      <div class="list">${tasks.length ? tasks.map(task => taskCard(task,true)).join('') : '<div class="card empty"><p>Tasks you confirm will appear here, in Applications, and in the program’s Roadmap.</p></div>'}</div></section></div>`;
}

function programDateSource(program, kind) {
  const official = kind === 'document' ? program.links?.find(([label]) => label === 'Application dates')?.[1] : '';
  return sourceLink('Official program dates',official || program.source);
}

function reviewTasks(tasks, programId, editing = null) {
  drafts = tasks;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  open(editing ? 'Edit email task' : 'Review email tasks', `<form data-form="inbox-save" data-edit-id="${escape(editing?.id || '')}">
    <label>Application<select name="program" required data-change="inbox-review">${programOptions(programId)}</select></label>
    <div class="list">${tasks.map((task,index) => `<fieldset class="review-task" data-task-index="${index}">
      <legend>${tasks.length > 1 ? `<label class="check"><input type="checkbox" name="include-${index}" checked data-change="inbox-review">Save task ${index + 1}</label>` : 'Task details'}</legend>
      ${label('Task title','title-' + index,task.title,'required maxlength="150"')}
      <div class="fields">
        <label>Task type<select name="kind-${index}" data-change="inbox-review">${Object.entries(taskKinds).map(([kind,name]) => `<option value="${kind}" ${selected(kind === task.kind)}>${name}</option>`).join('')}</select></label>
        ${label('Date','date-' + index,task.date,'type="date" data-change="inbox-review"')}
      </div>
      ${(task.dates?.length > 1 || task.dateReview) ? `<p class="hint">${task.dates?.length > 1 ? 'Multiple dates found · ' + task.dates.map(prettyDate).join(', ') : 'Confirm the complete date from the email.'}</p>` : ''}
      <div data-interview-time ${task.kind !== 'interview' ? 'hidden' : ''}>${label('Interview start time (' + escape(timezone) + ')','clock-' + index,task.clock,'type="time"')}
        <small class="hint">Optional. Convert the email’s time zone before entering the time. Calendar events with a start time reserve 30 minutes.</small></div>
      ${task.source ? `<blockquote>${text(task.source)}</blockquote>` : ''}
      <div data-conflict></div></fieldset>`).join('')}</div>
    <p id="inbox-review-status" class="hint" role="status"></p>
    <button class="button" type="submit">${editing ? 'Save changes' : 'Confirm and save tasks'}</button>
  </form>`);
  refreshReview();
}

function refreshReview() {
  const form = dialog.querySelector('[data-form=inbox-save]');
  if (!form) return;
  const program = lookup(form.elements.program.value);
  form.querySelectorAll('[data-task-index]').forEach(group => {
    const index = group.dataset.taskIndex;
    const included = form.elements.namedItem('include-' + index)?.checked ?? true;
    const title = form.elements.namedItem('title-' + index);
    const kind = form.elements.namedItem('kind-' + index).value;
    const date = form.elements.namedItem('date-' + index).value;
    const time = form.elements.namedItem('clock-' + index);
    title.required = included;
    group.querySelector('[data-interview-time]').hidden = kind !== 'interview';
    time.disabled = kind !== 'interview';
    const conflict = deadlineConflict({kind,date},program);
    group.querySelector('[data-conflict]').innerHTML = included && conflict ?
      `<div class="notice task-conflict"><strong>Dates differ</strong><div>Task date · ${text(prettyDate(date))}</div><div>${text(conflict.label)} · ${text(prettyDate(conflict.date))}</div>${programDateSource(program,kind)}<div>Confirm which date applies. Saving this task keeps the published date in the program details.</div></div>` : '';
  });
}

function saveInboxTasks(form, data) {
  const program = lookup(data.program);
  const updateId = form.dataset.editId;
  const existing = state.inbox.find(task => task.id === updateId);
  if (!program || (updateId && !existing)) return;
  const tasks = [];
  const status = form.querySelector('#inbox-review-status');
  for (let index = 0; index < drafts.length; index++) {
    if (drafts.length > 1 && !data['include-' + index]) continue;
    const title = data['title-' + index].trim();
    const kind = data['kind-' + index];
    const date = data['date-' + index];
    const clock = kind === 'interview' ? data['clock-' + index] : '';
    if (!title || (clock && !date)) {
      status.textContent = !title ? 'Enter a title for each selected task.' : 'Enter a date for the interview start time.';
      return;
    }
    const interviewStart = clock ? new Date(date + 'T' + clock + ':00') : null;
    if (interviewStart && (!Number.isFinite(+interviewStart) || interviewStart.toTimeString().slice(0,5) !== clock)) {
      status.textContent = 'That time is unavailable in your browser’s time zone. Check the interview date and time.';
      return;
    }
    const start = interviewStart?.toISOString() || '';
    tasks.push({id:existing?.id || crypto.randomUUID(),programId:program.id,title,kind,date,clock,start,source:drafts[index].source,
      done:existing?.done || false,prep:kind === 'interview' ? existing?.prep || {} : {}});
  }
  if (!tasks.length) {
    status.textContent = 'Select at least one task to save.';
    return;
  }
  const next = state.inbox.filter(task => task.id !== updateId);
  let added = 0;
  for (const task of tasks) {
    const duplicate = next.some(current => current.programId === task.programId && current.kind === task.kind &&
      current.title.toLowerCase() === task.title.toLowerCase() && current.date === task.date && current.start === task.start);
    if (duplicate && existing) {
      status.textContent = 'An identical task is already saved.';
      return;
    }
    if (!duplicate) {
      next.push(task);
      added++;
    }
  }
  if (!added) {
    status.textContent = 'These tasks are already saved.';
    return;
  }
  state.inbox = next;
  ensureTracked(program);
  for (const task of tasks) {
    if (next.includes(task)) studio.note(existing ? 'Edited email task' : 'Approved email task',program.id,'inbox-task',existing,task,task.source);
  }
  if (!existing) inboxDraft = '';
  dialog.close();
  update(existing ? 'Email task updated.' : `${added} ${added === 1 ? 'task' : 'tasks'} added to Applications and Roadmap.`);
}

function downloadCalendar(task) {
  const program = lookup(task?.programId);
  if (!task?.date || !program) return;
  const file = new Blob([calendarEvent(task,program)],{type:'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'studybound-' + task.date + '.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

async function runForm(form, fn) {
  if (form.dataset.busy) return;
  form.dataset.busy = 'true';
  const buttons = [...form.querySelectorAll('button[type=submit]')];
  buttons.forEach(button=>button.disabled = true);
  try { await fn(); }
  catch (error) { announce(error.message); }
  finally {
    delete form.dataset.busy;
    buttons.forEach(button=>button.disabled = false);
  }
}
async function analyzeEmail(email,mode,form) {
  const tasks = mode === 'ai' ? (await api('extract',{method:'POST',body:{type:'email',text:email}})).tasks : extractEmailTasks(email);
  if (!form.isConnected) return;
  if (!tasks.length) {
    announce('No actions found. Try a shorter excerpt or add a task manually.');
    return;
  }
  reviewTasks(tasks,suggestProgram(email,allPrograms()));
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const {action:name,id} = button.dataset;
  if (name.startsWith('studio-')) {
    if (button.disabled) return;
    button.disabled = true;
    studio.click(name,id,button).catch(error=>announce(error.message)).finally(()=>button.disabled = false);
    return;
  }
  const emailTask = name.startsWith('inbox-') ? state.inbox.find(task => task.id === id) : null;
  if (name === 'inbox-example') {
    if (inboxDraft.trim() && inboxDraft !== exampleEmail) {
      open('Load example email?', `<p>This replaces the email text in the editor.</p><div class="actions">${action('Load example','inbox-load-example','')}${action('Cancel','close','','outline')}</div>`);
    } else {
      const field = view.querySelector('[name=email]');
      field.value = inboxDraft = exampleEmail;
      field.focus();
    }
  }
  if (name === 'inbox-load-example') {
    inboxDraft = exampleEmail;
    dialog.close();
    render();
    view.querySelector('[name=email]').focus();
  }
  if (name === 'inbox-manual') reviewTasks([{kind:'other',title:'',date:'',source:''}],suggestProgram(inboxDraft,allPrograms()));
  if (name === 'inbox-edit' && emailTask) {
    const clock = emailTask.start ? new Date(emailTask.start).toTimeString().slice(0,5) : '';
    reviewTasks([{...emailTask,clock}],emailTask.programId,emailTask);
  }
  if (name === 'inbox-calendar') downloadCalendar(emailTask);
  if (name === 'inbox-remove' && emailTask) open('Remove email task?', `<p>This removes the task and its excerpt from all views.</p><div class="actions">${action('Remove task','inbox-confirm-remove','','',id)}${action('Cancel','close','','outline')}</div>`);
  if (name === 'inbox-confirm-remove' && emailTask) {
    state.inbox = state.inbox.filter(task => task.id !== id);
    dialog.close();
    update('Email task removed.');
  }
  if (name === 'profile') profile();
  if (name === 'close') dialog.close();
  if (name === 'demo') {
    state.profile = {...demoProfile};
    state.demo = true;
    update('Sample profile loaded.');
  }
  if (name === 'clear-profile') {
    state.profile = {};
    state.demo = false;
    update('Sample profile cleared.');
    profile();
  }
  if (name === 'country') {
    country = id;
    render();
    [...view.querySelectorAll('[data-action=country]')].find(item => item.dataset.id === id)?.focus();
  }
  if (name === 'details') details(lookup(id));
  if (name === 'scenario') scenario();
  if (name === 'compare') comparePage();
  if (name === 'import') importProgram();
  if (name === 'parse-cv') extractCV(button.form,button.form.querySelector('#cv-text').value);
  if (name === 'track') {
    if (state.applications[id]) {
      dialog.close();
      location.hash = 'tracker';
    } else {
      track(lookup(id));
      if (dialog.open) details(lookup(id));
    }
  }
  if (name === 'plan') {
    state.target = id;
    dialog.close();
    update('Roadmap target updated.');
    location.hash = 'roadmap';
  }
  if (name === 'remove') open('Remove application?', `<p>Remove this program from your tracker and clear its document progress. Saved email tasks stay in the Inbox and Roadmap.</p><div class="actions">${action('Remove application','confirm-remove','','',id)}${action('Cancel','close','','outline')}</div>`);
  if (name === 'confirm-remove') {
    delete state.applications[id];
    dialog.close();
    update('Application removed.');
  }
});
document.addEventListener('input', event => {
  if (event.target.matches('[data-form=inbox-extract] [name=email]')) inboxDraft = event.target.value;
});
document.addEventListener('change', event => {
  const input = event.target;
  const {change,id,doc} = input.dataset;
  if (change === 'cv' || change === 'guide') {
    void useFile(input);
    return;
  }
  if (change === 'compare') {
    if (input.checked && compare.size >= 3) {
      input.checked = false;
      announce('Compare up to three programs at a time.');
      return;
    }
    if (input.checked) compare.add(id);
    else compare.delete(id);
    view.querySelector('[data-action=compare]').textContent = `Compare selected (${compare.size})`;
    return;
  }
  if (change === 'inbox-review') {
    refreshReview();
    return;
  }
  if (change === 'inbox-task' || change === 'inbox-prep') {
    const task = state.inbox.find(item => item.id === id);
    if (!task) return;
    if (change === 'inbox-task') {
      const before = {...task};
      task.done = input.checked;
      studio.note(task.done ? 'Completed email task' : 'Reopened email task',task.programId,'inbox-task',before,task,task.source);
    }
    else {
      task.prep ||= {};
      task.prep[doc] = input.checked;
    }
  }
  else if (change === 'doc') {
    const record = state.applications[id];
    const before = {...record.docs};
    record.docs[doc] = input.checked;
    studio.note('Updated document checklist',id,'docs',before,record.docs);
  }
  else if (change === 'status') {
    const record = state.applications[id];
    studio.note('Changed application status',id,'status',record.status,input.value);
    record.status = input.value;
  }
  else if (change === 'target') state.target = input.value;
  else if (change === 'step') {
    const key = roadmapKey();
    state.roadmap[key] ||= {};
    state.roadmap[key][id] = input.checked;
  } else return;
  update();
  const equivalent = [...view.querySelectorAll('[data-change]')].find(item => item.dataset.change === change && item.dataset.id === id && item.dataset.doc === doc);
  if (change === 'inbox-prep' && equivalent) equivalent.closest('details').open = true;
  equivalent?.focus({preventScroll:true});
});
document.addEventListener('submit', event => {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  if (type.startsWith('studio-')) {
    void runForm(form,()=>studio.submit(type,form,event));
    return;
  }
  const data = Object.fromEntries(new FormData(form));
  if (type === 'inbox-extract') {
    void runForm(form,()=>analyzeEmail(data.email,event.submitter?.value,form));
    return;
  }
  if (type === 'inbox-save') saveInboxTasks(form,data);
  if (type === 'profile') {
    if (data.gpa && data.scale && +data.gpa > +data.scale) {
      form.querySelector('#cv-status').textContent = 'GPA must be within your degree’s grading scale.';
      form.elements.gpa.focus();
      return;
    }
    state.profile = Object.fromEntries(Object.entries(data).map(([key,value]) => [key,value.trim()]));
    state.demo = false;
    dialog.close();
    update('Profile saved. Your matches and roadmap have been updated.');
  }
  if (type === 'import') {
    const {name,university,deadline,field,source,intake,applicationFee,country:programCountry} = data;
    if (!name.trim() || !university.trim()) {
      form.querySelector('#guide-status').textContent = 'Enter a university and program name.';
      return;
    }
    const program = {id:crypto.randomUUID(),name:name.trim(),university:university.trim(),country:programCountry,field,intake:intake.trim(),
      deadline,ielts:data.ielts ? +data.ielts : undefined,tuition:data.tuition ? +data.tuition : undefined,currency:data.currency,
      applicationFee:applicationFee.trim(),source:safeUrl(source),docs:[...new Set(data.docs.split('\n').map(line => line.trim()).filter(Boolean))],
      proofs:pendingImport};
    state.custom.push(program);
    dialog.close();
    track(program);
    location.hash = 'tracker';
  }
  if (type === 'scenario') {
    const modified = {...state.profile, ...data};
    const describe = fit => fit.criteria.find(item => /IELTS|band scores/.test(item.text))?.text || 'Confirm accepted evidence';
    form.querySelector('#scenario-results').innerHTML = `<div class="list">${allPrograms().filter(program => program.ielts).map(program => {
      const before = assess(program,state.profile,today());
      const after = assess(program,modified,today());
      return `<div class="card"><strong>${text(program.university)}</strong><div class="hint">Current · ${text(describe(before))}</div><div>Scenario · ${text(describe(after))}</div></div>`;
    }).join('')}</div>`;
  }
});
const studio = createStudio({
  text,icon,action,heading,open,announce,update,label,prettyDate,sourceLink,ensureTracked,readDocument,parseCV,
  ranked,allPrograms,lookup,today,getSession:()=>session,getSync:()=>sync,getLegacy:()=>legacy,importLegacy,discardLegacy,
  reloadWorkspace,clearWorkspace,refreshCatalog,getState:()=>state,resetDemo:()=>{discardLegacy();state=baseState();inboxDraft='';updateView('Demo workspace cleared.');},render,close:()=>dialog.close(),root:view
});

window.addEventListener('hashchange', render);
document.querySelectorAll('[data-icon]').forEach(element => element.insertAdjacentHTML('afterbegin',icon(element.dataset.icon)));
document.querySelectorAll('[data-symbol]').forEach(element => element.insertAdjacentHTML('afterbegin',icon(element.dataset.symbol)));
render();
initialize();
window.addEventListener('online',()=>sync.retry());
