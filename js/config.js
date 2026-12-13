/**
 * config.js — everything that describes *what* Study Hub tracks.
 *
 * Subjects, their topic lists, exam dates and error types all live here.
 * To add or hide a subject, edit its entry in SUBJECTS (enabled: true/false)
 * and its topics in DEFAULT_TOPICS. No other code needs to change: tabs,
 * forms, filters, import validation, Today, the chat and the weekly report
 * all read from this file.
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
  { id: 'open',     label: 'Open' },
  { id: 'mastered', label: 'Mastered' },
];

export const PRACTICE_TYPES = [
  { id: 'sat_bank', label: 'SAT question bank filter' },
  { id: 'ib_ref',   label: 'IB past-paper reference' },
  { id: 'custom',   label: 'Custom question + mark scheme' },
  { id: 'youtube',  label: 'YouTube link' },
];

/** Exams and deadlines shown in the countdowns. Dates are editable in Settings. */
export const DEFAULT_EXAMS = [
  { id: 'ib',  label: 'IB exams (May 2028)', date: '2028-04-27' },
  { id: 'tok', label: 'TOK essay deadline',  date: '' },
  { id: 'ee',  label: 'EE final deadline',   date: '' },
  { id: 'sat', label: 'SAT',                 date: '2027-03-06' },
];

/** One calm palette shared by every subject (muted sage, no bright colours).
 *  accent: buttons, links, charts · from/to: the soft hero gradient · tint: background glow. */
export const THEME = { accent: '#557a6c', from: '#eef3ef', to: '#d3e2da', tint: '#e8efea' };

/**
 * Subjects. Order here = order of the tabs.
 *  name / short: full name (page, chat) and tab label
 *  kind: 'ib' | 'sat'     — decides topic labels (SAT: domain → skill → difficulty)
 *  exam: which DEFAULT_EXAMS entry the countdown uses
 *  course: the exact course and guide, told to Claude so answers match the syllabus
 *  aliases: other spellings accepted when importing JSON
 *  questionTypes: options for the "question type" field
 *  baseline / target: starting values for the grade shown at the top (editable in the app)
 *  noun: what a marked piece of work is called (default "test")
 *  features: switch page sections off (tests, trend, today); all on by default
 */
