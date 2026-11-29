/**
 * Singapore (SG), Malaysia (MY), UAE (AE), and Saudi Arabia (SA) Curriculum Expansion Data
 */

function mergeSubjects(track, newSubjects) {
  const existing = track.subjects || [];
  const seenNames = new Set(existing.map((s) => s.name.toLowerCase()));
  const seenIds = new Set(existing.map((s) => s.id));
  const merged = [...existing];
  for (const s of newSubjects) {
    if (!seenNames.has(s.name.toLowerCase()) && !seenIds.has(s.id)) merged.push(s);
  }
  return merged;
}

function mkSubject(id, name, code, category, requirement, gradeIds, sourceUrl, desc, chapters, stream = null) {
  return {
    id,
    name,
    code,
    category,
    requirement,
    stream,
    gradeIds,
    verificationStatus: "officially_verified",
    academicYear: "2026-2027",
    sourceUrl,
    description: desc,
    chapters: chapters.map((c, idx) => ({
      conceptId: c[0],
      name: c[1],
      topic: c[2] || name,
      gradeIds: c[3] || gradeIds,
      difficulty: c[4] ?? 0.5,
      number: idx + 1,
      learningObjectives: c[5] || [`Understand and apply key concepts in ${c[1]}.`],
      topics: c[6] || [],
    })),
  };
}

