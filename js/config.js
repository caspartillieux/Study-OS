/**
 * config.js — everything that describes *what* Study Hub tracks.
 *
 * To add a subject later (Psychology, Maths AI, ...), change `enabled: false`
 * to `true` on its entry in SUBJECTS and, if you like, fill in its topics in
 * DEFAULT_TOPICS. No other code needs to change: tabs, forms, filters,
 * import validation and reports all read from this file.
 */

/** Error types, in the order they appear in forms. `group` drives the
 *  "knowledge vs technique" breakdown on the Weak spots screen. */
export const ERROR_TYPES = [
  { id: 'knowledge_gap',   label: 'Knowledge gap',          group: 'knowledge' },
  { id: 'misread',         label: 'Misread question',       group: 'technique' },
  { id: 'command_term',    label: 'Command term',           group: 'technique' },
  { id: 'careless',        label: 'Calculation/careless',   group: 'technique' },
  { id: 'time_pressure',   label: 'Time pressure',          group: 'technique' },
  { id: 'exam_technique',  label: 'Exam technique',         group: 'technique' },
  // A lucky guess is a hidden knowledge gap, so it counts as "knowledge".
  { id: 'guessed_correct', label: 'Guessed correct',        group: 'knowledge' },
];

export const STATUSES = [
  { id: 'open',      label: 'Open' },
  { id: 'retesting', label: 'Retesting' },
  { id: 'mastered',  label: 'Mastered' },
];

/** Spaced-retest rules (used by the Retest quiz in Phase 2).
 *  New mistake → first retest after 3 days. "Got it" → 7 days.
 *  A second "Got it" in a row → mastered, with one final check after 21 days.
 *  "Missed" at any point → streak resets, next retest in 3 days. */
export const SPACING = { intervals: [3, 7, 21], masteredAfter: 2, missReset: 3 };

export const PRACTICE_TYPES = [
  { id: 'sat_bank', label: 'SAT question bank filter' },
  { id: 'ib_ref',   label: 'IB past-paper reference' },
  { id: 'custom',   label: 'Custom question + mark scheme' },
  { id: 'youtube',  label: 'YouTube link' },
];

/** Exams shown in the Settings countdown. Dates are editable in Settings. */
export const DEFAULT_EXAMS = [
  { id: 'ib',  label: 'IB exams (May 2028)', date: '2028-04-27' },
  { id: 'sat', label: 'SAT',                 date: '' },
];

/**
 * Subjects. Order here = order of the tabs.
 *  kind: 'ib' | 'sat'     — decides topic labels (SAT: domain → skill → difficulty)
 *  exam: which DEFAULT_EXAMS entry the countdown uses
 *  questionTypes: options for the "question type" field
 *  theme: soft colours for this subject's page (accent, hero gradient, background tint)
 */
