const months = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const monthPattern = months.map(name => name.slice(0,3) + '(?:' + name.slice(3) + ')?').join('|');
const datePattern = new RegExp(
  '\\b(?:20\\d{2}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:' + monthPattern +
  ')\\.?(?:[ ,]+20\\d{2})?|(?:' + monthPattern +
  ')\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:[ ,]+20\\d{2})?)\\b', 'gi'
);

export const exampleEmail = [
  'From: Admissions team',
  'Subject: Aalto University application – documents and interview',
  '',
  'Please upload your updated transcript by 10 January 2027.',
  'Your interview is scheduled for 18 January 2027.',
  'Please reply to confirm your availability by 12 January 2027.'
].join('\n');

function validDate(year, month, day) {
  const value = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value ? value : '';
}

export function datesIn(text) {
  const found = [];
  for (const hit of text.matchAll(datePattern)) {
    const match = hit[0];
    const iso = /^(20\d{2})-(\d{2})-(\d{2})$/.exec(match);
    if (iso) {
      const value = validDate(+iso[1],+iso[2],+iso[3]);
      if (value) found.push(value);
      continue;
    }
    const year = match.match(/\b20\d{2}\b/)?.[0];
    const day = match.match(/\b\d{1,2}(?=\D|$)/)?.[0];
    const word = match.match(monthHint)?.[0]?.toLowerCase();
    const month = months.findIndex(name => name.startsWith(word)) + 1;
    const value = year && day && month && validDate(+year,month,+day);
    if (value) found.push(value);
  }
  return [...new Set(found)];
}

export function suggestProgram(email, programs) {
  const body = email.toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ');
  const matches = programs.filter(program => {
    const university = program.university.toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    return university.length > 5 && (' ' + body + ' ').includes(' ' + university + ' ');
  });
  if (matches.length <= 1) return matches[0]?.id || '';
  const exact = matches.filter(program => {
    const name = program.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    return name && (' ' + body + ' ').includes(' ' + name + ' ');
  });
  return exact.length === 1 ? exact[0].id : '';
}

export const taskKinds = {
  document:'Document submission',
  application:'Application submission',
  interview:'Interview',
  reply:'Reply / confirm',
  payment:'Payment',
  other:'Other'
};

const actions = {
  reply:/\b(?:reply|respond|rsvp|confirm (?:your )?(?:availability|attendance|participation)|let us know|email us)\b/i,
  interview:/\binterview\b.*\b(?:scheduled|invited|book|schedule|attend|take place|will be|on\s+\d)|\b(?:invited|attend|book|schedule)\b.*\binterview\b/i,
  application:/\b(?:submit|complete|file)\b.{0,55}\bapplication\b|\bapplication\b.{0,30}\b(?:deadline|closes?)\b/i,
  document:/\b(?:transcripts?|documents?|certificates?|passports?|recommendation letters?|references?|ielts|test (?:report|scores?|results?)|english (?:evidence|test)|degree proof|portfolio|statement of purpose)\b/i,
  payment:/\b(?:pay|deposit|payment|acceptance fee)\b/i
};
const request = /\b(?:please|kindly|must|need to|required|submit|send|upload|provide|bring|complete|due|deadline|outstanding)\b/i;
const pastOrNegative = /\b(?:do not|don't|no (?:action|need)|(?:already|we (?:have )?) received|has been received|deadline has passed|(?:no longer|not) required)\b/i;
const monthHint = new RegExp('\\b(?:' + monthPattern + ')\\b','i');
const dateHint = /\b(?:today|tomorrow|next (?:week|month|monday|tuesday|wednesday|thursday|friday)|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?)\b/i;

export function extractEmailTasks(email) {
  const lines = email.split(/\r?\n/);
  const tasks = [];
  for (let index = 0; index < lines.length && tasks.length < 8; index++) {
    const line = lines[index].trim().replace(/^[-*•]\s+/, '');
    if (!line || /^\s*(?:from|to|date|sent|subject|cc):/i.test(line) || line.startsWith('>')) continue;
    const segments = line.split(/(?<=[.!?])\s+(?=[A-Z])|;\s+(?=(?:please|kindly|your|we)\b)/i).filter(Boolean);
    for (const segment of segments) {
      if (tasks.length >= 8 || pastOrNegative.test(segment)) continue;
      const kind = actions.reply.test(segment) ? 'reply' : actions.interview.test(segment) ? 'interview'
        : actions.document.test(segment) && request.test(segment) ? 'document'
        : actions.application.test(segment) ? 'application' : actions.payment.test(segment) && request.test(segment) ? 'payment'
        : request.test(segment) && /\b(?:please|must|required|deadline|due)\b/i.test(segment) ? 'other' : '';
      if (!kind) continue;
      const dates = datesIn(segment);
      let source = segment;
      const following = lines[index + 1]?.trim();
      if (!dates.length && segments.length === 1 && /^(?:deadline|due(?: date)?|by|on|date|interview date)\s*[:\s]/i.test(following || '')) {
        dates.push(...datesIn(following));
        source += '\n' + following;
      }
      const title = segment.replace(/^\s*(?:please|kindly)\s+/i, '')
        .replace(/\s+(?:no later than|by|on|before)\s+(?=\d|[A-Z][a-z]{2,9}\b).+$/i, '')
        .replace(/\s+/g,' ').replace(/[.!;]+$/,'').trim().slice(0,150);
      tasks.push({kind,title:title ? title[0].toUpperCase() + title.slice(1) : taskKinds[kind],
        date:dates.length === 1 ? dates[0] : '', dates, source:source.slice(0,480),
        dateReview:dates.length !== 1 && (dates.length > 1 || dateHint.test(source) || monthHint.test(source))});
    }
  }
  return tasks;
}

export function deadlineConflict(task, program) {
  if (!task.date || !program) return null;
  const field = task.kind === 'application' ? 'deadline' : task.kind === 'document' ? 'documentDeadline' : '';
  const date = field && program[field];
  return date && date !== task.date ? {date,label:field === 'deadline' ? 'Listed application deadline' : 'Listed document deadline'} : null;
}

const calendarText = value => value.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[;,]/g,char => '\\' + char);

function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let chunk = '';
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    if (size + width > 75) {
      parts.push(chunk);
      chunk = ' ';
      size = 1;
    }
    chunk += char;
    size += width;
  }
  parts.push(chunk);
  return parts.join('\r\n');
}

export function calendarEvent(task, program, stamp = new Date()) {
  const timestamp = date => date.toISOString().replace(/[-:]|\.\d{3}/g,'');
  const date = task.date.replaceAll('-','');
  const start = task.start && Number.isFinite(+new Date(task.start)) ? new Date(task.start) : null;
  const times = start ? [`DTSTART:${timestamp(start)}`, `DTEND:${timestamp(new Date(+start + 30 * 60_000))}`]
    : [`DTSTART;VALUE=DATE:${date}`];
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Studybound//Admissions Inbox//EN','BEGIN:VEVENT',
    `UID:${task.id}@studybound`, `DTSTAMP:${timestamp(stamp)}`, ...times,
    `SUMMARY:${calendarText(task.title + ' · ' + program.university)}`,
    `DESCRIPTION:${calendarText('Admissions email excerpt: ' + task.source)}`,
    'END:VEVENT','END:VCALENDAR',''
  ].map(foldCalendarLine).join('\r\n');
}
