import {skillNames} from './data.js';

export function parseCV(text) {
  const result = {};
  const grade = text.match(/\b(?:C\.?G\.?P\.?A|G\.?P\.?A)\.?\s*(?:of\s*)?[:=]?\s*(\d(?:\.\d{1,3})?)\s*(?:(?:\/|out of)\s*(\d{1,3}(?:\.\d+)?))?/i);
  const score = text.match(/\bIELTS(?:\s+Academic)?(?:\s*\(?\s*(?:overall(?:\s+band)?|score)\s*\)?)?\s*[:=–-]?\s*([0-9](?:\.5|\.0)?)(?!\d|\.\d)/i);
  if (grade && +grade[1] > 0 && +grade[1] <= +(grade[2] || 4)) {
    result.gpa = grade[1];
    if (grade[2]) result.scale = grade[2];
  }
  if (score && +score[1] >= 1 && +score[1] <= 9) result.ielts = score[1];
  if (score) {
    for (const skill of skillNames) {
      const band = text.match(new RegExp(`\\b${skill}\\s*(?:band)?\\s*[:=]?\\s*([1-9](?:\\.5|\\.0)?)(?!\\d|\\.\\d)`, 'i'));
      if (band) result[skill] = band[1];
    }
  }
  if (/\b(computer science|computer engineering|software engineering|data science|information technology|artificial intelligence|CSE)\b/i.test(text)) {
    result.background = 'Computing / engineering';
  }
  if (/\b(machine learning|deep learning|artificial intelligence|data science|computer vision)\b/i.test(text)) result.field = 'AI & Data Science';
  else if (result.background) result.field = 'Computer Science';
  const skills = [['Python', /\bpython\b/i], ['PyTorch', /\bpytorch\b/i], ['TensorFlow', /\btensorflow\b/i], ['SQL', /\bsql\b/i], ['JavaScript', /\bjavascript\b/i], ['React', /\breact\b/i], ['Java', /\bjava\b/i], ['C++', /\bC\+\+/i], ['Git', /\bgit\b/i], ['Machine learning', /\bmachine learning\b/i], ['Excel', /\bexcel\b/i]];
  result.skills = skills.filter(([, pattern]) => pattern.test(text)).map(([label]) => label).join(', ');
  const url = text.match(/(?:https?:\/\/)?(?:www\.)?(?:github\.com|gitlab\.com|behance\.net)\/[\w./-]+/i)?.[0]?.replace(/[.)]+$/, '');
  if (url) result.portfolio = url.startsWith('http') ? url : 'https://' + url;
  return Object.fromEntries(Object.entries(result).filter(([, value]) => value));
}

export function extractRequirements(pages) {
  const result = {};
  for (const {page, text} of pages) {
    const lines = text.split(/\n/).map(line => line.trim()).filter(Boolean);
    for (const line of lines) {
      const date = line.match(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\s+[A-Za-z]{3,9}\s+20\d{2}\b|\b[A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2}\b/)?.[0];
      const time = date && new Date(date.includes('-') ? date + 'T00:00:00Z' : date + ' UTC');
      if (!result.deadline && /application\s+(deadline|closes|closing)|deadline\s+(?:to|for)\s+(?:apply|applications?)/i.test(line) && time && Number.isFinite(+time)) {
        result.deadline = {value: time.toISOString().slice(0, 10), page, excerpt: line.slice(0, 200)};
      }
      const ielts = line.match(/\bIELTS(?:\s+Academic)?(?:\s*\(?\s*(?:overall(?:\s+band)?|minimum|score)\s*\)?)?\s*[:=–-]?\s*([4-9](?:\.5|\.0)?)(?!\d|\.\d)/i)?.[1];
      if (!result.ielts && ielts) result.ielts = {value: ielts, page, excerpt: line.slice(0, 200)};
      const applicationFee = line.match(/\bapplication\s+fee\s*[:=–-]?\s*((?:USD|EUR|GBP|AUD|CAD|US\$|A\$|CA\$|[€£$])\s*[\d,.]+|[\d,.]+\s*(?:USD|EUR|GBP|AUD|CAD))\b/i)?.[1];
      if (!result.applicationFee && applicationFee) result.applicationFee = {value: applicationFee, page, excerpt: line.slice(0, 200)};
    }
    const docs = [
      ['Transcript', /transcripts?/i], ['CV / résumé', /\bCV\b|r[eé]sum[eé]/i],
      ['Statement of purpose', /statement of purpose|motivation letter/i],
      ['Recommendation letters', /recommendation letters?|letters? of recommendation|academic references/i],
      ['English test evidence', /English (?:language )?(?:test|proficiency|certificate)/i]
    ];
    for (const [label, pattern] of docs) {
      const line = lines.find(item => pattern.test(item));
      if (line && !result[label]) result[label] = {value: label, page, excerpt: line.slice(0, 200)};
    }
  }
  return result;
}

