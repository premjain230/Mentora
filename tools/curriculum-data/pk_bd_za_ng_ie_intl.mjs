/**
 * Pakistan (PK), Bangladesh (BD), South Africa (ZA), Nigeria (NG), Ireland (IE),
 * and International Frameworks (Cambridge & IB) Curriculum Expansion Data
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

export function buildPKTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const pkConv = byId.get("pk_fbise")?.regionalConventions;

  // 1. Pakistan Single National Curriculum / Primary & Middle (Classes 1-8)
  const pkFoundation = {
    id: "pk_ncc_foundation",
    countryCode: "PK",
    name: "Pakistan National Curriculum (Primary & Middle Classes 1–8)",
    shortName: "Pakistan NCC (Classes 1–8)",
    slug: "pakistan-ncc-classes-1-8",
    authorityType: "national_curriculum",
    description: "National Curriculum of Pakistan (SNC/NCC) for Primary (Classes 1–5) and Middle (Classes 6–8).",
    officialUrl: "https://www.fbise.edu.pk",
    academicYear: "2026-2027",
    verificationStatus: "partially_verified",
    supportedLocales: ["en-PK", "ur-PK"],
    regionalConventions: pkConv,
    hierarchyTerminology: {
      stageLabel: "School Stage",
      gradeLabel: "Class",
      subjectLabel: "Subject",
      chapterLabel: "Unit",
      lessonLabel: "Topic",
    },
    grades: [
      { id: "Classes 1-5", label: "Primary Stage (Classes 1–5)", shortLabel: "Classes 1–5", stageName: "Primary", sortOrder: 1 },
      { id: "Classes 6-8", label: "Middle Stage (Classes 6–8)", shortLabel: "Classes 6–8", stageName: "Middle", sortOrder: 6 },
    ],
    subjects: [
      mkSubject("pk_ncc_eng", "English (Classes 1–8)", "NCC-ENG", "languages", "mandatory", ["Classes 1-5","Classes 6-8"], "https://www.fbise.edu.pk", "Reading comprehension, grammar, tenses, active/passive voice, and paragraph/letter writing.", [
        ["pk_ncc_eng_1", "Grammar, Comprehension, Tenses & Essay Writing (Classes 1–8)", "English", ["Classes 1-5","Classes 6-8"], 0.35, ["Apply parts of speech, tenses, and write coherent paragraphs and formal letters."], ["Phonics & Parts of Speech", "Tenses, Active/Passive & Narration", "Comprehension & Guided Composition"]],
      ]),
      mkSubject("pk_ncc_urdu", "Urdu (اردو — Classes 1–8)", "NCC-URD", "languages", "mandatory", ["Classes 1-5","Classes 6-8"], "https://www.fbise.edu.pk", "Urdu Nazm, Nasr, Qawaid (Grammar), Tafheem & Mazmoon Nigari.", [
        ["pk_ncc_urdu_1", "Urdu Qawaid, Tafheem, Nazm & Mazmoon Nigari (Classes 1–8)", "Urdu", ["Classes 1-5","Classes 6-8"], 0.35, ["Apply Urdu grammar rules (Ism, Fail, Harf) and write formal letters and essays."], ["Haroof, Alfaz & Jumlay", "Urdu Qawaid & Muhavarat", "Tafheem, Khat & Mazmoon Nigari"]],
      ]),
      mkSubject("pk_ncc_math", "Mathematics (Classes 1–8)", "NCC-MATH", "mathematics", "mandatory", ["Classes 1-5","Classes 6-8"], "https://www.fbise.edu.pk", "Whole numbers, fractions, decimals, ratios, sets, algebraic expressions, linear equations & geometry.", [
        ["pk_ncc_math_1", "Arithmetic, Sets, Algebra, Linear Equations & Geometry (Classes 1–8)", "Mathematics", ["Classes 1-5","Classes 6-8"], 0.4, ["Operate on rational numbers, sets, algebraic polynomials, and Pythagoras' theorem."], ["Numbers, Fractions & Percentages", "Sets & Algebraic Expressions", "Linear Equations, Pythagoras & Mensuration"]],
      ]),
      mkSubject("pk_ncc_sci", "General Science (Classes 4–8)", "NCC-SCI", "sciences", "mandatory", ["Classes 1-5","Classes 6-8"], "https://www.fbise.edu.pk", "Cellular organisation, human body systems, atoms/elements, chemical changes, force/pressure, light & electricity.", [
        ["pk_ncc_sci_1", "Cells, Human Systems, Matter, Periodic Table, Force & Circuits (Classes 4–8)", "General Science", ["Classes 1-5","Classes 6-8"], 0.4, ["Explain cell organelles, photosynthesis, chemical reactions, and series/parallel circuits."], ["Cellular Organisation & Ecosystems", "Matter, Atoms & Chemical Changes", "Force, Pressure, Light & Electricity"]],
      ]),
      mkSubject("pk_ncc_soc_isl", "Islamiyat, Social Studies & Computer Education (Classes 1–8)", "NCC-SOC-CS", "humanities", "mandatory", ["Classes 1-5","Classes 6-8"], "https://www.fbise.edu.pk", "Islamiyat / Ethics, Geography & History of Pakistan, and Middle School Computer Education.", [
        ["pk_ncc_soc_1", "Islamiyat, Pakistan History/Geography & Computer Basics (Classes 1–8)", "Social & Computing", ["Classes 1-5","Classes 6-8"], 0.35, ["Understand Pakistan's geography, Islamic history, and foundational programming/MS Office."], ["Islamiyat & Civic Ethics", "History & Geography of South Asia", "Computer Hardware, Logic & Scratch/Python"]],
      ]),
    ],
  };

  // 2. Pakistan Federal Board FBISE (SSC 9–10 & HSSC 11–12)
  const fbise = byId.get("pk_fbise");
  const fbiseExisting = (fbise.subjects || []).map((s) => {
    const is9 = s.name.includes("SSC-I") || s.name.includes("Class 9");
    const is10 = s.name.includes("SSC-II") || s.name.includes("Class 10");
    const gradeIds = is9 ? ["Class 9"] : is10 ? ["Class 10"] : ["Class 9", "Class 10"];
    return {
      ...s,
      requirement: s.name.includes("Mathematics") ? "mandatory" : "elective",
      gradeIds,
      chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds })),
    };
  });

  const fbiseExpanded = {
    ...fbise,
    grades: [
      { id: "Class 9", label: "Class 9 (SSC-I Matric)", shortLabel: "Class 9 (SSC-I)", stageName: "SSC Part I", numericGrade: 9, sortOrder: 9 },
      { id: "Class 10", label: "Class 10 (SSC-II Matric)", shortLabel: "Class 10 (SSC-II)", stageName: "SSC Part II", numericGrade: 10, sortOrder: 10 },
      { id: "Class 11", label: "Class 11 (HSSC-I FSc / ICS / I.Com / FA)", shortLabel: "Class 11 (HSSC-I)", stageName: "HSSC Part I", numericGrade: 11, sortOrder: 11 },
      { id: "Class 12", label: "Class 12 (HSSC-II Intermediate)", shortLabel: "Class 12 (HSSC-II)", stageName: "HSSC Part II", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...fbise, subjects: fbiseExisting }, [
      mkSubject("pk_fbise_eng", "English (Compulsory — SSC & HSSC)", "FBISE-ENG", "languages", "mandatory", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE SLO-based Compulsory English: Reading Comprehension, Grammar, Translation, Essays & Literature.", [
        ["pk_fbise_eng_ssc", "SSC English (Classes 9–10): Grammar, Narration, Voice & Comprehension", "English", ["Class 9","Class 10"], 0.45, ["Master direct/indirect narration, active/passive voice, and SLO comprehension."], ["Parts of Speech, Tenses & Conditionals", "Narration & Active/Passive Voice", "Comprehension, Essays & Letters"]],
        ["pk_fbise_eng_hssc", "HSSC English (Classes 11–12): Prose, Poetry, Novel & Academic Writing", "English", ["Class 11","Class 12"], 0.55, ["Analyze literary essays, poetry, and compose formal reports and persuasive essays."], ["Prose & Critical Comprehension", "Poetry & Drama Analysis", "Report, Precis & Essay Writing"]],
      ]),
      mkSubject("pk_fbise_urdu", "Urdu (Compulsory — SSC & HSSC)", "FBISE-URD", "languages", "mandatory", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Compulsory Urdu: Nasr, Nazm, Ghazal Tashreeh, Qawaid & Mazmoon.", [
        ["pk_fbise_urdu_1", "Urdu Tashreeh, Qawaid, Khulasa & Mazmoon Nigari (Classes 9–12)", "Urdu", ["Class 9","Class 10","Class 11","Class 12"], 0.45, ["Write Nazm/Ghazal Tashreeh, Khulasa, and SLO-aligned grammatical analyses."], ["Asnaf-e-Sukhan (Nazm, Ghazal, Nasr)", "Qawaid, Muhavarat & Tashbeeh/Isteara", "Khulasa, Khatoot & Mazmoon"]],
      ]),
      mkSubject("pk_fbise_pak_isl", "Pakistan Studies & Islamiyat (Compulsory — SSC & HSSC)", "FBISE-PST-ISL", "humanities", "mandatory", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "Compulsory Pakistan Studies (Ideology, Constitutional History, Geography & Foreign Policy) and Islamiyat.", [
        ["pk_fbise_pst_1", "Ideological Basis, Making of Pakistan, Constitution & Geography of Pakistan", "Pakistan Studies", ["Class 9","Class 10","Class 12"], 0.45, ["Trace 1940–1947 movement, 1973 Constitution, physical geography, and economic planning."], ["Ideology & Pakistan Movement", "Constitutional Development (1956, 1962, 1973)", "Geography, Water Resources & Foreign Relations"]],
        ["pk_fbise_isl_1", "Islamiyat: Quranic Studies, Hadith, Seerat-un-Nabi & Islamic Ethics", "Islamiyat", ["Class 9","Class 10","Class 11"], 0.4, ["Analyze Quranic injunctions, Hadith teachings, and socio-ethical principles of Islam."], ["Quranic Verses & Hadith", "Seerat-un-Nabi & Khulafa-e-Rashideen", "Islamic Ethics & Social Justice"]],
      ]),
      mkSubject("pk_fbise_chem", "Chemistry (SSC & HSSC FSc)", "FBISE-CHEM", "sciences", "elective", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Chemistry: Fundamentals, Atomic Structure, Periodicity, Chemical Equilibrium, Organic & Industrial Chemistry.", [
        ["pk_fbise_chem_ssc", "SSC Chemistry (Classes 9–10): Mole, Periodicity, Acids/Bases, Equilibrium & Organic", "Chemistry", ["Class 9","Class 10"], 0.5, ["Solve mole stoichiometry, chemical equilibrium Kc, pH calculations, and hydrocarbon reactions."], ["Fundamentals & Atomic Structure", "Chemical Bonding & Solutions", "Equilibrium, Acids/Bases & Hydrocarbons"]],
        ["pk_fbise_chem_hssc", "HSSC FSc Chemistry (Classes 11–12): Stoichiometry, Kinetics, s/p/d-Block & Carbonyls", "Chemistry", ["Class 11","Class 12"], 0.65, ["Apply thermochemistry, chemical kinetics, transition element chemistry, and organic synthesis."], ["Stoichiometry, Gases & Thermochemistry", "Kinetics, Equilibria & Electrochemistry", "Inorganic Blocks & Organic Functional Groups"]],
      ], "Science / Pre-Med / Pre-Eng"),
      mkSubject("pk_fbise_bio", "Biology (SSC & HSSC FSc Pre-Medical)", "FBISE-BIO", "sciences", "elective", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Biology: Cell Biology, Enzymes, Bioenergetics, Homeostasis, Genetics, Biotechnology & MDCAT foundation.", [
        ["pk_fbise_bio_ssc", "SSC Biology (Classes 9–10): Cells, Enzymes, Bioenergetics, Homeostasis & Genetics", "Biology", ["Class 9","Class 10"], 0.5, ["Explain mitosis/meiosis, photosynthesis, kidney homeostasis, nervous coordination, and inheritance."], ["Biodiversity, Cells & Enzymes", "Bioenergetics & Nutrition", "Gaseous Exchange, Homeostasis & Genetics"]],
        ["pk_fbise_bio_hssc", "HSSC FSc Biology (Classes 11–12): Biomolecules, Circulation, Immunity, DNA & Evolution", "Biology", ["Class 11","Class 12"], 0.65, ["Master cellular physiology, Mendel/Morgan genetics, DNA replication, and recombinant DNA."], ["Biological Molecules & Enzymes", "Immunity, Circulation & Nervous Coordination", "Chromosomes, DNA & Biotechnology"]],
      ], "Pre-Medical"),
      mkSubject("pk_fbise_phys_hssc", "Physics (HSSC-I & HSSC-II FSc)", "FBISE-PHYS-HSSC", "sciences", "elective", ["Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Intermediate Physics: Vectors, Fluid Dynamics, Waves, Electrostatics, Electromagnetism, Electronics & Nuclear Physics.", [
        ["pk_fbise_phys_11", "HSSC-I Physics (Class 11): Measurements, Vectors, Motion, Fluid Dynamics & Waves", "Physics", ["Class 11"], 0.6, ["Apply vector cross products, Bernoulli's theorem, Doppler effect, and interference."], ["Vectors & Equilibrium", "Work, Energy, Rotational & Fluid Dynamics", "Oscillations, Waves & Physical Optics"]],
        ["pk_fbise_phys_12", "HSSC-II Physics (Class 12): Electrostatics, Magnetism, AC Circuits, Quantum & Nuclear", "Physics", ["Class 12"], 0.65, ["Solve Gauss's law, Faraday's law, RLC impedance, Compton/photoelectric, and nuclear binding energy."], ["Electrostatics & Current Electricity", "Electromagnetism & AC Circuits", "Electronics, Quantum & Nuclear Physics"]],
      ], "Pre-Eng / Pre-Med / ICS"),
      mkSubject("pk_fbise_math_hssc", "Mathematics (HSSC-I & HSSC-II FSc / ICS)", "FBISE-MATH-HSSC", "mathematics", "elective", ["Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Intermediate Math: Complex Numbers, Matrices, Sequences, Trigonometry, Calculus, Vectors & Conics.", [
        ["pk_fbise_math_11", "HSSC-I Mathematics (Class 11): Matrices, Quadratics, Series, Permutations & Trig", "Mathematics", ["Class 11"], 0.6, ["Solve matrix systems, mathematical induction, binomial theorem, and trigonometric identities."], ["Complex Numbers & Matrices", "Sequences, Permutations & Binomial Theorem", "Trigonometric Identities & Inverse Trig"]],
        ["pk_fbise_math_12", "HSSC-II Mathematics (Class 12): Limits, Differentiation, Integration, Analytic Geometry & Vectors", "Mathematics", ["Class 12"], 0.65, ["Compute derivatives, definite integrals, circle/conic equations, and 3D vector products."], ["Functions, Limits & Differentiation", "Integration & Differential Equations", "Conic Sections & Vector Algebra"]],
      ], "Pre-Eng / ICS"),
      mkSubject("pk_fbise_cs", "Computer Science (SSC & HSSC ICS)", "FBISE-CS", "computing", "elective", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Computer Science: Problem Solving, Logic Gates, Networking, C/C++ Programming, Databases & SDLC.", [
        ["pk_fbise_cs_ssc", "SSC Computer Science (Classes 9–10): Binary, Boolean Logic, Networks & C Programming", "Computer Science", ["Class 9","Class 10"], 0.45, ["Build truth tables, explain OSI/TCP-IP layers, and write loops/functions in C."], ["Problem Solving, Binary & Logic Gates", "Computer Networks & Cyber Security", "Programming in C: Loops, Arrays & Functions"]],
        ["pk_fbise_cs_hssc", "HSSC ICS Computer Science (Classes 11–12): Architecture, SDLC, OOP C++ & Relational Databases", "Computer Science", ["Class 11","Class 12"], 0.55, ["Design normalized ERD/SQL databases and write object-oriented C++ programs."], ["Computer Architecture & Operating Systems", "Database Design, ERD & SQL", "C++ OOP, Pointers & File Handling"]],
      ], "ICS"),
      mkSubject("pk_fbise_icom", "Principles of Accounting, Economics & Commerce (I.Com / FA)", "FBISE-ICOM", "business_economics", "elective", ["Class 9","Class 10","Class 11","Class 12"], "https://www.fbise.edu.pk", "FBISE Commerce & Humanities: Double-Entry Accounting, Financial Statements, Microeconomics, Macroeconomics & Civics.", [
        ["pk_fbise_acc_1", "Principles of Accounting: Journal, Ledger, BRS, Final Accounts & Partnerships (I.Com)", "Accounting", ["Class 11","Class 12"], 0.55, ["Prepare Trial Balance, BRS, Depreciation, Final Accounts, and Non-Profit/Partnership accounts."], ["Accounting Cycle, Journal & Ledger", "Bank Reconciliation & Depreciation", "Final Accounts, Partnerships & Company Shares"]],
        ["pk_fbise_econ_1", "Principles of Economics & Commercial Geography (SSC / HSSC)", "Economics", ["Class 9","Class 10","Class 11","Class 12"], 0.5, ["Analyze demand/supply elasticity, cost curves, national income, banking, and trade."], ["Consumer Behaviour & Elasticity", "Production, Costs & Market Forms", "National Income, Money & Banking"]],
      ], "Commerce & Humanities"),
    ]),
  };

  return [pkFoundation, fbiseExpanded];
}

export function buildBDTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const nctb = byId.get("bd_nctb");
  const nctbExisting = (nctb.subjects || []).map((s) => ({
    ...s,
    requirement: "stream_core",
    gradeIds: ["Class 9", "Class 10"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Class 9", "Class 10"] })),
  }));

  const nctbExpanded = {
    ...nctb,
    grades: [
      { id: "Classes 1-5", label: "Primary Stage (Classes 1–5)", shortLabel: "Primary (1–5)", stageName: "Primary", sortOrder: 1 },
      { id: "Classes 6-8", label: "Junior Secondary (Classes 6–8)", shortLabel: "Classes 6–8", stageName: "Junior Secondary", sortOrder: 6 },
      { id: "Class 9", label: "Class 9 (SSC)", shortLabel: "Class 9", stageName: "Secondary (SSC)", numericGrade: 9, sortOrder: 9 },
      { id: "Class 10", label: "Class 10 (SSC Exam Year)", shortLabel: "Class 10 (SSC)", stageName: "Secondary (SSC)", numericGrade: 10, sortOrder: 10 },
      { id: "Class 11", label: "Class 11 (HSC 1st Year)", shortLabel: "Class 11 (HSC)", stageName: "Higher Secondary", numericGrade: 11, sortOrder: 11 },
      { id: "Class 12", label: "Class 12 (HSC Exam Year)", shortLabel: "Class 12 (HSC)", stageName: "Higher Secondary", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...nctb, subjects: nctbExisting }, [
      mkSubject("bd_nctb_pri_jr", "NCTB Primary & Junior Secondary Core (Classes 1–8)", "NCTB-18", "stem", "mandatory", ["Classes 1-5","Classes 6-8"], "https://nctb.gov.bd", "Foundational Bangla, English, Mathematics, Elementary/General Science, Bangladesh & Global Studies, and ICT.", [
        ["bd_nctb_18_math_sci", "Primary & Junior Mathematics and Science (Classes 1–8)", "Math & Science", ["Classes 1-5","Classes 6-8"], 0.35, ["Master arithmetic, algebra/geometry basics, cell biology, atoms, and forces."], ["Arithmetic, Fractions & Algebra Basics", "Living Organisms, Matter & Energy", "Earth, Space & Scientific Method"]],
        ["bd_nctb_18_lang_bgs", "Bangla, English, Bangladesh & Global Studies and ICT (Classes 1–8)", "Languages & BGS", ["Classes 1-5","Classes 6-8"], 0.35, ["Develop Bangla/English literacy, Liberation War heritage, and digital skills."], ["Bangla & English Grammar/Reading", "Bangladesh & Global Studies", "ICT Foundations"]],
      ]),
      mkSubject("bd_nctb_bangla", "Bangla (1st & 2nd Paper — SSC & HSC)", "NCTB-BAN", "languages", "mandatory", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "NCTB Compulsory Bangla Prose, Poetry, Novel/Drama, Byakoron (Grammar) & Rachna.", [
        ["bd_nctb_ban_1", "Bangla Byakoron, Gadya, Kobita & Rachna (SSC & HSC)", "Bangla", ["Class 9","Class 10","Class 11","Class 12"], 0.5, ["Apply Sandhi, Samas, Karok, Bakya, and analyze Bengali literary texts."], ["Byakoron: Sandhi, Samas & Karok", "Sahitya Path (Gadya & Kobita)", "Probondho, Patra & Bhab-Somprosaron"]],
      ]),
      mkSubject("bd_nctb_english", "English (1st & 2nd Paper — SSC & HSC)", "NCTB-ENG", "languages", "mandatory", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "NCTB Compulsory English for Today (Reading/CQ) & English Grammar and Composition.", [
        ["bd_nctb_eng_1", "Reading Comprehension, Grammar Transformation & Composition (SSC & HSC)", "English", ["Class 9","Class 10","Class 11","Class 12"], 0.5, ["Master modifiers, connectors, completing sentences, narration, and formal essays/emails."], ["Reading Comprehension & Flowcharts", "Grammar: Modifiers, Narration & Clauses", "Paragraph, Story, Report & Letter Writing"]],
      ]),
      mkSubject("bd_nctb_gen_math", "General Mathematics (SSC Classes 9–10)", "NCTB-109", "mathematics", "mandatory", ["Class 9","Class 10"], "https://nctb.gov.bd", "Compulsory SSC Mathematics: Sets & Functions, Algebraic Expressions, Exponents, Trigonometry, Geometry & Statistics.", [
        ["bd_nctb_gmath_1", "Real Numbers, Sets, Algebra, Trigonometry, Circle Theorems & Mensuration", "Mathematics", ["Class 9","Class 10"], 0.5, ["Solve algebraic/logarithmic equations, circle geometry proofs, and mensuration."], ["Sets, Functions & Algebraic Expressions", "Exponents, Logarithms & Linear Equations", "Circle Theorems, Trigonometry & Statistics"]],
      ]),
      mkSubject("bd_nctb_ict", "Information and Communication Technology (ICT — SSC & HSC)", "NCTB-275", "computing", "mandatory", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "Compulsory SSC & HSC ICT: Number Systems, Digital Logic Gates, HTML Web Design, C Programming & SQL Databases.", [
        ["bd_nctb_ict_1", "Number Systems, Logic Gates, HTML, C Programming & DBMS (SSC & HSC)", "ICT", ["Class 9","Class 10","Class 11","Class 12"], 0.55, ["Convert binary/octal/hex, simplify Boolean algebra/logic gates, write HTML & C programs."], ["Number Systems & Digital Devices", "Web Design & HTML", "C Programming & Database Management"]],
      ]),
      mkSubject("bd_nctb_chem", "Chemistry (SSC & HSC 1st/2nd Paper)", "NCTB-CHEM", "sciences", "stream_core", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "NCTB Science Group Chemistry: Atomic Structure, Periodicity, Chemical Bonding, Mole/Stoichiometry, Quantitative, Organic & Electrochemistry.", [
        ["bd_nctb_chem_ssc", "SSC Chemistry (Classes 9–10): Mole, Periodic Table, Bonding, Acids & Hydrocarbons", "Chemistry", ["Class 9","Class 10"], 0.5, ["Calculate molarity/percentage yield, balance redox reactions, and classify hydrocarbons."], ["Structure of Matter & Periodic Table", "Mole Concept & Chemical Reactions", "Minerals, Metals & Organic Hydrocarbons"]],
        ["bd_nctb_chem_hsc", "HSC Chemistry (Classes 11–12): Quantum Orbitals, Kp/Kc, Environmental, Organic & Electrochemistry", "Chemistry", ["Class 11","Class 12"], 0.65, ["Apply Bohr/quantum models, chemical equilibrium, qualitative analysis, and organic mechanisms."], ["Qualitative & Periodic Chemistry (1st Paper)", "Chemical Changes & Equilibrium", "Quantitative, Organic & Electrochemistry (2nd Paper)"]],
      ], "Science"),
      mkSubject("bd_nctb_bio", "Biology (SSC & HSC Botany & Zoology)", "NCTB-BIO", "sciences", "stream_core", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "NCTB Biology: Cell Division, Bioenergetics, Plant/Human Physiology, Genetics & Evolution.", [
        ["bd_nctb_bio_ssc", "SSC Biology (Classes 9–10): Cells, Bioenergetics, Nutrition, Circulation & Heredity", "Biology", ["Class 9","Class 10"], 0.5, ["Explain photosynthesis/respiration, human heart/kidney, and DNA/Mendelian heredity."], ["Cell Biology & Tissue", "Bioenergetics, Nutrition & Transport", "Coordination, Reproduction & Heredity"]],
        ["bd_nctb_bio_hsc", "HSC Biology (Classes 11–12): Botany (Cell/Plant Physiology/Biotech) & Zoology (Animal Diversity/Physiology/Genetics)", "Biology", ["Class 11","Class 12"], 0.65, ["Master plant tissue/biotechnology and human digestion/circulation/genetics."], ["Botany: Cell, Microorganisms & Biotechnology", "Zoology: Animal Diversity & Human Systems", "Genetics & Evolution"]],
      ], "Science"),
      mkSubject("bd_nctb_hsc_phys_math", "HSC Physics & Higher Mathematics (Classes 11–12)", "NCTB-HSC-PM", "sciences", "stream_core", ["Class 11","Class 12"], "https://nctb.gov.bd", "HSC Science Group Physics (1st & 2nd Paper) and Higher Mathematics (Matrices, Vectors, Calculus, Statics & Dynamics).", [
        ["bd_nctb_hsc_phys", "HSC Physics (1st & 2nd Paper): Vectors, Mechanics, Thermodynamics, Optics & Modern Physics", "Physics", ["Class 11","Class 12"], 0.65, ["Solve vector/Newtonian dynamics, Carnot cycles, Kirchhoff's laws, and nuclear/semiconductor problems."], ["Vectors, Newtonian Mechanics & Gravity", "Thermodynamics, Electrostatics & Current", "Optics, Quantum & Semiconductor Electronics"]],
        ["bd_nctb_hsc_hmath", "HSC Higher Mathematics (1st & 2nd Paper): Matrices, Straight Lines, Calculus, Conics & Mechanics", "Higher Math", ["Class 11","Class 12"], 0.65, ["Apply differentiation/integration, complex numbers, conics, statics, and projectile dynamics."], ["Matrices, Straight Lines & Circles", "Differentiation & Integration", "Complex Numbers, Conics & Mechanics"]],
      ], "Science"),
      mkSubject("bd_nctb_humanities", "Bangladesh & Global Studies, History, Geography, Economics & Civics", "NCTB-HUM", "humanities", "elective", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "Compulsory BGS (SSC) plus Humanities electives: History, Geography & Environment, Economics & Civics/Good Governance.", [
        ["bd_nctb_bgs_hist", "Bangladesh & Global Studies, Liberation War 1971, History & Geography", "BGS & History", ["Class 9","Class 10","Class 11","Class 12"], 0.45, ["Trace 1952 Language Movement, 1971 Liberation War, and deltaic geography."], ["Language Movement & 1971 Liberation War", "Geography, Rivers & Climate of Bangladesh", "World Civilizations & Civics"]],
        ["bd_nctb_econ_civ", "Economics & Civics (SSC & HSC): Demand, National Income, Inflation & Governance", "Economics & Civics", ["Class 9","Class 10","Class 11","Class 12"], 0.5, ["Analyze demand/supply, GDP/GNI, Bangladesh agriculture/industry, and constitutional governance."], ["Demand, Supply & Production", "National Income, Banking & Trade", "Constitution & Good Governance"]],
      ], "Humanities"),
      mkSubject("bd_nctb_business", "Accounting, Business Studies & Finance and Banking (SSC & HSC)", "NCTB-COM", "business_economics", "elective", ["Class 9","Class 10","Class 11","Class 12"], "https://nctb.gov.bd", "Business Studies Stream: Double-Entry Accounting, Financial Statements, Time Value of Money, Banking & Management.", [
        ["bd_nctb_acc_1", "Accounting (SSC & HSC): Journal, Ledger, Cash Book, Trial Balance & Financial Statements", "Accounting", ["Class 9","Class 10","Class 11","Class 12"], 0.5, ["Prepare Income Statements, Statements of Financial Position, and Cost/Partnership accounts."], ["Double-Entry, Journal & Ledger", "Trial Balance, BRS & Financial Statements", "Partnership, Company Shares & Costing"]],
        ["bd_nctb_fin_bus", "Finance, Banking & Business Organization and Management", "Finance & Business", ["Class 9","Class 10","Class 11","Class 12"], 0.5, ["Compute Time Value of Money (NPV/IRR), capital budgeting, central banking, and management."], ["Time Value of Money & Capital Budgeting", "Banking, Insurance & Capital Markets", "Business Management & Entrepreneurship"]],
      ], "Business Studies"),
    ]),
  };

  return [nctbExpanded];
}

export function buildZATracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const caps = byId.get("za_caps");
  const capsExisting = (caps.subjects || []).map((s) => ({
    ...s,
    requirement: s.name.includes("Mathematics") ? "mandatory" : "elective",
    gradeIds: ["Grade 10", "Grade 11", "Grade 12"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["Grade 10", "Grade 11", "Grade 12"] })),
  }));

  const capsExpanded = {
    ...caps,
    grades: [
      { id: "Grades 4-6", label: "Intermediate Phase (Grades 4–6)", shortLabel: "Grades 4–6", stageName: "Intermediate", sortOrder: 4 },
      { id: "Grades 7-9", label: "Senior Phase (Grades 7–9)", shortLabel: "Grades 7–9", stageName: "Senior Phase", sortOrder: 7 },
      { id: "Grade 10", label: "Grade 10 (FET Phase)", shortLabel: "Grade 10", stageName: "FET", numericGrade: 10, sortOrder: 10 },
      { id: "Grade 11", label: "Grade 11 (FET Phase)", shortLabel: "Grade 11", stageName: "FET", numericGrade: 11, sortOrder: 11 },
      { id: "Grade 12", label: "Grade 12 (NSC Matric)", shortLabel: "Grade 12 (Matric)", stageName: "FET Matric", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...caps, subjects: capsExisting }, [
      mkSubject("za_caps_get_core", "GET Phase Core (English, Math, Natural Sciences, Social Sciences & EMS — Grades 4–9)", "CAPS-GET", "stem", "mandatory", ["Grades 4-6","Grades 7-9"], "https://www.education.gov.za", "CAPS Intermediate & Senior Phase core subjects including Natural Sciences, Technology, and Economic & Management Sciences (EMS).", [
        ["za_caps_get_math_ns", "GET Mathematics, Natural Sciences & Technology (Grades 4–9)", "Math & Science", ["Grades 4-6","Grades 7-9"], 0.4, ["Apply integers, algebraic equations, matter/energy, cells, and mechanical systems."], ["Numbers, Fractions & Algebra (GET)", "Life & Living / Matter & Materials", "Energy, Change & Earth Beyond"]],
        ["za_caps_get_hum_ems", "GET English, Social Sciences & Economic Management Sciences (EMS)", "Social & EMS", ["Grades 4-6","Grades 7-9"], 0.35, ["Explain SA history/geography, entrepreneurship, and basic accounting equation (A = O + L)."], ["English Literacy & Grammar", "South African History & Geography", "EMS: Economy, Entrepreneurship & Financial Literacy"]],
      ]),
      mkSubject("za_caps_english", "English Home Language & First Additional Language (Grades 10–12)", "CAPS-ENG", "languages", "mandatory", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "Compulsory NSC English Paper 1 (Comprehension & Language), Paper 2 (Literature), and Paper 3 (Writing).", [
        ["za_caps_eng_1", "Paper 1 Language, Visual Literacy, Summary & Transactional Writing (FET)", "English", ["Grade 10","Grade 11","Grade 12"], 0.5, ["Analyze advertisements/cartoons, edit grammar, summarize texts, and write formal essays."], ["Comprehension, Summary & Visual Literacy", "Language Structures & Editing", "Essays & Transactional Writing"]],
      ]),
      mkSubject("za_caps_fal", "First Additional Language (Afrikaans / isiZulu — Grades 10–12)", "CAPS-FAL", "languages", "mandatory", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "Compulsory second official South African language for NSC Matric.", [
        ["za_caps_fal_1", "Begrip, Taalstrukture & Opstelle / isiZulu Grammar & Literature", "Additional Language", ["Grade 10","Grade 11","Grade 12"], 0.45, ["Apply Afrikaans STOMPI word order / isiZulu noun classes and comprehension."], ["Afrikaans: Taalstrukture & STOMPI", "isiZulu: Izabizwana & Izinkondlo", "Comprehension & Transactional Texts"]],
      ]),
      mkSubject("za_caps_math_lit", "Mathematical Literacy (Grades 10–12)", "CAPS-MLIT", "mathematics", "mandatory", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "CAPS Mathematical Literacy: Finance (Tax, Interest, Tariffs), Measurement, Maps/Plans, Probability & Data Handling.", [
        ["za_caps_mlit_1", "Finance (Income Tax, UIF, Tariffs), Measurement, Maps & Data Handling", "Math Literacy", ["Grade 10","Grade 11","Grade 12"], 0.45, ["Calculate SARS tax tables, break-even, scale maps, BMI/volume, and quartiles."], ["Finance: Budgets, Tax & Banking", "Measurement, Perimeter, Area & Volume", "Maps, Plans, Scale & Data Handling"]],
      ]),
      mkSubject("za_caps_life_sci", "Life Sciences (Biology — Grades 10–12)", "CAPS-LSCI", "sciences", "elective", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "CAPS Life Sciences: DNA/Meiosis, Genetics & Inheritance, Human Reproduction, Nervous/Endocrine Systems, Homeostasis & Evolution.", [
        ["za_caps_lsci_10_11", "Cells, Photosynthesis, Respiration, Biodiversity & Population Ecology (Grades 10–11)", "Life Sciences", ["Grade 10","Grade 11"], 0.5, ["Explain cellular respiration, photosynthesis, gaseous exchange, and human excretion."], ["Cells, Mitosis & Plant/Animal Tissues", "Photosynthesis & Cellular Respiration", "Gaseous Exchange, Excretion & Ecology"]],
        ["za_caps_lsci_12", "Grade 12 Matric Life Sciences: DNA, Meiosis, Genetics, Nervous System & Evolution", "Life Sciences", ["Grade 12"], 0.6, ["Analyze protein synthesis, dihybrid crosses, human eye/ear/brain, and Darwinian/human evolution."], ["DNA, RNA & Protein Synthesis", "Meiosis, Reproduction & Genetics", "Human Nervous/Endocrine Systems & Evolution"]],
      ]),
      mkSubject("za_caps_life_orient", "Life Orientation (Compulsory NSC — Grades 10–12)", "CAPS-LO", "health_pe", "mandatory", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "Compulsory NSC Life Orientation: Self-development, Democracy & Human Rights, Careers, Study Skills & Physical Education.", [
        ["za_caps_lo_1", "Constitutional Rights, Career Choices, Study Strategies & Physical Wellness", "Life Orientation", ["Grade 10","Grade 11","Grade 12"], 0.35, ["Apply South African Bill of Rights, stress management, APS career planning, and fitness."], ["Study Skills & Stress Management", "Democracy, Human Rights & Citizenship", "Careers, Social Responsibility & Fitness"]],
      ]),
      mkSubject("za_caps_accounting", "Accounting (Grades 10–12)", "CAPS-ACC", "business_economics", "elective", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "CAPS Accounting: Partnerships, Companies (Income Statement/Balance Sheet/Cash Flow), VAT, Budgets, Inventory & Cost Accounting.", [
        ["za_caps_acc_1", "Companies, Cash Flow Statements, Financial Ratios, Manufacturing & VAT", "Accounting", ["Grade 10","Grade 11","Grade 12"], 0.6, ["Prepare Company Financial Statements, Cash Flow Statements, Debtors Age Analysis & Manufacturing accounts."], ["Journals, Ledgers & Reconciliations", "Company Statements & Cash Flow", "Audit Reports, Manufacturing & Budgets"]],
      ]),
      mkSubject("za_caps_bus_econ", "Business Studies & Economics (Grades 10–12)", "CAPS-BUS-ECON", "business_economics", "elective", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "CAPS Business Environments, Legislation (BCEA/EEA/BBBEE), Business Operations, Circular Flow, Business Cycles & Market Dynamics.", [
        ["za_caps_bus_1", "Business Environments, Legislation, HR, Ethics & Corporate Social Responsibility", "Business Studies", ["Grade 10","Grade 11","Grade 12"], 0.5, ["Analyze SA labour laws, Porter's Five Forces, investment strategies, and CSR/CSI."], ["Micro, Market & Macro Environments", "South African Business Legislation", "Human Resources, Ethics & Investment"]],
        ["za_caps_econ_1", "Macroeconomics (Circular Flow, Cycles, Public Sector) & Contemporary Economic Issues", "Economics", ["Grade 10","Grade 11","Grade 12"], 0.55, ["Explain Keynesian multiplier, SARB monetary policy, perfect/imperfect markets, and inflation."], ["Circular Flow, Multiplier & Business Cycles", "Market Structures & Market Failure", "Inflation, Tourism & Environmental Sustainability"]],
      ]),
      mkSubject("za_caps_hist_geog", "History & Geography (Grades 10–12)", "CAPS-HIST-GEOG", "humanities", "elective", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "Cold War, Independent Africa, Apartheid & Democracy in South Africa (1960–1994), Climate/Geomorphology & GIS.", [
        ["za_caps_hist_1", "Cold War, Civil Resistance in South Africa (1970s–1994) & Coming of Democracy", "History", ["Grade 10","Grade 11","Grade 12"], 0.55, ["Evaluate source-based evidence on Apartheid resistance, Black Consciousness, and 1994 transition."], ["Cold War & Independent Africa", "Civil Resistance in SA (1970s–1980s)", "Negotiated Settlement & 1994 Democracy"]],
        ["za_caps_geog_1", "Mid-Latitude/Tropical Cyclones, Fluvial Geomorphology, Settlement & GIS", "Geography", ["Grade 10","Grade 11","Grade 12"], 0.55, ["Interpret synoptic weather maps, drainage basins, topographic maps, and GIS layers."], ["Climate & Weather (Cyclones & Microclimates)", "Fluvial Geomorphology", "Rural/Urban Settlement, Economy & GIS"]],
      ]),
      mkSubject("za_caps_it_cat", "Information Technology (IT) & Computer Applications Technology (CAT)", "CAPS-IT-CAT", "computing", "elective", ["Grade 10","Grade 11","Grade 12"], "https://www.education.gov.za", "CAPS IT (Delphi/Java OOP, SQL, Networks, Hardware) and CAT (Spreadsheets, Databases, HTML, Digital Literacy).", [
        ["za_caps_it_1", "OOP Programming, SQL Databases, Networking & Office/Web Applications", "IT & CAT", ["Grade 10","Grade 11","Grade 12"], 0.5, ["Design normalized databases, write OOP methods/arrays, and analyze network security."], ["Systems Technologies & Networks", "OOP Programming & Problem Solving", "SQL Databases, Spreadsheets & Web (HTML)"]],
      ]),
    ]),
  };

  return [capsExpanded];
}

export function buildNGTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const waec = byId.get("ng_waec_nerdc");
  const ngExisting = (waec.subjects || []).map((s) => ({
    ...s,
    requirement: s.name.includes("General Mathematics") ? "mandatory" : "elective",
    gradeIds: ["SS 1", "SS 2", "SS 3"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["SS 1", "SS 2", "SS 3"] })),
  }));

  const waecExpanded = {
    ...waec,
    grades: [
      { id: "JSS 1-3", label: "Junior Secondary (JSS 1–3 / BECE)", shortLabel: "JSS 1–3", stageName: "Junior Secondary", sortOrder: 7 },
      { id: "SS 1", label: "Senior Secondary 1 (SS 1)", shortLabel: "SS 1", stageName: "Senior Secondary", numericGrade: 10, sortOrder: 10 },
      { id: "SS 2", label: "Senior Secondary 2 (SS 2)", shortLabel: "SS 2", stageName: "Senior Secondary", numericGrade: 11, sortOrder: 11 },
      { id: "SS 3", label: "Senior Secondary 3 (WASSCE & JAMB UTME)", shortLabel: "SS 3 (WAEC)", stageName: "Senior Secondary", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...waec, subjects: ngExisting }, [
      mkSubject("ng_jss_core", "Junior Secondary Core (English, Math, Basic Science, Tech & Social Studies — JSS 1–3)", "NERDC-JSS", "stem", "mandatory", ["JSS 1-3"], "https://nerdc.gov.ng", "NERDC Junior Secondary (BECE) foundation across English Studies, Math, Basic Science, Basic Technology, Business & Civic Education.", [
        ["ng_jss_math_sci", "JSS Mathematics, Basic Science & Basic Technology (JSS 1–3)", "JSS STEM", ["JSS 1-3"], 0.4, ["Solve algebraic equations, mensuration, matter/energy, and technical drawing basics."], ["Number Bases, Algebra & Geometry", "Living Things, Matter & Energy", "Basic Technology & ICT"]],
        ["ng_jss_hum_bus", "JSS English Studies, Civic Education & Business Studies (JSS 1–3)", "JSS Humanities", ["JSS 1-3"], 0.35, ["Develop grammar/comprehension, civic rights, and introductory bookkeeping/commerce."], ["English Grammar & Comprehension", "Civic & Social Studies", "Business Studies & Bookkeeping"]],
      ]),
      mkSubject("ng_waec_english", "English Language (Compulsory — WASSCE & JAMB)", "WAEC-ENG", "languages", "mandatory", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Compulsory Senior Secondary English: Essay & Letter Writing, Comprehension, Summary, Lexis & Structure, and Oral English.", [
        ["ng_waec_eng_1", "Lexis & Structure, Comprehension, Summary & Oral English (Phonetics)", "English Language", ["SS 1","SS 2","SS 3"], 0.5, ["Master concord, idioms, stress/vowel sounds, summary writing, and WAEC essays."], ["Essay, Formal Letter & Speech Writing", "Comprehension & Summary Skills", "Lexis, Structure & Oral English (Vowels/Consonants/Stress)"]],
      ]),
      mkSubject("ng_waec_civic", "Civic Education / Citizenship & Heritage Studies (Compulsory)", "WAEC-CIV", "humanities", "mandatory", ["SS 1","SS 2","SS 3"], "https://nerdc.gov.ng", "Compulsory Nigerian Senior Secondary Civic Education: Citizenship, Human Rights, Democracy, Rule of Law & National Values.", [
        ["ng_waec_civ_1", "Values, Citizenship, Human Rights, Democracy & Rule of Law", "Civic Education", ["SS 1","SS 2","SS 3"], 0.4, ["Explain fundamental human rights, arms of government, civic duties, and anti-corruption."], ["National Values & Citizenship", "Human Rights & Rule of Law", "Representative Democracy & Public Service"]],
      ]),
      mkSubject("ng_waec_chem", "Chemistry (WASSCE & JAMB UTME)", "WAEC-CHEM", "sciences", "elective", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Particulate Nature, Stoichiometry, Gas Laws, Chemical Bonding, Kinetics, Equilibrium, Electrochemistry & Organic Chemistry.", [
        ["ng_waec_chem_1", "Stoichiometry, Gas Laws, Atomic Structure, Bonding & Acids/Bases", "Chemistry", ["SS 1","SS 2"], 0.55, ["Apply Boyle/Charles/Ideal Gas laws, Faraday's laws, and volumetric titration calculations."], ["Separating Techniques & Stoichiometry", "Gas Laws & Chemical Bonding", "Acids, Bases, Salts & Volumetric Analysis"]],
        ["ng_waec_chem_2", "Electrochemistry, Kinetics, Equilibrium, Metals & Organic Chemistry", "Chemistry", ["SS 2","SS 3"], 0.6, ["Balance redox reactions, calculate Kc/pH, and classify alkanes, alkenes, alkanols & alkanoates."], ["Redox & Electrolysis (Faraday's Laws)", "Chemical Equilibrium & Rates", "Hydrocarbons, Alkanols & Esters"]],
      ], "Science"),
      mkSubject("ng_waec_bio", "Biology (WASSCE & JAMB UTME)", "WAEC-BIO", "sciences", "elective", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Classification, Cell Structure, Plant/Animal Nutrition, Transport, Respiration, Homeostasis, Ecology & Genetics.", [
        ["ng_waec_bio_1", "Cell Organisation, Nutrition, Transport, Respiration & Ecology", "Biology", ["SS 1","SS 2"], 0.5, ["Explain osmosis/diffusion, photosynthesis, mammalian heart, and ecological pyramids."], ["Classification & Cell Biology", "Plant & Animal Physiology", "Ecological Concepts & Nutrient Cycles"]],
        ["ng_waec_bio_2", "Coordination, Reproduction, Genetics, Variation & Evolution", "Biology", ["SS 2","SS 3"], 0.55, ["Solve Mendelian/sex-linked inheritance crosses and explain nervous/hormonal regulation."], ["Nervous & Endocrine Coordination", "Genetics & Heredity", "Adaptation & Evolution"]],
      ], "Science"),
      mkSubject("ng_waec_further_math", "Further Mathematics (WASSCE)", "WAEC-FMATH", "mathematics", "elective", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Indices/Logarithms, Polynomials, Matrices, Calculus, Mechanics (Dynamics/Statics) & Probability Distributions.", [
        ["ng_waec_fmath_1", "Polynomials, Matrices, Differentiation, Integration, Mechanics & Probability", "Further Math", ["SS 1","SS 2","SS 3"], 0.65, ["Apply calculus to kinematics, binomial/Poisson distributions, and vector mechanics."], ["Quadratics, Polynomials & Matrices", "Calculus & Coordinate Geometry", "Vectors, Mechanics & Probability"]],
      ], "Science"),
      mkSubject("ng_waec_econ", "Economics (WASSCE & JAMB)", "WAEC-ECON", "business_economics", "elective", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Tools of Economic Analysis, Demand/Supply, Production, Market Structures, National Income, Money, Banking & International Trade.", [
        ["ng_waec_econ_1", "Demand/Supply, Elasticity, Production, Cost Curves & Market Structures", "Economics", ["SS 1","SS 2","SS 3"], 0.5, ["Calculate elasticity coefficients, marginal product, and compare perfect vs monopoly firms."], ["Basic Economic Concepts & Tools", "Demand, Supply & Elasticity", "Production, Revenue & Market Structures"]],
        ["ng_waec_econ_2", "National Income, Money & Banking, Public Finance & ECOWAS/Trade", "Economics", ["SS 2","SS 3"], 0.55, ["Analyze inflation, CBN monetary policy, balance of payments, and West African trade."], ["National Income Accounting", "Money, Inflation & Central Banking", "International Trade & Economic Development"]],
      ], "Business & Humanities"),
      mkSubject("ng_waec_acct_comm", "Financial Accounting & Commerce (WASSCE)", "WAEC-ACC-COM", "business_economics", "elective", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Double Entry, Cash Book, Trial Balance, Final Accounts, Partnerships, Company Accounts, Trade & Banking.", [
        ["ng_waec_acc_1", "Final Accounts, Control Accounts, Partnerships, NPO & Company Accounts", "Financial Accounting", ["SS 1","SS 2","SS 3"], 0.55, ["Prepare adjusted trading/profit & loss accounts, control accounts, and partnership appropriations."], ["Double Entry, Cash Book & BRS", "Adjustments, Depreciation & Final Accounts", "Partnerships, NPO & Company Accounts"]],
        ["ng_waec_com_1", "Home & Foreign Trade, Banking, Insurance, Transport & Communication", "Commerce", ["SS 1","SS 2","SS 3"], 0.45, ["Explain channels of distribution, documents in foreign trade, and commercial banking."], ["Occupation, Production & Trade", "Business Units & Stock Exchange", "Banking, Insurance & Consumer Protection"]],
      ], "Business"),
      mkSubject("ng_waec_gov_lit", "Government, Literature-in-English, History & Geography", "WAEC-HUM", "humanities", "elective", ["SS 1","SS 2","SS 3"], "https://www.waecdirect.org", "Political Concepts, Nigerian Constitutional Development, African/Non-African Prose, Drama & Poetry, and Geography.", [
        ["ng_waec_gov_1", "Political Concepts, Federalism, Nigerian Constitutional History & ECOWAS/AU", "Government", ["SS 1","SS 2","SS 3"], 0.5, ["Trace pre-colonial administration, Clifford-to-1999 Constitutions, and ECOWAS/AU/UN roles."], ["Basic Concepts & Systems of Government", "Nigerian Constitutional Development", "Public Administration & Foreign Policy"]],
        ["ng_waec_lit_1", "Literary Appreciation, African & Non-African Drama, Prose and Poetry", "Literature-in-English", ["SS 1","SS 2","SS 3"], 0.5, ["Analyze dramatic irony, themes, characterization, and poetic devices across set texts."], ["Literary Terms & Unseen Appreciation", "African & Non-African Prose & Drama", "African & Non-African Poetry"]],
      ], "Humanities"),
      mkSubject("ng_waec_cs_agric", "Computer Studies / Digital Technologies & Agricultural Science", "WAEC-CS-AGR", "computing", "elective", ["SS 1","SS 2","SS 3"], "https://nerdc.gov.ng", "Computer Hardware, Logic Gates, Networking, BASIC/Python Programming, Databases & Agricultural Science.", [
        ["ng_waec_cs_1", "Computer Architecture, Logic Gates, Networking, Programming & Databases", "Computer Studies", ["SS 1","SS 2","SS 3"], 0.45, ["Trace logic gates, explain OSI networking, and write structured programs & SQL."], ["Hardware, Logic Gates & Memory", "Networking, Internet & Security", "Programming, Databases & Agrotech"]],
      ]),
    ]),
  };

  return [waecExpanded];
}

export function buildIETracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const ieConv = byId.get("ie_leaving_cert")?.regionalConventions;

  // 1. Ireland Primary & Junior Cycle
  const iePrimaryJc = {
    id: "ie_ncca_primary_jc",
    countryCode: "IE",
    name: "Ireland NCCA Primary & Junior Cycle (1st–3rd Year)",
    shortName: "NCCA Primary & Junior Cycle",
    slug: "ireland-ncca-junior-cycle",
    authorityType: "national_curriculum",
    description: "Irish Primary Curriculum and NCCA Junior Cycle (1st–3rd Year) across compulsory English, Gaeilge, Mathematics, History, Geography, Science & options.",
    officialUrl: "https://curriculumonline.ie",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-IE", "ga-IE"],
    regionalConventions: ieConv,
    hierarchyTerminology: {
      stageLabel: "Cycle",
      gradeLabel: "Year",
      subjectLabel: "Subject",
      chapterLabel: "Strand",
      lessonLabel: "Learning Outcome",
    },
    grades: [
      { id: "Primary (1st-6th Class)", label: "Primary School (1st–6th Class)", shortLabel: "Primary", stageName: "Primary", sortOrder: 1 },
      { id: "Junior Cycle (1st-3rd Year)", label: "Junior Cycle (1st–3rd Year)", shortLabel: "Junior Cycle", stageName: "Junior Cycle", sortOrder: 7 },
    ],
    subjects: [
      mkSubject("ie_jc_eng", "English (Primary & Junior Cycle)", "NCCA-JC-ENG", "languages", "mandatory", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], "https://curriculumonline.ie", "Oral language, reading comprehension, literary analysis (novel, drama, poetry) & writing.", [
        ["ie_jc_eng_1", "Reading, Literary Genres, Media Literacy & Writing Skills", "English", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], 0.4, ["Analyze Shakespearean/modern drama, poetry, and compose narrative/argumentative pieces."], ["Grammar & Comprehension", "Novel, Drama & Poetry", "Persuasive & Creative Writing"]],
      ]),
      mkSubject("ie_jc_gaeilge", "Gaeilge (Irish — Compulsory T1 / T2)", "NCCA-JC-GAE", "languages", "mandatory", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], "https://curriculumonline.ie", "Compulsory Irish language: Gramadach, Léamhthuiscint, Cluastuiscint & Litríocht.", [
        ["ie_jc_gae_1", "Gramadach, Briathra, Léamhthuiscint & Scríbhneoireacht (Gaeilge)", "Gaeilge", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], 0.45, ["Conjugate aimsir chaite/láithreach/fháistineach verbs and analyze prose/poetry."], ["Aimsir Chaite, Láithreach & Fháistineach", "Tuiseal Ginideach & Réamhfhocail", "Léamhthuiscint & Litríocht"]],
      ]),
      mkSubject("ie_jc_math", "Mathematics (Primary & Junior Cycle)", "NCCA-JC-MATH", "mathematics", "mandatory", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], "https://curriculumonline.ie", "Unifying Strand, Number (BIMDAS), Geometry & Trigonometry, Algebra & Functions, Statistics & Probability.", [
        ["ie_jc_math_1", "Number, Algebra, Coordinate Geometry, Trigonometry & Statistics", "Mathematics", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], 0.45, ["Solve linear/quadratic equations, Pythagoras/SOHCAHTOA, and probability experiments."], ["BIMDAS, Fractions & Sets", "Algebra, Linear & Quadratic Graphs", "Geometry, Trigonometry & Probability"]],
      ]),
      mkSubject("ie_jc_science", "Science (Nature of Science, Physical, Chemical, Biological & Earth/Space)", "NCCA-JC-SCI", "sciences", "mandatory", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], "https://curriculumonline.ie", "Junior Cycle Science across all 5 NCCA strands.", [
        ["ie_jc_sci_1", "Earth & Space, Chemical World, Physical World & Biological World", "Science", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], 0.45, ["Investigate cells, atomic structure, acids/bases, density/circuits, and solar/carbon cycles."], ["Biological World: Cells, Ecology & Genetics", "Chemical World: Atoms, Reactions & pH", "Physical World & Earth/Space"]],
      ]),
      mkSubject("ie_jc_hist_geog", "History & Geography (Compulsory Junior Cycle)", "NCCA-JC-HG", "humanities", "mandatory", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], "https://curriculumonline.ie", "Nature of History, Irish & European/Wider World History, Physical/Human Geography & Sustainability.", [
        ["ie_jc_hist_1", "Irish History (1912–Present), European Revolutions & WWII/Cold War", "History", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], 0.45, ["Analyze primary sources from 1916 Rising, Independence, Renaissance, and 20th-century Europe."], ["Historian's Craft & Ancient/Medieval Ireland", "1916 Rising, War of Independence & Modern Ireland", "European Revolutions & Cold War"]],
        ["ie_jc_geog_1", "Plate Tectonics, Rivers, Glaciation, OS Maps & Urbanisation", "Geography", ["Primary (1st-6th Class)","Junior Cycle (1st-3rd Year)"], 0.4, ["Read Irish Discovery Series OS maps and explain fluvial, glacial, and tectonic landforms."], ["Tectonics, Rocks & Karst/Burren", "Rivers, Coasts & Glaciation", "OS Maps, Population & Climate"]],
      ]),
      mkSubject("ie_jc_bus_mfl", "Business Studies, Modern Languages (French/Spanish/German) & Wellbeing", "NCCA-JC-OPT", "business_economics", "elective", ["Junior Cycle (1st-3rd Year)"], "https://curriculumonline.ie", "Personal Finance, Enterprise, Final Accounts, French/Spanish/German & CSPE/SPHE Wellbeing.", [
        ["ie_jc_bus_1", "Personal Finance, Analysed Cash Books, Final Accounts & Enterprise", "Business Studies", ["Junior Cycle (1st-3rd Year)"], 0.4, ["Prepare household budgets, analysed cash books, and income/balance statements."], ["Personal Finance & Consumer Rights", "Enterprise & Marketing", "Bookkeeping & Final Accounts"]],
      ]),
    ],
  };

  // 2. Ireland Leaving Certificate (5th & 6th Year)
  const lc = byId.get("ie_leaving_cert");
  const lcExisting = (lc.subjects || []).map((s) => ({
    ...s,
    requirement: s.name.includes("Mathematics") ? "mandatory" : "elective",
    gradeIds: ["5th Year", "6th Year"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["5th Year", "6th Year"] })),
  }));
  const lcExpanded = {
    ...lc,
    grades: [
      { id: "5th Year", label: "5th Year (Senior Cycle Year 1)", shortLabel: "5th Year", stageName: "Senior Cycle", numericGrade: 11, sortOrder: 11 },
      { id: "6th Year", label: "6th Year (Leaving Certificate Exam Year)", shortLabel: "6th Year", stageName: "Leaving Cert", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...lc, subjects: lcExisting }, [
      mkSubject("ie_lc_english", "English (Leaving Certificate Higher & Ordinary Level)", "SEC-ENG", "languages", "mandatory", ["5th Year","6th Year"], "https://curriculumonline.ie", "Compulsory SEC Leaving Cert Paper 1 (Composing & Comprehending) and Paper 2 (Single Text Shakespeare, Comparative Study & Prescribed Poetry).", [
        ["ie_lc_eng_1", "Paper 1 Language Genres & Paper 2 Shakespeare, Comparative & Poetry", "English", ["5th Year","6th Year"], 0.6, ["Analyze Macbeth/King Lear, compare 3 texts across cultural context/theme, and write essays."], ["Language Genres (Argument, Persuasion, Aesthetic)", "Shakespearean Single Text & Comparative Study", "Prescribed & Unseen Poetry"]],
      ]),
      mkSubject("ie_lc_gaeilge", "Gaeilge (Irish — Leaving Certificate Compulsory)", "SEC-GAE", "languages", "mandatory", ["5th Year","6th Year"], "https://curriculumonline.ie", "Compulsory Irish: Scrúdú Cainte (Oral), Cluastuiscint, Ceapadóireacht, Prós, Filíocht & An Triail.", [
        ["ie_lc_gae_1", "Aiste, Léamhthuiscint, Prós, Filíocht & Sraith Pictiúr", "Gaeilge", ["5th Year","6th Year"], 0.6, ["Write essays on contemporary Irish issues and analyze prescribed prose and poetry."], ["Ceapadóireacht (Aiste / Díospóireacht)", "Prós & Filíocht Ainmnithe", "Gramadach & Sraith Pictiúr"]],
      ]),
      mkSubject("ie_lc_chem", "Chemistry (Leaving Certificate)", "SEC-CHEM", "sciences", "elective", ["5th Year","6th Year"], "https://curriculumonline.ie", "Atomic Theory, Stoichiometry, Volumetric Analysis, Organic Chemistry, Thermochemistry, Chemical Equilibrium & pH.", [
        ["ie_lc_chem_1", "Atomic Theory, Bonding, Volumetric Titrations & Organic Families", "Chemistry", ["5th Year","6th Year"], 0.65, ["Perform mandatory titration stoichiometry calculations and trace organic reaction schemes."], ["Atomic Structure, Radioactivity & Bonding", "Stoichiometry & Volumetric Analysis", "Fuels, Heats of Reaction & Organic Synthesis"]],
        ["ie_lc_chem_2", "Rates, Chemical Equilibrium, Acids/Bases, pH & Water Chemistry", "Chemistry", ["5th Year","6th Year"], 0.65, ["Calculate Kc, pH of weak acids/bases, BOD/water hardness, and electrochemistry."], ["Rates of Reaction & Equilibrium (Kc)", "pH, Indicators & Buffer Calculations", "Electrochemistry & Water Analysis"]],
      ]),
      mkSubject("ie_lc_bio", "Biology (Leaving Certificate)", "SEC-BIO", "sciences", "elective", ["5th Year","6th Year"], "https://curriculumonline.ie", "Scientific Method & Ecology, Cell Biology & Enzymes, Photosynthesis/Respiration, Genetics, Human Physiology & Plant Biology.", [
        ["ie_lc_bio_1", "Ecology, Cell Structure, Enzymes, Photosynthesis & Cellular Respiration", "Biology", ["5th Year","6th Year"], 0.6, ["Explain ATP/NADPH pathways, enzyme immobilization, and ecosystem nutrient cycles."], ["Food, Ecology & Conservation", "Cell Ultrastructure, Mitosis & Enzymes", "Photosynthesis & Cellular Respiration"]],
        ["ie_lc_bio_2", "DNA, Genetics, Microorganisms, Human Anatomy & Flowering Plants", "Biology", ["5th Year","6th Year"], 0.6, ["Solve genetic crosses, explain nephron/nervous/immune systems, and plant reproduction."], ["DNA, Protein Synthesis & Genetic Engineering", "Human Circulation, Immunity, Nervous & Excretion", "Plant Structure, Transport & Reproduction"]],
      ]),
      mkSubject("ie_lc_applied_math", "Applied Mathematics (Leaving Certificate)", "SEC-AMATH", "mathematics", "elective", ["5th Year","6th Year"], "https://curriculumonline.ie", "Mathematical Modelling, Kinematics, Projectiles, Newton's Laws, Collisions, Circular Motion, Differential Equations & Graph Algorithms.", [
        ["ie_lc_amath_1", "Projectiles, Relative Velocity, Connected Particles, Impacts & Differential Equations", "Applied Math", ["5th Year","6th Year"], 0.7, ["Model inclined projectiles, impulse/restitution, Dijkstra/Prim algorithms, and 1st/2nd order ODEs."], ["Vectors, Relative Velocity & Projectiles", "Connected Particles, Work-Energy & Impacts", "Circular Motion, Differential Equations & Networks"]],
      ]),
      mkSubject("ie_lc_cs", "Computer Science (Leaving Certificate)", "SEC-CS", "computing", "elective", ["5th Year","6th Year"], "https://curriculumonline.ie", "Python & JavaScript programming, Data Representation, Algorithms, Computer Systems, Databases, HTML/CSS & Analytics.", [
        ["ie_lc_cs_1", "Python/JS Programming, Algorithms, Logic Gates, Systems & Data Analytics", "Computer Science", ["5th Year","6th Year"], 0.6, ["Implement sorting/searching in Python, model embedded systems, and analyze datasets."], ["Computational Thinking & Python/JS", "CPU, Memory, Logic & Networks", "Modelling, Simulation & Web/Analytics"]],
      ]),
      mkSubject("ie_lc_bus_acc_econ", "Accounting, Business & Economics (Leaving Certificate)", "SEC-COM", "business_economics", "elective", ["5th Year","6th Year"], "https://curriculumonline.ie", "Company/Club/Manufacturing Accounts, Costing & Ratios; Irish/EU Business & Enterprise; Micro & Macroeconomics.", [
        ["ie_lc_acc_1", "Published/Final Accounts, Cash Flow, Interpretation of Ratios & Costing", "Accounting", ["5th Year","6th Year"], 0.6, ["Prepare Company Final Accounts, Tabular Statements, Marginal/Absorption Costing & Budgets."], ["Company Final & Published Accounts", "Cash Flow, Control & Incomplete Records", "Ratio Analysis & Management Accounting"]],
        ["ie_lc_bus_econ", "Business Enterprise, EU Policy, Microeconomic Markets & Macroeconomics", "Business & Economics", ["5th Year","6th Year"], 0.55, ["Analyze stakeholder conflict, EU institutions, market failure, fiscal/ECB monetary policy."], ["Enterprise, Management & Industrial Relations", "Market Structures & Market Failure", "National Income, ECB Policy & International Trade"]],
      ]),
      mkSubject("ie_lc_hum_lang", "History, Geography, Politics & Society and Modern Languages (French/German/Spanish)", "SEC-HUM", "humanities", "elective", ["5th Year","6th Year"], "https://curriculumonline.ie", "Modern Irish & European History (1870–1993), Tectonics/Fluvial/Biome/Economic Geography, Politics & Society, and MFL.", [
        ["ie_lc_hist_1", "Modern Ireland (Sovereignty & Partition / Northern Ireland) & Europe/US (1945–1989)", "History", ["5th Year","6th Year"], 0.6, ["Evaluate primary documents and essays on 20th-century Irish, European, and US history."], ["Sovereignty & Partition (1912–1949)", "Politics & Society in Northern Ireland", "Dictatorship, Democracy & US/World (1945–1989)"]],
        ["ie_lc_geog_1", "Tectonic/Surface Processes, Regional Geography & Human/Economic Elective", "Geography", ["5th Year","6th Year"], 0.55, ["Analyze plate boundaries, fluvial landforms, Irish/European/Continental regions, and biomes."], ["Physical Geography: Tectonics & Landforms", "Regional Geography (Ireland, EU & Sub-continental)", "Economic/Human Geography & Geoecology"]],
      ]),
    ]),
  };

  return [iePrimaryJc, lcExpanded];
}

export function buildIntlTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));

  // 1. Cambridge IGCSE & International A-Level
  const cambridge = byId.get("intl_cambridge");
  const cambExisting = (cambridge.subjects || []).map((s) => {
    const isAlevel = s.name.includes("A Level") || s.name.includes("970");
    const g = isAlevel ? ["International A-Level"] : ["IGCSE"];
    return {
      ...s,
      requirement: "elective",
      gradeIds: g,
      chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: g })),
    };
  });
  const cambridgeExpanded = {
    ...cambridge,
    grades: [
      { id: "IGCSE", label: "Cambridge IGCSE (Ages 14–16)", shortLabel: "IGCSE", stageName: "Upper Secondary", numericGrade: 10, sortOrder: 10 },
      { id: "International A-Level", label: "Cambridge International AS & A-Level (Ages 16–19)", shortLabel: "Int'l A-Level", stageName: "Advanced", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...cambridge, subjects: cambExisting }, [
      mkSubject("intl_camb_eng", "Cambridge IGCSE First Language English (0500) & Literature (0475)", "CAIE-0500", "languages", "mandatory", ["IGCSE"], "https://www.cambridgeinternational.org", "Reading comprehension, writer's effect, summary, directed writing & literary analysis.", [
        ["intl_camb_eng_1", "Directed Writing, Summary, Writer's Effect & Literary Analysis (0500/0475)", "English", ["IGCSE"], 0.5, ["Analyze explicit/implicit meanings, writer's imagery, and compose formal letters/speeches."], ["Reading Comprehension & Summary", "Writer's Effect & Directed Writing", "Prose, Poetry & Drama Analysis"]],
      ]),
      mkSubject("intl_camb_chem", "Cambridge IGCSE (0620) & A-Level (9701) Chemistry", "CAIE-0620-9701", "sciences", "elective", ["IGCSE","International A-Level"], "https://www.cambridgeinternational.org", "Atomic structure, stoichiometry, energetics, equilibrium, organic chemistry & spectroscopy.", [
        ["intl_camb_chem_igcse", "IGCSE Chemistry (0620): Bonding, Stoichiometry, Acids/Bases, Metals & Organic", "Chemistry", ["IGCSE"], 0.55, ["Balance ionic equations, calculate moles, and explain electrolysis and Haber/Contact processes."], ["States, Atoms & Chemical Bonding", "Stoichiometry, Energetics & Rates", "Acids, Metals & Organic Chemistry"]],
        ["intl_camb_chem_al", "International A-Level Chemistry (9701): Lattice Enthalpy, Electrochemistry & NMR", "Chemistry", ["International A-Level"], 0.7, ["Apply Born-Haber cycles, Kp/Ksp, transition complexes, and proton/C-13 NMR spectroscopy."], ["Physical Chemistry: Energetics & Equilibria", "Inorganic & Transition Elements", "Organic Mechanisms & NMR Spectroscopy"]],
      ]),
      mkSubject("intl_camb_bio", "Cambridge IGCSE (0610) & A-Level (9700) Biology", "CAIE-0610-9700", "sciences", "elective", ["IGCSE","International A-Level"], "https://www.cambridgeinternational.org", "Cells, enzymes, plant/animal transport, immunity, respiration, genetics & gene technology.", [
        ["intl_camb_bio_igcse", "IGCSE Biology (0610): Cells, Enzymes, Nutrition, Transport, Inheritance & Ecology", "Biology", ["IGCSE"], 0.5, ["Explain enzyme specificity, double circulation, kidney dialysis, and genetic engineering."], ["Cells, Enzymes & Biological Molecules", "Nutrition, Transport & Gas Exchange", "Coordination, Inheritance & Biotechnology"]],
        ["intl_camb_bio_al", "International A-Level Biology (9700): Ultrastructure, Protein Synthesis, Respiration & Immunity", "Biology", ["International A-Level"], 0.7, ["Analyze mitotic/meiotic control, Krebs cycle/oxidative phosphorylation, and monoclonal antibodies."], ["Cell Ultrastructure & Transport", "Mitosis, Nucleic Acids & Protein Synthesis", "Respiration, Photosynthesis, Homeostasis & Gene Tech"]],
      ]),
      mkSubject("intl_camb_math_al", "Cambridge International AS & A-Level Mathematics (9709)", "CAIE-9709", "mathematics", "elective", ["International A-Level"], "https://www.cambridgeinternational.org", "Pure Mathematics 1–3 (Quadratics, Series, Calculus, Vectors, Complex Numbers), Mechanics & Probability/Statistics.", [
        ["intl_camb_math_al_1", "Pure Mathematics 1–3: Functions, Calculus, Differential Equations, Vectors & Complex Numbers", "Pure Math", ["International A-Level"], 0.7, ["Differentiate/integrate trigonometric/log functions, solve differential equations, and use Argand diagrams."], ["Quadratics, Functions & Binomial Series", "Differentiation, Integration & ODEs", "Vectors, Numerical Solutions & Complex Numbers"]],
        ["intl_camb_math_al_2", "Mechanics & Probability/Statistics (Forces, Kinematics, Normal & Hypothesis Testing)", "Mechanics & Stats", ["International A-Level"], 0.65, ["Solve Newton's laws on inclined planes, work-energy, binomial/normal/Poisson, and hypothesis tests."], ["Kinematics, Forces & Momentum", "Probability, Permutations & Normal Distribution", "Sampling & Hypothesis Testing"]],
      ]),
      mkSubject("intl_camb_cs", "Cambridge IGCSE (0478) & A-Level (9618) Computer Science", "CAIE-0478-9618", "computing", "elective", ["IGCSE","International A-Level"], "https://www.cambridgeinternational.org", "Data representation, architecture, networking, algorithms, pseudocode/Python, SQL & AI.", [
        ["intl_camb_cs_1", "Data Representation, Logic Gates, Architecture, Algorithms & Programming", "Computer Science", ["IGCSE","International A-Level"], 0.55, ["Trace pseudocode/Python algorithms, logic circuits, SQL databases, and recursion/ADTs."], ["Binary, Logic Gates & Architecture", "Algorithms, Pseudocode & ADTs", "Databases (SQL), Networks & Security"]],
      ]),
      mkSubject("intl_camb_econ_bus", "Cambridge IGCSE & A-Level Economics (0455/9708), Business (0450/9609) & Accounting", "CAIE-COM", "business_economics", "elective", ["IGCSE","International A-Level"], "https://www.cambridgeinternational.org", "Microeconomics, Macroeconomics, International Trade, Business Strategy & Financial/Cost Accounting.", [
        ["intl_camb_econ_1", "Price Mechanism, Elasticity, Market Failure, Fiscal/Monetary Policy & Trade", "Economics", ["IGCSE","International A-Level"], 0.55, ["Analyze indifference curves, AD-AS, inflation, exchange rates, and balance of payments."], ["Resource Allocation & Price Elasticity", "Market Failure & Government Intervention", "Macroeconomic Policy & Global Trade"]],
        ["intl_camb_bus_acc", "Business Management, Marketing, HR & Financial/Cost Accounting", "Business & Accounting", ["IGCSE","International A-Level"], 0.55, ["Evaluate investment appraisal (NPV/ARR), financial ratios, and marginal/standard costing."], ["Business Strategy, Operations & HR", "Financial Statements & Cash Flow", "Ratio Analysis & Cost Accounting"]],
      ]),
      mkSubject("intl_camb_hum", "Cambridge IGCSE & A-Level History (0470/9489), Geography (0460/9696) & Environmental Management (0680)", "CAIE-HUM", "humanities", "elective", ["IGCSE","International A-Level"], "https://www.cambridgeinternational.org", "20th Century International Relations, Physical/Human Geography & Environmental Sustainability.", [
        ["intl_camb_hum_1", "20th Century History, Physical/Human Geography & Environmental Management", "Humanities", ["IGCSE","International A-Level"], 0.5, ["Evaluate Treaty of Versailles/Cold War sources, river/coastal/weather systems, and sustainability."], ["1919–1991 International History", "Rivers, Coasts, Tectonics & Urbanisation", "Energy, Water, Agriculture & Biodiversity"]],
      ]),
    ]),
  };

  // 2. International Baccalaureate (IB MYP & Diploma Programme)
  const ib = byId.get("intl_ib");
  const ibExisting = (ib.subjects || []).map((s) => ({
    ...s,
    requirement: "elective",
    gradeIds: ["IB DP (Years 1-2)"],
    chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds: ["IB DP (Years 1-2)"] })),
  }));
  const ibExpanded = {
    ...ib,
    grades: [
      { id: "IB MYP (Years 1-5)", label: "IB Middle Years Programme (MYP Ages 11–16)", shortLabel: "IB MYP", stageName: "MYP", sortOrder: 9 },
      { id: "IB DP (Years 1-2)", label: "IB Diploma Programme (DP1 & DP2 SL/HL)", shortLabel: "IB DP (SL/HL)", stageName: "Diploma Programme", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: mergeSubjects({ ...ib, subjects: ibExisting }, [
      mkSubject("intl_ib_eng", "IB DP English A: Language and Literature (HL / SL)", "IB-ENGA", "languages", "mandatory", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], "https://www.ibo.org", "Readers, Writers & Texts; Time & Space; Intertextuality; Paper 1 Guided Textual Analysis & Paper 2 Comparative Essay.", [
        ["intl_ib_eng_1", "Textual Analysis, Global Issues (IO), Literary Works & Comparative Essays", "English A", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], 0.6, ["Analyze non-literary multimodal texts and compare literary works across global issues."], ["Paper 1: Non-Literary Textual Analysis", "Individual Oral & Global Issues", "Paper 2: Comparative Literary Essay"]],
      ]),
      mkSubject("intl_ib_math_ai", "IB DP Mathematics: Applications and Interpretation (HL / SL)", "IB-MATH-AI", "mathematics", "elective", ["IB DP (Years 1-2)"], "https://www.ibo.org", "Statistical Modelling, Hypothesis Testing (Chi-square/t-test), Graph Theory, Matrices, Financial Math & Differential Equations.", [
        ["intl_ib_math_ai_1", "Modelling, Statistics, Chi-Square/t-Tests, Matrices & Graph Theory", "Math AI", ["IB DP (Years 1-2)"], 0.65, ["Apply Voronoi diagrams, Markov chains, chi-square tests, and Euler/Hamilton graphs."], ["Financial Math & Modelling", "Statistical Distributions & Hypothesis Tests", "Voronoi Diagrams, Matrices & Graph Theory"]],
      ]),
      mkSubject("intl_ib_chem", "IB DP Chemistry (HL / SL)", "IB-CHEM", "sciences", "elective", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], "https://www.ibo.org", "Structure (Models of Matter, Bonding, Periodicity) & Reactivity (Energetics, Kinetics, Equilibrium, Electron/Proton Transfer).", [
        ["intl_ib_chem_1", "Structure: Particulate Matter, Models of Bonding & Periodic Classification", "Chemistry", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], 0.65, ["Analyze VSEPR/hybridization, intermolecular forces, ionization energies, and spectroscopy."], ["Atomic Structure & Electron Configuration", "Ionic, Covalent & Metallic Bonding", "Periodicity & Spectroscopic Identification"]],
        ["intl_ib_chem_2", "Reactivity: Enthalpy/Entropy, Kinetics, Equilibrium, Acids/Bases & Organic Mechanisms", "Chemistry", ["IB DP (Years 1-2)"], 0.7, ["Calculate Gibbs free energy, rate laws, Ka/Kb/pH curves, and SN1/SN2/electrophilic mechanisms."], ["Energetics, Entropy & Spontaneity", "Kinetics, Equilibrium & Acid-Base", "Redox, Voltaic Cells & Organic Mechanisms"]],
      ]),
      mkSubject("intl_ib_bio", "IB DP Biology (HL / SL)", "IB-BIO", "sciences", "elective", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], "https://www.ibo.org", "Unity & Diversity, Form & Function, Interaction & Interdependence, Continuity & Change across Molecules, Cells, Organisms & Ecosystems.", [
        ["intl_ib_bio_1", "Biomolecules, Cell Biology, Bioenergetics, Gene Expression & Evolution", "Biology", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], 0.65, ["Explain membrane transport, cellular respiration/photosynthesis, transcription/epigenetics, and speciation."], ["Water, Biomolecules & Cell Ultrastructure", "Membranes, Enzymes, Respiration & Photosynthesis", "Gene Expression, Immunity, Ecology & Evolution"]],
      ]),
      mkSubject("intl_ib_cs", "IB DP Computer Science (HL / SL)", "IB-CS", "computing", "elective", ["IB DP (Years 1-2)"], "https://www.ibo.org", "System Fundamentals, Computer Organization, Networks, Computational Thinking, Abstract Data Structures & OOP.", [
        ["intl_ib_cs_1", "Systems, Networks, Pseudocode, Abstract Data Structures & OOP", "Computer Science", ["IB DP (Years 1-2)"], 0.65, ["Trace 2D arrays, linked lists, binary trees, recursion, and object-oriented inheritance."], ["System Fundamentals & Architecture", "Networks & Computational Thinking", "Abstract Data Structures (Stacks, Queues, Trees) & OOP"]],
      ]),
      mkSubject("intl_ib_econ_bus", "IB DP Economics & Business Management (HL / SL)", "IB-ECON-BM", "business_economics", "elective", ["IB DP (Years 1-2)"], "https://www.ibo.org", "Microeconomics, Macroeconomics, Global Economy (Trade/Development); Business Organization, HR, Finance, Marketing & Operations.", [
        ["intl_ib_econ_1", "Microeconomics, Macroeconomics (Keynesian/Monetarist) & Global Development", "Economics", ["IB DP (Years 1-2)"], 0.65, ["Evaluate market failure, fiscal/monetary/supply-side policy, exchange rates, and SDGs."], ["Demand, Supply & Market Failure", "Macroeconomic Policy & Inequality", "International Trade, Exchange Rates & Development"]],
        ["intl_ib_bm_1", "Business Strategy, Finance & Accounts, HR, Marketing & Operations (BM Toolkit)", "Business Management", ["IB DP (Years 1-2)"], 0.6, ["Apply SWOT, STEEPLE, Ansoff, BCG, break-even, NPV/payback, and ratio analysis."], ["Business Organisation & STEEPLE/SWOT", "Finance, Break-Even & Investment Appraisal", "Marketing, HR & Operations Management"]],
      ]),
      mkSubject("intl_ib_hist_psych_tok", "IB DP History, Psychology & Theory of Knowledge (TOK)", "IB-HUM-TOK", "humanities", "elective", ["IB MYP (Years 1-5)","IB DP (Years 1-2)"], "https://www.ibo.org", "Authoritarian States & Cold War History; Biological/Cognitive/Sociocultural Psychology; TOK Areas & Ways of Knowing.", [
        ["intl_ib_hist_1", "Move to Global War, Authoritarian States, Cold War & OPCVL Source Evaluation", "History", ["IB DP (Years 1-2)"], 0.6, ["Evaluate Origin, Purpose, Content, Value and Limitations (OPCVL) across 20th-century crises."], ["Authoritarian States & Single-Party Rule", "Cold War Superpower Tensions", "Paper 1 Source Analysis (OPCVL)"]],
        ["intl_ib_psych_tok", "Biological/Cognitive/Sociocultural Psychology & TOK Knowledge Questions", "Psychology & TOK", ["IB DP (Years 1-2)"], 0.6, ["Analyze neuroplasticity, schema/memory models, cultural norms, and TOK knowledge frameworks."], ["Biological, Cognitive & Sociocultural Approaches", "Research Methodology & Ethics", "TOK: Knowledge & the Knower / Natural & Human Sciences"]],
      ]),
    ]),
  };

  return [cambridgeExpanded, ibExpanded];
}
