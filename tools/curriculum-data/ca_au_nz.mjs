/**
 * Canada (CA), Australia (AU), and New Zealand (NZ) Curriculum Expansion Data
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

function mkSubject(id, name, code, category, requirement, gradeIds, sourceUrl, desc, chapters) {
  return {
    id,
    name,
    code,
    category,
    requirement,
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

export function buildCATracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));

  // 1. Ontario (Grades 1-12 OSSD)
  const on = byId.get("ca_ontario");
  const onExisting = (on.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["12"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["12"] })),
  }));

  const onExpanded = {
    ...on,
    grades: [
      { id: "1-8", label: "Grades 1–8 (Elementary)", shortLabel: "Grades 1–8", stageName: "Elementary", sortOrder: 1 },
      { id: "9", label: "Grade 9 (De-streamed / OSSD)", shortLabel: "Grade 9", stageName: "Secondary", numericGrade: 9, sortOrder: 9 },
      { id: "10", label: "Grade 10 (OSSD)", shortLabel: "Grade 10", stageName: "Secondary", numericGrade: 10, sortOrder: 10 },
      { id: "11", label: "Grade 11 (3U / 3M)", shortLabel: "Grade 11", stageName: "Senior", numericGrade: 11, sortOrder: 11 },
      { id: "12", label: "Grade 12 (4U / 4M OSSD)", shortLabel: "Grade 12", stageName: "Senior", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...on, subjects: onExisting }, [
      mkSubject("ca_on_elem_core", "Ontario Elementary Core (Language, Math, Science & Social Studies 1–8)", "ON-ELEM", "stem", "mandatory", ["1-8"], "https://www.dcp.edu.gov.on.ca/en/curriculum", "Ontario Grades 1–8 Language, Mathematics (Number, Algebra, Spatial Sense, Financial Literacy), Science & Tech, History & Geography.", [
        ["ca_on_elem_math", "Elementary Number, Algebra, Spatial Sense & Coding (Grades 1–8)", "Mathematics", ["1-8"], 0.35, ["Apply BEDMAS, fractions/ratios, algebraic equations, and Scratch/Python coding."], ["Number & Operations", "Algebra & Coding", "Spatial Sense & Financial Literacy"]],
        ["ca_on_elem_sci_soc", "Elementary Science & Tech and Heritage/Geography (Grades 1–8)", "Science & Social Studies", ["1-8"], 0.35, ["Explore habitats, matter, energy, New France/Confederation, and Canadian geography."], ["Life Systems & Matter", "Structures, Mechanisms & Energy", "Canadian Heritage & Geography"]],
      ]),
      mkSubject("ca_on_eng", "English (ENL1W / ENG2D / ENG3U / ENG4U)", "ENG-ON", "languages", "mandatory", ["9","10","11","12"], "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-english", "Ontario compulsory secondary English: literary studies, media literacy, rhetoric, and essay composition.", [
        ["ca_on_eng_9_10", "ENL1W & ENG2D: Literary Analysis, Rhetoric & OSSLT Literacy (Grades 9–10)", "English", ["9","10"], 0.45, ["Analyze short fiction, Shakespeare, informational texts, and argumentative paragraphs."], ["Reading Comprehension & Inference", "News Report & Series of Paragraphs (OSSLT)", "Literary Essays & Media Literacy"]],
        ["ca_on_eng_11_12", "ENG3U & ENG4U: University Prep Literary Theory & Research Essays (Grades 11–12)", "English", ["11","12"], 0.55, ["Apply critical lenses to Hamlet/Macbeth, Canadian literature, and academic research."], ["Shakespearean Tragedy", "Literary Criticism & Rhetorical Analysis", "University-Prep Research Essays"]],
      ]),
      mkSubject("ca_on_math_9_11", "Mathematics (MTH1W / MPM2D / MCR3U)", "MATH-ON-9-11", "mathematics", "mandatory", ["9","10","11"], "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-mathematics", "Grade 9 De-streamed Math, Grade 10 Principles (Quadratics/Trig), and Grade 11 Functions.", [
        ["ca_on_mth1w", "MTH1W (Grade 9): Number, Algebra, Linear Relations, Data & Coding", "Mathematics", ["9"], 0.4, ["Model linear relations, apply BEDMAS/exponents, and solve geometric/financial problems."], ["Linear Relations & Slope", "Algebra, Exponents & Coding", "Geometry, Measurement & Financial Literacy"]],
        ["ca_on_mpm2d", "MPM2D (Grade 10): Linear Systems, Analytic Geometry, Quadratics & Trig", "Mathematics", ["10"], 0.45, ["Solve 2x2 linear systems, factor/complete square for quadratics, and use SOHCAHTOA/Sine Law."], ["Systems of Linear Equations", "Analytic Geometry & Midpoint/Distance", "Quadratic Relations & Trigonometry"]],
        ["ca_on_mcr3u", "MCR3U (Grade 11): Functions, Rationals, Exponentials, Trig & Sequences", "Functions", ["11"], 0.55, ["Analyze function transformations, trigonometric identities, and arithmetic/geometric series."], ["Function Transformations & Inverses", "Exponential & Discrete Functions", "Trigonometric Functions & Identities"]],
      ]),
      mkSubject("ca_on_sci_9_10", "Science (SNC1W / SNC2D)", "SNC-ON-9-10", "sciences", "mandatory", ["9","10"], "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-science", "Ontario Grade 9 & 10 Science covering Biology, Chemistry, Earth/Climate, and Physics (Optics/Electricity).", [
        ["ca_on_snc1w", "SNC1W (Grade 9): Ecosystems, Atoms & Elements, Electricity & Space", "Science", ["9"], 0.4, ["Examine sustainable ecosystems, atomic structure, static/current electricity, and astronomy."], ["Sustainable Ecosystems", "Atoms, Elements & Compounds", "Principles of Electricity & Space Exploration"]],
        ["ca_on_snc2d", "SNC2D (Grade 10): Tissues/Organs, Chemical Reactions, Climate Change & Optics", "Science", ["10"], 0.45, ["Study cell mitosis/organ systems, balancing equations/acids, climate science, and ray optics."], ["Cells, Tissues & Organ Systems", "Chemical Reactions & Acids/Bases", "Climate Change & Geometric Optics"]],
      ]),
      mkSubject("ca_on_phys_3u", "Physics (SPH3U)", "SPH3U", "sciences", "elective", ["11"], "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-science", "Grade 11 University Physics: Kinematics, Forces, Energy & Society, Waves & Sound, Electricity & Magnetism.", [
        ["ca_on_sph3u_1", "Kinematics, Dynamics, Work/Energy, Waves & Electromagnetism", "Physics", ["11"], 0.55, ["Solve 2D kinematics, Newton's laws, energy conservation, standing waves, and circuits."], ["1D & 2D Kinematics", "Forces & Newton's Laws", "Work, Energy, Waves & Electromagnetism"]],
      ]),
      mkSubject("ca_on_chem_3u", "Chemistry (SCH3U)", "SCH3U", "sciences", "elective", ["11"], "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-science", "Grade 11 University Chemistry: Matter/Bonding, Quantities in Reactions, Solutions & Gases.", [
        ["ca_on_sch3u_1", "Bonding, Stoichiometry, Solutions, Acids/Bases & Ideal Gas Law", "Chemistry", ["11"], 0.55, ["Calculate molarity, limiting reagents, titration pH, and PV=nRT."], ["Periodic Trends & Bonding", "Mole & Stoichiometry", "Solutions, Solubility & Gas Laws"]],
      ]),
      mkSubject("ca_on_bio_3u", "Biology (SBI3U)", "SBI3U", "sciences", "elective", ["11"], "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-science", "Grade 11 University Biology: Biodiversity, Evolution, Genetic Processes, Animal & Plant Systems.", [
        ["ca_on_sbi3u_1", "Biodiversity, Evolution, Genetics & Mammalian/Plant Anatomy", "Biology", ["11"], 0.5, ["Analyze Punnett squares, meiosis, natural selection, and circulatory/respiratory systems."], ["Diversity of Living Things & Evolution", "Meiosis & Mendelian Genetics", "Animals & Plants: Structure and Function"]],
      ]),
      mkSubject("ca_on_geog_hist_civ", "Canadian Geography, History & Civics (CGC1W / CHC2D / CHV2O)", "CAN-SOC-ON", "humanities", "mandatory", ["9","10","11","12"], "https://www.dcp.edu.gov.on.ca/en/curriculum/canadian-and-world-studies", "Compulsory Grade 9 Geography, Grade 10 Canadian History & Civics, plus Grade 11–12 World History & Politics.", [
        ["ca_on_cgc1w", "CGC1W (Grade 9): Issues in Canadian Geography", "Geography", ["9"], 0.4, ["Analyze landforms, climate, natural resources, demographics, and liveable communities."], ["Physical Processes & Climate", "Natural Resources & Sustainability", "Demographics & Urban Communities"]],
        ["ca_on_chc2d_chv2o", "CHC2D & CHV2O (Grade 10): Canadian History Since WWI & Civics", "History & Civics", ["10"], 0.45, ["Examine Canada 1914–Present and federal/provincial/municipal civic governance."], ["WWI, 1920s/30s & WWII", "Postwar Canada & Rights", "Canadian Government, Charter & Active Citizenship"]],
        ["ca_on_chw_chy", "CHW3M / CHY4U / CPW4U (Grades 11–12): World History & Global Politics", "World History", ["11","12"], 0.55, ["Trace world civilizations, Renaissance-to-Cold War, and international relations."], ["Ancient Civilizations to 1500", "Modern World History (1450–Present)", "Canadian & International Politics"]],
      ]),
      mkSubject("ca_on_french", "French as a Second Language (FSF1D–FSF4U)", "FSF-ON", "languages", "mandatory", ["9","10","11","12"], "https://www.dcp.edu.gov.on.ca/en/curriculum/fsl", "Ontario Core French: listening, speaking, reading, writing, and Francophone cultures.", [
        ["ca_on_fsf_1", "Core French Grammar, Tenses & Francophone Culture (Grades 9–12)", "French", ["9","10","11","12"], 0.45, ["Communicate using passé composé, imparfait, futur simple, and subjonctif."], ["Present, Passé Composé & Imparfait", "Future, Conditional & Pronouns", "Francophone Canada & Global Media"]],
      ]),
      mkSubject("ca_on_cs", "Computer Science (ICS2O / ICS3U / ICS4U)", "ICS-ON", "computing", "elective", ["10","11","12"], "https://www.dcp.edu.gov.on.ca/en/curriculum/computer-studies", "Programming, Object-Oriented Design, Recursion, Searching/Sorting & Software Engineering.", [
        ["ca_on_ics_1", "Programming, Modular Design, Recursion & Algorithms (ICS3U / ICS4U)", "Computer Science", ["10","11","12"], 0.55, ["Design OOP classes, recursive methods, and O(n log n) sorting algorithms."], ["Control Structures, Arrays & File I/O", "Object-Oriented Programming", "Recursion, Searching & Sorting"]],
      ]),
      mkSubject("ca_on_bus_econ", "Accounting, Business & Economics (BAF3M / BAT4M / CIA4U)", "BUS-ON", "business_economics", "elective", ["10","11","12"], "https://www.dcp.edu.gov.on.ca/en/curriculum/business-studies", "Financial Accounting Principles, International Business & Analysing Current Economic Issues.", [
        ["ca_on_acc_1", "Financial Accounting Cycle, Inventory, Depreciation & Corporations (BAF3M / BAT4M)", "Accounting", ["11","12"], 0.5, ["Prepare trial balances, GAAP statements, FIFO/LIFO, and corporate balance sheets."], ["Double-Entry & Accounting Cycle", "Merchandising & Inventory Valuation", "Partnerships, Corporations & Financial Ratios"]],
        ["ca_on_cia4u", "CIA4U: Microeconomics, Macroeconomics, Monetary Policy & Global Trade", "Economics", ["12"], 0.55, ["Analyze market structures, Bank of Canada policy, GDP, and exchange rates."], ["Scarcity, Supply & Market Structures", "GDP, Fiscal & Bank of Canada Policy", "International Trade & Exchange Rates"]],
      ]),
      mkSubject("ca_on_hpe_arts", "Health & Physical Education, Kinesiology & The Arts", "HPE-ART-ON", "health_pe", "mandatory", ["9","10","11","12"], "https://www.dcp.edu.gov.on.ca/en/curriculum", "Healthy Active Living (PPL1O), Introductory Kinesiology (PSK4U), and Visual/Dramatic Arts.", [
        ["ca_on_psk4u", "Healthy Active Living, Anatomy, Biomechanics & Motor Learning", "Kinesiology & PE", ["9","10","11","12"], 0.45, ["Analyze musculoskeletal anatomy, energy systems, and biomechanics of human movement."], ["Anatomy & Physiology of Movement", "Energy Systems & Nutrition", "Biomechanics & Visual Arts Foundations"]],
      ]),
    ]),
  };

  // 2. British Columbia (BC Curriculum K-12)
  const bc = byId.get("ca_bc");
  const bcExisting = (bc.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["12"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["12"] })),
  }));
  const bcExpanded = {
    ...bc,
    grades: [
      { id: "K-9", label: "Grades K–9 (Foundational & Intermediate)", shortLabel: "Grades K–9", stageName: "K–9", sortOrder: 1 },
      { id: "10", label: "Grade 10 (Graduation Program)", shortLabel: "Grade 10", stageName: "Graduation", numericGrade: 10, sortOrder: 10 },
      { id: "11", label: "Grade 11 (Graduation Program)", shortLabel: "Grade 11", stageName: "Graduation", numericGrade: 11, sortOrder: 11 },
      { id: "12", label: "Grade 12 (Dogwood Final)", shortLabel: "Grade 12", stageName: "Graduation", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...bc, subjects: bcExisting }, [
      mkSubject("ca_bc_k9_core", "BC K–9 Core (ELA, Math, Science, Social Studies & ADST)", "BC-K9", "stem", "mandatory", ["K-9"], "https://curriculum.gov.bc.ca", "BC Big Ideas & Curricular Competencies across K–9 Literacy, Numeracy, Science, Social Studies, and ADST.", [
        ["ca_bc_k9_1", "Foundational Literacy, Numeracy, Inquiry Science & Social Studies (K–9)", "K–9 Core", ["K-9"], 0.35, ["Develop core numeracy, scientific inquiry, and Canadian/Indigenous perspectives."], ["Literacy & Communication", "Number Operations, Algebra & Geometry", "Scientific Inquiry & Canadian History"]],
      ]),
      mkSubject("ca_bc_ela", "English Language Arts 10–12 (English Studies 12)", "BC-ELA", "languages", "mandatory", ["10","11","12"], "https://curriculum.gov.bc.ca/curriculum/english-language-arts", "BC Compulsory Language Arts including Literary Studies, Composition & First Peoples Perspectives.", [
        ["ca_bc_ela_1", "Literary Analysis, Indigenous Story & Synthesis Composition (Grades 10–12)", "Language Arts", ["10","11","12"], 0.5, ["Analyze literary devices, First Peoples texts, and synthesize multi-source arguments."], ["Close Reading & Literary Form", "First Peoples Principles & Texts", "Composition & BC Literacy Assessment Prep"]],
      ]),
      mkSubject("ca_bc_math_10_11", "Foundations of Math & Pre-Calculus 10–11 & Calculus 12", "BC-MATH", "mathematics", "mandatory", ["10","11","12"], "https://curriculum.gov.bc.ca/curriculum/mathematics", "BC Graduation Math: Factoring, Polynomials, Linear/Quadratic Functions, Trigonometry & Calculus 12.", [
        ["ca_bc_math_10_11", "FMP 10 & Pre-Calculus 11: Polynomials, Radicals, Quadratics & Trig", "Mathematics", ["10","11"], 0.45, ["Factor polynomials, simplify radicals, solve quadratics, and apply Sine/Cosine laws."], ["Exponents, Polynomials & Factoring", "Linear Relations & Systems", "Radicals, Quadratics & Trigonometry"]],
        ["ca_bc_calc_12", "Calculus 12: Limits, Derivatives, Applications & Integration", "Calculus", ["12"], 0.65, ["Compute derivatives, related rates, optimization, and definite integrals."], ["Limits & Continuity", "Derivatives & Applications", "Integration & Differential Equations"]],
      ]),
      mkSubject("ca_bc_sci_10_11", "Science 10, Physics 11, Chemistry 11–12 & Anatomy/Physiology 12", "BC-SCI", "sciences", "mandatory", ["10","11","12"], "https://curriculum.gov.bc.ca/curriculum/science", "BC Science 10 (Genetics, Chemical Reactions, Energy, Astronomy) and Grade 11–12 Sciences.", [
        ["ca_bc_sci_10", "Science 10: DNA/Genetics, Chemical Equations, Energy & Big Bang", "Science", ["10"], 0.45, ["Explain Mendelian genetics, types of chemical reactions, energy transformations, and cosmology."], ["Genetics & Natural Selection", "Chemical Processes & Nuclear Reactions", "Energy Conservation & Universe"]],
        ["ca_bc_chem_11_12", "Chemistry 11 & 12: Mole, Stoichiometry, Equilibrium, Acids/Bases & Electrochemistry", "Chemistry", ["11","12"], 0.6, ["Calculate Ksp, Ka/Kb, pH buffers, and redox electrochemical cells."], ["Mole Concept & Solutions (Chem 11)", "Reaction Kinetics & Equilibrium (Chem 12)", "Acids, Bases & Electrochemistry (Chem 12)"]],
        ["ca_bc_bio_11_12", "Life Sciences 11 & Anatomy and Physiology 12", "Biology", ["11","12"], 0.55, ["Explain taxonomy/evolution, biochemistry, DNA/protein synthesis, and human organ systems."], ["Evolution & Taxonomy (Bio 11)", "Biochemistry, DNA & Enzymes (Bio 12)", "Circulatory, Nervous, Endocrine & Excretory Systems"]],
      ]),
      mkSubject("ca_bc_soc", "Social Studies 10, 20th Century World History 12 & Economics/Law 12", "BC-SOC", "humanities", "mandatory", ["10","11","12"], "https://curriculum.gov.bc.ca/curriculum/social-studies", "Canadian/Global 20th-century history, Indigenous governance, Physical Geography 12, and Law/Economics 12.", [
        ["ca_bc_soc_1", "Canadian Society, 20th Century World History, Geography & Law", "Social Studies", ["10","11","12"], 0.5, ["Analyze Canadian federalism, Reconciliation, global conflicts, and Charter rights."], ["Canada 1914–Present & Governance", "20th Century Geopolitics & Cold War", "Physical Geography, Economics & Law 12"]],
      ]),
      mkSubject("ca_bc_cs_adst", "Computer Programming 11–12, Accounting & Physical Education", "BC-ADST", "computing", "elective", ["10","11","12"], "https://curriculum.gov.bc.ca/curriculum/adst", "BC ADST Coding/Data Structures, Financial Accounting 11–12, and Physical & Health Education.", [
        ["ca_bc_cs_1", "Computer Programming, Accounting Principles & Physical Health Education", "ADST & PHE", ["10","11","12"], 0.45, ["Write modular algorithms, analyze financial statements, and design personal fitness plans."], ["Algorithms & Software Design", "Financial Accounting Basics", "Physical & Health Education 10–12"]],
      ]),
    ]),
  };

  return [onExpanded, bcExpanded];
}

export function buildAUTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));

  // 1. ACARA F-10
  const acara = byId.get("au_acara");
  const acaraExisting = (acara.subjects || []).map((s) => ({
    ...s,
    requirement: "mandatory",
    gradeIds: ["Years 7-8", "Year 9", "Year 10"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Year 10"] })),
  }));
  const acaraExpanded = {
    ...acara,
    grades: [
      { id: "F-Year 6", label: "Foundation to Year 6 (Primary)", shortLabel: "Primary (F–6)", stageName: "Primary", sortOrder: 1 },
      { id: "Years 7-8", label: "Years 7–8 (Junior Secondary)", shortLabel: "Years 7–8", stageName: "Secondary", sortOrder: 7 },
      { id: "Year 9", label: "Year 9", shortLabel: "Year 9", stageName: "Secondary", numericGrade: 9, sortOrder: 9 },
      { id: "Year 10", label: "Year 10", shortLabel: "Year 10", stageName: "Secondary", numericGrade: 10, sortOrder: 10 },
    ],
    subjects: mergeSubjects({ ...acara, subjects: acaraExisting }, [
      mkSubject("au_acara_english", "Australian Curriculum English (F–Year 10)", "ACARA-ENG", "languages", "mandatory", ["F-Year 6","Years 7-8","Year 9","Year 10"], "https://v9.australiancurriculum.edu.au/f-10-curriculum/learning-areas/english", "Language, Literature (including First Nations Australian & Asian texts), and Literacy.", [
        ["au_acara_eng_pri", "Primary Phonics, Grammar, Storytelling & Persuasive Writing (F–Year 6)", "English", ["F-Year 6"], 0.3, ["Develop phonological awareness, text structure, and informative/narrative writing."], ["Phonics, Spelling & Grammar", "Storytelling & Comprehension", "Persuasive & Informative Texts"]],
        ["au_acara_eng_sec", "Secondary Literary Analysis, Rhetoric & Multimodal Texts (Years 7–10)", "English", ["Years 7-8","Year 9","Year 10"], 0.45, ["Analyze literary devices, Australian/First Nations literature, and persuasive essays."], ["Language Variation & Rhetoric", "Novel, Poetry & Drama Analysis", "Analytical & Persuasive Essays"]],
      ]),
      mkSubject("au_acara_math_pri", "Australian Curriculum Mathematics (F–Year 8)", "ACARA-MATH-F8", "mathematics", "mandatory", ["F-Year 6","Years 7-8"], "https://v9.australiancurriculum.edu.au/f-10-curriculum/learning-areas/mathematics", "Number, Algebra, Measurement, Space, Statistics, and Probability for Foundation–Year 8.", [
        ["au_acara_math_f6", "Primary Number, Fractions, Measurement & Geometry (F–Year 6)", "Mathematics", ["F-Year 6"], 0.3, ["Apply place value, fractions/decimals/percentages, perimeter/area, and chance."], ["Place Value & Four Operations", "Fractions, Decimals & Percentages", "Measurement, Angles & Data"]],
        ["au_acara_math_78", "Years 7–8 Algebra, Linear Equations, Ratio, Geometry & Probability", "Mathematics", ["Years 7-8"], 0.4, ["Solve linear equations, rates/ratios, area/volume of prisms, and Venn probability."], ["Integers, Indices & Algebra", "Linear Equations & Cartesian Plane", "Geometry, Ratios & Probability"]],
      ]),
      mkSubject("au_acara_sci_f8", "Australian Curriculum Science (F–Year 8)", "ACARA-SCI-F8", "sciences", "mandatory", ["F-Year 6","Years 7-8"], "https://v9.australiancurriculum.edu.au/f-10-curriculum/learning-areas/science", "Biological, Chemical, Earth & Space, and Physical Sciences for F–Year 8.", [
        ["au_acara_sci_f8_1", "Cells, Particle Model, Mixtures, Forces & Earth/Space Systems", "Science", ["F-Year 6","Years 7-8"], 0.35, ["Classify living organisms, separate mixtures, model cells, and analyze forces/seasons."], ["Living Systems & Cells", "States of Matter, Elements & Mixtures", "Forces, Energy & Solar System"]],
      ]),
      mkSubject("au_acara_hass", "Humanities and Social Sciences (HASS: History, Geography, Civics & Economics)", "ACARA-HASS", "humanities", "mandatory", ["F-Year 6","Years 7-8","Year 9","Year 10"], "https://v9.australiancurriculum.edu.au/f-10-curriculum/learning-areas/humanities-and-social-sciences", "Australian & World History, Geography, Civics & Citizenship, and Economics & Business.", [
        ["au_acara_hass_hist", "History: Ancient Civilisations, Industrial Revolution, WWI/WWII & Rights", "History", ["F-Year 6","Years 7-8","Year 9","Year 10"], 0.45, ["Evaluate primary sources across ancient societies, Australian Federation, and modern history."], ["First Nations Australia & Ancient World", "Making of the Modern World (1750–1918)", "Modern World & Australia (1918–Present)"]],
        ["au_acara_hass_geog", "Geography, Civics & Economics and Business", "Geography & Civics", ["F-Year 6","Years 7-8","Year 9","Year 10"], 0.45, ["Analyze biomes/food security, Westminster democracy, and macroeconomic indicators."], ["Water, Biomes & Environmental Change", "Australian Constitution & Civics", "Markets, GDP & Living Standards"]],
      ]),
      mkSubject("au_acara_tech", "Technologies (Digital Technologies & Design and Technologies)", "ACARA-TECH", "computing", "mandatory", ["F-Year 6","Years 7-8","Year 9","Year 10"], "https://v9.australiancurriculum.edu.au/f-10-curriculum/learning-areas/technologies", "Data representation, algorithms, Python/JS programming, cybersecurity, and engineering design.", [
        ["au_acara_tech_1", "Algorithms, Binary, Relational Data & Design Thinking (F–Year 10)", "Technologies", ["F-Year 6","Years 7-8","Year 9","Year 10"], 0.45, ["Design modular programs, model relational databases, and evaluate cybersecurity risks."], ["Data Representation & Networks", "Branching, Iteration & Functions", "Design Process & Sustainable Engineering"]],
      ]),
      mkSubject("au_acara_hpe_arts", "Health & Physical Education (HPE), The Arts & Languages", "ACARA-HPE-ART", "health_pe", "mandatory", ["F-Year 6","Years 7-8","Year 9","Year 10"], "https://v9.australiancurriculum.edu.au", "Personal/community health, movement science, Visual Arts, Music, and Languages.", [
        ["au_acara_hpe_1", "Movement Science, Nutrition, Wellbeing & Visual/Performing Arts", "HPE & Arts", ["F-Year 6","Years 7-8","Year 9","Year 10"], 0.35, ["Analyze biomechanics, nutrition, mental health, and artistic design elements."], ["Movement Skills & Fitness", "Health, Nutrition & Wellbeing", "Visual Arts, Drama & Music"]],
      ]),
    ]),
  };

  // 2. VCE (Victoria Units 1-4)
  const vce = byId.get("au_vce");
  const vceExisting = (vce.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["Year 11", "Year 12"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Year 12"] })),
  }));
  const vceExpanded = {
    ...vce,
    grades: [
      { id: "Year 11", label: "Year 11 (VCE Units 1 & 2)", shortLabel: "Year 11", stageName: "VCE Units 1–2", numericGrade: 11, sortOrder: 11 },
      { id: "Year 12", label: "Year 12 (VCE Units 3 & 4 ATAR)", shortLabel: "Year 12", stageName: "VCE Units 3–4", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...vce, subjects: vceExisting }, [
      mkSubject("au_vce_english", "VCE English & Literature (Units 1–4)", "VCE-ENG", "languages", "mandatory", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au/curriculum/vce/vce-study-designs/english-and-eal", "Compulsory VCE English: Reading & Exploring Texts, Crafting Texts, and Argument Analysis.", [
        ["au_vce_eng_1", "Analytical Text Response, Crafting Texts & Argument Analysis", "English", ["Year 11","Year 12"], 0.55, ["Compose analytical text essays, framework writing, and media argument analyses."], ["Reading & Responding to Texts", "Creating / Crafting Texts", "Analysing Argument & Language"]],
      ]),
      mkSubject("au_vce_spec_math", "VCE Specialist Mathematics (Units 1–4)", "VCE-SPEC", "mathematics", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "Logic & proof, complex numbers, vectors, calculus, differential equations, and mechanics/stats.", [
        ["au_vce_spec_1", "Complex Numbers, Vectors, Calculus, ODEs & Statistical Inference", "Specialist Math", ["Year 11","Year 12"], 0.75, ["Prove theorems, manipulate Argand loci, solve ODEs, and perform hypothesis tests."], ["Logic, Proof & Complex Numbers", "Vectors & 3D Geometry", "Advanced Calculus, Differential Equations & Mechanics"]],
      ]),
      mkSubject("au_vce_gen_math", "VCE General Mathematics (Units 1–4)", "VCE-GENM", "mathematics", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "Data analysis, recursion & financial modelling, matrices, and networks/decision mathematics.", [
        ["au_vce_genm_1", "Data Analysis, Financial Recursion, Matrices & Networks", "General Math", ["Year 11","Year 12"], 0.5, ["Compute regression, compound interest/annuities, transition matrices, and shortest paths."], ["Univariate & Bivariate Data", "Recursion & Financial Modelling", "Matrices & Network Decision Math"]],
      ]),
      mkSubject("au_vce_chem", "VCE Chemistry (Units 1–4)", "VCE-CHEM", "sciences", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "Fuels & energy, galvanic/fuel cells, rate/equilibrium, organic chemistry, spectroscopy & food chemistry.", [
        ["au_vce_chem_1", "Energy, Electrochemistry, Equilibrium, Organic Pathways & Spectroscopy", "Chemistry", ["Year 11","Year 12"], 0.65, ["Analyze thermochemical equations, Faraday's laws, Le Chatelier, and IR/NMR/MS spectra."], ["Fuels, Galvanic & Electrolytic Cells", "Rates, Equilibrium & Green Chemistry", "Organic Synthesis & Instrumental Analysis"]],
      ]),
      mkSubject("au_vce_bio", "VCE Biology (Units 1–4)", "VCE-BIO", "sciences", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "Gene expression, CRISPR, photosynthesis/cellular respiration, immunity, and human evolution.", [
        ["au_vce_bio_1", "Nucleic Acids, CRISPR, Bioenergetics, Immunity & Evolution", "Biology", ["Year 11","Year 12"], 0.6, ["Explain trp operon, biochemical pathways, adaptive immunity, and speciation."], ["Proteins, DNA & CRISPR-Cas9", "Photosynthesis & Cellular Respiration", "Immunity & Human Evolution"]],
      ]),
      mkSubject("au_vce_psych", "VCE Psychology (Units 1–4)", "VCE-PSYCH", "humanities", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "Nervous system, stress, memory & learning, sleep, mental wellbeing, and research methods.", [
        ["au_vce_psych_1", "Nervous System, Stress, Learning, Memory, Sleep & Mental Wellbeing", "Psychology", ["Year 11","Year 12"], 0.55, ["Apply Lazarus & Folkman stress model, Atkinson-Shiffrin memory, and sleep stages."], ["Nervous System & Gut-Brain Axis", "Memory, Conditioning & Sleep", "Mental Wellbeing & Scientific Investigation"]],
      ]),
      mkSubject("au_vce_bus_econ", "VCE Accounting, Business Management & Economics", "VCE-COM", "business_economics", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "VCE double-entry accounting, management/HR/operations, and micro/macroeconomic policy.", [
        ["au_vce_com_1", "VCE Accounting Reports, Business Strategy & Macroeconomic Policy", "Commerce", ["Year 11","Year 12"], 0.55, ["Prepare Income Statements/Balance Sheets, evaluate RBA monetary policy, and manage change."], ["Financial Accounting & Cash Flow", "Business Operations & Change Management", "Markets, Fiscal & RBA Monetary Policy"]],
      ]),
      mkSubject("au_vce_legal_hist", "VCE Legal Studies, History & Applied Computing", "VCE-HUM-IT", "humanities", "elective", ["Year 11","Year 12"], "https://www.vcaa.vic.edu.au", "Victorian/Australian criminal & civil law, Constitution, Revolutions History, and Software Development.", [
        ["au_vce_legal_1", "Australian Justice System, Constitutional Law, History & Software Dev", "Humanities & Tech", ["Year 11","Year 12"], 0.55, ["Analyze High Court constitutional interpretation, historical revolutions, and OOP algorithms."], ["Criminal/Civil Justice & Constitution", "Revolutions & Modern History", "Applied Computing & Software Development"]],
      ]),
    ]),
  };

  // 3. NSW HSC (NESA)
  const hsc = byId.get("au_nsw_hsc");
  const hscExisting = (hsc.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["Year 11", "Year 12"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Year 12"] })),
  }));
  const hscExpanded = {
    ...hsc,
    grades: [
      { id: "Year 11", label: "Year 11 (Preliminary HSC)", shortLabel: "Year 11", stageName: "Preliminary", numericGrade: 11, sortOrder: 11 },
      { id: "Year 12", label: "Year 12 (HSC Exam Year)", shortLabel: "Year 12", stageName: "HSC", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...hsc, subjects: hscExisting }, [
      mkSubject("au_hsc_english", "NSW HSC English (Standard & Advanced)", "NESA-ENG", "languages", "mandatory", ["Year 11","Year 12"], "https://educationstandards.nsw.edu.au", "Compulsory NSW HSC English: Texts & Human Experiences, Textual Conversations, Critical Study & Craft of Writing.", [
        ["au_hsc_eng_1", "Common Module: Human Experiences, Critical Study & Craft of Writing", "English", ["Year 11","Year 12"], 0.55, ["Synthesize textual integrity, comparative pairs, and imaginative/discursive writing."], ["Texts and Human Experiences", "Textual Conversations & Critical Study", "The Craft of Writing"]],
      ]),
      mkSubject("au_hsc_chem", "NSW HSC Chemistry", "NESA-CHEM", "sciences", "elective", ["Year 11","Year 12"], "https://educationstandards.nsw.edu.au", "Equilibrium & Acid Reactions, Acid/Base Reactions, Organic Chemistry & Applying Chemical Ideas.", [
        ["au_hsc_chem_1", "Equilibrium, Acid/Base Titration, Organic Chemistry & Spectroscopy", "Chemistry", ["Year 11","Year 12"], 0.65, ["Calculate Keq/pH/buffers, map organic syntheses, and interpret analytical spectra."], ["Quantitative & Reactive Chemistry (Y11)", "Equilibrium & Acid/Base Reactions (Y12)", "Organic Chemistry & Spectroscopy"]],
      ]),
      mkSubject("au_hsc_bio", "NSW HSC Biology", "NESA-BIO", "sciences", "elective", ["Year 11","Year 12"], "https://educationstandards.nsw.edu.au", "Heredity, Genetic Change, Infectious Disease & Non-infectious Disease and Disorders.", [
        ["au_hsc_bio_1", "Heredity, Genetic Technologies, Infectious & Non-Infectious Disease", "Biology", ["Year 11","Year 12"], 0.6, ["Explain polypeptide synthesis, mutations/biotech, Koch's postulates, and homeostasis."], ["Cells & Ecosystems (Y11)", "Heredity & Genetic Change (Y12)", "Infectious Disease & Homeostasis"]],
      ]),
      mkSubject("au_hsc_hsie", "NSW HSC Economics, Business Studies & Legal Studies", "NESA-HSIE", "business_economics", "elective", ["Year 11","Year 12"], "https://educationstandards.nsw.edu.au", "Global Economy, Australia's Place in Global Economy, Operations/Marketing/Finance/HR, Crime & Human Rights.", [
        ["au_hsc_econ_bus", "Global Economics, Australian Policy, Business Functions & Legal Studies", "HSIE", ["Year 11","Year 12"], 0.55, ["Evaluate balance of payments, RBA policy, business case studies, and criminal/human rights law."], ["Globalisation & Australian Economy", "Business Operations, Marketing & Finance", "Crime, Human Rights & Modern History"]],
      ]),
      mkSubject("au_hsc_tech_pe", "NSW HSC Software Engineering & PDHPE", "NESA-TECH-PE", "computing", "elective", ["Year 11","Year 12"], "https://educationstandards.nsw.edu.au", "Software Automation, Secure Software, OOP/Data Structures, and Health Priorities & Sports Medicine.", [
        ["au_hsc_soft_pe", "Software Engineering (OOP/Web/ML) & PDHPE (Physiology & Training)", "Tech & PDHPE", ["Year 11","Year 12"], 0.5, ["Design secure modular software and analyze energy systems, sports medicine, and health equity."], ["Programming Paradigms & Secure Software", "Data Structures & ML Foundations", "PDHPE: Energy Systems & Health Priorities"]],
      ]),
    ]),
  };

  return [acaraExpanded, vceExpanded, hscExpanded];
}

export function buildNZTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const nzConv = byId.get("nz_ncea")?.regionalConventions;

  // 1. Te Mataiaho (Years 1-10)
  const teMataiaho = {
    id: "nz_te_mataiaho",
    countryCode: "NZ",
    name: "New Zealand Curriculum (Te Mātaiaho Years 1–10)",
    shortName: "Te Mātaiaho (Years 1–10)",
    slug: "nz-te-mataiaho-years-1-10",
    authorityType: "national_curriculum",
    description: "Refreshed New Zealand Curriculum (Te Mātaiaho) across all 8 Learning Areas for Primary & Junior Secondary (Years 1–10).",
    officialUrl: "https://curriculumrefresh.education.govt.nz",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-NZ", "mi-NZ"],
    regionalConventions: nzConv,
    hierarchyTerminology: {
      stageLabel: "Curriculum Phase",
      gradeLabel: "Year Level",
      subjectLabel: "Learning Area",
      chapterLabel: "Topic / Strand",
      lessonLabel: "Learning Objective",
    },
    grades: [
      { id: "Years 1-6", label: "Years 1–6 (Primary)", shortLabel: "Years 1–6", stageName: "Primary", sortOrder: 1 },
      { id: "Years 7-8", label: "Years 7–8 (Intermediate)", shortLabel: "Years 7–8", stageName: "Intermediate", sortOrder: 7 },
      { id: "Year 9", label: "Year 9 (Junior Secondary)", shortLabel: "Year 9", stageName: "Junior Secondary", numericGrade: 9, sortOrder: 9 },
      { id: "Year 10", label: "Year 10 (NCEA Prep)", shortLabel: "Year 10", stageName: "Junior Secondary", numericGrade: 10, sortOrder: 10 },
    ],
    subjects: [
      mkSubject("nz_tm_english", "English (Literacy & Communication)", "NZC-ENG", "languages", "mandatory", ["Years 1-6","Years 7-8","Year 9","Year 10"], "https://curriculumrefresh.education.govt.nz", "Structured literacy, reading comprehension, creative & formal writing, and Aotearoa literature.", [
        ["nz_tm_eng_1", "Structured Literacy, Language Features & Textual Analysis (Years 1–10)", "English", ["Years 1-6","Years 7-8","Year 9","Year 10"], 0.4, ["Analyze narrative/persuasive techniques and build literacy co-requisite readiness."], ["Phonics, Fluency & Grammar", "Poetic & Narrative Techniques", "Formal & Persuasive Writing"]],
      ]),
      mkSubject("nz_tm_math", "Mathematics and Statistics", "NZC-MATH", "mathematics", "mandatory", ["Years 1-6","Years 7-8","Year 9","Year 10"], "https://curriculumrefresh.education.govt.nz", "Number, Algebra, Measurement, Geometry, Statistics, and Probability (BEDMAS).", [
        ["nz_tm_math_1", "Number, Algebra, Geometry & Statistical Enquiry (Years 1–10)", "Mathematics", ["Years 1-6","Years 7-8","Year 9","Year 10"], 0.4, ["Solve linear/quadratic patterns, BEDMAS operations, and PPDAC statistical investigations."], ["Number Operations, Fractions & Percentages", "Algebraic Equations & Linear Graphs", "Pythagoras, Trigonometry & PPDAC Statistics"]],
      ]),
      mkSubject("nz_tm_science", "Science (Nature of Science & Physical/Living/Earth Worlds)", "NZC-SCI", "sciences", "mandatory", ["Years 1-6","Years 7-8","Year 9","Year 10"], "https://nzcurriculum.tki.org.nz", "Living World, Material World, Physical World, and Planet Earth & Beyond.", [
        ["nz_tm_sci_1", "Living World, Material World, Physical World & Planet Earth (Years 1–10)", "Science", ["Years 1-6","Years 7-8","Year 9","Year 10"], 0.4, ["Investigate ecosystems, atomic reactions, forces/electricity, and Aotearoa geology."], ["Cells, Ecology & Genetics", "Atoms, Acids/Bases & Reactions", "Forces, Energy, Circuits & Geology"]],
      ]),
      mkSubject("nz_tm_soc", "Social Sciences & Aotearoa New Zealand's Histories", "NZC-SOC", "humanities", "mandatory", ["Years 1-6","Years 7-8","Year 9","Year 10"], "https://aotearoahistories.education.govt.nz", "Te Tiriti o Waitangi, Māori & Pacific navigation, NZ history, civics, and economic literacy.", [
        ["nz_tm_soc_1", "Aotearoa NZ Histories, Te Tiriti o Waitangi & Social Studies", "Social Sciences", ["Years 1-6","Years 7-8","Year 9","Year 10"], 0.4, ["Understand Te Tiriti o Waitangi, Pacific migration, and NZ democratic/economic systems."], ["Māori & Pacific Settlement", "Te Tiriti o Waitangi & Sovereignty", "Civics, Geography & Enterprise"]],
      ]),
      mkSubject("nz_tm_tech_arts", "Technology (Digital Tech), Te Reo Māori, Health & PE, and The Arts", "NZC-TECH-ART", "computing", "elective", ["Years 1-6","Years 7-8","Year 9","Year 10"], "https://nzcurriculum.tki.org.nz", "Computational thinking, coding, Te Reo Māori, Hauora (Health & PE), and Visual/Performing Arts.", [
        ["nz_tm_tech_1", "Digital Technologies, Te Reo Māori & Hauora Foundations", "Tech & Languages", ["Years 1-6","Years 7-8","Year 9","Year 10"], 0.35, ["Apply computational thinking, Te Reo Māori greetings/tikanga, and Hauora wellbeing."], ["Computational Thinking & Coding", "Te Reo Māori & Tikanga", "Hauora (Health & PE) & Visual Arts"]],
      ]),
    ],
  };

  // 2. NZQA NCEA Levels 1–3 (Years 11–13)
  const ncea = byId.get("nz_ncea");
  const nceaExisting = (ncea.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["NCEA Level 3"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["NCEA Level 3"] })),
  }));
  const nceaExpanded = {
    ...ncea,
    grades: [
      { id: "NCEA Level 1", label: "NCEA Level 1 (Year 11)", shortLabel: "Level 1 (Y11)", stageName: "NCEA Level 1", numericGrade: 11, sortOrder: 11 },
      { id: "NCEA Level 2", label: "NCEA Level 2 (Year 12)", shortLabel: "Level 2 (Y12)", stageName: "NCEA Level 2", numericGrade: 12, sortOrder: 12 },
      { id: "NCEA Level 3", label: "NCEA Level 3 (Year 13 & UE)", shortLabel: "Level 3 (Y13)", stageName: "NCEA Level 3", numericGrade: 13, sortOrder: 13 },
    ],
    subjects: mergeSubjects({ ...ncea, subjects: nceaExisting }, [
      mkSubject("nz_ncea_english", "NCEA English (Levels 1–3)", "NZQA-ENG", "languages", "core", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/english/", "Literacy co-requisite, written/visual text studies, unfamiliar texts, and critical essays.", [
        ["nz_ncea_eng_1", "Unfamiliar Texts, Extended Written/Visual Studies & Critical Writing", "English", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], 0.55, ["Analyze language/film techniques for Achieved, Merit, and Excellence criteria."], ["Literacy Co-requisite & Writing Portfolio", "Written & Visual Text Analysis", "Unfamiliar Texts & Critical Theory"]],
      ]),
      mkSubject("nz_ncea_math_l1_l2", "NCEA Mathematics & Statistics (Levels 1–2 & Level 3 Statistics)", "NZQA-MATH", "mathematics", "core", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/mathematics/", "Numeracy co-requisite, Algebraic Methods, Trigonometry, Probability Distributions & Time Series.", [
        ["nz_ncea_math_l1", "Level 1 & 2 Algebraic Methods, Graphing, Calculus Intro & Inference", "Mathematics", ["NCEA Level 1","NCEA Level 2"], 0.5, ["Solve algebraic/quadratic problems, coordinate geometry, and normal distributions."], ["Number & Algebraic Methods", "Coordinate Geometry & Graphing", "Normal Distribution & Probability"]],
        ["nz_ncea_stat_l3", "Level 3 Statistics: Time Series, Bivariate Data, Probability & Inference", "Statistics", ["NCEA Level 3"], 0.65, ["Conduct bootstrapping confidence intervals, time-series decomposition, and Poisson/Binomial models."], ["Statistical Inference & Bootstrapping", "Time Series & Bivariate Analysis", "Probability Distributions (Normal, Binomial, Poisson)"]],
      ]),
      mkSubject("nz_ncea_phys_l1_l2", "NCEA Physics (Levels 1–2)", "NZQA-PHYS-12", "sciences", "elective", ["NCEA Level 1","NCEA Level 2"], "https://www.nzqa.govt.nz/ncea/subjects/physics/", "Mechanics, Waves, Electricity & Electromagnetism, and Atomic/Nuclear Physics for Levels 1–2.", [
        ["nz_ncea_phys_12", "Mechanics, Projectile Motion, Waves & Electromagnetism (Levels 1–2)", "Physics", ["NCEA Level 1","NCEA Level 2"], 0.55, ["Apply kinematics, momentum conservation, wave interference, and DC circuits."], ["Mechanics & Conservation of Momentum", "Waves, Reflection & Refraction", "Electricity, Magnetism & Nuclear Physics"]],
      ]),
      mkSubject("nz_ncea_chem", "NCEA Chemistry (Levels 1–3)", "NZQA-CHEM", "sciences", "elective", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/chemistry/", "Structure & Bonding, Reactivity, Thermochemistry, Equilibrium, Aqueous Systems & Organic Chemistry.", [
        ["nz_ncea_chem_12", "Atomic Structure, Bonding, Rates & Equilibrium (Levels 1–2)", "Chemistry", ["NCEA Level 1","NCEA Level 2"], 0.55, ["Explain Lewis structures, enthalpy changes, Le Chatelier, and organic functional groups."], ["Structure, Bonding & Thermochemistry", "Chemical Reactivity & Acids/Bases", "Organic Compounds"]],
        ["nz_ncea_chem_3", "Level 3 Thermochemistry, Aqueous Systems, Organic Synthesis & Redox", "Chemistry", ["NCEA Level 3"], 0.65, ["Calculate Hess's law, pH buffers/Ksp, electrolysis, and spectroscopic identification."], ["Thermochemical Principles & Periodic Trends", "Aqueous Equilibria & Buffers", "Organic Synthesis & Redox Processes"]],
      ]),
      mkSubject("nz_ncea_bio", "NCEA Biology (Levels 1–3)", "NZQA-BIO", "sciences", "elective", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/biology/", "Cellular processes, Genetic Variation, Gene Expression, Plant/Animal Responses & Human Evolution.", [
        ["nz_ncea_bio_12", "Cells, Enzymes, Genetic Variation & Gene Expression (Levels 1–2)", "Biology", ["NCEA Level 1","NCEA Level 2"], 0.55, ["Explain photosynthesis/respiration, meiosis, mutations, and natural selection."], ["Cell Structure, Enzymes & Respiration", "Genetic Variation & Natural Selection", "Gene Expression & Metabolic Pathways"]],
        ["nz_ncea_bio_3", "Level 3 Plant/Animal Responses, Speciation, Homeostasis & Human Evolution", "Biology", ["NCEA Level 3"], 0.65, ["Analyze tropisms/taxes, allopatric speciation, thermoregulation, and hominin evolution."], ["Plant & Animal Orientation Responses", "Speciation & Evolutionary Processes", "Homeostasis & Human Evolution"]],
      ]),
      mkSubject("nz_ncea_ess", "NCEA Earth and Space Science (Levels 2–3)", "NZQA-ESS", "sciences", "elective", ["NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/earth-and-space-science/", "Geological processes, ocean/atmosphere systems, extreme Earth events, and planetary science.", [
        ["nz_ncea_ess_1", "Ocean-Atmosphere Systems, Plate Tectonics & Astronomical Cycles", "Earth & Space", ["NCEA Level 2","NCEA Level 3"], 0.55, ["Analyze ENSO, thermohaline circulation, volcanic hazards, and stellar evolution."], ["Extreme Earth Events & Tectonics", "Ocean & Atmosphere Systems", "Stars, Exoplanets & Planetary Cycles"]],
      ]),
      mkSubject("nz_ncea_soc", "NCEA History, Geography, Economics & Accounting (Levels 1–3)", "NZQA-HUM-COM", "business_economics", "elective", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/", "Historical inquiry, Geographic environments, Micro/Macroeconomics, and Accounting entities.", [
        ["nz_ncea_hist_geog", "History & Geography: Causes/Consequences, Natural Processes & Sustainability", "History & Geography", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], 0.55, ["Evaluate historical perspectives/significance and coastal/fluvial/urban processes."], ["Historical Sources & Perspectives", "Natural Landscapes & Sustainability", "Te Tiriti & Global Case Studies"]],
        ["nz_ncea_econ_acc", "Economics & Accounting: Allocative Efficiency, Macro Models & Financial Statements", "Economics & Accounting", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], 0.55, ["Analyze marginal analysis, market failure, AD-AS, and partnership/company statements."], ["Microeconomics & Market Failure", "Macroeconomic Policy & Trade", "Accounting Systems & Financial Reporting"]],
      ]),
      mkSubject("nz_ncea_dig_pe", "NCEA Digital Technologies, Te Reo Māori & Physical Education (Levels 1–3)", "NZQA-DIG-PE", "computing", "elective", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], "https://www.nzqa.govt.nz/ncea/subjects/", "Computer science & software development, Te Reo Māori, and biophysical/sociocultural PE.", [
        ["nz_ncea_dig_1", "Digital Technologies, Te Reo Māori & Physical Education", "Tech, Language & PE", ["NCEA Level 1","NCEA Level 2","NCEA Level 3"], 0.5, ["Develop full-stack/algorithmic projects, Te Reo fluency, and biomechanics/training programs."], ["Algorithms, Complexity & Software Dev", "Te Reo Māori Composition & Comprehension", "Biomechanics, Anatomy & Sports Psychology"]],
      ]),
    ]),
  };

  return [teMataiaho, nceaExpanded];
}
