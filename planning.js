export const milestones = [
  ['ielts','IELTS result ready'],['transcript','Transcript available'],['references','References available'],
  ['sop','Statement of purpose ready'],['portfolio','Portfolio ready']
];
export const fundingFields = [
  ['applicationFee','Application fee'],['tuition','Tuition for planning period'],['living','Estimated living costs'],
  ['deposit','Upfront deposit'],['award','Scholarship amount']
];

const validDate = value => /^20\d\d-\d\d-\d\d$/.test(value || '');
export function dayOffset(value, days) {
  if (!validDate(value)) return '';
  return new Date(Date.parse(value + 'T00:00:00Z') + days*86400000).toISOString().slice(0,10);
}
export function applicationDates(program,record) {
  return {
    application:record.confirmedDates?.application?.date || program.deadline || '',
    document:record.confirmedDates?.document?.date || program.documentDeadline || ''
  };
}

export function readiness(program, record, plan, date) {
  const deadlines = applicationDates(program,record);
  const items = milestones.map(([key,label])=>{
    const shared = plan.shared[key];
    const relevant = !plan.excluded?.[program.id]?.[key];
    const deadline = (['transcript','references','ielts'].includes(key) ? deadlines.document : '') || deadlines.application;
    const latest = dayOffset(deadline,-2);
    const expected = shared?.date || '';
    let status = 'Date needed';
    if (shared?.done) status = 'Ready';
    else if (!deadline) status = 'Verify deadline';
    else if (deadline < date || (expected && expected > deadline)) status = 'At risk';
    else if (expected && expected > latest) status = 'Tight';
    else if (expected) status = 'On track';
    return {key,label,relevant,deadline,latest,expected,status};
  }).filter(item=>item.relevant);
  const priority = ['At risk','Tight','Verify deadline','Date needed','On track'];
  const status = deadlines.application && deadlines.application < date ? 'At risk' :
    priority.find(value=>items.some(item=>item.status === value)) || (deadlines.application ? 'Ready' : 'Verify deadline');
  return {deadlines,items,status};
}

export function shortlist(candidates, limits) {
  const risk = {'Ready':0,'On track':0,'Tight':1,'Date needed':2,'Verify deadline':2,'At risk':3};
  const left = {budget:limits.budget,hours:limits.hours};
  const weeks = new Map();
  const chosen = [];
  const skipped = [];
  const ranked = candidates.slice().sort((a,b)=>Number(b.locked)-Number(a.locked) ||
    (risk[a.readiness] ?? 3) - (risk[b.readiness] ?? 3) || b.rank-a.rank ||
    Number(b.funding)-Number(a.funding) || a.id.localeCompare(b.id));
  for (const candidate of ranked) {
    const week = candidate.deadline ? Math.floor((Date.parse(candidate.deadline) - Date.UTC(1970,0,5))/604800000) : null;
    const used = weeks.get(week) || 0;
    const reason = candidate.skip ? 'Skipped by you' : candidate.readiness === 'At risk' && !candidate.locked ? 'Deadline at risk' :
      candidate.fee == null ? 'Add the application fee in BDT' :
      candidate.hours == null ? 'Add an application time estimate' :
      chosen.length >= limits.count ? 'Application count limit' :
      candidate.fee > left.budget ? 'Application fee budget limit' :
      candidate.hours > left.hours ? 'Time limit' : week != null && used >= 2 ? 'Two applications already due that week' : '';
    if (reason) skipped.push({...candidate,reason});
    else {
      chosen.push(candidate);
      left.budget -= candidate.fee;
      left.hours -= candidate.hours;
      weeks.set(week,used+1);
    }
  }
  return {chosen,skipped,left};
}

export function finance(entry) {
  const value = name => entry[name] === '' || entry[name] == null ? null : Number(entry[name]);
  const currency = entry.currency || 'BDT';
  const rate = currency === 'BDT' ? 1 : value('rate');
  const fees = value('applicationFee');
  const tuition = value('tuition');
  const living = value('living');
  const deposit = value('deposit');
  const award = value('award');
  const total = fees != null && tuition != null && living != null ? fees + tuition + living : null;
  const fundingAvailable = deposit != null && award != null && entry.awardDate && entry.depositDate && entry.awardDate <= entry.depositDate;
  return {currency,rate,fees,tuition,living,deposit,award,total,
    afterAward:total == null || award == null ? null : Math.max(0,total-award),
    upfront:deposit == null ? null : Math.max(0,deposit-(fundingAvailable ? award : 0)),
    fundingTimingKnown:Boolean(entry.awardDate && entry.depositDate)};
}

export function receiptFacts(source) {
  const results = [];
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    const id = trimmed.match(/\b(?:application|submission|reference)\s*(?:ID|number|ref(?:erence)?|#)\s*[:#]?\s*([\w-]{4,35})/i)?.[1];
    if (id) results.push({kind:'application_id',value:id,source:trimmed});
    const time = trimmed.match(/\b(?:submission time|submitted (?:at|on)|received (?:at|on))\s*:?\s*(.{4,120})/i)?.[1];
    if (time) results.push({kind:'submission_time',value:time,source:trimmed});
    if (/\b(?:pending|outstanding|awaiting)\b/i.test(trimmed) && !/\b(?:no|nothing)\s+(?:items?\s+)?(?:pending|outstanding)\b/i.test(trimmed)) {
      results.push({kind:'outstanding',value:trimmed.slice(0,180),source:trimmed});
    }
  }
  return results.slice(0,12);
}