export function buildSGTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const sgConv = byId.get("sg_secondary")?.regionalConventions;

  // 1. Singapore MOE Primary & PSLE (P1-P6)
  const sgPrimary = {
    id: "sg_primary",
    countryCode: "SG",
    name: "Singapore MOE Primary & PSLE (Primary 1–6)",
    shortName: "MOE Primary / PSLE",
    slug: "singapore-moe-primary-psle",
    authorityType: "national_curriculum",
    description: "Singapore Ministry of Education Primary curriculum leading to the Primary School Leaving Examination (PSLE). Science begins in Primary 3.",
    officialUrl: "https://www.moe.gov.sg/primary/curriculum/syllabus",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-SG", "zh-SG", "ms-SG", "ta-SG"],
    regionalConventions: sgConv,
    hierarchyTerminology: {
      stageLabel: "Primary Stage",
      gradeLabel: "Primary Level",
      subjectLabel: "Subject",
      chapterLabel: "Topic",
      lessonLabel: "Sub-topic",
    },
    grades: [
      { id: "P1-P2", label: "Primary 1–2 (Lower Primary)", shortLabel: "Primary 1–2", stageName: "Lower Primary", sortOrder: 1 },
      { id: "P3-P4", label: "Primary 3–4 (Middle Primary)", shortLabel: "Primary 3–4", stageName: "Middle Primary", sortOrder: 3 },
      { id: "P5-P6", label: "Primary 5–6 (Upper Primary / PSLE)", shortLabel: "Primary 5–6 (PSLE)", stageName: "Upper Primary", sortOrder: 5 },
    ],
    subjects: [
      mkSubject("sg_pri_eng", "English Language (Primary / PSLE)", "MOE-EL-P", "languages", "mandatory", ["P1-P2","P3-P4","P5-P6"], "https://www.moe.gov.sg", "STELLAR Literacy, Grammar, Synthesis & Transformation, Situational & Continuous Writing.", [
        ["sg_pri_eng_1", "Grammar Cloze, Synthesis & Transformation and Comprehension (P1–P6)", "English", ["P1-P2","P3-P4","P5-P6"], 0.4, ["Apply subject-verb agreement, synthesis/transformation, and inferential comprehension."], ["Phonics & Grammar Foundations", "Synthesis & Transformation", "Situational & Continuous Writing"]],
      ]),
      mkSubject("sg_pri_math", "Mathematics (Primary / PSLE Model Method)", "MOE-MATH-P", "mathematics", "mandatory", ["P1-P2","P3-P4","P5-P6"], "https://www.moe.gov.sg", "Singapore Concrete-Pictorial-Abstract (CPA) & Bar Model heuristics, Fractions, Ratio, Percentage & Speed.", [
        ["sg_pri_math_12", "Whole Numbers, Four Operations, Money & Shapes (Primary 1–2)", "Mathematics", ["P1-P2"], 0.25, ["Use part-whole and comparison bar models for addition, subtraction, multiplication, and division."], ["Place Value up to 1000", "Bar Model Word Problems", "Fractions, Time & Length"]],
        ["sg_pri_math_34", "Fractions, Decimals, Area, Perimeter & Angles (Primary 3–4)", "Mathematics", ["P3-P4"], 0.35, ["Solve multi-step fraction/decimal word problems and measure angles/area."], ["Fractions & Decimals", "Bar Models & Heuristic Problem Solving", "Area, Perimeter & Symmetry"]],
        ["sg_pri_math_56", "PSLE Ratio, Percentage, Rate, Speed, Algebra & Circles (Primary 5–6)", "Mathematics", ["P5-P6"], 0.5, ["Solve PSLE non-routine heuristics involving ratio, percentage, speed, and pie charts."], ["Ratio, Percentage & Rate", "PSLE Algebra & Speed", "Circles, Volume of Cubes & Pie Charts"]],
      ]),
      // Note: Singapore MOE Science formally begins at Primary 3!
      mkSubject("sg_pri_sci", "Science (Primary 3–6 / PSLE)", "MOE-SCI-P", "sciences", "mandatory", ["P3-P4","P5-P6"], "https://www.moe.gov.sg", "Five MOE Primary Science Themes: Diversity, Cycles, Systems, Interactions & Energy (taught from Primary 3).", [
        ["sg_pri_sci_34", "Diversity, Life Cycles, Matter, Magnets, Heat & Light (Primary 3–4)", "Science", ["P3-P4"], 0.35, ["Classify living/non-living things, magnet poles, states of matter, and heat/light energy."], ["Diversity & Life Cycles", "Plant & Human Systems", "Magnets, Heat & Light"]],
        ["sg_pri_sci_56", "PSLE Cycles, Systems, Interactions & Energy (Primary 5–6)", "Science", ["P5-P6"], 0.5, ["Explain water cycle, photosynthesis, electrical circuits, forces, and adaptation/food webs."], ["Reproduction, Water Cycle & Cells", "Circulatory, Respiratory & Electrical Systems", "Forces, Photosynthesis & Food Webs"]],
      ]),
      mkSubject("sg_pri_mtl", "Mother Tongue Languages (Chinese / Malay / Tamil)", "MOE-MTL-P", "languages", "mandatory", ["P1-P2","P3-P4","P5-P6"], "https://www.moe.gov.sg", "PSLE Mother Tongue Language listening, oral, composition, and comprehension.", [
        ["sg_pri_mtl_1", "Mother Tongue Reading, Oral Communication & Composition (P1–P6)", "Mother Tongue", ["P1-P2","P3-P4","P5-P6"], 0.4, ["Build vocabulary, sentence construction, and oral picture/video discussion skills."], ["Character/Script Recognition & Vocabulary", "Oral Discussion & Listening", "Picture Composition & Comprehension"]],
      ]),
      mkSubject("sg_pri_ss_arts", "Social Studies, CCE, Art, Music & Physical Education", "MOE-SS-CCE-P", "humanities", "mandatory", ["P1-P2","P3-P4","P5-P6"], "https://www.moe.gov.sg", "Singapore heritage, ASEAN/world communities, Character & Citizenship Education, Art, Music & PE.", [
        ["sg_pri_ss_1", "Singapore Heritage, ASEAN Neighbours, CCE, Arts & PE (P1–P6)", "Social Studies & CCE", ["P1-P2","P3-P4","P5-P6"], 0.3, ["Appreciate Singapore's multicultural history, civic responsibility, and active living."], ["Singapore's Journey & Multiculturalism", "ASEAN & Global Connections", "CCE, Art, Music & PE"]],
      ]),
    ],
  };

  // 2. Singapore MOE Secondary (Full SBB G1/G2/G3 & GCE O-Level)
  const sgSec = byId.get("sg_secondary");
  const sgExisting = (sgSec.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["Sec 3", "Sec 4"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Sec 3", "Sec 4"] })),
  }));
  const sgSecExpanded = {
    ...sgSec,
    grades: [
      { id: "Sec 1-2", label: "Secondary 1–2 (Lower Secondary Full SBB)", shortLabel: "Sec 1–2", stageName: "Lower Secondary", sortOrder: 7 },
      { id: "Sec 3", label: "Secondary 3 (Upper Secondary / G1–G3)", shortLabel: "Sec 3", stageName: "Upper Secondary", numericGrade: 9, sortOrder: 9 },
      { id: "Sec 4", label: "Secondary 4 (O-Level / SEC Exam Year)", shortLabel: "Sec 4", stageName: "Upper Secondary", numericGrade: 10, sortOrder: 10 },
    ],
    subjects: mergeSubjects({ ...sgSec, subjects: sgExisting }, [
      mkSubject("sg_sec_english", "English Language (1184 / G1–G3)", "SEAB-1184", "languages", "mandatory", ["Sec 1-2","Sec 3","Sec 4"], "https://www.seab.gov.sg", "Compulsory Singapore-Cambridge English: Editing, Situational & Continuous Writing, Visual Text & Comprehension.", [
        ["sg_sec_eng_1", "Editing, Situational Writing, Discursive Essays & Comprehension (Sec 1–4)", "English", ["Sec 1-2","Sec 3","Sec 4"], 0.5, ["Analyze writer's craft/tone in narrative & expository texts and write formal arguments."], ["Grammar Editing & Visual Text", "Situational & Continuous Writing", "Inferential & Summary Comprehension"]],
      ]),
      mkSubject("sg_sec_emath", "Mathematics / Elementary Mathematics (4052 / G1–G3)", "SEAB-4052", "mathematics", "mandatory", ["Sec 1-2","Sec 3","Sec 4"], "https://www.seab.gov.sg", "Compulsory Singapore Secondary Math: Number & Algebra, Geometry & Measurement, Statistics & Probability.", [
        ["sg_sec_emath_12", "Lower Secondary Algebra, Linear Graphs, Ratio, Congruency & Mensuration (Sec 1–2)", "Mathematics", ["Sec 1-2"], 0.45, ["Expand/factorise quadratics, solve simultaneous linear equations, and apply Pythagoras."], ["Algebraic Expansion & Factorisation", "Linear Equations & Coordinate Geometry", "Congruence, Similarity & Mensuration"]],
        ["sg_sec_emath_34", "Upper Secondary Quadratics, Circle Theorems, Vectors, Matrices & Probability (Sec 3–4)", "Elementary Math", ["Sec 3","Sec 4"], 0.55, ["Apply sine/cosine rules, bearings, circle properties, 2D vectors, and cumulative frequency."], ["Quadratic Functions & Inequalities", "Trigonometry, Bearings & Circle Theorems", "Vectors, Matrices & Standard Deviation"]],
      ]),
      mkSubject("sg_sec_lower_sci", "Lower Secondary Science (G1 / G2 / G3)", "MOE-SCI-LS", "sciences", "mandatory", ["Sec 1-2"], "https://www.moe.gov.sg", "Integrated Lower Secondary Science: Scientific Endeavour, Matter, Chemical Changes, Ray Optics, Electricity & Human Systems.", [
        ["sg_sec_lsci_1", "Scientific Method, Density, Elements/Compounds, Cells, Optics & Circuits (Sec 1–2)", "Lower Sec Science", ["Sec 1-2"], 0.45, ["Separate mixtures, calculate density/power, draw ray diagrams, and explain transport in living things."], ["Physical Properties & Separation", "Atomic Structure & Chemical Changes", "Cells, Digestion, Optics & Electrical Systems"]],
      ]),
      mkSubject("sg_sec_bio", "Pure Biology (6093 / G3)", "SEAB-6093", "sciences", "elective", ["Sec 3","Sec 4"], "https://www.seab.gov.sg", "Singapore-Cambridge GCE O-Level Pure Biology: Cells, Biological Molecules, Nutrition, Transport, Nervous System & Molecular Genetics.", [
        ["sg_sec_bio_1", "Cell Structure, Biological Molecules, Enzymes, Nutrition & Transport", "Biology", ["Sec 3"], 0.55, ["Explain enzyme lock-and-key, leaf photosynthesis, heart cardiac cycle, and transpiration."], ["Cell Ultrastructure & Movement of Substances", "Enzymes & Human/Plant Nutrition", "Transport in Humans & Plants"]],
        ["sg_sec_bio_2", "Respiration, Excretion, Homeostasis, Eye/Nervous System & Molecular Genetics", "Biology", ["Sec 4"], 0.6, ["Explain ultrafiltration/ADH, pupil reflex, mitosis/meiosis, DNA replication, and inheritance."], ["Respiration, Excretion & Homeostasis", "Nervous System, Eye & Hormones", "Cell Division, DNA & Molecular Genetics"]],
      ]),
      mkSubject("sg_sec_comb_sci", "Combined Science (Physics/Chemistry & Chemistry/Biology 5086/5088)", "SEAB-5086", "sciences", "elective", ["Sec 3","Sec 4"], "https://www.seab.gov.sg", "G2/G3 Combined Science pairing Physics/Chemistry or Chemistry/Biology.", [
        ["sg_sec_csci_1", "Combined Science Core Physics, Chemistry & Biology Modules", "Combined Science", ["Sec 3","Sec 4"], 0.5, ["Apply kinematics, mole concept, acids/bases, and cellular physiology."], ["Kinematics, Electricity & Waves", "Atomic Structure, Mole & Acids/Bases", "Cells, Enzymes & Ecology"]],
      ]),
      mkSubject("sg_sec_humanities", "Humanities: Social Studies, History, Geography & Literature in English", "SEAB-2260", "humanities", "mandatory", ["Sec 1-2","Sec 3","Sec 4"], "https://www.seab.gov.sg", "Compulsory Social Studies + Elective/Full History (Source-Based Case Studies), Geography & Literature.", [
        ["sg_sec_ss_1", "Social Studies: Citizenship, Governance, Diverse Society & Globalisation", "Social Studies", ["Sec 3","Sec 4"], 0.5, ["Evaluate source-based reliability/utility and Singapore public policy issues."], ["Exploring Citizenship & Governance", "Living in a Diverse Society", "Being Part of a Globalised World"]],
        ["sg_sec_hist_1", "History: European Colonialism, WWI/WWII, Cold War & Decolonisation", "History", ["Sec 1-2","Sec 3","Sec 4"], 0.5, ["Analyze SBCS sources on Versailles, Stalin/Hitler, WWII in Asia-Pacific, and Cold War."], ["WWI, League of Nations & Authoritarian Regimes", "WWII in Europe & Asia-Pacific", "Cold War & Decolonisation in Southeast Asia"]],
        ["sg_sec_geog_1", "Geography: Tectonics, Weather & Climate, Tourism, Food & Sustainable Cities", "Geography", ["Sec 1-2","Sec 3","Sec 4"], 0.5, ["Analyze plate boundaries, monsoon climates, geographical investigation, and sustainability."], ["Geography in Everyday Life & Fieldwork", "Tectonics & Climate Change", "Tourism, Singapore & Sustainable Development"]],
      ]),
      mkSubject("sg_sec_poa", "Principles of Accounts (7087 / G2–G3)", "SEAB-7087", "business_economics", "elective", ["Sec 3","Sec 4"], "https://www.seab.gov.sg", "Double-entry bookkeeping, trial balance, balance-day adjustments, financial statements & ratio analysis.", [
        ["sg_sec_poa_1", "Double-Entry Accounting, Accruals/Prepayments, Inventory & Financial Statements", "Accounting", ["Sec 3","Sec 4"], 0.5, ["Prepare adjusted Income Statements and Statements of Financial Position with ratios."], ["Accounting Equation & Double Entry", "Cash Book, Trade Receivables & Inventory", "Adjustments, Financial Statements & Ratios"]],
      ]),
      mkSubject("sg_sec_comp", "Computing (7155) & Mother Tongue Languages", "SEAB-7155", "computing", "elective", ["Sec 1-2","Sec 3","Sec 4"], "https://www.seab.gov.sg", "Python programming, algorithms, data structures, logic gates, networking & Mother Tongue Languages.", [
        ["sg_sec_comp_1", "Data Representation, Logic Gates, Networking & Python Algorithms", "Computing", ["Sec 1-2","Sec 3","Sec 4"], 0.55, ["Write validated Python programs with lists/dictionaries, binary conversion, and logic circuits."], ["Binary, Hex & Logic Gates", "Python Data Structures & Validation", "Searching, Sorting & Networking"]],
      ]),
    ]),
  };

  // 3. Singapore Junior College (GCE A-Level H1/H2)
  const sgJc = {
    id: "sg_jc",
    countryCode: "SG",
    name: "Singapore Junior College (GCE A-Level H1 / H2)",
    shortName: "Singapore A-Level (JC)",
    slug: "singapore-jc-alevel",
    authorityType: "qualification_pathway",
    description: "Singapore-Cambridge GCE A-Level curriculum for JC1 & JC2 across H1 General Paper and H2 STEM/Humanities subjects.",
    officialUrl: "https://www.seab.gov.sg/home/examinations/gce-a-level",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-SG"],
    regionalConventions: sgConv,
    hierarchyTerminology: {
      stageLabel: "Pre-University",
      gradeLabel: "JC Year",
      subjectLabel: "H1 / H2 Subject",
      chapterLabel: "Topic",
      lessonLabel: "Sub-topic",
    },
    grades: [
      { id: "JC1", label: "JC1 (Year 1)", shortLabel: "JC1", stageName: "Pre-University", numericGrade: 11, sortOrder: 11 },
      { id: "JC2", label: "JC2 (A-Level Exam Year)", shortLabel: "JC2", stageName: "Pre-University", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: [
      mkSubject("sg_jc_gp", "H1 General Paper (8881)", "SEAB-8881", "languages", "mandatory", ["JC1","JC2"], "https://www.seab.gov.sg", "Compulsory H1 General Paper: Global/Singapore Issue Essays, Comprehension & Application Question (AQ).", [
        ["sg_jc_gp_1", "Discursive Essay Argumentation, Summary & Application Question (AQ)", "General Paper", ["JC1","JC2"], 0.65, ["Evaluate global science, governance, media, and cultural issues in essays and AQ responses."], ["Essay Deconstruction & Counterarguments", "Paraphrasing & Summary Skills", "Application Question (Singapore Context)"]],
      ]),
      mkSubject("sg_jc_h2_math", "H2 Mathematics (9758)", "SEAB-9758", "mathematics", "elective", ["JC1","JC2"], "https://www.seab.gov.sg", "Functions, Graphs, Sequences/Series, Vectors, Complex Numbers, Calculus, Differential Equations & Probability/Hypothesis Testing.", [
        ["sg_jc_math_pure", "Functions, Vectors, Complex Numbers, Maclaurin Series & Differential Equations", "Pure Math", ["JC1","JC2"], 0.75, ["Apply 3D vector planes/lines, Argand loci, integration by parts, and separable ODEs."], ["Functions, Inequalities & Graphing", "3D Vectors & Complex Numbers", "Calculus, Maclaurin Series & ODEs"]],
        ["sg_jc_math_stat", "Permutations, Discrete/Normal Distributions, Hypothesis Testing & Correlation", "Statistics", ["JC1","JC2"], 0.7, ["Conduct z-tests, t-tests, p-value decisions, and linear regression analyses."], ["Permutations, Combinations & Probability", "Binomial & Normal Distributions", "Sampling, Hypothesis Testing & Regression"]],
      ]),
      mkSubject("sg_jc_h2_phys", "H2 Physics (9749)", "SEAB-9749", "sciences", "elective", ["JC1","JC2"], "https://www.seab.gov.sg", "Mechanics, Thermal Physics, Oscillations & Waves, Gravitational/Electric/Magnetic Fields, EMI, Quantum & Nuclear Physics.", [
        ["sg_jc_phys_1", "Mechanics, Superposition, Fields, Electromagnetism & Quantum Physics", "Physics", ["JC1","JC2"], 0.75, ["Solve circular/SHM equations, combined G/E/B fields, alternating current, and de Broglie/photoelectric problems."], ["Kinematics, Dynamics & SHM", "Gravitational, Electric & Magnetic Fields", "Wave Superposition, Quantum & Nuclear Physics"]],
      ]),
      mkSubject("sg_jc_h2_chem", "H2 Chemistry (9729)", "SEAB-9729", "sciences", "elective", ["JC1","JC2"], "https://www.seab.gov.sg", "Atomic Structure, Chemical Energetics, Kinetics, Equilibria, Electrochemistry, Transition Elements & Organic Mechanisms.", [
        ["sg_jc_chem_1", "Energetics, Kinetics, Acid-Base/Solubility Equilibria & Organic Mechanisms", "Chemistry", ["JC1","JC2"], 0.75, ["Construct Born-Haber cycles, Kp/Ka/Ksp expressions, and nucleophilic/electrophilic mechanisms."], ["Energetics, Kinetics & Equilibria", "Periodicity & Transition Elements", "Organic Reaction Mechanisms & Elucidation"]],
      ]),
      mkSubject("sg_jc_h2_bio", "H2 Biology (9744)", "SEAB-9744", "sciences", "elective", ["JC1","JC2"], "https://www.seab.gov.sg", "Organelles, Biomolecules, Genetics & Inheritance, Molecular Biology, Infectious Diseases, Evolution & Climate Change.", [
        ["sg_jc_bio_1", "Molecular Genetics, Gene Regulation, Cellular Respiration, Immunity & Evolution", "Biology", ["JC1","JC2"], 0.7, ["Explain eukaryotic operon/epigenetic control, cell signalling, and adaptive immunity."], ["Biomolecules, Organelles & Enzymes", "DNA, Gene Regulation & Cell Signalling", "Bioenergetics, Immunity & Evolution"]],
      ]),
      mkSubject("sg_jc_h2_econ", "H2 Economics (9570)", "SEAB-9570", "business_economics", "elective", ["JC1","JC2"], "https://www.seab.gov.sg", "Price Mechanism, Market Failure, Firms & Market Structures, Singapore Macroeconomic Policy & Globalisation.", [
        ["sg_jc_econ_1", "Microeconomic Market Failure & Singapore Exchange-Rate Centered Macro Policy", "Economics", ["JC1","JC2"], 0.7, ["Analyze MAS S$NEER monetary policy, supply-side measures, oligopoly, and externalities."], ["Demand, Supply & Market Failure", "Firms, Oligopoly & Pricing", "Singapore Macroeconomic Policy & Globalisation"]],
      ]),
      mkSubject("sg_jc_h2_comp", "H2 Computing (9569)", "SEAB-9569", "computing", "elective", ["JC1","JC2"], "https://www.seab.gov.sg", "Algorithms & Data Structures, Object-Oriented Programming, SQL/NoSQL Databases & Web Applications.", [
        ["sg_jc_comp_1", "Data Structures (Trees/Hash Tables), OOP, Recursion & Web/Database Apps", "Computing", ["JC1","JC2"], 0.7, ["Implement BSTs, OOP polymorphism, sorting algorithms, and Flask/SQLite web apps."], ["Algorithms, Recursion & Sorting", "Linked Lists, Stacks, Queues & BSTs", "Databases, Networking & Web Apps"]],
      ]),
    ],
  };

  return [sgPrimary, sgSecExpanded, sgJc];
}

export function buildMYTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const myConv = byId.get("my_kpm_spm")?.regionalConventions;

  // 1. Malaysia KPM KSSR Primary (Tahun 1–6)
  const myPrimary = {
    id: "my_kpm_kssr",
    countryCode: "MY",
    name: "Malaysia KPM KSSR Primary (Tahun 1–6)",
    shortName: "KPM KSSR (Primary)",
    slug: "malaysia-kpm-kssr-primary",
    authorityType: "national_curriculum",
    description: "Kurikulum Standard Sekolah Rendah (KSSR Semakan) for Malaysian Primary Years 1–6.",
    officialUrl: "https://www.moe.gov.my",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["ms-MY", "en-MY"],
    regionalConventions: myConv,
    hierarchyTerminology: {
      stageLabel: "Primary Stage",
      gradeLabel: "Tahun (Year)",
      subjectLabel: "Mata Pelajaran",
      chapterLabel: "Unit / Bab",
      lessonLabel: "Topik",
    },
    grades: [
      { id: "Tahun 1-3", label: "Tahap 1 (Tahun 1–3)", shortLabel: "Tahun 1–3", stageName: "Tahap 1", sortOrder: 1 },
      { id: "Tahun 4-6", label: "Tahap 2 (Tahun 4–6)", shortLabel: "Tahun 4–6", stageName: "Tahap 2", sortOrder: 4 },
    ],
    subjects: [
      mkSubject("my_kssr_bm", "Bahasa Melayu (KSSR)", "KSSR-BM", "languages", "mandatory", ["Tahun 1-3","Tahun 4-6"], "https://www.moe.gov.my", "Kemahiran mendengar, bertutur, membaca, menulis, tatabahasa dan karangan.", [
        ["my_kssr_bm_1", "Tatabahasa, Pemahaman & Penulisan Karangan (Tahun 1–6)", "Bahasa Melayu", ["Tahun 1-3","Tahun 4-6"], 0.35, ["Menguasai imbuhan, ayat majmuk, pemahaman teks, dan penulisan karangan berformat."], ["Kata Nama, Kata Kerja & Imbuhan", "Pembinaan Ayat & Sintaksis", "Karangan Berformat & Tidak Berformat"]],
      ]),
      mkSubject("my_kssr_bi", "English Language (CEFR KSSR)", "KSSR-BI", "languages", "mandatory", ["Tahun 1-3","Tahun 4-6"], "https://www.moe.gov.my", "CEFR-aligned Listening, Speaking, Reading, Writing & Language Arts.", [
        ["my_kssr_bi_1", "CEFR Grammar, Reading Comprehension & Guided Writing (Years 1–6)", "English", ["Tahun 1-3","Tahun 4-6"], 0.35, ["Apply present/past/future tenses and write coherent paragraphs and emails."], ["Grammar & Vocabulary", "Reading Comprehension", "Guided & Creative Writing"]],
      ]),
      mkSubject("my_kssr_math", "Matematik (Mathematics KSSR)", "KSSR-MATH", "mathematics", "mandatory", ["Tahun 1-3","Tahun 4-6"], "https://www.moe.gov.my", "Nombor Bulat, Pecahan, Perpuluhan, Peratus, Wang, Masa, Ruang & Pengurusan Data.", [
        ["my_kssr_math_1", "Nombor, Pecahan, Perpuluhan, Peratus, Ruang & Data (Tahun 1–6)", "Matematik", ["Tahun 1-3","Tahun 4-6"], 0.35, ["Menyelesaikan masalah harian melibatkan pecahan, peratus, perimeter, luas, dan isi padu."], ["Nombor & Operasi Asas", "Pecahan, Perpuluhan & Peratus", "Wang, Masa, Ruang & Koordinat"]],
      ]),
      mkSubject("my_kssr_sci", "Sains (Science KSSR)", "KSSR-SCI", "sciences", "mandatory", ["Tahun 1-3","Tahun 4-6"], "https://www.moe.gov.my", "Kemahiran Saintifik, Sains Hayat, Sains Fizikal, Sains Bahan & Bumi dan Angkasa.", [
        ["my_kssr_sci_1", "Sains Hayat, Fizikal, Bahan, Daya, Tenaga & Sistem Suria (Tahun 1–6)", "Sains", ["Tahun 1-3","Tahun 4-6"], 0.35, ["Memahami fotosintesis, daya geseran, litar elektrik, jirim, dan fasa bulan/gerhana."], ["Proses Hidup Manusia, Haiwan & Tumbuhan", "Jirim, Daya, Litar & Tenaga", "Bumi, Sistem Suria & Teknologi"]],
      ]),
      mkSubject("my_kssr_sej", "Sejarah & Pendidikan Islam / Moral & RBT", "KSSR-SEJ-RBT", "humanities", "mandatory", ["Tahun 4-6"], "https://www.moe.gov.my", "Sejarah Awal Negara, Kesultanan Melayu Melaka, Reka Bentuk dan Teknologi (RBT) & Nilai Murni.", [
        ["my_kssr_sej_1", "Sejarah Awal, Kesultanan Melaka, Kemerdekaan & RBT (Tahun 4–6)", "Sejarah & RBT", ["Tahun 4-6"], 0.35, ["Menghuraikan sejarah Kesultanan Melayu Melaka, perjuangan kemerdekaan, dan asas reka bentuk."], ["Zaman Prasejarah & Kerajaan Awal", "Kesultanan Melayu Melaka & Kemerdekaan", "Reka Bentuk, Pengaturcaraan & Nilai Murni"]],
      ]),
    ],
  };

  // 2. Malaysia KPM KSSM Secondary & SPM (Forms 1–5)
  const mySpm = byId.get("my_kpm_spm");
  const myExisting = (mySpm.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["Form 4", "Form 5"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Form 4", "Form 5"] })),
  }));
  const mySpmExpanded = {
    ...mySpm,
    grades: [
      { id: "Form 1-3", label: "Tingkatan 1–3 (Menengah Rendah)", shortLabel: "Form 1–3", stageName: "Lower Secondary", sortOrder: 7 },
      { id: "Form 4", label: "Tingkatan 4 (SPM Year 1)", shortLabel: "Form 4", stageName: "Upper Secondary", numericGrade: 10, sortOrder: 10 },
      { id: "Form 5", label: "Tingkatan 5 (SPM Exam Year)", shortLabel: "Form 5", stageName: "Upper Secondary", numericGrade: 11, sortOrder: 11 },
    ],
    subjects: mergeSubjects({ ...mySpm, subjects: myExisting }, [
      mkSubject("my_kssm_bm", "Bahasa Melayu (KSSM 1103)", "KPM-1103", "languages", "mandatory", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Mata Pelajaran Teras SPM: Tatabahasa, Rumusan, Pemahaman KOMSAS & Penulisan Karangan.", [
        ["my_kssm_bm_1", "Sistem Bahasa, Rumusan, Novel/KOMSAS & Karangan Respons Terbuka", "Bahasa Melayu", ["Form 1-3","Form 4","Form 5"], 0.5, ["Menganalisis morfologi/sintaksis, merumus petikan, dan mengarang esei berstruktur SPM."], ["Morfologi, Sintaksis & Penyuntingan", "Pemahaman Petikan, Rumusan & KOMSAS", "Karangan Berpandu & Respons Terbuka"]],
      ]),
      mkSubject("my_kssm_bi", "English Language (1119 CEFR SPM)", "KPM-1119", "languages", "mandatory", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Compulsory Core SPM English (1119): Reading & Use of English, Writing (Email/Article/Report/Story), Listening & Speaking.", [
        ["my_kssm_bi_1", "CEFR B1/B2 Reading, Gapped Text, Essays, Reports & Reviews", "English", ["Form 1-3","Form 4","Form 5"], 0.5, ["Master SPM 1119 Reading Parts 1–5 and Writing Parts 1–3."], ["Reading & Information Transfer", "Grammar & Vocabulary in Context", "Communicative Writing: Articles, Reports & Stories"]],
      ]),
      mkSubject("my_kssm_math", "Matematik (Mathematics KSSM 1449)", "KPM-1449", "mathematics", "mandatory", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Mata Pelajaran Teras SPM: Asas Nombor, Penaakulan Logik, Set, Graf Gerakan, Matriks, Kebarangkalian, Trigonometri & Percukaian.", [
        ["my_kssm_math_13", "Tingkatan 1–3: Algebra, Teorem Pythagoras, Bulatan, Poligon & Statistik", "Matematik", ["Form 1-3"], 0.4, ["Menyelesaikan persamaan linear serentak, ketaksamaan, dan sifat geometri bulatan."], ["Persamaan Linear & Ungkapan Algebra", "Poligon, Bulatan & Teorem Pythagoras", "Sukatan Kecenderungan Memusat"]],
        ["my_kssm_math_45", "Tingkatan 4–5 (SPM 1449): Kuadratik, Asas Nombor, Set, Matriks, Ubahan & Matematik Pengguna", "Matematik", ["Form 4","Form 5"], 0.5, ["Mengaplikasi asas nombor, operasi set, graf gerakan, matriks, insurans, dan percukaian."], ["Fungsi Kuadratik, Asas Nombor & Set", "Penaakulan Logik, Rangkaian & Graf Gerakan", "Ubahan, Matriks, Insurans & Percukaian"]],
      ]),
      mkSubject("my_kssm_sains", "Sains (Science KSSM 1511)", "KPM-1511", "sciences", "mandatory", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Teras KSSM Sains: Keselamatan Makmal, Pewarisan, Jadual Berkala, Daya & Gerakan, Tenaga Nuklear, Mikroorganisma & Kimia Industri.", [
        ["my_kssm_sains_13", "Tingkatan 1–3 Sains: Sel, Pembiakan, Jirim, Asid/Alkali, Elektrik & Astronomi", "Sains", ["Form 1-3"], 0.4, ["Menghuraikan struktur sel, respirasi, peneutralan asid-alkali, dan tenaga elektrik."], ["Sel, Respirasi & Homeostasis", "Udara, Cahaya, Asid & Alkali", "Keelektrikan, Kemagnetan & Bintang"]],
        ["my_kssm_sains_45", "Tingkatan 4–5 (SPM 1511): Genetik, Unsur, Tenaga Nuklear, Mikroorganisma & Sebatian Karbon", "Sains", ["Form 4","Form 5"], 0.5, ["Menjelaskan pembahagian sel, aloi/polimer, kadar tindak balas, dan teknologi hijau."], ["Mitosis, Meiosis & Teknologi Hijau", "Jadual Berkala, Aloi & Tenaga Nuklear", "Mikroorganisma, Sebatian Karbon & Elektrokimia"]],
      ]),
      mkSubject("my_kssm_sejarah", "Sejarah (History KSSM 1249 — Wajib Lulus SPM)", "KPM-1249", "humanities", "mandatory", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Mata Pelajaran Teras Wajib Lulus SPM: Tamadun, Kesultanan Melayu Melaka, Nasionalisme, Perlembagaan Persekutuan & Pembentukan Malaysia.", [
        ["my_kssm_sej_13", "Tingkatan 1–3: Tamadun Dunia, Kesultanan Melaka & Campur Tangan British", "Sejarah", ["Form 1-3"], 0.45, ["Memahami tamadun awal, pentadbiran Kesultanan Melayu Melaka, dan penentangan tempatan."], ["Tamadun Awal & Islam", "Kesultanan Melayu Melaka", "Pentadbiran British di Tanah Melayu, Sabah & Sarawak"]],
        ["my_kssm_sej_45", "Tingkatan 4–5 (SPM 1249): Nasionalisme, Kemerdekaan 1957, Perlembagaan & Malaysia", "Sejarah", ["Form 4","Form 5"], 0.55, ["Menganalisis Malayan Union, PTM 1948, Kemerdekaan 1957, Pembentukan Malaysia 1963 & Dasar Luar."], ["Warisan Negara Bangsa & Perang Dunia", "Malayan Union, PTM 1948 & Kemerdekaan 1957", "Kedaulatan, Perlembagaan & Pembentukan Malaysia 1963"]],
      ]),
      mkSubject("my_kssm_kimia", "Kimia (Chemistry KSSM 4541)", "KPM-4541", "sciences", "elective", ["Form 4","Form 5"], "https://www.moe.gov.my", "Elektif STEM SPM Kimia: Struktur Atom, Formula & Persamaan Kimia, Jadual Berkala, Ikatan Kimia, Asid/Bes/Garam, Kadar Tindak Balas, Redoks & Sebatian Karbon.", [
        ["my_kssm_kimia_4", "Tingkatan 4: Struktur Atom, Konsep Mol, Jadual Berkala, Ikatan & Asid/Bes/Garam", "Kimia", ["Form 4"], 0.6, ["Mengira formula empirik, kemolaran, ikatan ion/kovalen, dan penyediaan garam."], ["Konsep Mol & Formula Kimia", "Jadual Berkala & Ikatan Kimia", "Asid, Bes, Garam & Kadar Tindak Balas"]],
        ["my_kssm_kimia_5", "Tingkatan 5: Keseimbangan Redoks, Sebatian Karbon, Termokimia & Polimer", "Kimia", ["Form 5"], 0.65, ["Mengimbangi persamaan redoks, sel kimia/elektrolisis, alkana/alkena/alkohol/ester, dan haba tindak balas."], ["Keseimbangan Redoks & Sel Elektrokimia", "Sebatian Karbon (Alkana, Alkena, Alkohol, Ester)", "Termokimia, Polimer & Kimia Konsumer"]],
      ], "STEM"),
      mkSubject("my_kssm_biologi", "Biologi (Biology KSSM 4551)", "KPM-4551", "sciences", "elective", ["Form 4","Form 5"], "https://www.moe.gov.my", "Elektif STEM SPM Biologi: Biologi Sel, Pergerakan Bahan, Metabolisme, Respirasi, Pembiakan, Fotosintesis, Homeostasis & Genetik.", [
        ["my_kssm_bio_4", "Tingkatan 4: Biologi Sel, Membran Plasma, Enzim, Mitosis/Meiosis & Fisiologi Manusia", "Biologi", ["Form 4"], 0.6, ["Menghuraikan pengangkutan aktif, tindak balas enzim, respirasi sel, sistem peredaran dan keimunan."], ["Organisasi Sel & Membran Plasma", "Metabolisme, Enzim & Pembahagian Sel", "Respirasi, Pencernaan, Peredaran & Keimunan"]],
        ["my_kssm_bio_5", "Tingkatan 5: Struktur Tumbuhan, Fotosintesis, Koordinasi, Homeostasis & Pewarisan Mendel", "Biologi", ["Form 5"], 0.65, ["Menerangkan fotosintesis, fitohormon, sistem saraf/endokrin, ginjal, dan kacukan Mendel."], ["Organisasi Tisu Tumbuhan & Fotosintesis", "Koordinasi Saraf, Endokrin & Homeostasis", "Pewarisan Mendel, Variasi & Ekosistem"]],
      ], "STEM"),
      mkSubject("my_kssm_cs", "Sains Komputer (Computer Science KSSM 3770)", "KPM-3770", "computing", "elective", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Strategi Penyelesaian Masalah, Pengaturcaraan Python/Java, Pangkalan Data Hubungan (SQL), Kriptografi & Pembangunan Web.", [
        ["my_kssm_cs_1", "Algoritma, Pengaturcaraan, Pangkalan Data Hubungan (SQL) & Web (KSSM)", "Sains Komputer", ["Form 1-3","Form 4","Form 5"], 0.55, ["Membina carta alir, kod Python/Java, normalisasi 3NF, pertanyaan SQL dan laman web."], ["Penyelesaian Masalah & Algoritma", "Pengaturcaraan Struktur Data & Fungsi", "Pangkalan Data (ERD/3NF/SQL) & Pembangunan Web"]],
      ], "STEM"),
      mkSubject("my_kssm_acc_econ", "Prinsip Perakaunan (3756), Ekonomi (3767) & Perniagaan (3766)", "KPM-COM", "business_economics", "elective", ["Form 4","Form 5"], "https://www.moe.gov.my", "Elektif Kemanusiaan & Sastera Ikhtisas SPM: Perakaunan Bergu, Penyata Kewangan, Ekonomi Mikro/Makro & Pengurusan Perniagaan.", [
        ["my_kssm_poa_1", "Prinsip Perakaunan: Persamaan Perakaunan, Lejar, Imbangan Duga & Penyata Kewangan", "Perakaunan", ["Form 4","Form 5"], 0.55, ["Menyediakan Akaun Perdagangan, Untung Rugi, Penyata Kedudukan Kewangan, Perkongsian & Kelab."], ["Dokumen Perniagaan, Jurnal & Lejar", "Pelarasan, Susut Nilai & Penyata Kewangan", "Perakaunan Perkongsian, Syarikat & Kelab"]],
        ["my_kssm_econ_bus", "Ekonomi & Perniagaan: Permintaan/Penawaran, Pasaran, Dasar Kerajaan & Rancangan Perniagaan", "Ekonomi & Perniagaan", ["Form 4","Form 5"], 0.5, ["Menganalisis keanjalan harga, dasar fiskal/kewangan BNM, perdagangan antarabangsa dan strategi perniagaan."], ["Permintaan, Penawaran & Keanjalan", "Wang, Bank Negara & Dasar Ekonomi", "Organisasi, Pemasaran & Rancangan Perniagaan"]],
      ], "Commerce & Humanities"),
      mkSubject("my_kssm_geog_isl", "Geografi, Pendidikan Islam / Pendidikan Moral & Pendidikan Seni Visual", "KPM-HUM-ART", "humanities", "mandatory", ["Form 1-3","Form 4","Form 5"], "https://www.moe.gov.my", "Geografi Fizikal/Manusia Malaysia, Pendidikan Islam/Moral (Wajib) dan Seni Visual.", [
        ["my_kssm_geog_1", "Geografi Fizikal, Iklim, Petempatan, Pengangkutan & Nilai Murni KSSM", "Geografi & Nilai", ["Form 1-3","Form 4","Form 5"], 0.45, ["Membaca peta topografi, menganalisis fenomena cuaca, dan menghayati etika sivik."], ["Kemahiran Peta & Bentuk Muka Bumi", "Cuaca, Iklim & Alam Sekitar", "Pendidikan Moral / Islam & Seni Visual"]],
      ]),
    ]),
  };

  return [myPrimary, mySpmExpanded];
}