export const SUBJECTS = [
  {
    id: 'bio', name: 'Biology HL', short: 'Biology', kind: 'ib', exam: 'ib', enabled: true,
    // Soft sage → teal. `accent` is used for buttons/charts, `from`/`to` for the hero gradient.
    theme: { accent: '#25846f', from: '#86d6bf', to: '#2e9c86', tint: '#e3f4ef' },
    questionTypes: ['Paper 1A (MCQ)', 'Paper 1B (data-based)', 'Paper 2A (short answer)', 'Paper 2B (extended response)', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '4' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'sat', name: 'SAT', short: 'SAT', kind: 'sat', exam: 'sat', enabled: true,
    // Soft peach → rose.
    theme: { accent: '#c24d6c', from: '#f6ac9c', to: '#d95f7f', tint: '#fbe9ec' },
    questionTypes: ['Multiple choice', 'Student-produced response'],
    baseline: { label: 'Starting score', value: '1320 (Math 690 · R&W 630)' },
    target:   { label: 'Target', value: '1550' },
  },
  // ---- Later subjects: flip enabled to true to add a tab. ----
  { id: 'psych', theme: { accent: '#8a6fd8', from: '#c3b2f5', to: '#8a6fd8', tint: '#efeafc' }, name: 'Psychology HL',          short: 'Psychology', kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Paper 1', 'Paper 2', 'Paper 3', 'Other'] },
  { id: 'maths', theme: { accent: '#d98a2b', from: '#f6cb7e', to: '#d98a2b', tint: '#fcf1e0' }, name: 'Maths AI HL',            short: 'Maths AI',   kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Paper 1', 'Paper 2', 'Paper 3', 'Other'] },
  { id: 'geog', theme: { accent: '#3d93b8', from: '#93d0e8', to: '#3d93b8', tint: '#e4f2f8' },  name: 'Geography SL',           short: 'Geography',  kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Paper 1', 'Paper 2', 'Other'] },
  { id: 'eng', theme: { accent: '#b8607a', from: '#e7a8bb', to: '#b8607a', tint: '#f8e8ee' },   name: 'English Lit & Perf. SL', short: 'English',    kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Paper 1', 'Paper 2', 'Other'] },
  { id: 'span', theme: { accent: '#c9762e', from: '#f2b98a', to: '#c9762e', tint: '#fbeee2' },  name: 'Spanish B SL',           short: 'Spanish',    kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Paper 1', 'Paper 2 (listening)', 'Paper 2 (reading)', 'Other'] },
  { id: 'tok', theme: { accent: '#6b7a8f', from: '#b5c0cf', to: '#6b7a8f', tint: '#edf0f4' },   name: 'TOK',                    short: 'TOK',        kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Essay', 'Exhibition', 'Other'] },
  { id: 'ee', theme: { accent: '#7a6a9e', from: '#bfb3d9', to: '#7a6a9e', tint: '#efecf6' },    name: 'Extended Essay',         short: 'EE',         kind: 'ib', exam: 'ib', enabled: false, questionTypes: ['Draft feedback', 'Other'] },
];

/** Default topic trees. Shape: [{ topic, subtopics: [..] }].
 *  `verified: false` shows an "unverified" badge until Caspar confirms the
 *  list in Settings. The SAT list follows the official College Board
 *  domains and skills used by the SAT Suite Question Bank. */
export const DEFAULT_TOPICS = {
  sat: {
    verified: true,
    source: 'College Board SAT Suite Question Bank (digital SAT domains & skills)',
    tree: [
      // Math
      { topic: 'Algebra', section: 'Math', subtopics: [
        'Linear equations in one variable',
        'Linear functions',
        'Linear equations in two variables',
        'Systems of two linear equations in two variables',
        'Linear inequalities in one or two variables' ] },
      { topic: 'Advanced Math', section: 'Math', subtopics: [
        'Nonlinear functions',
        'Nonlinear equations in one variable and systems of equations in two variables',
        'Equivalent expressions' ] },
      { topic: 'Problem-Solving and Data Analysis', section: 'Math', subtopics: [
        'Ratios, rates, proportional relationships, and units',
        'Percentages',
        'One-variable data: Distributions and measures of center and spread',
        'Two-variable data: Models and scatterplots',
        'Probability and conditional probability',
        'Inference from sample statistics and margin of error',
        'Evaluating statistical claims: Observational studies and experiments' ] },
      { topic: 'Geometry and Trigonometry', section: 'Math', subtopics: [
        'Area and volume',
        'Lines, angles, and triangles',
        'Right triangles and trigonometry',
        'Circles' ] },
      // Reading and Writing
      { topic: 'Information and Ideas', section: 'Reading and Writing', subtopics: [
        'Central Ideas and Details',
        'Inferences',
        'Command of Evidence' ] },
      { topic: 'Craft and Structure', section: 'Reading and Writing', subtopics: [
        'Words in Context',
        'Text Structure and Purpose',
        'Cross-Text Connections' ] },
      { topic: 'Expression of Ideas', section: 'Reading and Writing', subtopics: [
        'Rhetorical Synthesis',
        'Transitions' ] },
      { topic: 'Standard English Conventions', section: 'Reading and Writing', subtopics: [
        'Boundaries',
        'Form, Structure, and Sense' ] },
    ],
  },
  bio: {
    verified: false,
    source: 'IB Biology guide (first assessment 2025) — placeholder, please check against your copy',
    tree: [
      { topic: 'A Unity and diversity', subtopics: [
        'A1.1 Water', 'A1.2 Nucleic acids',
        'A2.1 Origins of cells (AHL)', 'A2.2 Cell structure', 'A2.3 Viruses (AHL)',
        'A3.1 Diversity of organisms', 'A3.2 Classification and cladistics (AHL)',
        'A4.1 Evolution and speciation', 'A4.2 Conservation of biodiversity' ] },
      { topic: 'B Form and function', subtopics: [
        'B1.1 Carbohydrates and lipids', 'B1.2 Proteins',
        'B2.1 Membranes and membrane transport', 'B2.2 Organelles and compartmentalization', 'B2.3 Cell specialization',
        'B3.1 Gas exchange', 'B3.2 Transport', 'B3.3 Muscle and motility (AHL)',
        'B4.1 Adaptation to environment', 'B4.2 Ecological niches' ] },
      { topic: 'C Interaction and interdependence', subtopics: [
        'C1.1 Enzymes and metabolism', 'C1.2 Cell respiration', 'C1.3 Photosynthesis',
        'C2.1 Chemical signalling (AHL)', 'C2.2 Neural signalling',
        'C3.1 Integration of body systems', 'C3.2 Defence against disease',
        'C4.1 Populations and communities', 'C4.2 Transfers of energy and matter' ] },
      { topic: 'D Continuity and change', subtopics: [
        'D1.1 DNA replication', 'D1.2 Protein synthesis', 'D1.3 Mutations and gene editing',
        'D2.1 Cell and nuclear division', 'D2.2 Gene expression (AHL)', 'D2.3 Water potential',
        'D3.1 Reproduction', 'D3.2 Inheritance', 'D3.3 Homeostasis',
        'D4.1 Natural selection', 'D4.2 Stability and change', 'D4.3 Climate change' ] },
      { topic: 'Skills / NOS', subtopics: [
        'Experimental skills', 'Mathematical skills', 'Data analysis', 'Nature of science' ] },
    ],
  },
};

export const SAT_DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
export const SAT_BANK_URL = 'https://satsuitequestionbank.collegeboard.org';

/** Days without an export before the reminder banner appears. */
export const EXPORT_REMINDER_DAYS = 7;

export const IMPORT_SCHEMA_ID = 'study-hub/v1';

export const enabledSubjects = () => SUBJECTS.filter(s => s.enabled);
export const subjectById = id => SUBJECTS.find(s => s.id === id);
export const errorTypeById = id => ERROR_TYPES.find(e => e.id === id);
