export const countries = {
  Germany: '🇩🇪', Finland: '🇫🇮', 'United Kingdom': '🇬🇧', Ireland: '🇮🇪',
  Australia: '🇦🇺', Canada: '🇨🇦', 'United States': '🇺🇸', Other: '🌐'
};

export const programs = [
  {
    id: 'saarland', university: 'Saarland University', name: 'MSc Data Science and Artificial Intelligence',
    country: 'Germany', field: 'AI & Data Science', related: true, intake: 'Winter 2027',
    tuition: 0, currency: 'EUR', feeLabel: 'No tuition · semester fee applies', deadline: '2027-05-15',
    englishNote: 'CEFR C1 · check accepted proof',
    academics: 'Confirm academic and subject prerequisites in the program regulations.',
    source: 'https://www.uni-saarland.de/en/study/programmes/master/data-science.html',
    links: []
  },
  {
    id: 'aalto', university: 'Aalto University', name: 'MSc Machine Learning, Data Science and Artificial Intelligence',
    country: 'Finland', field: 'AI & Data Science', related: true, intake: 'Autumn 2027',
    tuition: 17000, currency: 'EUR', deadline: '2027-01-05', documentDeadline: '2027-01-12',
    ielts: 6.5, bands: {writing: 6},
    academics: 'Review prerequisites in mathematics, statistics and computer science.',
    source: 'https://www.aalto.fi/en/study-options/machine-learning-data-science-and-artificial-intelligence-master-of-science-technology',
    links: [
      ['IELTS requirements', 'https://www.aalto.fi/en/admission-services/language-requirements-in-masters-admissions'],
      ['Application dates', 'https://www.aalto.fi/en/admission-services/apply-to-masters-programmes']
    ]
  },
  {
    id: 'surrey', university: 'University of Surrey', name: 'MSc Artificial Intelligence',
    country: 'United Kingdom', field: 'AI & Data Science', related: true, intake: 'September 2027',
    tuition: 29100, currency: 'GBP', ielts: 6.5, bands: {writing: 6, listening: 5.5, reading: 5.5, speaking: 5.5},
    academics: 'A relevant UK 2:2 honours degree or a recognised international equivalent. Check equivalency for your degree.',
    source: 'https://www.surrey.ac.uk/postgraduate/artificial-intelligence-msc',
    links: [['2027 tuition', 'https://www.surrey.ac.uk/fees-and-funding/tuition-fees/postgraduate-taught-course-fees-2027-entry']]
  },
  {
    id: 'ucd', university: 'University College Dublin', name: 'MSc Computer Science (Negotiated Learning)',
    country: 'Ireland', field: 'Computer Science', related: true, intake: 'Check program page',
    ielts: 6.5, bands: {writing: 6, listening: 6, reading: 6, speaking: 6},
    academics: 'A related upper second-class degree or equivalent, or at least three years of relevant industry experience.',
    source: 'https://hub.ucd.ie/usis/!W_HU_MENU.P_PUBLISH?KEYWORD=msc+computer+science+negotiated+learning&MAJR=T150&p_tag=COURSE',
    links: []
  },
  {
    id: 'monash', university: 'Monash University', name: 'Master of Artificial Intelligence',
    country: 'Australia', field: 'AI & Data Science', related: false, intake: 'February or July',
    tuition: 60040, currency: 'AUD', ielts: 6.5, bands: {writing: 6, listening: 6, reading: 6, speaking: 6},
    academics: 'The two-year entry route accepts an equivalent bachelor’s degree with a credit average. The shorter route has additional subject prerequisites.',
    source: 'https://www.monash.edu/study/courses/find-a-course/artificial-intelligence-c6007?international=true',
    links: []
  }
];

export const skillNames = ['listening','reading','writing','speaking'];
export const defaultDocs = ['Transcript', 'CV / résumé', 'Statement of purpose', 'Recommendation letters', 'English test evidence'];
export const fields = ['AI & Data Science', 'Computer Science', 'Other'];
export const statuses = ['Shortlisted', 'Preparing', 'Submitted', 'Interview', 'Offer received', 'Closed'];
export const demoProfile = {
  name: 'Nadia', field: 'AI & Data Science', background: 'Computing / engineering',
  gpa: '3.55', scale: '4', ielts: '6', writing: '5.5', listening: '6.5', reading: '6', speaking: '6',
  EUR: '19000', GBP: '26000', AUD: '45000', hours: '6', transcript: true,
  portfolio: 'https://github.com/', skills: 'Python, PyTorch, SQL', summary: 'Built a breast ultrasound image segmentation project and evaluated model errors.'
};