export function buildAETracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const ae = byId.get("ae_moe_national");
  const aeExisting = (ae.subjects || []).map((s) => ({
    ...s,
    requirement: "stream_core",
    gradeIds: ["Grade 10", "Grade 11", "Grade 12"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Grade 11", "Grade 12"] })),
  }));

  const aeExpanded = {
    ...ae,
    grades: [
      { id: "Cycle 1 (G1-4)", label: "Cycle 1 (Grades 1–4)", shortLabel: "Cycle 1 (G1–4)", stageName: "Cycle 1", sortOrder: 1 },
      { id: "Cycle 2 (G5-8)", label: "Cycle 2 (Grades 5–8)", shortLabel: "Cycle 2 (G5–8)", stageName: "Cycle 2", sortOrder: 5 },
      { id: "Grade 9", label: "Grade 9 (Cycle 3)", shortLabel: "Grade 9", stageName: "Cycle 3", numericGrade: 9, sortOrder: 9 },
      { id: "Grade 10", label: "Grade 10 (Cycle 3)", shortLabel: "Grade 10", stageName: "Cycle 3", numericGrade: 10, sortOrder: 10 },
      { id: "Grade 11", label: "Grade 11 (General / Advanced)", shortLabel: "Grade 11", stageName: "Cycle 3", numericGrade: 11, sortOrder: 11 },
      { id: "Grade 12", label: "Grade 12 (EmSAT / MoE Final)", shortLabel: "Grade 12", stageName: "Cycle 3", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...ae, subjects: aeExisting }, [
      mkSubject("ae_moe_c1_c2", "UAE MoE Cycle 1 & 2 Foundation Core (Math, Science, Arabic, English, Social Studies)", "MOE-C12", "stem", "mandatory", ["Cycle 1 (G1-4)","Cycle 2 (G5-8)"], "https://www.moe.gov.ae", "Core UAE Ministry of Education subjects across Cycle 1 (Grades 1–4) and Cycle 2 (Grades 5–8).", [
        ["ae_moe_c12_math_sci", "Cycle 1–2 Mathematics, Integrated Science & ICT Foundations", "Math & Science", ["Cycle 1 (G1-4)","Cycle 2 (G5-8)"], 0.35, ["Build arithmetic, pre-algebra, matter/energy, living systems, and computational thinking skills."], ["Number Operations, Fractions & Algebra Intro", "Living Things, Matter, Energy & Earth", "Digital Literacy & Coding Basics"]],
        ["ae_moe_c12_lang_soc", "Cycle 1–2 Arabic, English, Islamic Education & UAE Social Studies / Moral Ed", "Languages & Social", ["Cycle 1 (G1-4)","Cycle 2 (G5-8)"], 0.35, ["Develop Arabic/English literacy, UAE heritage, and moral/civic values."], ["Arabic & English Reading and Grammar", "UAE History, Geography & Heritage", "Moral Education & Civic Values"]],
      ]),
      mkSubject("ae_moe_arabic", "Arabic Language (Cycle 3 Grades 9–12)", "MOE-ARB", "languages", "mandatory", ["Grade 9","Grade 10","Grade 11","Grade 12"], "https://www.moe.gov.ae", "UAE Compulsory Arabic Grammar (Nahw & Sarf), Rhetoric (Balaghah), Literature & Composition.", [
        ["ae_moe_arb_1", "Arabic Syntax (Nahw), Rhetoric (Balaghah) & Literary Texts (Grades 9–12)", "Arabic", ["Grade 9","Grade 10","Grade 11","Grade 12"], 0.5, ["Analyze Arabic poetry/prose, rhetorical figures, and grammatical case endings."], ["Nahw & Sarf Grammar", "Balaghah (Simile, Metaphor & Eloquence)", "Reading Comprehension & Essay Writing"]],
      ]),
      mkSubject("ae_moe_english", "English Language (Cycle 3 Grades 9–12 / EmSAT)", "MOE-ENG", "languages", "mandatory", ["Grade 9","Grade 10","Grade 11","Grade 12"], "https://www.moe.gov.ae", "Compulsory UAE MoE English: Academic Reading, Grammar, Argumentative Writing & EmSAT English alignment.", [
        ["ae_moe_eng_1", "Academic Reading, Grammar & Persuasive Essay Writing (Grades 9–12)", "English", ["Grade 9","Grade 10","Grade 11","Grade 12"], 0.5, ["Master complex sentence structures, academic vocabulary, and 250-word EmSAT essays."], ["Grammar & Academic Vocabulary", "Informational & Inference Reading", "Argumentative & Narrative Writing"]],
      ]),
      mkSubject("ae_moe_islamic", "Islamic Education & UAE Social Studies / Moral Education", "MOE-ISL-SS", "humanities", "mandatory", ["Grade 9","Grade 10","Grade 11","Grade 12"], "https://www.moe.gov.ae", "Compulsory UAE Cycle 3 Islamic Education (Quranic Sciences, Hadith, Values) and UAE Social Studies & Moral Education.", [
        ["ae_moe_isl_1", "Quranic Values, Civic Ethics, UAE History & Global Citizenship", "Islamic & Social Studies", ["Grade 9","Grade 10","Grade 11","Grade 12"], 0.4, ["Connect UAE constitutional federation, economic vision, and ethical citizenship."], ["Islamic Values, Tolerance & Ethics", "UAE Federation & Modern Economy", "Global Citizenship & Sustainable Development"]],
      ]),
      mkSubject("ae_moe_biology", "Biology (General & Advanced Streams)", "MOE-BIO", "sciences", "stream_core", ["Grade 9","Grade 10","Grade 11","Grade 12"], "https://www.moe.gov.ae", "UAE MoE Biology: Cellular Biology, Genetics, Biotechnology, Human Anatomy, Nervous System & Ecology.", [
        ["ae_moe_bio_1", "Cell Biology, Photosynthesis, Respiration & Mendelian/Molecular Genetics", "Biology", ["Grade 9","Grade 10","Grade 11","Grade 12"], 0.55, ["Explain ATP synthesis, DNA replication, transcription/translation, and biotechnology."], ["Cell Organelles & Bioenergetics", "DNA, Gene Expression & Genetics", "Human Organ Systems & Ecology"]],
      ]),
      mkSubject("ae_moe_math_9_10", "Mathematics (Grades 9–10 Foundation & General Stream)", "MOE-MATH-910", "mathematics", "mandatory", ["Grade 9","Grade 10"], "https://www.moe.gov.ae", "UAE Grade 9–10 Linear/Quadratic Equations, Similarity, Trigonometry, Geometry & Probability.", [
        ["ae_moe_m910_1", "Quadratics, Polynomials, Circle Geometry, Trigonometry & Probability", "Mathematics", ["Grade 9","Grade 10"], 0.5, ["Solve quadratic/rational equations, right/non-right triangles, and conditional probability."], ["Quadratic Equations & Functions", "Circles, Similarity & Trigonometry", "Probability & Statistical Distributions"]],
      ]),
      mkSubject("ae_moe_cs_ai", "Computer Science, Artificial Intelligence & Design Innovation", "MOE-CS-AI", "computing", "elective", ["Grade 9","Grade 10","Grade 11","Grade 12"], "https://www.moe.gov.ae", "UAE MoE Computing & AI: Python programming, algorithms, data science, machine learning basics & cybersecurity.", [
        ["ae_moe_cs_1", "Python Programming, Data Structures, Machine Learning Intro & Cybersecurity", "Computer Science & AI", ["Grade 9","Grade 10","Grade 11","Grade 12"], 0.55, ["Implement Python algorithms, supervised ML concepts, and network security principles."], ["Python Algorithms & Modular Design", "Data Analytics & AI Foundations", "Cybersecurity & Cloud Systems"]],
      ]),
      mkSubject("ae_moe_bus_econ", "Business Studies, Economics, Accounting & Health Sciences (Electives)", "MOE-BUS-HS", "business_economics", "elective", ["Grade 10","Grade 11","Grade 12"], "https://www.moe.gov.ae", "UAE Cycle 3 Electives: Financial Accounting, Economics, Entrepreneurship, Health Sciences & Visual Arts.", [
        ["ae_moe_bus_1", "Accounting, Business Entrepreneurship, Economics & Health Sciences", "Electives", ["Grade 10","Grade 11","Grade 12"], 0.5, ["Analyze market equilibrium, financial statements, and human health/nutrition."], ["Entrepreneurship & Financial Literacy", "Micro/Macroeconomics & Accounting", "Health Sciences & Creative Design"]],
      ]),
    ]),
  };

  return [aeExpanded];
}