export const SUBJECTS = [
  {
    id: 'bio', name: 'Biology HL', short: 'Biology', kind: 'ib', exam: 'ib', enabled: true,
    course: 'IB Diploma Biology HL (guide for first assessment 2025)',
    aliases: ['biology', 'biologyhl', 'biohl'],
    questionTypes: ['Paper 1A (MCQ)', 'Paper 1B (data-based)', 'Paper 2A (short answer)', 'Paper 2B (extended response)', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '4' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'psych', name: 'Psychology HL', short: 'Psychology', kind: 'ib', exam: 'ib', enabled: true,
    course: 'IB Diploma Psychology HL (guide for first assessment 2027)',
    aliases: ['psychology', 'psychologyhl', 'psy', 'psychhl'],
    questionTypes: ['Paper 1', 'Paper 2', 'Paper 3 (HL)', 'Research proposal (IA)', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'maths', name: 'Maths AI HL', short: 'Maths AI', kind: 'ib', exam: 'ib', enabled: true,
    course: 'IB Diploma Mathematics: applications and interpretation HL (guide for first assessment 2021)',
    aliases: ['math', 'mathematics', 'mathsai', 'mathai', 'mathematicsai', 'mathsaihl', 'mathaihl', 'aihl',
      'mathematicsapplicationsandinterpretation', 'mathematicsapplicationsandinterpretationhl', 'mathsapplicationsandinterpretation'],
    questionTypes: ['Paper 1', 'Paper 2', 'Paper 3 (HL)', 'Exploration (IA)', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'geog', name: 'Geography SL', short: 'Geography', kind: 'ib', exam: 'ib', enabled: true,
    course: 'IB Diploma Geography SL (guide for first assessment 2019)',
    aliases: ['geography', 'geographysl', 'geo', 'geogsl'],
    questionTypes: ['Paper 1 (options)', 'Paper 2 (core)', 'Fieldwork (IA)', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'eng', name: 'English Lit & Performance SL', short: 'English', kind: 'ib', exam: 'ib', enabled: true,
    course: 'IB Diploma English A: Literature and performance SL (guide for first assessment 2026)',
    aliases: ['english', 'englishsl', 'englisha', 'englishlit', 'englishliterature', 'literatureandperformance',
      'englishliteratureandperformance', 'englishliteratureandperformancesl', 'englishlitperf', 'englishlitperfsl',
      'englishlitandperformance', 'englishlitandperformancesl', 'englishalitandperformance', 'englishaliteratureandperformance'],
    questionTypes: ['Paper 1', 'Written assignment', 'Transformative performance', 'Individual oral', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'span', name: 'Spanish B SL', short: 'Spanish', kind: 'ib', exam: 'ib', enabled: true,
    course: 'IB Diploma Spanish B SL (language B guide for first assessment 2020)',
    aliases: ['spanish', 'spanishb', 'spanishbsl', 'spanishsl', 'espanol', 'espanolb'],
    questionTypes: ['Paper 1 (writing)', 'Paper 2 (listening)', 'Paper 2 (reading)', 'Individual oral', 'Internal test', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
  },
  {
    id: 'tok', name: 'Theory of Knowledge', short: 'TOK', kind: 'ib', exam: 'tok', enabled: false,
    course: 'IB Diploma Theory of knowledge (guide for first assessment 2022)',
    aliases: ['theoryofknowledge'],
    questionTypes: ['Exhibition', 'Essay', 'Class task', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
    gradeHint: 'A–E',
    noun: { one: 'assessment', many: 'assessments' },
  },
  {
    id: 'ee', name: 'Extended Essay', short: 'EE', kind: 'ib', exam: 'ee', enabled: false,
    course: 'IB Diploma Extended essay (guide for first assessment 2027)',
    aliases: ['extendedessay'],
    questionTypes: ['Draft', 'Supervisor feedback', 'Other'],
    baseline: { label: 'Current grade', value: '' },
    target:   { label: 'Target', value: '' },
    gradeHint: 'A–E',
    noun: { one: 'assessment', many: 'assessments' },
  },
  {
    id: 'sat', name: 'SAT', short: 'SAT', kind: 'sat', exam: 'sat', enabled: true,
    course: 'Digital SAT (College Board)',
    aliases: ['digitalsat'],
    questionTypes: ['Multiple choice', 'Student-produced response'],
    baseline: { label: 'Starting score', value: '1320 (Math 690 · R&W 630)' },
    target:   { label: 'Target', value: '1550' },
    gradeHint: '400–1600',
    // Practice tests are taken and scored in Bluebook, so the SAT page is
    // just the score, weak spots and mistakes (each mistake notes its source).
    features: { tests: false, trend: false, today: false },
  },
];

/** Where SAT mistakes usually come from (suggestions in the "Source" field). */
export const SAT_SOURCES = ['Bluebook practice test', 'SAT Suite Question Bank', 'Khan Academy official SAT prep', 'Real SAT (score report)', 'School practice'];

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
  psych: {
    verified: false,
    source: 'IB Psychology guide (first assessment 2027): concepts, approaches, research methodology, contexts and HL extensions. Please check against your copy',
    tree: [
      { topic: 'Concepts', subtopics: [
        'Bias', 'Causality', 'Change', 'Measurement', 'Perspective', 'Responsibility' ] },
      { topic: 'Approaches', subtopics: [
        'Biological approach', 'Cognitive approach', 'Sociocultural approach' ] },
      { topic: 'Research methodology', subtopics: [
        'Quantitative methods', 'Qualitative methods', 'Sampling and generalisability', 'Ethics in research', 'Evaluating studies' ] },
      { topic: 'Contexts', subtopics: [
        'Health and well-being', 'Human development', 'Human relationships', 'Learning and cognition' ] },
      { topic: 'HL extensions', subtopics: [
        'Culture', 'Motivation', 'Technology' ] },
      { topic: 'Skills and assessment', subtopics: [
        'Using studies as evidence', 'Explaining concepts', 'Data analysis and interpretation (HL Paper 3)', 'Research proposal (IA)' ] },
    ],
  },
  maths: {
    verified: false,
    source: 'IB Mathematics: applications and interpretation guide (first assessment 2021), SL and AHL sub-topics. Please check against your copy',
    tree: [
      { topic: '1 Number and algebra', subtopics: [
        '1.1 Standard form', '1.2 Arithmetic sequences and series', '1.3 Geometric sequences and series',
        '1.4 Financial applications (compound interest, depreciation)', '1.5 Exponents and introduction to logarithms',
        '1.6 Approximation, bounds and percentage error', '1.7 Amortization and annuities',
        '1.8 Systems of linear equations and polynomials (technology)',
        '1.9 Laws of logarithms (AHL)', '1.10 Rational exponents (AHL)', '1.11 Infinite geometric series (AHL)',
        '1.12 Complex numbers: Cartesian form (AHL)', '1.13 Complex numbers: polar and Euler form (AHL)',
        '1.14 Matrices (AHL)', '1.15 Eigenvalues and eigenvectors (AHL)' ] },
      { topic: '2 Functions', subtopics: [
        '2.1 Equations of straight lines', '2.2 Functions: domain, range, inverse', '2.3 Graphs of functions',
        '2.4 Key features of graphs', '2.5 Modelling with functions', '2.6 Modelling skills',
        '2.7 Composite and inverse functions (AHL)', '2.8 Transformations of graphs (AHL)',
        '2.9 Further models: logistic, piecewise, logarithmic (AHL)', '2.10 Log scales and linearising data (AHL)' ] },
      { topic: '3 Geometry and trigonometry', subtopics: [
        '3.1 3D geometry: distance, volume, surface area', '3.2 Sine rule, cosine rule, area of a triangle',
        '3.3 Elevation, depression and bearings', '3.4 Arcs and sectors', '3.5 Perpendicular bisectors', '3.6 Voronoi diagrams',
        '3.7 Radians (AHL)', '3.8 Unit circle, identities and trig equations (AHL)', '3.9 Matrix transformations (AHL)',
        '3.10 Vectors: basics (AHL)', '3.11 Vector equation of a line (AHL)', '3.12 Vector kinematics (AHL)',
        '3.13 Scalar and vector products (AHL)', '3.14 Graph theory (AHL)', '3.15 Adjacency matrices and walks (AHL)',
        '3.16 Tree and cycle algorithms (AHL)' ] },
      { topic: '4 Statistics and probability', subtopics: [
        '4.1 Sampling, data and bias', '4.2 Presenting data', '4.3 Averages and spread',
        '4.4 Correlation and linear regression', '4.5 Probability basics', '4.6 Venn and tree diagrams, conditional probability',
        '4.7 Discrete random variables', '4.8 Binomial distribution', '4.9 Normal distribution',
        "4.10 Spearman's rank correlation", '4.11 Hypothesis tests: chi-squared and t-test',
        '4.12 Designing data collection (AHL)', '4.13 Non-linear regression (AHL)',
        '4.14 Linear combinations of random variables (AHL)', '4.15 Central limit theorem (AHL)',
        '4.16 Confidence intervals (AHL)', '4.17 Poisson distribution (AHL)',
        '4.18 Critical regions, type I and II errors (AHL)', '4.19 Markov chains and transition matrices (AHL)' ] },
      { topic: '5 Calculus', subtopics: [
        '5.1 Limits and derivatives as rates of change', '5.2 Increasing and decreasing functions',
        '5.3 Differentiating polynomials', '5.4 Tangents and normals', '5.5 Integration basics and areas',
        '5.6 Stationary points', '5.7 Optimisation', '5.8 Trapezoidal rule',
        '5.9 Chain, product and quotient rules (AHL)', '5.10 Second derivative (AHL)', '5.11 Further integration (AHL)',
        '5.12 Areas and volumes of revolution (AHL)', '5.13 Kinematics (AHL)', '5.14 Setting up differential equations (AHL)',
        '5.15 Slope fields (AHL)', "5.16 Euler's method (AHL)", '5.17 Phase portraits (AHL)',
        '5.18 Second-order differential equations (AHL)' ] },
      { topic: 'Skills', subtopics: [
        'Using the GDC', 'Accuracy and notation (3 s.f.)', 'Interpreting answers in context', 'Exploration (IA)' ] },
    ],
  },
  geog: {
    verified: false,
    source: 'IB Geography guide (first assessment 2019): the three core units and options A–G. Keep only the two options your class studies',
    tree: [
      { topic: '1 Changing population', subtopics: [
        '1.1 Population and economic development patterns', '1.2 Changing populations and places', '1.3 Challenges and opportunities' ] },
      { topic: '2 Global climate: vulnerability and resilience', subtopics: [
        '2.1 Causes of global climate change', '2.2 Consequences of global climate change', '2.3 Responding to global climate change' ] },
      { topic: '3 Global resource consumption and security', subtopics: [
        '3.1 Global trends in consumption', '3.2 Impacts of changing trends in resource consumption', '3.3 Resource stewardship' ] },
      { topic: 'Option A Freshwater', subtopics: [
        'A1 Drainage basin hydrology and geomorphology', 'A2 Flooding and flood mitigation', 'A3 Water scarcity and water quality', 'A4 Water management futures' ] },
      { topic: 'Option B Oceans and coastal margins', subtopics: [
        'B1 Ocean–atmosphere interactions', 'B2 Interactions between oceans and coastal places', 'B3 Managing coastal margins', 'B4 Ocean management futures' ] },
      { topic: 'Option C Extreme environments', subtopics: [
        'C1 Characteristics of extreme environments', 'C2 Physical processes and landscapes', 'C3 Managing extreme environments', 'C4 Extreme environments’ futures' ] },
      { topic: 'Option D Geophysical hazards', subtopics: [
        'D1 Geophysical systems', 'D2 Geophysical hazard risks', 'D3 Hazard risk and vulnerability', 'D4 Future resilience and adaptation' ] },
      { topic: 'Option E Leisure, tourism and sport', subtopics: [
        'E1 Changing leisure patterns', 'E2 Tourism and sport at the local and national scale', 'E3 Tourism and sport at the international scale', 'E4 Managing tourism and sport for the future' ] },
      { topic: 'Option F Food and health', subtopics: [
        'F1 Measuring food and health', 'F2 Food systems and the spread of diseases', 'F3 Stakeholders in food and health', 'F4 Future food and health security' ] },
      { topic: 'Option G Urban environments', subtopics: [
        'G1 The variety of urban environments', 'G2 Changing urban systems', 'G3 Urban environmental and social stresses', 'G4 Building sustainable urban systems' ] },
      { topic: 'Skills', subtopics: [
        'Maps, graphs and data', 'Case studies and named examples', 'Extended answers', 'Fieldwork (IA)' ] },
    ],
  },
  eng: {
    verified: false,
    source: 'IB English A: Literature and performance (first assessment 2026), organised by assessment. Please check against your copy',
    tree: [
      { topic: 'Paper 1', subtopics: [
        'Reading the texts closely', 'Comparing the texts', 'Analysing literary techniques', 'Line of argument and structure', 'Language and style', 'Timing' ] },
      { topic: 'Written assignment', subtopics: [
        'Choice of extract and focus', 'Analysing performance choices', 'Evidence and quotation', 'Structure and argument', 'Referencing and word count' ] },
      { topic: 'Transformative performance (IA)', subtopics: [
        'Interpretation and concept', 'Performance skills', 'Working as an ensemble' ] },
      { topic: 'Individual oral (IA)', subtopics: [
        'Knowledge of the texts', 'Analysis and evaluation', 'Focus and organisation', 'Spoken language' ] },
      { topic: 'Texts and techniques', subtopics: [
        'Poetry', 'Prose', 'Drama', 'Literary techniques', 'Dramatic and performance techniques', 'Context and interpretation' ] },
    ],
  },
  span: {
    verified: false,
    source: 'IB Language B guide (first assessment 2020): the five themes with their recommended topics, plus language and exam skills',
    tree: [
      { topic: 'Identities', subtopics: [
        'Lifestyles', 'Health and well-being', 'Beliefs and values', 'Subcultures', 'Language and identity' ] },
      { topic: 'Experiences', subtopics: [
        'Leisure activities', 'Holidays and travel', 'Life stories', 'Rites of passage', 'Customs and traditions', 'Migration' ] },
      { topic: 'Human ingenuity', subtopics: [
        'Entertainment', 'Artistic expressions', 'Communication and media', 'Technology', 'Scientific innovation' ] },
      { topic: 'Social organization', subtopics: [
        'Social relationships', 'Community', 'Social engagement', 'Education', 'The working world', 'Law and order' ] },
      { topic: 'Sharing the planet', subtopics: [
        'The environment', 'Human rights', 'Peace and conflict', 'Equality', 'Globalization', 'Ethics', 'Urban and rural environment' ] },
      { topic: 'Language', subtopics: [
        'Verb tenses', 'Subjunctive', 'Ser and estar, por and para', 'Agreement and accuracy', 'Vocabulary range', 'Connectors and cohesion' ] },
      { topic: 'Exam skills', subtopics: [
        'Paper 1: text type and register', 'Paper 2: listening', 'Paper 2: reading', 'Individual oral: the stimulus', 'Individual oral: conversation' ] },
    ],
  },
  tok: {
    verified: false,
    source: 'IB Theory of knowledge guide (first assessment 2022): themes, areas of knowledge, knowledge framework and the two assessments',
    tree: [
      { topic: 'Core theme', subtopics: [
        'Knowledge and the knower' ] },
      { topic: 'Optional themes', subtopics: [
        'Knowledge and technology', 'Knowledge and language', 'Knowledge and politics', 'Knowledge and religion', 'Knowledge and indigenous societies' ] },
      { topic: 'Areas of knowledge', subtopics: [
        'History', 'The human sciences', 'The natural sciences', 'Mathematics', 'The arts' ] },
      { topic: 'Knowledge framework', subtopics: [
        'Scope', 'Perspectives', 'Methods and tools', 'Ethics' ] },
      { topic: 'Exhibition', subtopics: [
        'Choosing the IA prompt', 'Choosing the three objects', 'Linking each object to the prompt', 'Justifying with evidence and reasons' ] },
      { topic: 'Essay', subtopics: [
        'Unpacking the prescribed title', 'Knowledge questions', 'Claims and counterclaims', 'Real-life examples', 'Implications and conclusion', 'Structure and clarity' ] },
    ],
  },
  ee: {
    verified: false,
    source: 'IB Extended essay guide (first assessment 2027): assessment criteria A–E and the research process',
    tree: [
      { topic: 'Assessment criteria', subtopics: [
        'A Framework for the essay', 'B Knowledge and understanding', 'C Analysis and line of argument', 'D Discussion and evaluation', 'E Reflection' ] },
      { topic: 'Research process', subtopics: [
        'Topic and research question', 'Finding and evaluating sources', 'Methodology', 'Planning and structure', 'Referencing and academic integrity', 'Reflection notes' ] },
    ],
  },
};

/** The two SAT sections, in the order the test gives them, and what each
 *  official domain is worth (College Board digital SAT test specifications). */
export const SAT_SECTIONS = ['Reading and Writing', 'Math'];
export const SAT_DOMAIN_INFO = {
  'Information and Ideas':             { share: '26%', questions: '12–14' },
  'Craft and Structure':               { share: '28%', questions: '13–15' },
  'Expression of Ideas':               { share: '20%', questions: '8–12' },
  'Standard English Conventions':      { share: '26%', questions: '11–15' },
  'Algebra':                           { share: '35%', questions: '13–15' },
  'Advanced Math':                     { share: '35%', questions: '13–15' },
  'Problem-Solving and Data Analysis': { share: '15%', questions: '5–7' },
  'Geometry and Trigonometry':         { share: '15%', questions: '5–7' },
};

/** One habit per error type, shown under "How to improve" on an SAT mistake. */
export const SAT_TIPS = {
  knowledge_gap: 'Learn the rule or method, then do 5 to 10 questions on this skill in the SAT Suite Question Bank until you get them right without help.',
  misread: 'Read the question line twice before the choices, and say what it asks for in your own words. Check your answer against those words before you move on.',
  command_term: 'Check exactly what the question asks for (the main purpose, the value of x + 1, how many more) and answer that, not a nearby question.',
  careless: 'Write each step, watch the signs, and check by putting your answer back into the question.',
  time_pressure: 'Pace: about 71 seconds per Reading and Writing question and 95 seconds per Math question. If a question takes too long, flag it, guess, and come back at the end.',
  exam_technique: 'Learn how Bluebook works: answer formats for student-produced responses, the Desmos calculator, flagging and crossing out choices.',
  guessed_correct: 'You were lucky this time: learn the method properly so you can do it without guessing.',
};

export const SAT_DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
export const SAT_BANK_URL = 'https://satsuitequestionbank.collegeboard.org';

/** Days without an export before the reminder banner appears. */
export const EXPORT_REMINDER_DAYS = 7;

export const IMPORT_SCHEMA_ID = 'study-hub/v1';

export const enabledSubjects = () => SUBJECTS.filter(s => s.enabled);
/** Is a page section (tests, trend, today) switched on for this subject? */
export const hasFeature = (subj, f) => !(subj && subj.features && subj.features[f] === false);
/** What a marked piece of work is called: "test" for most subjects. */
export const nounFor = subj => (subj && subj.noun) || { one: 'test', many: 'tests' };
export const subjectById = id => SUBJECTS.find(s => s.id === id);
export const errorTypeById = id => ERROR_TYPES.find(e => e.id === id);
