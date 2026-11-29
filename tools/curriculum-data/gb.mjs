/**
 * United Kingdom (GB) Curriculum Expansion Data
 * Preserves all existing gb_gcse, gb_alevel, gb_scotland_sqa conceptIds,
 * and adds KS1-KS3 Primary/Secondary, full GCSE, full A-Level, and full Scotland SQA subjects.
 */
export function buildGBTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const mergeSubjects = (track, newSubjects) => {
    const existing = track.subjects || [];
    const seenNames = new Set(existing.map((s) => s.name.toLowerCase()));
    const seenIds = new Set(existing.map((s) => s.id));
    const merged = [...existing];
    for (const s of newSubjects) {
      if (!seenNames.has(s.name.toLowerCase()) && !seenIds.has(s.id)) merged.push(s);
    }
    return merged;
  };

  const mkSubject = (id, name, code, category, requirement, gradeIds, sourceUrl, desc, chapters) => ({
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
  });

  const gbConv = byId.get("gb_gcse")?.regionalConventions;

  // 1. England National Curriculum Key Stages 1–3 (Years 1–9)
  const gbPrimaryKs3 = {
    id: "gb_national_ks1_ks3",
    countryCode: "GB",
    name: "England National Curriculum (Primary KS1–KS2 & KS3)",
    shortName: "National Curriculum (Y1–Y9)",
    slug: "england-national-curriculum-ks1-ks3",
    authorityType: "national_curriculum",
    description: "Department for Education statutory National Curriculum for Key Stages 1–2 (Years 1–6) and Key Stage 3 (Years 7–9).",
    officialUrl: "https://www.gov.uk/government/collections/national-curriculum",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-GB"],
    regionalConventions: gbConv,
    hierarchyTerminology: {
      stageLabel: "Key Stage",
      gradeLabel: "Year Group",
      subjectLabel: "Subject",
      chapterLabel: "Topic",
      lessonLabel: "Lesson",
    },
    grades: [
      { id: "Years 1-2", label: "Key Stage 1 (Years 1–2)", shortLabel: "KS1 (Y1–2)", stageName: "Primary KS1", sortOrder: 1 },
      { id: "Years 3-6", label: "Key Stage 2 (Years 3–6)", shortLabel: "KS2 (Y3–6)", stageName: "Primary KS2", sortOrder: 3 },
      { id: "Year 7", label: "Year 7 (Key Stage 3)", shortLabel: "Year 7", stageName: "KS3", numericGrade: 7, sortOrder: 7 },
      { id: "Year 8", label: "Year 8 (Key Stage 3)", shortLabel: "Year 8", stageName: "KS3", numericGrade: 8, sortOrder: 8 },
      { id: "Year 9", label: "Year 9 (Key Stage 3)", shortLabel: "Year 9", stageName: "KS3", numericGrade: 9, sortOrder: 9 },
    ],
    subjects: [
      mkSubject("gb_nc_english", "English", "DfE-ENG", "languages", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-english-programmes-of-study", "Reading, writing, SPaG (Spelling, Punctuation & Grammar), Shakespeare & literature foundations.", [
        ["gb_nc_eng_pri", "Primary Literacy, Phonics, SPaG & Comprehension (KS1–KS2)", "English", ["Years 1-2","Years 3-6"], 0.3, ["Master phonics, sentence punctuation, word classes, and reading inference."], ["Phonics & Decoding", "Grammar, Punctuation & Spelling (SPaG)", "Reading Inference & Narrative Writing"]],
        ["gb_nc_eng_ks3", "KS3 Literature, Shakespeare, Rhetoric & Creative Writing (Years 7–9)", "English", ["Year 7","Year 8","Year 9"], 0.45, ["Analyze Shakespearean plays, Victorian/modern prose, and persuasive writing."], ["Shakespeare & Dramatic Form", "19th-Century & Modern Prose", "Rhetoric, Grammar & Essay Structure"]],
      ]),
      mkSubject("gb_nc_maths", "Mathematics", "DfE-MATH", "mathematics", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study", "Number, BIDMAS, Fractions/Decimals/Percentages, Algebra, Ratio, Geometry & Statistics.", [
        ["gb_nc_math_pri", "Primary Arithmetic, Fractions, Decimals & Geometry (KS1–KS2)", "Mathematics", ["Years 1-2","Years 3-6"], 0.3, ["Master times tables, fractions/decimals/percentages, and perimeter/area/volume."], ["Place Value & Four Operations", "Fractions, Decimals & Percentages", "Angles, Shapes & Measurement"]],
        ["gb_nc_math_ks3", "KS3 Algebra, Ratio, BIDMAS, Surds Intro & Probability (Years 7–9)", "Mathematics", ["Year 7","Year 8","Year 9"], 0.45, ["Solve linear equations, y = mx + c gradients, Pythagoras, and probability trees."], ["BIDMAS, Indices & Standard Form", "Algebraic Manipulation & Linear Graphs", "Ratio, Proportion & Pythagoras' Theorem"]],
      ]),
      mkSubject("gb_nc_science", "Science", "DfE-SCI", "sciences", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-science-programmes-of-study", "Working Scientifically, Biology, Chemistry, and Physics across KS1–KS3.", [
        ["gb_nc_sci_pri", "Plants, Animals, Materials, Forces, Light & Electricity (KS1–KS2)", "Science", ["Years 1-2","Years 3-6"], 0.3, ["Classify living things, states of matter, circuits, and Earth in space."], ["Living Things & Habitats", "Properties & Changes of Materials", "Forces, Magnets, Light & Circuits"]],
        ["gb_nc_sci_ks3", "KS3 Cells, Particles, Chemical Reactions, Energy & Waves (Years 7–9)", "Science", ["Year 7","Year 8","Year 9"], 0.45, ["Explain cell organelles, periodic table, acids/alkalis, energy stores, and forces."], ["Cells, Respiration & Ecology", "Particles, Elements & Periodic Table", "Forces, Energy, Circuits & Waves"]],
      ]),
      mkSubject("gb_nc_computing", "Computing", "DfE-COMP", "computing", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-computing-programmes-of-study", "Algorithms, Boolean logic, binary, Scratch/Python programming, and digital safety.", [
        ["gb_nc_comp_1", "Computational Thinking, Binary & Python Programming (KS1–KS3)", "Computing", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], 0.4, ["Write selection/iteration algorithms, convert binary, and understand Boolean logic."], ["Algorithms & Decomposition", "Binary & Boolean Logic", "Python Programming & Online Safety"]],
      ]),
      mkSubject("gb_nc_history", "History", "DfE-HIST", "humanities", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-history-programmes-of-study", "British and World History from Stone Age, Romans & Tudors to Industrial Revolution & 20th Century.", [
        ["gb_nc_hist_1", "Medieval Britain, Tudors, Industrial Revolution & World Wars", "History", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], 0.4, ["Analyze historical sources across Norman Conquest, Tudors, Empire, and WWI/WWII."], ["Romans, Anglo-Saxons & 1066", "Tudors, Stuarts & Industrial Britain", "The World Wars & Modern Britain"]],
      ]),
      mkSubject("gb_nc_geography", "Geography", "DfE-GEOG", "humanities", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-geography-programmes-of-study", "OS Map skills, rivers & coasts, weather/climate, ecosystems, and global development.", [
        ["gb_nc_geog_1", "OS Map Skills, Rivers, Coasts, Weather & Global Development", "Geography", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], 0.4, ["Read 6-figure OS grid references and explain fluvial, coastal, and tectonic processes."], ["OS Maps & UK Geography", "Rivers, Coasts & Tectonics", "Urbanisation, Population & Climate"]],
      ]),
      mkSubject("gb_nc_mfl", "Modern Foreign Languages (French / Spanish)", "DfE-MFL", "languages", "mandatory", ["Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/publications/national-curriculum-in-england-languages-programmes-of-study", "Listening, speaking, reading, and writing in French or Spanish (KS2–KS3).", [
        ["gb_nc_mfl_1", "Core Vocabulary, Present/Past/Future Tenses & Cultural Literacy", "MFL", ["Years 3-6","Year 7","Year 8","Year 9"], 0.4, ["Communicate in present, past, and near future tenses in French/Spanish."], ["Phonetics & Present Tense", "Past & Future Tenses", "Daily Life, School & Culture"]],
      ]),
      mkSubject("gb_nc_arts_pe", "Art & Design, Design Technology & Physical Education", "DfE-ART-PE", "arts", "mandatory", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], "https://www.gov.uk/government/collections/national-curriculum", "Creative art techniques, product design, nutrition, citizenship, and physical fitness.", [
        ["gb_nc_arts_1", "Art, Design & Technology, Citizenship & Physical Education", "Arts & PE", ["Years 1-2","Years 3-6","Year 7","Year 8","Year 9"], 0.35, ["Apply iterative design, artistic media, civic literacy, and athletic fitness."], ["Drawing, Colour & Art History", "Design & Iterative Prototyping", "Citizenship & Physical Fitness"]],
      ]),
    ],
  };

  // 2. England GCSE (Years 10–11)
  const gbGcse = byId.get("gb_gcse");
  const gcseExisting = (gbGcse.subjects || []).map((s) => ({
    ...s,
    requirement: s.name.includes("Mathematics") ? "mandatory" : "elective",
    gradeIds: ["Year 10", "Year 11"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Year 10", "Year 11"] })),
  }));
  const gcseExpanded = {
    ...gbGcse,
    grades: [
      { id: "Year 10", label: "Year 10 (GCSE Year 1)", shortLabel: "Year 10", stageName: "Key Stage 4", numericGrade: 10, sortOrder: 10 },
      { id: "Year 11", label: "Year 11 (GCSE Exam Year)", shortLabel: "Year 11", stageName: "Key Stage 4", numericGrade: 11, sortOrder: 11 },
    ],
    subjects: mergeSubjects({ ...gbGcse, subjects: gcseExisting }, [
      mkSubject("gb_gcse_eng_lang", "GCSE English Language (8700)", "AQA-8700", "languages", "mandatory", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/english/gcse/english-language-8700", "Compulsory GCSE English Language: Creative Reading & Writing (Paper 1) and Writers' Viewpoints & Perspectives (Paper 2).", [
        ["gb_gcse_englang_1", "Paper 1: Explorations in Creative Reading and Writing", "English Language", ["Year 10","Year 11"], 0.5, ["Analyze language/structure in fiction extracts and craft descriptive/narrative writing."], ["Language & Structural Analysis", "Critical Evaluation (Q4)", "Descriptive & Narrative Writing"]],
        ["gb_gcse_englang_2", "Paper 2: Writers' Viewpoints and Perspectives", "English Language", ["Year 10","Year 11"], 0.5, ["Synthesize 19th-century and modern non-fiction and write persuasive speeches/articles."], ["Summary & Synthesis", "Comparing Writers' Perspectives", "Transactional & Persuasive Writing"]],
      ]),
      mkSubject("gb_gcse_eng_lit", "GCSE English Literature (8702)", "AQA-8702", "languages", "mandatory", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/english/gcse/english-literature-8702", "Shakespeare (Macbeth/Romeo & Juliet), 19th-century novel, Modern Drama (An Inspector Calls) & Poetry Anthology.", [
        ["gb_gcse_englit_1", "Shakespeare & The 19th-Century Novel", "Literature", ["Year 10","Year 11"], 0.55, ["Analyze tragic conventions, character arcs, and Victorian social context."], ["Macbeth / Romeo and Juliet", "A Christmas Carol / Jekyll & Hyde"]],
        ["gb_gcse_englit_2", "Modern Texts (An Inspector Calls) & Power and Conflict Poetry", "Literature", ["Year 10","Year 11"], 0.55, ["Compare anthology poems and evaluate dramatic responsibility in modern plays."], ["An Inspector Calls", "Power & Conflict / Love & Relationships Poetry", "Unseen Poetry Comparison"]],
      ]),
      mkSubject("gb_gcse_comb_sci", "GCSE Combined Science: Trilogy (8464)", "AQA-8464", "sciences", "mandatory", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/science/gcse/combined-science-trilogy-8464", "Double-award GCSE covering Biology, Chemistry, and Physics core specifications.", [
        ["gb_gcse_comb_bio", "Combined Science Biology: Cell Biology, Organisation, Infection & Ecology", "Biology", ["Year 10","Year 11"], 0.5, ["Explain microscopy, enzymes, cardiovascular system, immunity, genetics, and ecosystems."], ["Cells & Organisation", "Infection, Bioenergetics & Homeostasis", "Inheritance & Ecology"]],
        ["gb_gcse_comb_chem", "Combined Science Chemistry: Bonding, Quantitative, Energy & Rates", "Chemistry", ["Year 10","Year 11"], 0.5, ["Balance equations, calculate moles, explain electrolysis, and analyze reaction rates."], ["Atomic Structure & Bonding", "Quantitative Chemistry & Reactions", "Rates, Organic & Earth's Atmosphere"]],
        ["gb_gcse_comb_phys", "Combined Science Physics: Energy, Electricity, Particle Model, Forces & Waves", "Physics", ["Year 10","Year 11"], 0.5, ["Apply energy efficiency, Ohm's law, F=ma, wave speed, and electromagnetism."], ["Energy & Electricity", "Particle Model & Atomic Radiation", "Forces, Waves & Magnetism"]],
      ]),
      mkSubject("gb_gcse_cs", "GCSE Computer Science (8525 / J277)", "OCR-J277", "computing", "elective", ["Year 10","Year 11"], "https://www.ocr.org.uk/qualifications/gcse/computer-science-j277-from-2020/", "Computer Systems, Networks, Cybersecurity, Algorithms, Programming (Python) & SQL.", [
        ["gb_gcse_cs_1", "Systems Architecture, Memory, Storage, Networks & Cyber Security", "Computer Systems", ["Year 10","Year 11"], 0.5, ["Explain CPU fetch-execute cycle, RAM/ROM, topologies, and network threats."], ["CPU Architecture & Memory", "Binary, Hex & Data Representation", "Networks, Protocols & Security"]],
        ["gb_gcse_cs_2", "Algorithms, Programming Techniques, Boolean Logic & SQL", "Algorithms", ["Year 10","Year 11"], 0.55, ["Trace bubble/merge sort, binary/linear search, truth tables, and SQL queries."], ["Searching & Sorting Algorithms", "Python Subroutines & File Handling", "Boolean Logic Gates & SQL"]],
      ]),
      mkSubject("gb_gcse_history", "GCSE History (8145 / 1HI0)", "AQA-8145", "humanities", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/history/gcse/history-8145", "Period studies, Modern World depth studies (Germany 1890–1945, Cold War), and British thematic/depth studies.", [
        ["gb_gcse_hist_1", "Germany 1890–1945 & Conflict and Tension (WWI / Interwar / Cold War)", "Modern World History", ["Year 10","Year 11"], 0.5, ["Evaluate source utility and causation across Weimar/Nazi Germany and Cold War crises."], ["Weimar Republic & Rise of Hitler", "Treaty of Versailles & League of Nations", "Cold War Crises (Berlin, Cuba, Detente)"]],
        ["gb_gcse_hist_2", "British Thematic & Depth Studies (Health/Crime & Elizabethan England)", "British History", ["Year 10","Year 11"], 0.5, ["Analyze continuity/change in British medicine/crime and Elizabethan governance."], ["Britain: Health & the People / Medicine", "Elizabethan England (1568–1603)"]],
      ]),
      mkSubject("gb_gcse_geog", "GCSE Geography (8035)", "AQA-8035", "humanities", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/geography/gcse/geography-8035", "Living with the Physical Environment, Challenges in the Human Environment, and Geographical Applications.", [
        ["gb_gcse_geog_1", "Physical Geography: Tectonic/Weather Hazards, Living World, Coasts & Rivers", "Physical Geography", ["Year 10","Year 11"], 0.5, ["Analyze earthquakes, tropical storms, rainforests/deserts, and UK coastal/river landforms."], ["Natural Hazards & Climate Change", "Ecosystems: Rainforests & Deserts", "UK Coasts & River Landscapes"]],
        ["gb_gcse_geog_2", "Human Geography: Urban Issues, Changing Economic World & Resource Management", "Human Geography", ["Year 10","Year 11"], 0.5, ["Evaluate megacity growth, development gaps, and food/water/energy security."], ["Urban Issues & Sustainability", "The Changing Economic World", "Resource Management & Fieldwork"]],
      ]),
      mkSubject("gb_gcse_business", "GCSE Business (8132)", "AQA-8132", "business_economics", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/business/gcse/business-8132", "Enterprise, Influences on Business, Operations, Human Resources, Marketing & Finance.", [
        ["gb_gcse_bus_1", "Business Ownership, Operations, HR, Marketing & Financial Analysis", "Business", ["Year 10","Year 11"], 0.45, ["Calculate break-even, gross/net profit margins, and evaluate marketing mixes."], ["Enterprise & Business Ownership", "Marketing Mix & Market Research", "Finance: Cash Flow, Break-Even & Ratios"]],
      ]),
      mkSubject("gb_gcse_econ", "GCSE Economics (8136 / J205)", "AQA-8136", "business_economics", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/economics/gcse/economics-8136", "How Markets Work (Microeconomics) and How the Economy Works (Macroeconomics).", [
        ["gb_gcse_econ_1", "Supply & Demand, Price Mechanism, Market Failure & Macroeconomic Policy", "Economics", ["Year 10","Year 11"], 0.5, ["Explain equilibrium shifts, fiscal/monetary/supply-side policies, and exchange rates."], ["Allocation of Resources & Elasticity", "Competition & Market Failure", "Inflation, Unemployment & Trade"]],
      ]),
      mkSubject("gb_gcse_french", "GCSE French / Spanish (8658 / 8698)", "AQA-MFL", "languages", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/languages", "Identity & Culture, Local/National/Global Areas of Interest, Current & Future Study and Employment.", [
        ["gb_gcse_mfl_1", "Identity, Global Issues, Grammar & Spontaneous Writing/Speaking", "Modern Languages", ["Year 10","Year 11"], 0.5, ["Use present, imperfect, passé composé/preterite, future, and conditional tenses accurately."], ["Theme 1: Identity & Culture", "Theme 2: Global & Social Issues", "Theme 3: Study, Employment & Complex Tenses"]],
      ]),
      mkSubject("gb_gcse_psych", "GCSE Psychology (8182)", "AQA-8182", "humanities", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/psychology/gcse/psychology-8182", "Memory, Perception, Development, Research Methods, Social Influence & Psychological Problems.", [
        ["gb_gcse_psych_1", "Memory, Perception, Brain & Neuropsychology, Social Influence & Research", "Psychology", ["Year 10","Year 11"], 0.5, ["Evaluate Murdock/Bartlett memory studies, Piaget's stages, and Milgram/Asch conformity."], ["Memory & Perception", "Development & Research Methods", "Social Influence & Mental Health"]],
      ]),
      mkSubject("gb_gcse_re", "GCSE Religious Studies (8062)", "AQA-8062", "humanities", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk/subjects/religious-studies/gcse/religious-studies-a-8062", "Beliefs, teachings, practices, and philosophical/ethical themes (Peace, Justice, Life, Human Rights).", [
        ["gb_gcse_re_1", "Religious Beliefs & Practices and Thematic Ethics", "Religious Studies", ["Year 10","Year 11"], 0.45, ["Evaluate diverse religious and secular arguments on ethical dilemmas."], ["Core Beliefs & Practices", "Relationships, Life & Existence", "Peace, Conflict, Crime & Human Rights"]],
      ]),
      mkSubject("gb_gcse_art_pe", "GCSE Art & Design and GCSE Physical Education", "AQA-8201-8582", "arts", "elective", ["Year 10","Year 11"], "https://www.aqa.org.uk", "Portfolio art & design practice alongside Applied Anatomy, Physiology & Sports Psychology.", [
        ["gb_gcse_pe_1", "Applied Anatomy, Cardiorespiratory System, Training & Sports Psychology", "Physical Education", ["Year 10","Year 11"], 0.45, ["Analyze musculoskeletal levers, aerobic/anaerobic respiration, and arousal/aggression."], ["Musculoskeletal & Cardiorespiratory Systems", "Physical Training & Biomechanics", "Sports Psychology & Socio-Cultural Factors"]],
      ]),
    ]),
  };

  // 3. England GCE A-Levels (Years 12–13)
  const gbAlevel = byId.get("gb_alevel");
  const alevelExisting = (gbAlevel.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["Year 12", "Year 13"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Year 12", "Year 13"] })),
  }));
  const alevelExpanded = {
    ...gbAlevel,
    grades: [
      { id: "Year 12", label: "Year 12 (AS / Sixth Form Year 1)", shortLabel: "Year 12", stageName: "Sixth Form", numericGrade: 12, sortOrder: 12 },
      { id: "Year 13", label: "Year 13 (A-Level Final Year)", shortLabel: "Year 13", stageName: "Sixth Form", numericGrade: 13, sortOrder: 13 },
    ],
    subjects: mergeSubjects({ ...gbAlevel, subjects: alevelExisting }, [
      mkSubject("gb_alevel_further_math", "A-Level Further Mathematics (9FM0)", "EDEXCEL-9FM0", "mathematics", "elective", ["Year 12","Year 13"], "https://qualifications.pearson.com/en/qualifications/edexcel-a-levels/mathematics-2017.html", "Core Pure Mathematics: Complex Numbers, Argand Diagrams, Matrices, Proof by Induction, Polar Coordinates & Differential Equations.", [
        ["gb_alevel_fm_1", "Complex Numbers, Matrices & Linear Transformations", "Further Pure", ["Year 12","Year 13"], 0.75, ["Apply De Moivre's theorem, invert 3x3 matrices, and analyze invariant lines."], ["Complex Numbers & Roots of Unity", "Matrices & 3D Transformations", "Proof by Induction & Series"]],
        ["gb_alevel_fm_2", "Vectors, Polar Coordinates, Hyperbolic Functions & Second-Order ODEs", "Further Pure", ["Year 12","Year 13"], 0.8, ["Solve second-order linear differential equations and integrate polar curves."], ["Hyperbolic Functions", "Polar Coordinates & Areas", "First- & Second-Order Differential Equations"]],
      ]),
      mkSubject("gb_alevel_bio", "A-Level Biology (7402)", "AQA-7402", "sciences", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/science/as-and-a-level/biology-7401-7402", "Biological Molecules, Cells, Exchange, Genetics, Energy Transfers, Homeostasis, Evolution & Gene Expression.", [
        ["gb_alevel_bio_1", "Biological Molecules, Cell Ultrastructure, Immunity & Mass Transport", "Biology", ["Year 12"], 0.65, ["Analyze proteins, DNA replication, ELISA/monoclonal antibodies, and oxygen dissociation curves."], ["Proteins, Enzymes & Nucleic Acids", "Cell Transport & Immunity", "Gas Exchange & Mass Transport"]],
        ["gb_alevel_bio_2", "Photosynthesis, Respiration, Nervous/Hormonal Control, Genetics & Gene Tech", "Biology", ["Year 13"], 0.7, ["Trace Calvin/Krebs cycles, action potentials, kidney osmoregulation, and PCR/CRISPR."], ["Light-Dependent & Calvin Cycle / Krebs Cycle", "Synapses, Muscle Contraction & Kidneys", "Epigenetics, Recombinant DNA & Hardy-Weinberg"]],
      ]),
      mkSubject("gb_alevel_cs", "A-Level Computer Science (H446 / 7517)", "OCR-H446", "computing", "elective", ["Year 12","Year 13"], "https://www.ocr.org.uk/qualifications/as-and-a-level/computer-science-h046-h446-from-2015/", "Processors, Data Structures, Big-O, Functional Programming, Databases, Networks & Boolean Algebra.", [
        ["gb_alevel_cs_1", "Processor Architecture, Pipelining, OS, Networks & Databases", "Computer Science", ["Year 12","Year 13"], 0.65, ["Compare RISC/CISC, scheduling algorithms, BNF, 3NF normalization, and TCP/IP."], ["RISC/CISC & Operating Systems", "3NF Databases & SQL", "TCP/IP, Encryption & Web Tech"]],
        ["gb_alevel_cs_2", "Data Structures, Graph Traversal, Dijkstra's, Big-O & Computational Models", "Algorithms", ["Year 12","Year 13"], 0.75, ["Implement trees, hash tables, BFS/DFS, A*/Dijkstra's, and Turing machines."], ["Trees, Graphs & Hash Tables", "Dijkstra's, A* & Dynamic Programming", "Big-O Complexity & Functional Programming"]],
      ]),
      mkSubject("gb_alevel_econ", "A-Level Economics (9EC0 / 7136)", "EDEXCEL-9EC0", "business_economics", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/economics/as-and-a-level/economics-7135-7136", "Markets & Market Failure, National/Global Economy, Business Behaviour, Labour Markets & Development.", [
        ["gb_alevel_econ_1", "Microeconomics: Elasticity, Behavioural Economics, Oligopoly & Market Failure", "Microeconomics", ["Year 12","Year 13"], 0.65, ["Analyze externalities, contestable markets, game theory, and price discrimination."], ["Supply, Demand & Behavioural Economics", "Costs, Revenues & Market Structures", "Externalities, Asymmetric Info & Labour Markets"]],
        ["gb_alevel_econ_2", "Macroeconomics: AD-AS, Monetary/Fiscal Policy, Financial Markets & Globalisation", "Macroeconomics", ["Year 12","Year 13"], 0.65, ["Evaluate QE, interest rates, Phillips curves, exchange rates, and emerging economies."], ["AD-AS, Multiplier & Growth", "Monetary Policy & Financial Regulation", "International Trade, Balance of Payments & Development"]],
      ]),
      mkSubject("gb_alevel_psych", "A-Level Psychology (7182)", "AQA-7182", "humanities", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/psychology/as-and-a-level/psychology-7181-7182", "Social Influence, Memory, Attachment, Psychopathology, Biopsychology, Research Methods & Issues/Debates.", [
        ["gb_alevel_psych_1", "Social Influence, Memory, Attachment & Psychopathology", "Psychology", ["Year 12"], 0.6, ["Evaluate Asch, Milgram, Zimbardo, Working Memory Model, Bowlby, and OCD/Depression treatments."], ["Social Influence & Minority Change", "Multi-Store & Working Memory", "Attachment & Psychopathology"]],
        ["gb_alevel_psych_2", "Biopsychology, Research Methods, Inferential Stats & Issues/Debates", "Psychology", ["Year 13"], 0.65, ["Analyze synaptic transmission, fMRI/EEG, Mann-Whitney/Spearman tests, and free will vs determinism."], ["Biopsychology & Brain Scans", "Inferential Statistics & Experimental Design", "Schizophrenia, Forensic Psychology & Debates"]],
      ]),
      mkSubject("gb_alevel_eng_lit", "A-Level English Literature (7712 / 9ET0)", "AQA-7712", "languages", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/english/as-and-a-level/english-literature-a-7711-7712", "Shakespearean tragedy, pre-1900 poetry, modern drama, unseen texts, and critical theory perspectives.", [
        ["gb_alevel_englit_1", "Tragedy, Modern Literature & Critical Perspectives (Marxist/Feminist)", "English Literature", ["Year 12","Year 13"], 0.65, ["Construct comparative essays integrating AO1–AO5 literary criticism."], ["Shakespearean Tragedy (Othello / Hamlet)", "Comparative Poetry & Prose", "Critical Literary Theory & Context"]],
      ]),
      mkSubject("gb_alevel_history", "A-Level History (7042 / 9HI0)", "AQA-7042", "humanities", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/history/as-and-a-level/history-7041-7042", "Breadth and depth studies (Tudors, Stuart Britain, Cold War, Tsarist/Communist Russia) + Historical Enquiry.", [
        ["gb_alevel_hist_1", "Breadth & Depth Studies: Tudors, Russia, Modern Europe & Historiography", "History", ["Year 12","Year 13"], 0.65, ["Evaluate primary sources and competing historical interpretations."], ["Tudor England / Stuart Crisis", "Russia 1855–1964 / Germany 1918–1945", "Primary Source & Historiographical Analysis"]],
      ]),
      mkSubject("gb_alevel_geog", "A-Level Geography (7037)", "AQA-7037", "humanities", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/geography/as-and-a-level/geography-7037", "Water & Carbon Cycles, Coastal/Glacial Systems, Hazards, Global Systems, Changing Places & Population.", [
        ["gb_alevel_geog_1", "Water & Carbon Cycles, Landscape Systems & Global Governance", "Geography", ["Year 12","Year 13"], 0.65, ["Analyze carbon stores, feedback loops, global trade governance, and place identity."], ["Water & Carbon Cycles", "Coastal/Glacial & Hazard Systems", "Global Systems, Governance & Changing Places"]],
      ]),
      mkSubject("gb_alevel_business", "A-Level Business (7132)", "AQA-7132", "business_economics", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/business/as-and-a-level/business-7131-7132", "Decision-making in Marketing, Operations, Finance & HR, Strategic Position & Managing Change.", [
        ["gb_alevel_bus_1", "Decision Trees, Ratio Analysis, Investment Appraisal & Corporate Strategy", "Business", ["Year 12","Year 13"], 0.6, ["Calculate ARR, NPV, payback, gearing, ROCE, and apply Ansoff/Porter strategic models."], ["Financial Ratios & Investment Appraisal", "Strategic Direction (Ansoff & Porter)", "Managing Change & Globalisation"]],
      ]),
      mkSubject("gb_alevel_politics", "A-Level Politics (7152 / 9PL0)", "EDEXCEL-9PL0", "humanities", "elective", ["Year 12","Year 13"], "https://qualifications.pearson.com/en/qualifications/edexcel-a-levels/politics-2017.html", "UK Politics & Government, Core Political Ideas (Liberalism, Conservatism, Socialism), and US/Global Politics.", [
        ["gb_alevel_pol_1", "UK Democracy, Constitution, Political Ideologies & Comparative US/Global Politics", "Politics", ["Year 12","Year 13"], 0.65, ["Evaluate electoral systems, parliamentary sovereignty, ideologies, and US/UK checks."], ["UK Politics & Electoral Systems", "Liberalism, Conservatism & Socialism", "US Government & Comparative Politics"]],
      ]),
      mkSubject("gb_alevel_sociology", "A-Level Sociology (7192)", "AQA-7192", "humanities", "elective", ["Year 12","Year 13"], "https://www.aqa.org.uk/subjects/sociology/as-and-a-level/sociology-7191-7192", "Education, Families & Households, Beliefs in Society, Crime & Deviance, and Sociological Theory/Methods.", [
        ["gb_alevel_soc_1", "Education, Crime & Deviance, Social Stratification & Research Methods", "Sociology", ["Year 12","Year 13"], 0.6, ["Apply Functionalist, Marxist, Feminist, and Interactionist perspectives to social institutions."], ["Education & Families", "Crime, Deviance & Globalisation", "Sociological Theory & Methods"]],
      ]),
    ]),
  };

  // 4. Scotland SQA National 5 & Higher
  const gbSqa = byId.get("gb_scotland_sqa");
  const sqaExisting = (gbSqa.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["S5-S6 (Higher)"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["S5-S6 (Higher)"] })),
  }));
  const sqaExpanded = {
    ...gbSqa,
    grades: [
      { id: "S4 (National 5)", label: "S4 — National 5", shortLabel: "National 5", stageName: "Senior Phase", numericGrade: 10, sortOrder: 10 },
      { id: "S5-S6 (Higher)", label: "S5/S6 — Higher & Advanced Higher", shortLabel: "Higher", stageName: "Senior Phase", numericGrade: 11, sortOrder: 11 },
    ],
    subjects: mergeSubjects({ ...gbSqa, subjects: sqaExisting }, [
      mkSubject("gb_sqa_n5_eng", "SQA National 5 & Higher English", "SQA-ENG", "languages", "mandatory", ["S4 (National 5)","S5-S6 (Higher)"], "https://www.sqa.org.uk/sqa/45672.html", "Reading for Understanding, Analysis and Evaluation (RUAE), Scottish Set Text, Critical Essay & Portfolio.", [
        ["gb_sqa_eng_1", "RUAE, Scottish Set Texts & Critical Essay Writing", "English", ["S4 (National 5)","S5-S6 (Higher)"], 0.5, ["Analyze imagery/sentence structure in RUAE and evaluate Scottish prose/poetry/drama."], ["RUAE: Imagery, Tone & Word Choice", "Scottish Set Text Analysis", "Critical Essay & Discursive Folio"]],
      ]),
      mkSubject("gb_sqa_n5_math", "SQA National 5 Mathematics", "SQA-N5-MATH", "mathematics", "mandatory", ["S4 (National 5)"], "https://www.sqa.org.uk/sqa/45750.html", "Expressions & Formulae, Relationships, Applications: Surds, Quadratics, Vectors & Trigonometry.", [
        ["gb_sqa_n5_math_1", "Algebra, Surds, Quadratics, Sine/Cosine Rules & Vectors", "Mathematics", ["S4 (National 5)"], 0.5, ["Simplify surds/indices, solve quadratics, and apply 3D vectors and trig equations."], ["Surds, Indices & Algebraic Fractions", "Quadratics & Straight Line", "Trigonometry, Sine/Cosine Rules & Vectors"]],
      ]),
      mkSubject("gb_sqa_chem", "SQA National 5 & Higher Chemistry", "SQA-CHEM", "sciences", "elective", ["S4 (National 5)","S5-S6 (Higher)"], "https://www.sqa.org.uk/sqa/45720.html", "Chemical Changes & Structure, Nature's Chemistry, Chemistry in Society & Researching Chemistry.", [
        ["gb_sqa_chem_1", "Bonding, Periodicity, Organic Chemistry, Equilibrium & Enthalpy", "Chemistry", ["S4 (National 5)","S5-S6 (Higher)"], 0.55, ["Explain intermolecular forces, esters/proteins, Hess's law, and equilibrium shifts."], ["Periodicity & Intermolecular Forces", "Nature's Chemistry (Carbon Compounds)", "Equilibrium, Hess's Law & Redox"]],
      ]),
      mkSubject("gb_sqa_bio", "SQA National 5 & Higher Biology / Human Biology", "SQA-BIO", "sciences", "elective", ["S4 (National 5)","S5-S6 (Higher)"], "https://www.sqa.org.uk/sqa/45723.html", "DNA & the Genome, Metabolism & Survival, Sustainability & Interdependence.", [
        ["gb_sqa_bio_1", "Cell Biology, DNA & Genome, Metabolism & Ecosystems", "Biology", ["S4 (National 5)","S5-S6 (Higher)"], 0.55, ["Explain PCR, gene expression, cellular respiration, and food security."], ["DNA Replication, PCR & Gene Expression", "Metabolism, Enzymes & Respiration", "Evolution, Biodiversity & Sustainability"]],
      ]),
      mkSubject("gb_sqa_cs", "SQA National 5 & Higher Computing Science", "SQA-CS", "computing", "elective", ["S4 (National 5)","S5-S6 (Higher)"], "https://www.sqa.org.uk/sqa/45804.html", "Software Design & Development, Computer Systems, Database Design & Web Design.", [
        ["gb_sqa_cs_1", "Software Development, Computer Architecture, Relational Databases & Web", "Computing Science", ["S4 (National 5)","S5-S6 (Higher)"], 0.5, ["Write standard algorithms (linear search, min/max, count), SQL, and CSS/HTML."], ["Standard Algorithms & Subprograms", "Relational Databases & SQL", "Computer Systems & Web Design"]],
      ]),
      mkSubject("gb_sqa_humanities", "SQA History, Geography & Modern Studies", "SQA-SOC", "humanities", "elective", ["S4 (National 5)","S5-S6 (Higher)"], "https://www.sqa.org.uk/sqa/45627.html", "Scottish/British/European History, Physical/Human Geography & UK/International Modern Studies.", [
        ["gb_sqa_hist_1", "Scottish & European History, Geography & Modern Studies Issues", "Social Subjects", ["S4 (National 5)","S5-S6 (Higher)"], 0.5, ["Evaluate historical sources, geographical landforms, and UK democratic/socio-economic issues."], ["Scottish Wars of Independence / Migration", "Glaciation, Coasts & Development", "UK Democracy, Crime & World Powers"]],
      ]),
      mkSubject("gb_sqa_bus", "SQA Business Management & Economics", "SQA-BUS", "business_economics", "elective", ["S4 (National 5)","S5-S6 (Higher)"], "https://www.sqa.org.uk/sqa/45691.html", "Understanding Business, Management of Marketing, Operations, People & Finance.", [
        ["gb_sqa_bus_1", "Marketing, Operations, HR, Finance & Economic Decision Making", "Business", ["S4 (National 5)","S5-S6 (Higher)"], 0.5, ["Analyze cash budgets, break-even, income statements, and macroeconomic policy."], ["Organisational Objectives & Stakeholders", "Marketing & Operations", "Human Resources & Financial Ratios"]],
      ]),
    ]),
  };

  return [gbPrimaryKs3, gcseExpanded, alevelExpanded, sqaExpanded];
}