export function buildSATracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const saConv = byId.get("sa_moe_masarat")?.regionalConventions;

  // 1. Saudi Primary & Intermediate (Grades 1–9)
  const saPriInt = {
    id: "sa_moe_primary_intermediate",
    countryCode: "SA",
    name: "Saudi Ministry of Education (Primary & Intermediate Grades 1–9)",
    shortName: "Saudi MoE (Grades 1–9)",
    slug: "saudi-moe-primary-intermediate",
    authorityType: "national_curriculum",
    description: "Saudi national curriculum for Primary (Grades 1–6) and Intermediate (Grades 7–9) across Mathematics, Science, Arabic, English, Islamic Studies, Social Studies & Digital Skills.",
    officialUrl: "https://moe.gov.sa",
    academicYear: "2026-2027",
    verificationStatus: "partially_verified",
    supportedLocales: ["en-SA", "ar-SA"],
    regionalConventions: saConv,
    hierarchyTerminology: {
      stageLabel: "School Stage",
      gradeLabel: "Grade",
      subjectLabel: "Subject",
      chapterLabel: "Unit",
      lessonLabel: "Lesson",
    },
    grades: [
      { id: "Grades 1-6", label: "Primary Stage (Grades 1–6)", shortLabel: "Primary (1–6)", stageName: "Primary", sortOrder: 1 },
      { id: "Grades 7-9", label: "Intermediate Stage (Grades 7–9)", shortLabel: "Intermediate (7–9)", stageName: "Intermediate", sortOrder: 7 },
    ],
    subjects: [
      mkSubject("sa_pi_math", "Mathematics (الرياضيات — Grades 1–9)", "SA-MATH-19", "mathematics", "mandatory", ["Grades 1-6","Grades 7-9"], "https://moe.gov.sa", "Arithmetic, Fractions, Ratios, Algebra, Equations, Geometry, Congruence & Probability.", [
        ["sa_pi_math_1", "Operations, Fractions, Proportions, Linear Equations & Geometry (G1–9)", "Mathematics", ["Grades 1-6","Grades 7-9"], 0.4, ["Solve proportional reasoning, linear equations, and geometric congruence problems."], ["Whole Numbers, Fractions & Ratios", "Integers & Linear Equations", "Geometry, Pythagoras & Statistics"]],
      ]),
      mkSubject("sa_pi_science", "Science (العلوم — Grades 1–9)", "SA-SCI-19", "sciences", "mandatory", ["Grades 1-6","Grades 7-9"], "https://moe.gov.sa", "Life Science, Earth & Space, Matter, Chemical Reactions, Forces, Motion & Electricity.", [
        ["sa_pi_sci_1", "Cells, Matter, Chemical Reactions, Forces & Earth Systems (G1–9)", "Science", ["Grades 1-6","Grades 7-9"], 0.4, ["Explain cell structure, states of matter, Newton's laws, and plate tectonics."], ["Organisms, Cells & Ecosystems", "Matter, Atoms & Chemical Changes", "Motion, Forces, Electricity & Earth"]],
      ]),
      mkSubject("sa_pi_lang_soc", "Arabic (لغتي), English, Islamic Studies, Social Studies & Digital Skills", "SA-CORE-19", "languages", "mandatory", ["Grades 1-6","Grades 7-9"], "https://moe.gov.sa", "Core language literacy, Saudi history & geography, Islamic values, and Digital Skills (التقنية الرقمية).", [
        ["sa_pi_lang_1", "Arabic Grammar (Lughati), English & Digital Skills (Grades 1–9)", "Languages & Tech", ["Grades 1-6","Grades 7-9"], 0.35, ["Develop Arabic/English reading & writing fluency and block/Python coding."], ["Arabic Lughati Grammar & Reading", "English Communication & Grammar", "Digital Skills & Social Studies"]],
      ]),
    ],
  };

  // 2. Saudi Masarat Pathways (Secondary Years 1–3)
  const saMasarat = byId.get("sa_moe_masarat");
  const saExisting = (saMasarat.subjects || []).map((s) => ({
    ...s,
    requirement: "stream_core",
    gradeIds: ["Secondary Year 1", "Secondary Year 2", "Secondary Year 3"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Secondary Year 2", "Secondary Year 3"] })),
  }));
  const saExpanded = {
    ...saMasarat,
    grades: [
      { id: "Secondary Year 1", label: "First Secondary Year (Common Year)", shortLabel: "Year 1 (Common)", stageName: "Common First Year", numericGrade: 10, sortOrder: 10 },
      { id: "Secondary Year 2", label: "Second Secondary Year (Masarat)", shortLabel: "Year 2 (Masarat)", stageName: "Specialized Track", numericGrade: 11, sortOrder: 11 },
      { id: "Secondary Year 3", label: "Third Secondary Year (Graduation & Tahsili)", shortLabel: "Year 3 (Tahsili)", stageName: "Specialized Track", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...saMasarat, subjects: saExisting }, [
      mkSubject("sa_mas_arabic", "Arabic Language & Literature (الكفايات اللغوية)", "MASAR-ARB", "languages", "mandatory", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Compulsory Saudi Masarat Arabic: Grammar (Nahw), Rhetoric, Literary Criticism & Academic Writing.", [
        ["sa_mas_arb_1", "Arabic Linguistic Competencies, Syntax, Rhetoric & Composition", "Arabic", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], 0.5, ["Master Arabic grammatical cases, literary analysis, and formal essay writing."], ["Grammatical Syntax & Punctuation", "Rhetorical Analysis (Balaghah)", "Academic & Literary Writing"]],
      ]),
      mkSubject("sa_mas_english", "English Language (Mega Goal — Masarat)", "MASAR-ENG", "languages", "mandatory", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Compulsory Saudi Secondary English: Grammar, Academic Reading, Listening & STEP/IELTS alignment.", [
        ["sa_mas_eng_1", "English Grammar, Reading Comprehension & Academic Essays (Mega Goal)", "English", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], 0.5, ["Use complex clauses, passive/conditionals, and write structured essays."], ["Advanced Tenses & Clauses", "Academic Reading & Inference", "Argumentative & Business Writing"]],
      ]),
      mkSubject("sa_mas_islamic_soc", "Islamic Studies, Social Studies & Critical Thinking", "MASAR-ISL-SOC", "humanities", "mandatory", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Quran/Islamic Studies, Saudi History & Vision 2030 Geography, and Critical Thinking (التفكير الناقد).", [
        ["sa_mas_isl_1", "Islamic Studies, Critical Thinking & Saudi/World History", "Humanities & Ethics", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], 0.4, ["Apply deductive/inductive reasoning, evaluate fallacies, and trace Islamic & Saudi history."], ["Islamic Jurisprudence & Ethics", "Critical Thinking & Logic", "Saudi History, Geography & Vision 2030"]],
      ]),
      mkSubject("sa_mas_biology", "Biology & Health Sciences (الأحياء وعلوم الصحة — Masarat)", "MASAR-BIO", "sciences", "stream_core", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Classification, Cell Biology, Human Body Systems, Genetics, Biotechnology & Health/Life Pathway.", [
        ["sa_mas_bio_1", "Cellular Biology, Genetics, Human Anatomy & Health Systems (Tahsili)", "Biology", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], 0.55, ["Master taxonomy, cellular respiration, human physiology, and molecular genetics for Tahsili."], ["Taxonomy, Microorganisms & Fungi", "Human Body Systems & Immunity", "Genetics, DNA & Biotechnology"]],
      ], "Health & Life"),
      mkSubject("sa_mas_earth", "Earth and Space Sciences (علم الأرض والفضاء)", "MASAR-ESS", "sciences", "elective", ["Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Minerals & Rocks, Plate Tectonics, Atmospheric Science, Oceanography & Astronomy.", [
        ["sa_mas_ess_1", "Geology, Plate Tectonics, Meteorology & Astronomy", "Earth & Space", ["Secondary Year 2","Secondary Year 3"], 0.5, ["Classify igneous/sedimentary/metamorphic rocks, seismic waves, and stellar spectra."], ["Minerals, Rocks & Plate Tectonics", "Atmosphere, Climate & Oceans", "Solar System, Stars & Cosmology"]],
      ]),
      mkSubject("sa_mas_digital", "Digital Technology, Programming & Cybersecurity (التقنية الرقمية)", "MASAR-DIG", "computing", "mandatory", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Python programming, Data Science, IoT, Artificial Intelligence, and Cybersecurity (CS & Engineering Masar).", [
        ["sa_mas_dig_1", "Python Programming, Data Science, AI & Cybersecurity", "Digital Technology", ["Secondary Year 1","Secondary Year 2","Secondary Year 3"], 0.55, ["Build Python programs, analyze datasets, and apply network security & encryption."], ["Python Programming & OOP", "Data Science & AI Foundations", "Cybersecurity, Networks & Engineering Design"]],
      ]),
      mkSubject("sa_mas_business", "Business Administration, Economics, Accounting & Financial Literacy", "MASAR-BUS", "business_economics", "elective", ["Secondary Year 2","Secondary Year 3"], "https://moe.gov.sa", "Business Administration Pathway: Principles of Economics, Accounting, Management, Marketing & Law.", [
        ["sa_mas_bus_1", "Principles of Economics, Accounting, Management & Financial Literacy", "Business & Economics", ["Secondary Year 2","Secondary Year 3"], 0.5, ["Prepare financial statements, analyze supply/demand, and evaluate management & marketing."], ["Micro/Macroeconomics & Financial Literacy", "Accounting Principles & Statements", "Business Management, Marketing & Law"]],
      ], "Business Administration"),
    ]),
  };

  return [saPriInt, saExpanded];
}
