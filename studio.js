import {api,downloadJSON} from './cloud.js';
import {datesIn} from './inbox.js';
import {milestones,readiness,shortlist,fundingFields,finance,receiptFacts,applicationDates} from './planning.js';

export const studioDefaults = () => ({shared:{},excluded:{},costs:{},limits:{count:4,budget:25000,hours:30},candidates:{},
  evidence:[],requirements:{},clarifications:{},activity:[]});

export function createStudio(ctx) {
  const {text,icon,action,heading,open,announce,update,label,prettyDate,sourceLink,ensureTracked,readDocument,parseCV,
    ranked,allPrograms,lookup,today,getSession,getSync,getLegacy,importLegacy,discardLegacy,reloadWorkspace,clearWorkspace,refreshCatalog} = ctx;
  const state = ctx.getState;
  const studio = () => state().studio;
  const track = () => Object.keys(state().applications).map(lookup).filter(Boolean);
  const date = value => value ? prettyDate(value) : 'Verify date';
  const checked = value => value ? 'checked' : '';
  const chosen = (value,expected) => value === expected ? 'selected' : '';
  const opts = (options,value) => options.map(([key,name])=>`<option value="${text(key)}" ${chosen(value,key)}>${text(name)}</option>`).join('');
  const programSelect = (value = '', programs = allPrograms()) => `<label>Program<select name="program" required><option value="">Choose a program</option>${opts(programs.map(item=>[item.id,item.university + ' · ' + item.name]),value)}</select></label>`;
  const bdt = value => new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT',currencyDisplay:'code',maximumFractionDigits:0}).format(value);
  const numeric = (title,name,value,attrs = '') => label(title,name,value === 0 ? '0' : value,`type="number" min="0" ${attrs}`);
  const digits = 'required step="1" max="100000000"';
  const table = (head,rows) => `<div class="table-scroll"><table><thead><tr>${head.map(item=>`<th scope="col">${text(item)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((cell,index)=>index === 0 ? `<th scope="row">${cell}</th>` : `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const modes = [['planning','Readiness'],['shortlist','Shortlist builder'],['evidence','Evidence & files'],['funding','Funding & offers'],
    ['activity','Activity'],['account','Account']];
  const localFacts = value => Object.entries(parseCV(value)).map(([kind,content])=>({kind,value:content,
    source:value.split(/\r?\n/).find(line=>line.toLowerCase().includes(content.toLowerCase().split(',')[0]))?.slice(0,400) || ''}));
  let tab = 'planning';
  let documents = null;
  let catalogAdmin = null;
  let catalogResult = '';

  function note(title,programId,field,before,after,source = '') {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    studio().activity.unshift({id:crypto.randomUUID(),title,programId,field,before:structuredClone(before ?? null),
      after:structuredClone(after ?? null),source,at:new Date().toISOString()});
    studio().activity = studio().activity.slice(0,90);
  }
  function changeApplication(program,field,value,title,source) {
    ensureTracked(program);
    const record = state().applications[program.id];
    note(title,program.id,field,record[field],value,source);
    if (value == null) delete record[field];
    else record[field] = value;
  }
  function page() {
    return heading('Planning Studio','Decide where to apply, work backwards from deadlines, and keep evidence for every change.') +
      `<div class="countries studio-nav" aria-label="Planning Studio sections">${modes.map(([id,name])=>`<button type="button" class="country" data-action="studio-tab" data-id="${id}" aria-pressed="${tab === id}">${name}</button>`).join('')}</div>` +
      {planning,shortlist:shortlistPage,evidence,funding,activity,account}[tab]();
  }
  function readinessPanel(program, compact = false) {
    const record = state().applications[program.id] || {};
    const model = readiness(program,record,studio(),today());
    const reminder = model.items.filter(item=>item.status !== 'Ready' && item.latest && item.latest >= today()).sort((a,b)=>a.latest.localeCompare(b.latest))[0];
    return `<section class="card panel studio-panel"><div class="section-head"><div><h2>${text(program.university)}</h2><p class="muted">${text(program.name)}</p></div><span class="tag ${model.status === 'At risk' ? 'amber' : ['On track','Ready'].includes(model.status) ? 'green' : 'gray'}">${model.status}</span></div>
      <div class="status-line"><span>Apply by <strong>${date(model.deadlines.application)}</strong></span><span>Documents by <strong>${date(model.deadlines.document)}</strong></span></div>
      ${reminder ? `<p class="hint">Next reminder · ${text(reminder.label)} by ${date(reminder.latest)}</p>` : ''}
      ${!compact ? table(['Milestone','Expected','Target','Status'],model.items.map(item=>[text(item.label),item.expected ? date(item.expected) : '—',date(item.latest),item.status])) : ''}
      <div class="actions">
        ${compact ? '<a href="#studio" class="button outline small">Open Planning Studio</a>' : action('Review dependencies','studio-dependencies','','outline small',program.id)}
        ${action('Ask Admissions','studio-ask','inbox','outline small',program.id)}
      </div></section>`;
  }
  function planning() {
    const programs = track();
    return `<section class="card panel studio-panel">
      <div class="section-head"><div><h2>Shared milestones</h2><p class="muted">A change updates readiness for each linked application. Target dates allow a two-day buffer.</p></div></div>
      <form data-form="studio-milestones"><div class="milestone-grid">
        ${milestones.map(([key,title])=>{
          const item = studio().shared[key] || {};
          const affected = programs.filter(program=>!studio().excluded[program.id]?.[key]).map(program=>program.university);
          return `<div>${label(title,key,item.date,'type="date"')}<label class="check"><input type="checkbox" name="${key}-done" ${checked(item.done)}>Ready</label>
            <small class="hint">${affected.length ? text(affected.join(', ')) : 'No tracked applications yet'}</small></div>`;
        }).join('')}</div><div><button class="button" type="submit">Save milestones</button></div></form></section>
      ${programs.length ? programs.map(program=>readinessPanel(program)).join('') : empty('Add a program to see its readiness plan.','matches','Find programs')}`;
  }
  function dependencies(program) {
    open('Application dependencies',`<form data-form="studio-dependencies">
      <input type="hidden" name="program" value="${text(program.id)}"><p class="muted">Choose the milestones that apply to ${text(program.university)}.</p>
      ${milestones.map(([key,name])=>`<label class="check"><input name="${key}" type="checkbox" ${checked(!studio().excluded[program.id]?.[key])}>${name}</label>`).join('')}
      <div><button class="button" type="submit">Save dependencies</button></div></form>`);
  }
  function shortlistRows() {
    const {candidates,costs} = studio();
    return ranked().map(({program,fit})=>{
      const setup = candidates[program.id] || {};
      const plan = readiness(program,state().applications[program.id] || {},studio(),today());
      const cost = finance(costs[program.id] || {});
      return {id:program.id,program,fit,rank:fit.rank,readiness:plan.status,deadline:plan.deadlines.application,
        fee:setup.fee === '' || setup.fee == null ? (cost.fees == null || !cost.rate ? null : cost.fees*cost.rate) : Number(setup.fee),
        hours:setup.hours === '' || setup.hours == null ? null : Number(setup.hours),locked:setup.choice === 'lock',
        skip:setup.choice === 'skip',funding:Boolean(program.funding || cost.award)};
    });
  }
  function shortlistPage() {
    const {limits} = studio();
    const rows = shortlistRows();
    const model = shortlist(rows,limits);
    return `<section class="card panel studio-panel"><h2>Shortlist limits</h2><form data-form="studio-limits">
      <div class="fields three">${numeric('Maximum applications','count',limits.count,'required min="1" max="30"')}
        ${numeric('Application fee budget in BDT','budget',limits.budget,digits)}${numeric('Total hours available','hours',limits.hours,'required step=".5" max="1000"')}</div>
      <div><button class="button" type="submit">Update limits</button></div></form></section>
      <div class="two-columns studio-balanced"><section class="card panel studio-panel"><h2>Suggested portfolio · ${model.chosen.length}</h2>
      <p class="muted">${bdt(model.left.budget)} and ${model.left.hours} hours left. Up to two applications per deadline week.</p>
      ${model.chosen.length ? `<div class="list shortlist-list">${model.chosen.map(item=>`<div class="item"><span class="step-icon">${icon('check')}</span><div><h3>${text(item.program.university)}</h3><p>${text(item.fit.label)} · ${item.readiness} · ${bdt(item.fee)} · ${item.hours} hours</p></div></div>`).join('')}</div>
        ${action('Track suggested programs','studio-track-shortlist','plus','small')}` : '<p class="hint">Add fee and effort estimates for the programs you’re considering.</p>'}</section>
      <section class="card panel studio-panel"><h2>Candidate settings</h2><div class="list shortlist-list">${rows.map(item=>{
        const skip = model.skipped.find(candidate=>candidate.id === item.id);
        return `<div class="program-row"><div><h3>${text(item.program.university)}</h3><p>${text(skip?.reason || (item.locked ? 'Locked · included' : 'Included'))}</p></div>${action('Edit','studio-candidate','','outline small',item.id)}</div>`;
      }).join('')}</div></section></div>`;
  }
  const empty = (message,link = '',linkText = '') => `<div class="card empty"><p>${message}</p>${link ? `<a class="button outline" href="#${link}">${linkText}</a>` : ''}</div>`;
  function candidate(program) {
    const data = studio().candidates[program.id] || {};
    open('Shortlist candidate',`<form data-form="studio-candidate"><input type="hidden" name="program" value="${text(program.id)}">
      <p class="muted">${text(program.university)}</p><div class="fields">${numeric('Application fee in BDT','fee',data.fee,'step="1" max="10000000"')}
      ${numeric('Hours needed','hours',data.hours,'step=".5" max="300"')}</div>
      <label>Preference<select name="choice">${opts([['','Consider'],['lock','Prioritize / lock'],['skip','Skip']],data.choice || '')}</select></label>
      <div><button class="button" type="submit">Save candidate</button></div></form>`);
  }
  function trackShortlist() {
    const model = shortlist(shortlistRows(),studio().limits);
    for (const item of model.chosen) ensureTracked(lookup(item.id));
    update('Suggested programs added to Applications.');
  }

  function evidence() {
    const files = documents || [];
    return `<div class="two-columns studio-balanced">
      <section class="card panel studio-panel"><h2>Private documents</h2><p class="muted">Upload CVs, transcripts, portfolios, receipts or offer letters as PDF or TXT.</p>
        ${getSession()?.documents ? `<form data-form="studio-upload"><label>Document type<select name="kind">${opts(['CV','Transcript','Portfolio','Admissions guide','Submission receipt','Offer letter','Other'].map(value=>[value,value]),'CV')}</select></label>
          <label>Choose a private file<input type="file" name="file" required accept=".pdf,.txt"></label>
          <div><button class="button" type="submit">${icon('upload')} Save private file</button></div></form>
          <div class="list shortlist-list">${files.map(file=>`<article class="program-row"><div><h3>${text(file.name)}</h3><p>${text(file.kind)} · ${Math.ceil(file.size/1024)} KB</p></div>
            <div class="actions">${action('Review','studio-file-review','','outline small',file.id)}<a class="button outline small" href="/api/documents/${text(file.id)}">Download</a>${action('Remove','studio-delete-file','','outline small',file.id)}</div></article>`).join('') || '<p class="hint">No private files saved.</p>'}</div>`
          : '<p class="notice">This demo supports manual evidence and local document parsing from My profile.</p>'}</section>
      <section class="card panel studio-panel"><div class="section-head"><h2>Evidence bank</h2>${action('Add evidence','studio-evidence','','outline small')}</div>
        <p class="muted">Keep specific courses, projects, skills and achievements with their supporting excerpts.</p>
        <div class="list shortlist-list">${studio().evidence.map(item=>`<article class="evidence-item"><strong>${text(item.value)}</strong><span class="hint">${text(item.kind)}</span>
          ${item.source ? `<blockquote>${text(item.source)}</blockquote>` : ''}${action('Remove evidence','studio-remove-evidence','','outline small',item.id)}</article>`).join('') || '<p class="hint">No evidence saved.</p>'}</div></section></div>
      <section class="card panel studio-panel"><div class="section-head"><div><h2>Prerequisite mapper</h2><p class="muted">Link a published requirement and review the courses or projects that could support it.</p></div>${action('Map a requirement','studio-map','','outline small')}</div>
        ${Object.entries(studio().requirements).flatMap(([programId,items])=>items.map(item=>{
          const program = lookup(programId);
          const match = studio().evidence.find(value=>value.id === item.evidence);
          return `<article class="program-row"><div><h3>${text(item.title)}</h3><p>${text(program?.university)} · ${match ? 'Evidence linked: ' + text(match.value) : 'Evidence still needed'}</p>
            ${sourceLink('Published prerequisite',item.source)}</div>${action('Remove','studio-remove-map','','outline small',programId + ':' + item.id)}</article>`;
        })).join('') || '<p class="hint">Add a requirement and choose a supporting course or project.</p>'}</section>`;
  }
  function evidenceInput() {
    open('Add application evidence',`<form data-form="studio-evidence"><label>Evidence type<select name="kind">${opts(['Course','Project','Skill','Grade','Achievement','Link'].map(value=>[value,value]),'Course')}</select></label>
      ${label('Evidence','value','','required maxlength="250"')}<label>Source excerpt<textarea name="source" maxlength="500"></textarea></label>
      <div><button class="button" type="submit">Save evidence</button></div></form>`);
  }
  function mapInput() {
    open('Map a published requirement',`<form data-form="studio-map">${programSelect()}${label('Published requirement','title','','required maxlength="220"')}
      ${label('Official source URL','source','','type="url" required maxlength="500"')}
      <label>Supporting evidence<select name="evidence"><option value="">Evidence needed</option>${opts(studio().evidence.map(item=>[item.id,item.value]),'')}</select></label>
      <p class="hint">A linked item helps you explain the match. The university confirms equivalency.</p>
      <div><button class="button" type="submit">Save mapping</button></div></form>`);
  }
  async function reloadFiles() {
    if (!getSession()?.documents) return;
    try { documents = (await api('documents')).documents; }
    catch (error) { announce(error.message); }
  }
  async function reviewFile(id) {
    const info = documents?.find(item=>item.id === id);
    if (!info) return;
    const response = await fetch('/api/documents/' + id,{cache:'no-store'});
    if (!response.ok) throw new Error('The private file could not be loaded.');
    const file = new File([await response.blob()],info.name,{type:info.mime});
    const pages = await readDocument(file);
    const value = pages.map(item=>item.text).join('\n').slice(0,24000);
    if (info.kind === 'Submission receipt') return receiptForm('',value);
    open('Review document evidence',`<form data-form="studio-extract">
      <label>Source text<textarea name="source" required maxlength="24000" rows="8">${text(value)}</textarea></label>
      <p class="hint">Review the selected text before requesting extraction. OpenAI mode sends this text to OpenAI.</p>
      <div class="actions"><button class="button outline" type="submit" name="mode" value="local">Extract locally</button>
        ${getSession()?.ai ? '<button class="button" type="submit" name="mode" value="ai">Extract with OpenAI</button>' : '<span class="hint">OpenAI requires hosted configuration.</span>'}</div></form>`);
  }
  function reviewEvidence(items, receipt = null) {
    if (!items.length) {
      announce('No supported fields found. Add evidence manually or use a clearer excerpt.');
      return;
    }
    open(receipt ? 'Review submission receipt' : 'Review extracted evidence',`<form data-form="${receipt ? 'studio-receipt-save' : 'studio-evidence-save'}">${receipt ? programSelect(receipt) : ''}
      ${items.map((item,index)=>`<fieldset class="review-task"><legend>${text(item.kind.replaceAll('_',' '))}</legend>
        <label class="check"><input type="checkbox" name="include-${index}" checked>Include field</label>
        ${label('Extracted value','value-' + index,item.value,'maxlength="250"')}
        ${item.source ? `<blockquote>${text(item.source)}</blockquote>` : '<span class="hint">Check this against the original document before saving.</span>'}</fieldset>`).join('')}
      <div><button class="button" type="submit">${receipt ? 'Confirm submission details' : 'Save selected evidence'}</button></div></form>`);
    draftEvidence = items;
  }
  let draftEvidence = [];

  function funding() {
    const shortlist = track();
    const configured = shortlist.filter(program=>studio().costs[program.id]);
    const rows = configured.map(program=>{
      const entry = studio().costs[program.id];
      const results = finance(entry);
      const sum = amount=>amount == null ? 'Unknown' : new Intl.NumberFormat('en',{style:'currency',currency:results.currency,currencyDisplay:'code',maximumFractionDigits:0}).format(amount) +
        (results.currency !== 'BDT' && results.rate ? ' · ' + bdt(amount * results.rate) : '');
      return [text(program.university),sum(results.total),sum(results.afterAward),sum(results.upfront),
        date(entry.deadline),text(entry.conditions || '—')];
    });
    return `<section class="card panel studio-panel"><div class="section-head"><div><h2>Compare offers & funding</h2><p class="muted">Use the same planning period across offers. BDT conversions use your recorded rate.</p></div>
      ${action('Add offer or budget','studio-cost','','outline small')}</div>
      ${rows.length ? table(['University','Estimated total','After scholarship','Deposit to fund','Accept by','Conditions'],rows) : '<p class="hint">Add a cost breakdown to start comparing offers.</p>'}</section>
      ${configured.map(program=>{
        const entry = studio().costs[program.id];
        const results = finance(entry);
        return `<article class="card panel studio-panel"><div class="section-head"><h2>${text(program.university)}</h2>${action('Edit offer','studio-cost','','outline small',program.id)}</div>
          <div class="status-line"><span>Deposit due <strong>${date(entry.depositDate)}</strong></span><span>Funding available <strong>${date(entry.awardDate)}</strong></span></div>
          <p class="hint">${results.fundingTimingKnown ? entry.depositDate < entry.awardDate ? 'The deposit is due before the recorded scholarship date.' : 'The recorded scholarship is available on or before the deposit date.' : 'Add both dates to check your cash timing.'}
          ${results.rate && results.currency !== 'BDT' ? ' · Your rate: ' + text(results.rate) + ' BDT per ' + text(results.currency) + (entry.rateDate ? ' on ' + date(entry.rateDate) : '') : ''}</p>
          ${entry.excerpt ? `<blockquote>${text(entry.excerpt)}</blockquote>` : ''}${sourceLink('Funding source',entry.source)}</article>`;
      }).join('')}`;
  }
  function costForm(program) {
    const item = program && studio().costs[program.id] || {};
    open('Offer and funding details',`<form data-form="studio-cost">
      ${programSelect(program?.id)}
      <div class="fields"><label>Currency<select name="currency">${opts(['BDT','EUR','GBP','AUD','CAD','USD'].map(value=>[value,value]),item.currency || 'BDT')}</select></label>
      ${numeric('BDT per unit of currency','rate',item.rate,'step=".0001" max="1000000"')}
      ${label('Exchange rate date','rateDate',item.rateDate,'type="date"')}
      ${fundingFields.map(([key,name])=>numeric(name,key,item[key],'step=".01" max="100000000"')).join('')}
      ${label('Deposit due','depositDate',item.depositDate,'type="date"')}
      ${label('Scholarship available','awardDate',item.awardDate,'type="date"')}
      ${label('Accept offer by','deadline',item.deadline,'type="date"')}</div>
      ${label('Official funding or offer URL','source',item.source,'type="url" maxlength="500"')}
      <label>Conditions<textarea name="conditions" maxlength="500">${text(item.conditions)}</textarea></label>
      <label>Offer letter excerpt and page number<textarea name="excerpt" maxlength="500">${text(item.excerpt)}</textarea></label>
      <p class="hint">Leave unknown values blank. Deposit is a timing check. Include any separate deposit fee in the total where it applies.</p>
      <div><button class="button" type="submit">Save offer details</button></div></form>`);
  }
  function ask(program,task = null) {
    const record = state().applications[program.id] || {};
    const current = applicationDates(program,record);
    const past = studio().clarifications[program.id];
    const topic = task?.kind === 'document' ? 'document' : task?.kind === 'application' ? 'application' : past?.topic || 'application';
    const published = topic === 'document' ? program.documentDeadline : program.deadline;
    const draft = task ? `Hello ${program.university} admissions team,\n\nI am applying to ${program.name}. The email I received mentions ${date(task.date)}. ${published ? 'The published date I found is ' + date(published) + '. ' : ''}Could you confirm the date that applies to my application and the relevant time zone?\n\nThank you.` :
      past?.draft || `Hello ${program.university} admissions team,\n\nI am applying to ${program.name}. Could you clarify the requirement or date that applies to my application?\n\nThank you.`;
    open('Ask Admissions',`<form data-form="studio-clarification">
      <input type="hidden" name="program" value="${text(program.id)}"><p class="muted">${text(program.university)} · ${text(program.name)}</p>
      <div class="status-line"><span>Application date <strong>${date(current.application)}</strong></span><span>Document date <strong>${date(current.document)}</strong></span></div>
      ${task?.source ? `<blockquote>${text(task.source)}</blockquote>` : ''}
      ${sourceLink('Official program page',program.source)}
      <label>Clarification topic<select name="topic">${opts([['application','Application deadline'],['document','Document deadline'],['english','English language waiver'],['degree','Degree equivalency'],['other','Other requirement']],topic)}</select></label>
      <label>Email draft<textarea name="draft" rows="7" maxlength="2000" required>${text(draft)}</textarea></label>
      <div class="actions"><button class="button outline" type="submit" name="mode" value="draft">Save draft</button>
        ${action('Copy draft','studio-copy-draft','','outline')}${action('Review a reply','studio-review-reply','','outline',program.id)}</div>
      ${past?.source ? `<div class="notice">Confirmed reply · ${text(past.source)}</div>` : ''}</form>`);
  }
  function replyForm(program,form) {
    const data = form ? Object.fromEntries(new FormData(form)) : null;
    const past = studio().clarifications[program.id];
    open('Review admissions reply',`<form data-form="studio-reply"><input type="hidden" name="program" value="${text(program.id)}">
      <input type="hidden" name="draft" value="${text(data?.draft || past?.draft || '')}">
      <label>What did admissions clarify?<select name="topic">${opts([['application','Application deadline'],['document','Document deadline'],['english','English language waiver'],['degree','Degree equivalency'],['other','Other requirement']],data?.topic || past?.topic || 'application')}</select></label>
      <label>Paste the exact reply excerpt<textarea name="source" required rows="5" maxlength="1200"></textarea></label>
      <p id="reply-dates" class="hint" aria-live="polite">Enter the full date that appears in the reply. If none is confirmed, leave it blank.</p>
      ${label('Confirmed date','date','','type="date"')}
      ${label('Notes about the clarification','notes','','maxlength="400"')}
      <div><button type="submit" class="button">Confirm reply</button></div><p class="hint" role="status" data-studio-status></p></form>`);
  }
  function receiptForm(id = '',source = '') {
    open('Review a submission receipt',`<form data-form="studio-receipt">${programSelect(id)}
      <label>Receipt text<textarea name="source" required maxlength="24000" rows="8">${text(source)}</textarea></label>
      <p class="hint">Review the text before extraction. OpenAI mode sends the selected text to OpenAI.</p>
      <div class="actions"><button type="submit" name="mode" value="local" class="button outline">Find receipt details</button>
      ${getSession()?.ai ? '<button type="submit" name="mode" value="ai" class="button">Find details with OpenAI</button>' : ''}</div></form>`);
  }
  function receiptSummary(record) {
    if (!record.receipt) return '';
    return `<div class="receipt-wrap"><strong>Submission receipt</strong><ul>${record.receipt.map(item=>`<li>${text(item.kind.replaceAll('_',' '))} · ${text(item.value)}</li>`).join('')}</ul></div>`;
  }

  const snapshotText = value => {
    if (value == null) return 'Empty';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(item=>item.value || item.title || String(item)).join(', ') || 'Empty';
    if (value.done != null && value.title) return value.title + (value.done ? ' · complete' : ' · open');
    if (value.date) return value.date;
    return Object.entries(value).map(([key,item])=>key + ' ' + (item?.date || (typeof item === 'boolean' ? item ? 'ready' : 'not ready' : typeof item === 'string' ? item : ''))).join(' · ').slice(0,250);
  };
  function activity() {
    return `<section class="card panel studio-panel"><div class="section-head"><div><h2>Application activity</h2><p class="muted">Review approved changes and restore a previous value when no newer change would be lost.</p></div>
      ${studio().activity.length ? action('Clear history','studio-clear-history','','outline small') : ''}</div>
      ${studio().activity.length ? `<div class="list">${studio().activity.map(item=>{
        const undoable = canUndo(item);
        return `<article class="activity-entry"><div class="section-head"><div><h3>${text(item.title)}</h3><div class="hint">${text(lookup(item.programId)?.university || 'Workspace')} · ${text(new Date(item.at).toLocaleString())}</div></div>
          ${undoable ? action('Undo','studio-undo','','outline small',item.id) : ''}</div>
          <div class="status-line"><span>Before <strong>${text(snapshotText(item.before))}</strong></span><span>After <strong>${text(snapshotText(item.after))}</strong></span></div>
          ${item.source ? `<blockquote>${text(item.source)}</blockquote>` : ''}</article>`;
      }).join('')}</div>` : '<p class="hint">Approved application changes will appear here.</p>'}</section>`;
  }
  function canUndo(item) {
    const record = state().applications[item.programId];
    const current = item.field === 'inbox-task' ? state().inbox.find(task=>task.id === (item.after?.id || item.before?.id)) :
      item.field === 'shared' ? studio().shared :
      item.field === 'funding' ? studio().costs[item.programId] : record?.[item.field];
    return Boolean(item.field && (item.field === 'inbox-task' || item.field === 'shared' || item.field === 'funding' || record) &&
      JSON.stringify(current ?? null) === JSON.stringify(item.after));
  }
  function undo(id) {
    const item = studio().activity.find(row=>row.id === id);
    if (!item || !canUndo(item)) return announce('A newer change is already in place.');
    const previous = structuredClone(item.before);
    if (item.field === 'inbox-task') {
      const taskId = item.after?.id || item.before?.id;
      state().inbox = state().inbox.filter(task=>task.id !== taskId);
      if (previous) state().inbox.push(previous);
    } else if (item.field === 'shared') studio().shared = previous || {};
    else if (item.field === 'funding') {
      if (previous) studio().costs[item.programId] = previous;
      else delete studio().costs[item.programId];
    } else if (previous == null) delete state().applications[item.programId][item.field];
    else state().applications[item.programId][item.field] = previous;
    note('Restored earlier value',item.programId,item.field,item.after,item.before,item.source);
    update('Previous value restored.');
  }
  function account() {
    return `<section class="card panel studio-panel"><h2>Demo data</h2>
      <p class="muted">This demo saves your changes in this browser. Use sample information to try the tracker.</p>
      <div class="actions shortlist-list">${action('Export workspace','studio-export','folder','outline small')}
        ${action('Reset demo data','studio-reset-demo','','outline small')}</div></section>`;
  }
  function catalogPanel() {
    return `<section class="card panel studio-panel"><div class="section-head"><div><h2>Catalog review</h2>
      <p class="muted">Check official pages for changes. Review the captured text before publishing a value.</p></div>
      ${action('Check official sources','studio-catalog-check','globe','outline small')}</div>
      ${catalogResult ? `<p role="status" class="hint">${text(catalogResult)}</p>` : ''}
      <div class="list">${allPrograms().filter(program=>!state().custom.some(custom=>custom.id === program.id)).map(program=>{
        const item = catalogAdmin?.find(entry=>entry.program_id === program.id);
        return `<article class="activity-entry"><div class="section-head"><div><h3>${text(program.university)}</h3>
          <p class="hint">${item?.pending ? 'Source changed · review pending' : 'No unreviewed changes'} · ${item?.checked_at ? text(item.checked_at.slice(0,10)) : 'Awaiting a source check'}</p></div>
          ${action('Review values','studio-catalog-publish','','outline small',program.id)}</div>
          ${item?.pending ? `<details><summary>Compare captured source text</summary><div class="fields"><blockquote>${text(item.baseline)}</blockquote><blockquote>${text(item.pending)}</blockquote></div></details>` : ''}</article>`;
      }).join('')}</div></section>`;
  }
  async function reloadAdmin() {
    if (getSession()?.admin) {
      try { catalogAdmin = (await api('catalog/admin')).entries; }
      catch (error) { catalogResult = error.message; }
    }
  }
  function catalogEdit(program) {
    const patch = JSON.parse(catalogAdmin?.find(item=>item.program_id===program.id)?.published || '{}');
    open('Review catalog values',`<form data-form="studio-catalog-save"><input type="hidden" name="program" value="${text(program.id)}">
      <p class="muted">${text(program.university)} · ${sourceLink('Official program page',program.source)}</p>
      <div class="fields">${label('Application deadline','deadline',patch.deadline,'type="date"')}${label('Document deadline','documentDeadline',patch.documentDeadline,'type="date"')}
      ${numeric('IELTS overall','ielts',patch.ielts,'min="1" max="9" step=".5"')}${numeric('Annual tuition','tuition',patch.tuition,'step="1" max="100000000"')}</div>
      ${label('Application fee with currency','applicationFee',patch.applicationFee,'maxlength="100"')}
      ${label('Scholarship or funding summary','funding',patch.funding,'maxlength="300"')}
      ${label('Published funding source','fundingSource',patch.fundingSource,'type="url" maxlength="300"')}
      <p class="hint">Blank fields use the starter catalog value.</p><div><button class="button" type="submit">Publish reviewed values</button></div></form>`);
  }

  function danger(title,copy,name,id = '') {
    open(title,`<p>${copy}</p><div class="actions">${action('Confirm removal',name,'','',id)}${action('Cancel','close','','outline')}</div>`);
  }
  async function click(name,id,button) {
    const program = lookup(id);
    if (name === 'studio-reset-demo') {
      danger('Reset demo data?','This removes the demo workspace saved in this browser.','studio-confirm-reset-demo');
    } else if (name === 'studio-confirm-reset-demo') {
      ctx.close();
      ctx.resetDemo();
    } else if (name === 'studio-tab') {
      tab = id;
      ctx.render();
      if (tab === 'evidence') await reloadFiles();
      if (tab === 'account') await reloadAdmin();
      ctx.render();
      ctx.root.querySelector('[data-action=studio-tab][aria-pressed=true]')?.focus({preventScroll:true});
    } else if (name === 'studio-open-account') {
      tab = 'account';
      location.hash = 'studio';
      await reloadAdmin();
      ctx.render();
    } else if (name === 'studio-dependencies' && program) dependencies(program);
    else if (name === 'studio-candidate' && program) candidate(program);
    else if (name === 'studio-track-shortlist') trackShortlist();
    else if (name === 'studio-cost') costForm(program);
    else if (name === 'studio-evidence') evidenceInput();
    else if (name === 'studio-map') mapInput();
    else if (name === 'studio-remove-map' || name === 'studio-remove-evidence') {
      if (name === 'studio-remove-evidence') studio().evidence = studio().evidence.filter(item=>item.id !== id);
      else {
        const [programId,mapId] = id.split(':');
        studio().requirements[programId] = (studio().requirements[programId] || []).filter(item=>item.id !== mapId);
      }
      update('Removed.');
    } else if (name === 'studio-file-review') await reviewFile(id);
    else if (name === 'studio-delete-file') danger('Remove private file?','This removes the original file. Excerpts saved separately remain in the workspace.','studio-confirm-file',id);
    else if (name === 'studio-confirm-file') {
      await api('documents/' + encodeURIComponent(id),{method:'DELETE'});
      await reloadFiles();
      ctx.close();
      update('Private file removed.');
    } else if (name === 'studio-ask' && program) ask(program);
    else if (name === 'studio-ask-task') {
      const task = state().inbox.find(item=>item.id === id);
      if (task && lookup(task.programId)) ask(lookup(task.programId),task);
    } else if (name === 'studio-copy-draft') {
      await navigator.clipboard.writeText(button.form.elements.draft.value);
      announce('Copied the draft.');
    } else if (name === 'studio-review-reply' && program) replyForm(program,button.form);
    else if (name === 'studio-receipt') receiptForm(id);
    else if (name === 'studio-undo') undo(id);
    else if (name === 'studio-clear-history') danger('Clear activity history?','This removes history and undo entries. Your current applications and tasks stay available.','studio-confirm-history');
    else if (name === 'studio-confirm-history') {
      studio().activity = [];
      ctx.close();
      update('Activity history cleared.');
    } else if (name === 'studio-export') downloadJSON('studybound-workspace.json',state());
    else if (name === 'studio-sync') getSync().retry();
    else if (name === 'studio-reload') {
      open('Load the cloud copy?',`<p>Export the current copy first if it contains changes you want to keep.</p><div class="actions">${action('Export this copy','studio-export','folder','outline')}${action('Load cloud copy','studio-confirm-reload','','')}${action('Cancel','close','','outline')}</div>`);
    } else if (name === 'studio-confirm-reload') {
      await reloadWorkspace();
      ctx.close();
    } else if (name === 'studio-migrate') {
      open('Import your demo data?',`<p>This combines saved demo applications, profile fields and Inbox tasks with this account. Current account entries take priority.</p>
        <div class="actions">${action('Import demo data','studio-confirm-migrate','upload')}${action('Delete local demo copy','studio-delete-demo','','outline')}${action('Cancel','close','','outline')}</div>`);
    } else if (name === 'studio-delete-demo') {
      danger('Delete local demo copy?','This permanently removes the old browser demo copy. The signed-in workspace stays available.','studio-confirm-delete-demo');
    } else if (name === 'studio-confirm-delete-demo') {
      discardLegacy();
      ctx.close();
      update('Local demo copy removed.');
    } else if (name === 'studio-confirm-migrate') {
      importLegacy();
      ctx.close();
    } else if (name === 'studio-delete-workspace') {
      open('Delete workspace data',`<form data-form="studio-delete-workspace"><p>This permanently removes your saved applications, files, email connections and activity.</p>
        ${label('Type DELETE to confirm','confirm','','required autocomplete="off"')}<div><button type="submit" class="button">Delete all data</button></div></form>`);
    } else if (name === 'studio-catalog-check') {
      catalogResult = 'Checking the official catalog sources…';
      ctx.render();
      try {
        const result = await api('catalog/check',{method:'POST',body:{}});
        catalogResult = `${result.checked.length} checked · ${result.unavailable.length} sources unavailable.`;
        await reloadAdmin();
        await refreshCatalog();
      } catch (error) { catalogResult = error.message; }
      ctx.render();
    } else if (name === 'studio-catalog-publish' && program) catalogEdit(program);
  }

  async function submit(type,form,event) {
    const data = Object.fromEntries(new FormData(form));
    const program = lookup(data.program);
    const mode = event.submitter?.value;
    if (type === 'studio-milestones') {
      const next = Object.fromEntries(milestones.map(([key])=>[key,{date:data[key],done:data[key + '-done'] === 'on'}]));
      note('Updated shared milestones','','shared',studio().shared,next);
      studio().shared = next;
    } else if (type === 'studio-dependencies' && program) {
      studio().excluded[program.id] = Object.fromEntries(milestones.map(([key])=>[key,!data[key]]));
    } else if (type === 'studio-limits') {
      studio().limits = {count:Number(data.count),budget:Number(data.budget),hours:Number(data.hours)};
    } else if (type === 'studio-candidate' && program) {
      studio().candidates[program.id] = {fee:data.fee,hours:data.hours,choice:data.choice};
    } else if (type === 'studio-cost' && program) {
      delete data.program;
      note('Updated offer and funding',program.id,'funding',studio().costs[program.id],data,data.excerpt);
      studio().costs[program.id] = data;
      ensureTracked(program);
    } else if (type === 'studio-map' && program) {
      if (!data.title.trim() || !/^https:\/\//i.test(data.source)) return announce('Enter the published requirement and an HTTPS source URL.');
      studio().requirements[program.id] ||= [];
      studio().requirements[program.id].push({id:crypto.randomUUID(),title:data.title.trim(),source:data.source,evidence:data.evidence});
    } else if (type === 'studio-evidence') {
      if (!data.value.trim()) return announce('Enter the course, project or achievement.');
      studio().evidence.push({id:crypto.randomUUID(),kind:data.kind,value:data.value.trim(),source:data.source.trim()});
    } else if (type === 'studio-upload') {
      const file = data.file;
      if (!file?.size || file.size > 10*1024*1024 || !/\.(pdf|txt)$/i.test(file.name)) return announce('Choose a PDF or TXT file up to 10 MB.');
      const mime = /\.pdf$/i.test(file.name) ? 'application/pdf' : 'text/plain';
      await api('documents?' + new URLSearchParams({name:file.name,kind:data.kind}),{method:'POST',body:file,headers:{'Content-Type':mime}});
      await reloadFiles();
    } else if (type === 'studio-clarification' && program) {
      studio().clarifications[program.id] = {...studio().clarifications[program.id],topic:data.topic,draft:data.draft};
    } else if (type === 'studio-reply' && program) {
      const source = data.source.trim();
      if (!source) return announce('Paste the reply excerpt before confirming.');
      const isDate = ['application','document'].includes(data.topic);
      const confirmed = isDate ? data.date : '';
      if (confirmed && !datesIn(source).includes(confirmed)) {
        form.querySelector('[data-studio-status]').textContent = 'The full confirmed date must appear in the pasted reply. Leave the field blank to record only the clarification.';
        return;
      }
      const clarification = {topic:data.topic,draft:data.draft,source,notes:data.notes,date:confirmed};
      studio().clarifications[program.id] = clarification;
      if (confirmed) {
        const previous = state().applications[program.id]?.confirmedDates || {};
        changeApplication(program,'confirmedDates',{...previous,[data.topic]:{date:confirmed,source,at:new Date().toISOString()}},
          data.topic === 'document' ? 'Confirmed document deadline' : 'Confirmed application deadline',source);
      } else {
        changeApplication(program,'clarification',clarification,'Confirmed admissions clarification',source);
      }
    } else if (type === 'studio-extract' || type === 'studio-receipt') {
      let items;
      if (mode === 'ai') items = (await api('extract',{method:'POST',body:{type:'evidence',text:data.source}})).items;
      else items = type === 'studio-receipt' ? receiptFacts(data.source) : localFacts(data.source);
      if (type === 'studio-receipt') items = items.filter(item=>['application_id','submission_time','outstanding'].includes(item.kind));
      return reviewEvidence(items,type === 'studio-receipt' ? program?.id || '' : null);
    } else if (type === 'studio-evidence-save' || type === 'studio-receipt-save') {
      const accepted = draftEvidence.flatMap((item,index)=>{
        const value = data['value-' + index]?.trim();
        return data['include-' + index] && value ? [{...item,value,id:crypto.randomUUID()}] : [];
      });
      if (!accepted.length) return announce('Select at least one extracted field or cancel.');
      if (type === 'studio-evidence-save') {
        studio().evidence.push(...accepted);
        for (const item of accepted) {
          if (item.kind === 'grade') {
            const grade = parseCV(item.source || item.value);
            if (grade.gpa && !state().profile.gpa) state().profile.gpa = grade.gpa;
            if (grade.scale && !state().profile.scale) state().profile.scale = grade.scale;
          }
        }
      } else if (program) {
        changeApplication(program,'receipt',accepted,'Verified submission receipt',accepted[0].source);
        if (['Shortlisted','Preparing'].includes(state().applications[program.id].status)) {
          changeApplication(program,'status','Submitted','Marked application submitted',accepted[0].source);
        }
      }
    } else if (type === 'studio-delete-workspace') {
      if (data.confirm !== 'DELETE') return announce('Type DELETE to confirm.');
      await clearWorkspace();
      ctx.close();
      return;
    } else if (type === 'studio-catalog-save' && program) {
      const {deadline,documentDeadline,ielts,tuition,applicationFee,funding,fundingSource} = data;
      await api('catalog/publish',{method:'POST',body:{programId:program.id,patch:{deadline,documentDeadline,
        ielts:ielts === '' ? '' : Number(ielts),tuition:tuition === '' ? '' : Number(tuition),applicationFee,funding,fundingSource}}});
      await refreshCatalog();
      await reloadAdmin();
    } else return;
    if (form.closest('dialog')) ctx.close();
    update(type === 'studio-reply' ? 'Admissions reply confirmed.' : 'Saved.');
  }
  return {page,click,submit,note,readinessPanel,receiptSummary,clearCache:()=>{ documents = []; draftEvidence = []; }};
}

export function syncLabel(sync) {
  return ({
    synced:'Workspace synced across devices.',
    saving:'Saving changes…',
    offline:'Cloud sync is unavailable. Pending edits are kept here for retry.',
    conflict:'A newer cloud copy exists. Export this copy before loading the cloud version.',
    local:'Browser-only workspace.'
  })[sync.status()];
}
