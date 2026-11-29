/**
 * United States (US) Curriculum Expansion Data
 * Preserves all existing us_ap, us_ccss_ngss, us_sat subjects & conceptIds,
 * and adds complete K-12, AP, and Digital SAT subject coverage.
 */
export function buildUSTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));
  const mergeSubjects = (track, newSubjects) => {
    const existing = track.subjects || [];
    const seenNames = new Set(existing.map((s) => s.name.toLowerCase()));
    const seenIds = new Set(existing.map((s) => s.id));
    const merged = existing.map((s) => ({
      ...s,
      requirement: s.requirement || (track.id === "us_ap" ? "elective" : "core"),
    }));
    for (const s of newSubjects) {
      if (!seenNames.has(s.name.toLowerCase()) && !seenIds.has(s.id)) {
        merged.push(s);
      }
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
      learningObjectives: c[5] || [`Master core concepts of ${c[1]}.`],
      topics: c[6] || [],
    })),
  });

  // 1. College Board AP (Course-based, grades: [])
  const usAp = byId.get("us_ap");
  const apExpanded = {
    ...usAp,
    grades: [],
    subjects: mergeSubjects(usAp, [
      mkSubject("us_ap_calc_ab", "AP Calculus AB", "AP-CALC-AB", "mathematics", "elective", [], "https://apcentral.collegeboard.org/courses/ap-calculus-ab", "College Board AP Calculus AB covering Units 1–8: Limits, Derivatives, Integrals, and Differential Equations.", [
        ["us_ap_calc_ab_u1", "Limits and Continuity", "Calculus", [], 0.45, ["Evaluate limits algebraically and apply the Intermediate Value Theorem."], ["Defining Limits", "Continuity & IVT", "Asymptotes & Infinite Limits"]],
        ["us_ap_calc_ab_u2", "Differentiation & Contextual Applications", "Calculus", [], 0.55, ["Apply product, quotient, chain rules and solve related rates."], ["Derivative Rules", "Chain Rule & Implicit Differentiation", "Related Rates & Optimization"]],
        ["us_ap_calc_ab_u3", "Integration, FTC & Differential Equations", "Calculus", [], 0.6, ["Apply FTC, u-substitution, slope fields, and separable differential equations."], ["Riemann Sums & FTC", "u-Substitution", "Separable Differential Equations & Area/Volume"]],
      ]),
      mkSubject("us_ap_precalc", "AP Precalculus", "AP-PRECALC", "mathematics", "elective", [], "https://apcentral.collegeboard.org/courses/ap-precalculus", "Polynomial, Rational, Exponential, Logarithmic, Trigonometric, and Polar Functions.", [
        ["us_ap_precalc_u1", "Polynomial and Rational Functions", "Precalculus", [], 0.45, ["Analyze rates of change, end behavior, and asymptotes."], ["Rates of Change & Polynomials", "Rational Functions & Asymptotes"]],
        ["us_ap_precalc_u2", "Exponential, Logarithmic & Trigonometric Functions", "Precalculus", [], 0.5, ["Model exponential/log growth and sinusoidal periodic phenomena."], ["Exponential & Log Models", "Sinusoidal Functions & Identities", "Polar & Parametric Functions"]],
      ]),
      mkSubject("us_ap_stats", "AP Statistics", "AP-STAT", "mathematics", "elective", [], "https://apcentral.collegeboard.org/courses/ap-statistics", "College Board AP Statistics: Exploring Data, Sampling, Probability, and Statistical Inference.", [
        ["us_ap_stat_u1", "Exploring One-Variable & Two-Variable Data", "Statistics", [], 0.45, ["Summarize distributions, normal curves, regression lines, and residuals."], ["Shape, Center & Spread", "Normal Distribution", "Least-Squares Regression"]],
        ["us_ap_stat_u2", "Collecting Data, Probability & Random Variables", "Probability", [], 0.55, ["Design experiments, calculate conditional probability, and analyze binomial/normal distributions."], ["Sampling & Experimental Design", "Conditional Probability & Independence", "Binomial & Geometric Distributions"]],
        ["us_ap_stat_u3", "Sampling Distributions & Hypothesis Testing", "Inference", [], 0.6, ["Construct confidence intervals and conduct t-tests, z-tests, and chi-square tests."], ["Confidence Intervals & p-Values", "One- & Two-Sample Inference", "Chi-Square & Regression Inference"]],
      ]),
      mkSubject("us_ap_phys_2", "AP Physics 2: Algebra-Based", "AP-PHYS-2", "sciences", "elective", [], "https://apcentral.collegeboard.org/courses/ap-physics-2", "College Board AP Physics 2: Thermodynamics, Electric Force/Fields, Circuits, Magnetism, Optics & Modern Physics.", [
        ["us_ap_phys2_u1", "Thermodynamics & Fluid/Thermal Systems", "Thermodynamics", [], 0.55, ["Apply ideal gas law, PV diagrams, and Laws of Thermodynamics."], ["Ideal Gases & Kinetic Theory", "First & Second Laws of Thermodynamics"]],
        ["us_ap_phys2_u2", "Electrostatics, Circuits & Electromagnetism", "Electromagnetism", [], 0.6, ["Analyze Coulomb's Law, RC circuits, magnetic induction, and Lenz's Law."], ["Electric Fields & Potential", "DC & RC Circuits", "Magnetic Induction & Faraday's Law"]],
        ["us_ap_phys2_u3", "Geometric Optics, Waves & Quantum Physics", "Modern Physics", [], 0.6, ["Solve thin-lens/interference problems and photoelectric effect."], ["Reflection, Refraction & Interference", "Photoelectric Effect & Nuclear Decay"]],
      ]),
      mkSubject("us_ap_phys_c_mech", "AP Physics C: Mechanics", "AP-PHYS-CM", "sciences", "elective", [], "https://apcentral.collegeboard.org/courses/ap-physics-c-mechanics", "Calculus-based mechanics: Kinematics, Newton's Laws, Work-Energy, Momentum, Rotation, and Oscillations.", [
        ["us_ap_physcm_u1", "Calculus Kinematics, Newton's Laws & Variable Forces", "Mechanics", [], 0.65, ["Integrate/differentiate motion equations and solve drag/differential force problems."], ["Calculus Kinematics", "Newton's Laws & Drag Forces", "Work-Energy Theorem with Integrals"]],
        ["us_ap_physcm_u2", "Rotational Dynamics, Angular Momentum & Gravitation", "Mechanics", [], 0.7, ["Calculate moment of inertia, torque, rolling motion, and Keplerian orbits."], ["Moment of Inertia & Parallel Axis Theorem", "Conservation of Angular Momentum", "Simple Harmonic Motion & Orbits"]],
      ]),
      mkSubject("us_ap_env_sci", "AP Environmental Science", "AP-ENVS", "sciences", "elective", [], "https://apcentral.collegeboard.org/courses/ap-environmental-science", "Ecosystems, Biodiversity, Populations, Earth Systems, Energy Resources, and Pollution.", [
        ["us_ap_envs_u1", "Ecosystems, Biogeochemical Cycles & Biodiversity", "Ecology", [], 0.45, ["Trace carbon, nitrogen, phosphorus cycles and trophic energy transfer."], ["Biomes & Trophic Pyramids", "Carbon & Nitrogen Cycles", "Biodiversity & Island Biogeography"]],
        ["us_ap_envs_u2", "Populations, Land Use, Energy & Global Change", "Environmental Science", [], 0.5, ["Analyze demographic transition, fossil vs renewable energy, and climate change."], ["Human Population Dynamics", "Renewable & Nonrenewable Energy", "Atmospheric Pollution & Climate Change"]],
      ]),
      mkSubject("us_ap_csp", "AP Computer Science Principles", "AP-CSP", "computing", "elective", [], "https://apcentral.collegeboard.org/courses/ap-computer-science-principles", "Digital Information, The Internet, Algorithms & Programming, Big Data, and Cybersecurity.", [
        ["us_ap_csp_u1", "Digital Information, Binary & The Internet", "Computing", [], 0.4, ["Convert binary/hexadecimal and explain IP, TCP/UDP, DNS, and HTTP."], ["Binary, Compression & Data", "Internet Protocols & Routing"]],
        ["us_ap_csp_u2", "Algorithms, Simulation & Cybersecurity", "Computing", [], 0.45, ["Compare linear/binary search, undecidable problems, and public-key encryption."], ["Procedural Abstraction & Lists", "Algorithm Efficiency & Heuristics", "Cryptography & Cyber Threats"]],
      ]),
      mkSubject("us_ap_eng_lang", "AP English Language and Composition", "AP-ENG-LANG", "languages", "elective", [], "https://apcentral.collegeboard.org/courses/ap-english-language-and-composition", "Rhetorical analysis, argument, synthesis writing, and evidence-based reasoning.", [
        ["us_ap_englang_u1", "Rhetorical Situation, Claims & Evidence", "Rhetoric", [], 0.5, ["Analyze ethos, pathos, logos, audience, exigence, and speaker choices."], ["Rhetorical Situation (SPACECAT)", "Claims, Evidence & Line of Reasoning"]],
        ["us_ap_englang_u2", "Synthesis, Rhetorical Analysis & Argument Essays", "Composition", [], 0.55, ["Compose AP-rubric synthesis, rhetorical analysis, and open argument FRQs."], ["Source Synthesis", "Stylistic Choices & Tone", "Counterarguments & Concessions"]],
      ]),
      mkSubject("us_ap_eng_lit", "AP English Literature and Composition", "AP-ENG-LIT", "languages", "elective", [], "https://apcentral.collegeboard.org/courses/ap-english-literature-and-composition", "Close reading and literary analysis of short fiction, poetry, and longer drama/novels.", [
        ["us_ap_englit_u1", "Character, Setting, Structure & Narration in Fiction", "Literature", [], 0.5, ["Analyze unreliable narrators, symbolism, and structural shifts."], ["Characterization & Perspective", "Plot Structure & Setting", "Symbolism & Motifs"]],
        ["us_ap_englit_u2", "Poetic Structure, Figurative Language & Literary Argument", "Poetry", [], 0.55, ["Interpret metaphor, meter, imagery, and write AP literary arguments."], ["Metaphor, Conceit & Imagery", "Poetic Form & Volta", "Literary Thesis & Textual Evidence"]],
      ]),
      mkSubject("us_ap_ush", "AP United States History", "AP-USH", "humanities", "elective", [], "https://apcentral.collegeboard.org/courses/ap-united-states-history", "Periods 1–9 (1491–Present): Colonial America, Revolution, Civil War, Industrialization, Cold War & Modern US.", [
        ["us_ap_ush_u1", "Periods 1–3: Colonial Encounters & American Revolution (1491–1800)", "US History", [], 0.5, ["Analyze Columbian Exchange, colonial societies, Constitution, and early republic."], ["1491–1607 Columbian Exchange", "Colonial Regions & Imperial Conflict", "American Revolution & Constitution"]],
        ["us_ap_ush_u2", "Periods 4–6: Expansion, Civil War, Reconstruction & Gilded Age (1800–1898)", "US History", [], 0.55, ["Evaluate Manifest Destiny, sectional crisis, Emancipation, and industrialization."], ["Market Revolution & Reform", "Civil War & Reconstruction", "Gilded Age Industrialization"]],
        ["us_ap_ush_u3", "Periods 7–9: Progressivism, World Wars, Cold War & Modern Era (1890–Present)", "US History", [], 0.55, ["Analyze New Deal, WWII, Cold War containment, Civil Rights, and globalization."], ["Progressivism & New Deal", "WWII & Cold War Diplomacy", "Civil Rights Movement & Post-1980"]],
      ]),
      mkSubject("us_ap_world", "AP World History: Modern", "AP-WORLD", "humanities", "elective", [], "https://apcentral.collegeboard.org/courses/ap-world-history-modern", "Global history from c. 1200 CE to the present across trade networks, empires, revolutions, and globalization.", [
        ["us_ap_world_u1", "Global Tapestry & Networks of Exchange (1200–1450)", "World History", [], 0.5, ["Compare Song China, Dar al-Islam, Silk Roads, and Indian Ocean trade."], ["Global Tapestry (1200–1450)", "Silk Roads, Indian Ocean & Trans-Saharan Trade"]],
        ["us_ap_world_u2", "Land-Based Empires & Transoceanic Interconnections (1450–1750)", "World History", [], 0.55, ["Analyze Gunpowder Empires, Maritime Empires, and Columbian Exchange."], ["Ottoman, Safavid & Mughal Empires", "Maritime Empires & Atlantic Slave Trade"]],
        ["us_ap_world_u3", "Revolutions, Industrialization, Global Conflict & Decolonization (1750–Present)", "World History", [], 0.55, ["Trace Atlantic Revolutions, Industrial Revolution, WWI/WWII, and Cold War."], ["Enlightenment & Industrial Revolution", "Imperialism & WWI/WWII", "Cold War, Decolonization & Globalization"]],
      ]),
      mkSubject("us_ap_macro", "AP Macroeconomics", "AP-MACRO", "business_economics", "elective", [], "https://apcentral.collegeboard.org/courses/ap-macroeconomics", "National income, unemployment, inflation, AD/AS, money creation, monetary/fiscal policy, and international trade.", [
        ["us_ap_macro_u1", "Basic Economic Concepts, GDP, Inflation & Unemployment", "Macroeconomics", [], 0.5, ["Calculate nominal vs real GDP, CPI, and unemployment rates."], ["Production Possibilities & Comparative Advantage", "GDP & Price Indices", "Natural Rate of Unemployment"]],
        ["us_ap_macro_u2", "AD-AS Model, Fiscal & Monetary Policy, Phillips Curve & Forex", "Macroeconomics", [], 0.55, ["Analyze money multiplier, Federal Reserve tools, crowding out, and foreign exchange markets."], ["Aggregate Demand & Supply", "Banking, Money Multiplier & Fed Policy", "Phillips Curve & Balance of Payments"]],
      ]),
      mkSubject("us_ap_micro", "AP Microeconomics", "AP-MICRO", "business_economics", "elective", [], "https://apcentral.collegeboard.org/courses/ap-microeconomics", "Supply & demand, elasticity, consumer choice, production costs, market structures, and factor markets.", [
        ["us_ap_micro_u1", "Supply, Demand, Elasticity & Consumer Surplus", "Microeconomics", [], 0.5, ["Analyze price elasticity, deadweight loss from taxes/ceilings, and utility maximization."], ["Elasticity & Tax Incidence", "Consumer & Producer Surplus", "Utility Maximization"]],
        ["us_ap_micro_u2", "Production Costs, Perfect Competition, Monopoly & Externalities", "Microeconomics", [], 0.55, ["Determine profit-maximizing output (MR=MC), oligopoly game theory, and market failure."], ["Short-Run & Long-Run Cost Curves", "Perfect Competition vs Monopoly", "Oligopoly, Factor Markets & Externalities"]],
      ]),
      mkSubject("us_ap_usgov", "AP United States Government and Politics", "AP-USGOV", "humanities", "elective", [], "https://apcentral.collegeboard.org/courses/ap-united-states-government-and-politics", "Constitutional foundations, federalism, branches of government, civil liberties/rights, and political participation.", [
        ["us_ap_usgov_u1", "Foundations of American Democracy & Federalism", "Government", [], 0.5, ["Analyze separation of powers, checks and balances, and Federalist Papers."], ["Enlightenment & Constitutional Convention", "Federalist 10 & 51", "Federalism & Commerce Clause"]],
        ["us_ap_usgov_u2", "Three Branches, Civil Liberties, Civil Rights & Campaigns", "Government", [], 0.5, ["Evaluate Congress, Presidency, SCOTUS landmark cases, and Bill of Rights."], ["Congress, Presidency & Bureaucracy", "Judicial Review & Bill of Rights", "Political Parties, Interest Groups & Elections"]],
      ]),
      mkSubject("us_ap_psych", "AP Psychology", "AP-PSYCH", "humanities", "elective", [], "https://apcentral.collegeboard.org/courses/ap-psychology", "Biological bases of behavior, cognition, development, learning, social psychology, and clinical psychology.", [
        ["us_ap_psych_u1", "Biological Bases, Sensation, Perception & Consciousness", "Psychology", [], 0.45, ["Identify brain regions, neurotransmitters, and sensory transduction."], ["Neurons & Brain Structures", "Sensation & Perception", "Sleep & Consciousness"]],
        ["us_ap_psych_u2", "Learning, Memory, Development, Social & Clinical Psychology", "Psychology", [], 0.5, ["Apply classical/operant conditioning, memory encoding, cognitive biases, and DSM disorders."], ["Classical & Operant Conditioning", "Memory, Thinking & Intelligence", "Social Influence & Psychological Disorders"]],
      ]),
      mkSubject("us_ap_humgeo", "AP Human Geography", "AP-HUG", "humanities", "elective", [], "https://apcentral.collegeboard.org/courses/ap-human-geography", "Population & migration, cultural patterns, political geography, agriculture, cities, and economic development.", [
        ["us_ap_hug_u1", "Thinking Geographically, Population, Migration & Culture", "Human Geography", [], 0.45, ["Interpret Demographic Transition Model, push/pull migration, and cultural diffusion."], ["Maps & Spatial Concepts", "Demographic Transition & Migration", "Language, Religion & Cultural Landscapes"]],
        ["us_ap_hug_u2", "Political Geography, Agriculture, Cities & Industrialization", "Human Geography", [], 0.5, ["Analyze Von Thünen model, urban land-use models, and Rostow's stages of growth."], ["Borders, States & Devolution", "Von Thünen & Agricultural Revolutions", "Urban Models & Economic Development"]],
      ]),
      mkSubject("us_ap_spanish", "AP Spanish Language and Culture", "AP-SPAN", "languages", "elective", [], "https://apcentral.collegeboard.org/courses/ap-spanish-language-and-culture", "Six AP themes: Global Challenges, Science & Tech, Contemporary Life, Identity, Families & Beauty.", [
        ["us_ap_span_u1", "Interpersonal & Presentational Communication Across Cultural Contexts", "Spanish", [], 0.5, ["Write formal email replies, persuasive essays, and compare Hispanic cultural perspectives."], ["Las Familias y Comunidades", "Desafíos Mundiales y Ciencia", "Ensayo Argumentativo y Comparación Cultural"]],
      ]),
      mkSubject("us_ap_art_hist", "AP Art History", "AP-ARTH", "arts", "elective", [], "https://apcentral.collegeboard.org/courses/ap-art-history", "250 required works from Global Prehistory, Ancient Mediterranean, Europe, Africa, Asia, Americas & Contemporary Art.", [
        ["us_ap_arth_u1", "Visual & Contextual Analysis Across Global Art Traditions", "Art History", [], 0.5, ["Analyze form, function, content, and context across global artistic movements."], ["Ancient Mediterranean & Medieval Art", "Renaissance, Baroque & Modernism", "Arts of Asia, Africa, Americas & Pacific"]],
      ]),
    ]),
  };

  // 2. US K-12 Common Core & NGSS (Grades K-12)
  const usCcss = byId.get("us_ccss_ngss");
  const usGrades = [
    { id: "K-2", label: "Grades K–2 (Early Elementary)", shortLabel: "Grades K–2", stageName: "Elementary", sortOrder: 1 },
    { id: "3-5", label: "Grades 3–5 (Upper Elementary)", shortLabel: "Grades 3–5", stageName: "Elementary", sortOrder: 2 },
    { id: "6-8", label: "Grades 6–8 (Middle School)", shortLabel: "Grades 6–8", stageName: "Middle School", sortOrder: 6 },
    { id: "9", label: "Grade 9 (Freshman)", shortLabel: "Grade 9", stageName: "High School", numericGrade: 9, sortOrder: 9 },
    { id: "10", label: "Grade 10 (Sophomore)", shortLabel: "Grade 10", stageName: "High School", numericGrade: 10, sortOrder: 10 },
    { id: "11", label: "Grade 11 (Junior)", shortLabel: "Grade 11", stageName: "High School", numericGrade: 11, sortOrder: 11 },
    { id: "12", label: "Grade 12 (Senior)", shortLabel: "Grade 12", stageName: "High School", numericGrade: 12, sortOrder: 12 },
  ];

  // Tag existing CCSS/NGSS high school subjects with appropriate grades
  const existingCcssTagged = (usCcss.subjects || []).map((s) => {
    const nm = s.name.toLowerCase();
    let gradeIds = ["9", "10", "11", "12"];
    if (nm.includes("algebra i") && !nm.includes("ii")) gradeIds = ["9"];
    else if (nm.includes("geometry")) gradeIds = ["9", "10"];
    else if (nm.includes("algebra ii")) gradeIds = ["10", "11"];
    else if (nm.includes("biology")) gradeIds = ["9", "10"];
    else if (nm.includes("chemistry")) gradeIds = ["10", "11"];
    else if (nm.includes("physics")) gradeIds = ["11", "12"];
    return {
      ...s,
      requirement: "mandatory",
      gradeIds,
      chapters: (s.chapters || []).map((c) => ({ ...c, gradeIds })),
    };
  });

  const ccssExpanded = {
    ...usCcss,
    grades: usGrades,
    subjects: mergeSubjects({ ...usCcss, subjects: existingCcssTagged }, [
      mkSubject("us_ccss_elem_ela", "Elementary English Language Arts (CCSS ELA K–5)", "CCSS-ELA-K5", "languages", "mandatory", ["K-2","3-5"], "https://corestandards.org/ela-literacy", "Foundational reading, phonics, vocabulary, informational text, and opinion/narrative writing.", [
        ["us_ccss_ela_k2", "Phonics, Fluency & Early Comprehension (Grades K–2)", "ELA", ["K-2"], 0.25, ["Decode phonics patterns and retell key details in stories."], ["Phonemic Awareness & Sight Words", "Story Elements & Retelling", "Simple Sentences & Punctuation"]],
        ["us_ccss_ela_35", "Reading Informational Text, Evidence & Multi-Paragraph Writing (Grades 3–5)", "ELA", ["3-5"], 0.35, ["Cite textual evidence, determine main idea, and write organized essays."], ["Main Idea & Textual Evidence", "Figurative Language & Point of View", "Opinion, Informative & Narrative Writing"]],
      ]),
      mkSubject("us_ccss_elem_math", "Elementary Mathematics (CCSS Math K–5)", "CCSS-MATH-K5", "mathematics", "mandatory", ["K-2","3-5"], "https://corestandards.org/math", "Counting, base-ten operations, fractions, decimals, measurement, and 2D/3D geometry.", [
        ["us_ccss_math_k2", "Counting, Place Value, Addition & Subtraction (Grades K–2)", "Mathematics", ["K-2"], 0.25, ["Add and subtract fluently within 100 and understand place value."], ["Counting & Cardinality", "Place Value (Hundreds, Tens, Ones)", "Addition, Subtraction & Basic Shapes"]],
        ["us_ccss_math_35", "Multiplication, Division, Fractions & Volume (Grades 3–5)", "Mathematics", ["3-5"], 0.35, ["Multiply/divide multi-digit numbers, add/compare fractions, and compute volume."], ["Multi-Digit Multiplication & Division", "Fractions & Equivalent Ratios", "Decimals, Area, Perimeter & Volume"]],
      ]),
      mkSubject("us_ngss_elem_sci", "Elementary Science (NGSS K–5)", "NGSS-SCI-K5", "sciences", "mandatory", ["K-2","3-5"], "https://www.nextgenscience.org", "NGSS Physical, Life, and Earth & Space Sciences with Engineering Design for K–5.", [
        ["us_ngss_sci_k5_1", "Forces, Matter, Ecosystems, Weather & Earth Systems (Grades K–5)", "Science", ["K-2","3-5"], 0.3, ["Observe pushes/pulls, plant/animal survival, states of matter, and weather patterns."], ["Pushes, Pulls & Motion", "Ecosystems & Life Cycles", "States of Matter & Earth's Surface"]],
      ]),
      mkSubject("us_ccss_ms_ela", "Middle School English Language Arts (Grades 6–8)", "CCSS-ELA-68", "languages", "mandatory", ["6-8"], "https://corestandards.org/ela-literacy", "Middle school literary analysis, argument writing, research skills, and grammar.", [
        ["us_ccss_ms_ela_1", "Argumentative Writing, Literary Analysis & Rhetoric (Grades 6–8)", "ELA", ["6-8"], 0.4, ["Evaluate claims, analyze theme/character development, and write evidence-based arguments."], ["Citing Evidence & Theme Analysis", "Argument & Claim Evaluation", "Grammar, Syntax & Research Writing"]],
      ]),
      mkSubject("us_ccss_ms_math", "Middle School Mathematics & Pre-Algebra (Grades 6–8)", "CCSS-MATH-68", "mathematics", "mandatory", ["6-8"], "https://corestandards.org/math", "Ratios, proportional relationships, rational numbers, linear equations, functions, and Pythagorean theorem.", [
        ["us_ccss_ms_math_1", "Ratios, Proportions, Integers & Algebraic Expressions (Grades 6–7)", "Mathematics", ["6-8"], 0.4, ["Solve proportional problems, integer operations, and two-step equations."], ["Ratios & Unit Rates", "Rational Numbers & Integers", "Linear Expressions & Inequalities"]],
        ["us_ccss_ms_math_2", "Linear Functions, Systems, Transformations & Pythagorean Theorem (Grade 8)", "Pre-Algebra", ["6-8"], 0.45, ["Graph y = mx + b, solve systems of equations, and apply Pythagorean theorem."], ["Slope-Intercept & Functions", "Exponents & Scientific Notation", "Pythagorean Theorem & Congruence"]],
      ]),
      mkSubject("us_ngss_ms_sci", "Middle School Integrated Science (NGSS 6–8)", "NGSS-SCI-68", "sciences", "mandatory", ["6-8"], "https://www.nextgenscience.org", "NGSS Middle School Physical Science, Life Science, and Earth & Space Science.", [
        ["us_ngss_ms_sci_1", "Cells, Genetics, Plate Tectonics, Climate & Energy Transfers (Grades 6–8)", "Science", ["6-8"], 0.4, ["Model cells, heredity, thermal energy, Newton's laws, and geological time."], ["Atoms, Chemical Reactions & Waves", "Cells, Heredity & Natural Selection", "Plate Tectonics, Weather & Astronomy"]],
      ]),
      mkSubject("us_ccss_ms_soc", "Middle School Social Studies (US & World History, Civics)", "US-SOC-68", "humanities", "mandatory", ["6-8"], "https://www.socialstudies.org", "Ancient civilizations, early US history, Constitution, and geography.", [
        ["us_ccss_ms_soc_1", "Ancient Civilizations, US Foundations & World Geography (Grades 6–8)", "Social Studies", ["6-8"], 0.4, ["Trace ancient river civilizations, American Revolution, and US Constitution."], ["Ancient Mesopotamia, Greece & Rome", "Colonial America & US Constitution", "World Regions & Physical Geography"]],
      ]),
      mkSubject("us_hs_ela", "High School English Language Arts (ELA 9–12)", "CCSS-ELA-HS", "languages", "mandatory", ["9","10","11","12"], "https://corestandards.org/ela-literacy", "High School English 9–12: World Literature, American Literature, British Literature, Rhetoric & Composition.", [
        ["us_hs_ela_9_10", "Grades 9–10 ELA: Literary Analysis, Rhetoric & Argument", "ELA", ["9","10"], 0.45, ["Analyze author's craft, Shakespearean drama, and argumentative essays."], ["Close Reading & Literary Devices", "Rhetorical Appeals & Informational Text", "Evidence-Based Argument Essays"]],
        ["us_hs_ela_11_12", "Grades 11–12 ELA: American & British Literature and Synthesis", "ELA", ["11","12"], 0.5, ["Synthesize foundational US/world texts and compose research arguments."], ["American Literary Movements", "Synthesis & Research Composition", "Seminal Historical Documents"]],
      ]),
      mkSubject("us_hs_precalc", "Precalculus & Trigonometry", "US-PRECALC", "mathematics", "elective", ["11","12"], "https://corestandards.org/math", "High School Precalculus: Polynomials, Trigonometry, Vectors, Matrices, Conics & Sequences.", [
        ["us_hs_precalc_1", "Trigonometric Functions, Identities, Vectors & Conic Sections", "Precalculus", ["11","12"], 0.55, ["Prove trig identities, apply Law of Sines/Cosines, and graph conic sections."], ["Unit Circle & Trig Graphs", "Analytic Trigonometry & Identities", "Vectors, Matrices & Conic Sections"]],
      ]),
      mkSubject("us_ngss_earth", "High School Earth & Space Science (NGSS)", "NGSS-ESS", "sciences", "elective", ["9","10","11","12"], "https://www.nextgenscience.org", "NGSS High School Earth and Space Science: Stars, Plate Tectonics, Climate Systems & Sustainability.", [
        ["us_ngss_ess_1", "Universe, Plate Tectonics, Climate Systems & Human Sustainability", "Earth & Space Science", ["9","10","11","12"], 0.45, ["Explain stellar nucleosynthesis, carbon cycling, and climate feedbacks."], ["Origin of Universe & Stars", "Plate Tectonics & Rock Cycle", "Earth's Climate & Natural Hazards"]],
      ]),
      mkSubject("us_hs_us_history", "United States History", "US-HIST-HS", "humanities", "mandatory", ["10","11"], "https://www.socialstudies.org", "Reconstruction to Modern America: Industrialization, World Wars, Civil Rights & Cold War.", [
        ["us_hs_ush_1", "Industrialization, Progressivism, Great Depression & WWII", "US History", ["10","11"], 0.45, ["Analyze Gilded Age urbanization, New Deal, and US role in WWII."], ["Gilded Age & Progressive Era", "Great Depression & New Deal", "World War II Homefront & Diplomacy"]],
        ["us_hs_ush_2", "Cold War, Civil Rights Movement & Contemporary US", "US History", ["10","11"], 0.5, ["Evaluate Cold War containment, Civil Rights legislation, and modern policy."], ["Cold War Origins & Proxy Conflicts", "Civil Rights Movement (1954–1968)", "Modern Domestic & Foreign Policy"]],
      ]),
      mkSubject("us_hs_world_hist", "World History", "US-WH-HS", "humanities", "mandatory", ["9","10"], "https://www.socialstudies.org", "Global history from classical empires and Renaissance to modern revolutions and globalization.", [
        ["us_hs_wh_1", "Renaissance, Enlightenment, Industrialization & 20th Century World", "World History", ["9","10"], 0.45, ["Connect Enlightenment philosophy to democratic revolutions and global wars."], ["Renaissance & Scientific Revolution", "Age of Revolutions & Industrialism", "WWI, WWII, Cold War & Globalization"]],
      ]),
      mkSubject("us_hs_gov_econ", "US Government, Civics & Economics", "US-GOV-ECON", "business_economics", "mandatory", ["11","12"], "https://www.socialstudies.org", "Constitutional democracy, federalism, fiscal/monetary policy, markets, and personal finance.", [
        ["us_hs_gov_1", "Constitutional Principles, Branches of Government & Civil Rights", "Civics", ["11","12"], 0.45, ["Explain checks and balances, federalism, and electoral systems."], ["US Constitution & Federalism", "Legislative, Executive & Judicial Branches", "Civil Liberties & Voting"]],
        ["us_hs_econ_1", "Microeconomics, Macroeconomics & Personal Financial Literacy", "Economics", ["11","12"], 0.45, ["Apply supply/demand, GDP, monetary policy, and budgeting/credit skills."], ["Supply, Demand & Market Equilibrium", "Macroeconomic Policy & Banking", "Personal Finance, Credit & Investing"]],
      ]),
      mkSubject("us_hs_cs", "Computer Science & Programming", "US-CS-HS", "computing", "elective", ["9","10","11","12"], "https://csteachers.org", "CSTA K–12 Computer Science: Python/Java programming, data structures, web, and cybersecurity.", [
        ["us_hs_cs_1", "Programming Fundamentals, Data Structures & Cybersecurity", "Computer Science", ["9","10","11","12"], 0.5, ["Design algorithms with functions, lists, loops, and secure software practices."], ["Variables, Conditionals & Loops", "Functions, Lists & Dictionaries", "Algorithms & Network Security"]],
      ]),
      mkSubject("us_hs_spanish", "World Languages: Spanish I–III", "US-SPAN-HS", "languages", "elective", ["9","10","11","12"], "https://www.actfl.org", "ACTFL-aligned Spanish grammar, verb tenses, vocabulary, and Hispanic cultures.", [
        ["us_hs_span_1", "Present, Preterite, Imperfect & Conversational Fluency", "Spanish", ["9","10","11","12"], 0.45, ["Conjugate regular/irregular verbs in present and past tenses and hold conversations."], ["Present Tense & Ser vs Estar", "Preterite vs Imperfect", "Subjunctive Introduction & Cultural Contexts"]],
      ]),
      mkSubject("us_hs_arts_pe", "Visual Arts & Health / Physical Education", "US-ART-PE", "arts", "elective", ["K-2","3-5","6-8","9","10","11","12"], "https://www.shapeamerica.org", "Elements of art, design principles, nutrition, fitness, and personal wellness.", [
        ["us_hs_art_pe_1", "Art & Design Principles and Physical Health & Wellness", "Arts & PE", ["K-2","3-5","6-8","9","10","11","12"], 0.35, ["Apply color theory/composition and design balanced fitness and nutrition plans."], ["Elements of Art & Design", "Fitness Principles & Cardiovascular Health", "Nutrition & Mental Wellness"]],
      ]),
    ]),
  };

  // 3. Digital SAT (grades: [])
  const usSat = byId.get("us_sat");
  const satExpanded = {
    ...usSat,
    grades: [],
    subjects: mergeSubjects(usSat, [
      mkSubject("us_sat_rw", "Digital SAT Reading and Writing", "SAT-RW", "languages", "mandatory", [], "https://satsuite.collegeboard.org/sat/whats-on-the-test/reading-writing", "College Board Digital SAT Reading & Writing: Craft & Structure, Information & Ideas, Standard English Conventions, Expression of Ideas.", [
        ["us_sat_rw_u1", "Information and Ideas (Central Ideas, Command of Evidence, Inferences)", "Reading & Writing", [], 0.5, ["Cite textual/quantitative evidence and draw logical inferences from short passages."], ["Central Ideas & Details", "Command of Textual & Quantitative Evidence", "Inferences"]],
        ["us_sat_rw_u2", "Craft and Structure (Words in Context, Text Structure, Cross-Text Connections)", "Reading & Writing", [], 0.5, ["Determine precise vocabulary in context and compare dual-passage arguments."], ["Words in Context", "Text Structure & Purpose", "Cross-Text Connections"]],
        ["us_sat_rw_u3", "Expression of Ideas & Standard English Conventions (Grammar & Rhetoric)", "Writing", [], 0.5, ["Master punctuation boundaries, verb agreement, modifiers, transitions, and rhetorical synthesis."], ["Boundaries & Punctuation", "Form, Structure & Sense", "Transitions & Rhetorical Synthesis"]],
      ]),
    ]),
  };

  return [apExpanded, ccssExpanded, satExpanded];
}