export function assess(program, profile, today) {
  const criteria = [];
  const add = (status, text) => criteria.push({status, text});
  if (program.field && profile.field) {
    const related = program.field === profile.field ||
      ([program.field, profile.field].includes('AI & Data Science') && [program.field, profile.field].includes('Computer Science'));
    add(related ? 'met' : 'gap', related ? 'Aligned with your intended field' : 'Outside your selected field');
  }
  if (program.related && profile.background) {
    const relevant = profile.background === 'Computing / engineering';
    add(relevant ? 'met' : 'check', relevant ? 'Related degree area · confirm prerequisites' : 'Verify degree or experience requirements');
  }
  if (program.ielts) {
    const below = Object.entries(program.bands || {}).filter(([skill, band]) => profile[skill] && +profile[skill] < band);
    const missing = Object.keys(program.bands || {}).filter(skill => !profile[skill]);
    if ((!profile.ielts || !+profile.ielts) && !below.length) add('gap', `Add an IELTS result · target ${program.ielts.toFixed(1)} overall`);
    else if ((profile.ielts && +profile.ielts < program.ielts) || below.length) {
      const detail = below.map(([skill, band]) => `${skill} ${band.toFixed(1)}`).join(', ');
      add('gap', `IELTS target ${program.ielts.toFixed(1)} overall${detail ? ' · ' + detail : ''}`);
    } else if (missing.length) add('check', `Add your ${missing.join(', ')} band scores`);
    else add('met', 'Meets the listed IELTS threshold');
  } else add('check', program.englishNote || 'Confirm English evidence on the official page');
  if (program.tuition === 0) add('met', 'No tuition · review semester and living costs');
  else if (program.tuition && profile[program.currency]) {
    if (Number(profile[program.currency]) >= program.tuition) add('met', 'Within your annual tuition budget');
    else add('gap', `${money(program.tuition - Number(profile[program.currency]), program.currency)} over your annual tuition budget`);
  } else add('check', program.tuition ? `Set an annual tuition budget in ${program.currency}` : 'Confirm international tuition in the official source');
  const closed = program.deadline && program.deadline < today;
  if (closed) add('gap', 'Listed application deadline has passed');
  const met = criteria.filter(criterion => criterion.status === 'met').length;
  const gaps = criteria.filter(criterion => criterion.status === 'gap').length;
  const checks = criteria.filter(criterion => criterion.status === 'check').length;
  const label = closed ? 'Deadline passed' : !profile.field ? 'Explore' : gaps ? 'Gaps to close' : checks ? 'Needs review' : 'Meets tracked checks';
  return {criteria, met, gaps, checks, label, tone: closed || gaps ? 'amber' : label === 'Meets tracked checks' ? 'green' : 'gray',
    rank: (closed ? -100 : 0) + met * 3 - gaps * 2 - checks};
}

export function money(amount, currency) {
  return new Intl.NumberFormat('en', {style:'currency', currency, currencyDisplay:'code', maximumFractionDigits:0}).format(amount);
}

export function buildRoadmap(program, profile) {
  const result = [];
  const date = program?.deadline;
  const threshold = program?.ielts;
  const needsIELTS = threshold && (!profile.ielts || +profile.ielts < threshold ||
    Object.entries(program.bands || {}).some(([skill, band]) => !profile[skill] || +profile[skill] < band));
  if (needsIELTS || !profile.ielts) {
    const bands = Object.entries(program?.bands || {}).filter(([skill, band]) => !profile[skill] || +profile[skill] < band);
    const weak = bands.map(([skill, band]) => `${skill} ${band.toFixed(1)}`).join(', ');
    const hours = profile.hours || '5';
    result.push(
      {id:'diagnostic', time:'Week 1', title:'Take a timed IELTS Academic diagnostic', detail:threshold ? `Record all four bands. Target ${threshold.toFixed(1)} overall${weak ? ' and review these bands: ' + weak : ''}.` : 'Record all four bands and confirm the target on your shortlisted program pages.'},
      {id:'practice', time:'Weeks 2–3', title:'Practice your lowest-scoring skills', detail:`Set aside ${hours} hours a week. Split time between timed tasks, reviewing mistakes and retrying weak sections.`},
      {id:'mock', time:'Week 4', title:'Retake a full mock and plan the official test', detail: date ? `Check the English evidence deadline, along with test availability and reporting time. The listed application deadline is ${prettyDate(date)}.` : 'Check test availability and allow time for scores to reach the university.'}
    );
  }
  if (program?.englishNote) result.push({id:'english-proof',time:'This week',title:'Confirm which English evidence the program accepts',detail:program.englishNote + '. Check the official program source before booking a test.'});
  if (!profile.transcript) result.push({id:'transcript', time:'This week',title:'Request your official transcript',detail:'Confirm whether the program needs certified copies, translations or a grading-scale statement.'});
  if (!profile.portfolio) result.push({id:'portfolio',time:'This week',title:'Add one portfolio project with evidence',detail:'Link the project and explain your contribution, the tools you used and what the result demonstrates.'});
  if (!profile.sop) result.push({id:'sop',time:'Next 2 weeks',title:'Draft a program-specific statement',detail:'Connect one relevant project, two course features and your next study or career goal.'});
  if (!profile.references) result.push({id:'references',time:'This week',title:'Contact potential referees',detail:'Share your CV, target course and submission timeline.'});
  result.push({id:'verify',time:'Before you apply',title:'Verify entry requirements and your costs',detail:program?.academics || 'Confirm intake, degree equivalency, English evidence, tuition and living costs on the official program page.'});
  result.push({id:'submit',time:date ? 'By ' + prettyDate(date) : 'Before the official deadline',title:'Review and submit the application',detail:program?.documentDeadline ? `The separate document deadline is ${prettyDate(program.documentDeadline)}. Confirm the official time zone.` : 'Check the official portal for supporting document dates and confirm receipt.'});
  return result;
}

export function prettyDate(date) {
  return new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}).format(new Date(date + 'T00:00:00Z'));
}
