/**
 * India (IN) Curriculum Expansion Data
 * Preserves all 590 concepts in js/learning/curriculum-data.js + existing in_cisce chapters,
 * and adds missing CBSE, Maharashtra, CISCE, and NCERT Primary/Middle subjects & chapters.
 */
export function buildIndiaTracks(existingTracks) {
  const byId = new Map(existingTracks.map((t) => [t.id, t]));

  const mkSubject = (id, name, code, category, requirement, gradeIds, sourceUrl, desc, chapters, stream = null) => ({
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
      difficulty: c[4] ?? 0.45,
      number: idx + 1,
      learningObjectives: c[5] || [`Understand and apply key concepts in ${c[1]}.`],
      topics: c[6] || [],
    })),
  });

  // 1. NCERT / CBSE Primary & Middle (Classes 1-8)
  const ncertPrimaryMiddle = {
    id: "in_ncert_primary_middle",
    countryCode: "IN",
    name: "NCERT / CBSE Primary & Middle Stage (Classes 1–8)",
    shortName: "CBSE / NCERT (Classes 1–8)",
    slug: "cbse-ncert-classes-1-8",
    authorityType: "national_curriculum",
    description: "NEP 2020 / NCF-SE 2023 NCERT curriculum for Foundational (1–2), Preparatory (3–5), and Middle (6–8) stages.",
    officialUrl: "https://ncert.nic.in",
    academicYear: "2026-2027",
    verificationStatus: "officially_verified",
    supportedLocales: ["en-IN", "hi-IN"],
    regionalConventions: byId.get("in_cbse")?.regionalConventions,
    hierarchyTerminology: {
      stageLabel: "School Stage",
      gradeLabel: "Class",
      subjectLabel: "Subject",
      chapterLabel: "Chapter",
      lessonLabel: "Topic",
    },
    grades: [
      { id: "1", label: "Class 1 (Foundational)", shortLabel: "Class 1", stageName: "Foundational", numericGrade: 1, sortOrder: 1 },
      { id: "2", label: "Class 2 (Foundational)", shortLabel: "Class 2", stageName: "Foundational", numericGrade: 2, sortOrder: 2 },
      { id: "3", label: "Class 3 (Preparatory)", shortLabel: "Class 3", stageName: "Preparatory", numericGrade: 3, sortOrder: 3 },
      { id: "4", label: "Class 4 (Preparatory)", shortLabel: "Class 4", stageName: "Preparatory", numericGrade: 4, sortOrder: 4 },
      { id: "5", label: "Class 5 (Preparatory)", shortLabel: "Class 5", stageName: "Preparatory", numericGrade: 5, sortOrder: 5 },
      { id: "6", label: "Class 6 (Middle)", shortLabel: "Class 6", stageName: "Middle", numericGrade: 6, sortOrder: 6 },
      { id: "7", label: "Class 7 (Middle)", shortLabel: "Class 7", stageName: "Middle", numericGrade: 7, sortOrder: 7 },
      { id: "8", label: "Class 8 (Middle)", shortLabel: "Class 8", stageName: "Middle", numericGrade: 8, sortOrder: 8 },
    ],
    subjects: [
      mkSubject("in_ncert_pm_english", "English (Mridang / Santoor / Poorvi)", "NCERT-ENG", "languages", "mandatory", ["1","2","3","4","5","6","7","8"], "https://ncert.nic.in/textbook.php", "NCERT English reading, phonics, grammar, and comprehension for Classes 1–8.", [
        ["in_ncert_pm_eng_1", "Foundational Reading, Phonics & Picture Stories (Classes 1–2)", "English", ["1","2"], 0.25, ["Develop phonemic awareness and early sentence reading."], ["Letter Sounds & Sight Words", "Short Stories & Poems", "Everyday Vocabulary"]],
        ["in_ncert_pm_eng_2", "Grammar, Comprehension & Creative Writing (Classes 3–5)", "English", ["3","4","5"], 0.35, ["Build paragraph writing, parts of speech, and reading comprehension."], ["Nouns, Pronouns & Verbs", "Tenses & Sentence Types", "Guided Paragraph Writing"]],
        ["in_ncert_pm_eng_3", "Prose, Poetry & Literature Analysis (Classes 6–8)", "English", ["6","7","8"], 0.45, ["Analyze literary themes, active/passive voice, and formal writing."], ["Reading Comprehension & Inference", "Clauses, Modals & Voice", "Essays, Letters & Notices"]],
      ]),
      mkSubject("in_ncert_pm_hindi", "Hindi (Sarangi / Veena / Malhar)", "NCERT-HIN", "languages", "mandatory", ["1","2","3","4","5","6","7","8"], "https://ncert.nic.in/textbook.php", "NCERT Hindi language, grammar (Vyakaran), and literature for Classes 1–8.", [
        ["in_ncert_pm_hin_1", "Swar, Vyanjan & Matra Foundations (Classes 1–2)", "Hindi", ["1","2"], 0.25, ["Read and write Devanagari script with matras."], ["Varnamala & Matras", "Simple Words & Rhymes"]],
        ["in_ncert_pm_hin_2", "Hindi Vyakaran & Pathan (Classes 3–5)", "Hindi", ["3","4","5"], 0.35, ["Understand Sangya, Sarvanam, Visheshan, and short compositions."], ["Sangya & Sarvanam", "Kriya & Kaal", "Anuchhed Lekhan"]],
        ["in_ncert_pm_hin_3", "Gadya, Padya & Rachnatmak Lekhan (Classes 6–8)", "Hindi", ["6","7","8"], 0.45, ["Analyze prose/poetry and compose formal letters and essays."], ["Samas, Sandhi & Upasarga", "Patra & Nibandh Lekhan", "Sahitya Pathan"]],
      ]),
      mkSubject("in_ncert_pm_math", "Mathematics (Joyful / Ganita Prakash)", "NCERT-MATH", "mathematics", "mandatory", ["1","2","3","4","5","6","7","8"], "https://ncert.nic.in/textbook.php", "NCERT Mathematics from number sense (Classes 1–5) to algebra, geometry, and mensuration (Classes 6–8).", [
        ["in_ncert_pm_math_1", "Numbers, Place Value & Basic Operations (Classes 1–2)", "Arithmetic", ["1","2"], 0.25, ["Count, compare, add, and subtract two-digit numbers."], ["Counting & Place Value", "Addition & Subtraction", "Basic Shapes & Patterns"]],
        ["in_ncert_pm_math_2", "Multiplication, Division, Fractions & Measurement (Classes 3–5)", "Arithmetic", ["3","4","5"], 0.35, ["Multiply, divide, work with fractions, decimals, area, and perimeter."], ["Factors & Multiples", "Fractions & Decimals", "Area, Perimeter & Time"]],
        ["in_ncert_pm_math_3", "Integers, Ratios & Whole Numbers (Class 6)", "Number System", ["6"], 0.4, ["Operate on integers, fractions, decimals, and ratios."], ["Patterns in Mathematics", "Integers & Number Line", "Ratio & Proportion"]],
        ["in_ncert_pm_math_4", "Simple Equations, Lines, Angles & Triangles (Class 7)", "Algebra & Geometry", ["7"], 0.45, ["Solve linear equations and apply triangle angle properties."], ["Algebraic Expressions", "Lines, Angles & Parallelism", "Congruence & Percentage"]],
        ["in_ncert_pm_math_5", "Rational Numbers, Linear Equations & Mensuration (Class 8)", "Algebra & Mensuration", ["8"], 0.5, ["Solve linear equations in one variable, factorise expressions, and find surface areas."], ["Linear Equations in One Variable", "Understanding Quadrilaterals", "Exponents, Powers & Mensuration"]],
      ]),
      mkSubject("in_ncert_pm_evs", "The World Around Us / Environmental Studies (EVS)", "NCERT-EVS", "sciences", "mandatory", ["3","4","5"], "https://ncert.nic.in/textbook.php", "NCERT Preparatory Stage EVS connecting family, nature, water, food, and community.", [
        ["in_ncert_pm_evs_1", "Plants, Animals & Habitats", "EVS", ["3","4","5"], 0.3, ["Observe plant adaptations, animal senses, and ecosystems."], ["Plants & Seed Dispersal", "Animal Senses & Shelters"]],
        ["in_ncert_pm_evs_2", "Water, Food, Shelter & Travel", "EVS", ["3","4","5"], 0.3, ["Understand water conservation, nutrition, and maps."], ["Water Cycle & Conservation", "Food Preservation & Nutrition", "Maps & Landmarks"]],
      ]),
      mkSubject("in_ncert_pm_science", "Science (Curiosity)", "NCERT-SCI", "sciences", "mandatory", ["6","7","8"], "https://ncert.nic.in/textbook.php", "NCERT Middle Stage integrated Science covering Physics, Chemistry, and Biology foundations.", [
        ["in_ncert_pm_sci_6", "Diversity in Living World, Magnets, Measurement & States of Water (Class 6)", "General Science", ["6"], 0.4, ["Classify living things, measure length/motion, and test magnetic properties."], ["Components of Food & Living Diversity", "Exploring Magnets", "Measurement of Length & Motion", "States of Water & Separation Methods"]],
        ["in_ncert_pm_sci_7", "Nutrition, Heat, Acids & Bases, Motion & Light (Class 7)", "General Science", ["7"], 0.45, ["Understand heat transfer, indicators, electric circuits, and lenses/mirrors."], ["Nutrition in Plants & Animals", "Heat & Temperature", "Acids, Bases and Salts", "Electric Current & Light"]],
        ["in_ncert_pm_sci_8", "Crop Production, Microorganisms, Force, Pressure, Sound & Light (Class 8)", "General Science", ["8"], 0.5, ["Analyze force and pressure, combustion, cell/reproduction, and refraction/reflection."], ["Microorganisms: Friend & Foe", "Combustion & Flame", "Force, Pressure & Friction", "Sound, Chemical Effects & Light"]],
      ]),
      mkSubject("in_ncert_pm_sst", "Social Science (Exploring Society: India & Beyond)", "NCERT-SST", "humanities", "mandatory", ["6","7","8"], "https://ncert.nic.in/textbook.php", "NCERT Middle Stage History, Geography, Civics, and Economic Life.", [
        ["in_ncert_pm_sst_6", "India's Past, Landforms, Governance & Economic Activities (Class 6)", "Social Science", ["6"], 0.4, ["Locate continents/oceans, trace early civilizations, and understand local panchayats."], ["Locating Places on Earth", "Early Civilizations & India's Cultural Roots", "Grassroots Democracy & Governance"]],
        ["in_ncert_pm_sst_7", "Medieval India, Environment, Equality & Markets (Class 7)", "Social Science", ["7"], 0.45, ["Analyze medieval kingdoms, atmosphere/hydrosphere, and state government."], ["Medieval Empires & Cultural Synthesis", "Interior of Earth & Atmosphere", "State Government & Markets"]],
        ["in_ncert_pm_sst_8", "Modern Indian History, Resources, Constitution & Judiciary (Class 8)", "Social Science", ["8"], 0.5, ["Evaluate colonial impact, 1857 uprising, natural resources, and Indian Constitution."], ["Colonialism & 1857 Revolt", "Resources, Agriculture & Industries", "The Indian Constitution & Judiciary"]],
      ]),
      mkSubject("in_ncert_pm_sanskrit", "Sanskrit (Deepakam / Ruchira)", "NCERT-SKT", "languages", "elective", ["6","7","8"], "https://ncert.nic.in/textbook.php", "NCERT Third Language Sanskrit grammar, shlokas, and prose for Classes 6–8.", [
        ["in_ncert_pm_skt_1", "Shabdaroop, Dhaturoop & Subhashitani (Classes 6–8)", "Sanskrit", ["6","7","8"], 0.4, ["Decline nouns, conjugate verbs, and translate simple Sanskrit prose."], ["Vibhakti & Shabdaroop", "Lakaar & Dhaturoop", "Subhashitani & Comprehension"]],
      ]),
      mkSubject("in_ncert_pm_ict", "Computer & Coding Foundations (ICT)", "NCERT-ICT", "computing", "elective", ["6","7","8"], "https://ncert.nic.in", "Digital literacy, algorithmic thinking, spreadsheets, and block/Python coding for Middle School.", [
        ["in_ncert_pm_ict_1", "Algorithms, Logic & Python / Scratch Basics (Classes 6–8)", "Computing", ["6","7","8"], 0.4, ["Design flowcharts, loops, and basic Python scripts safely."], ["Digital Safety & Spreadsheets", "Flowcharts & Conditionals", "Loops & Introduction to Python"]],
      ]),
    ],
  };

  // 2. Expand existing CBSE (in_cbse) without modifying its 590 concepts in curriculum-data.js
  const existingCbse = byId.get("in_cbse");
  const cbseExpanded = {
    ...existingCbse,
    grades: [
      { id: "9", label: "Class 9 (Secondary)", shortLabel: "Class 9", stageName: "Secondary", numericGrade: 9, sortOrder: 9 },
      { id: "10", label: "Class 10 (Board Exam)", shortLabel: "Class 10", stageName: "Secondary", numericGrade: 10, sortOrder: 10 },
      { id: "11", label: "Class 11 (Senior Secondary)", shortLabel: "Class 11", stageName: "Senior Secondary", numericGrade: 11, sortOrder: 11 },
      { id: "12", label: "Class 12 (Board Exam)", shortLabel: "Class 12", stageName: "Senior Secondary", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: [
      // Missing subjects for Class 9-10 CBSE
      mkSubject("in_cbse_eng_9_10", "English (Language & Literature)", "CBSE-184", "languages", "mandatory", ["9","10"], "https://cbseacademic.nic.in", "CBSE Class 9–10 English Beehive/Moments and First Flight/Footprints Without Feet, Grammar & Writing.", [
        ["in_cbse_9_eng_1", "Class 9 Reading, Grammar & Beehive/Moments Literature", "English", ["9"], 0.4, ["Analyze prose/poetry from Beehive & Moments and master reported speech and tenses."], ["Determiners, Tenses & Modals", "Subject-Verb Concord & Reported Speech", "Beehive Prose & Poetry", "Moments Supplementary Reader"]],
        ["in_cbse_10_eng_1", "Class 10 First Flight, Footprints Without Feet & Analytical Writing", "English", ["10"], 0.45, ["Write formal letters and analytical paragraphs; analyze First Flight & Footprints texts."], ["Analytical Paragraph & Formal Letters", "First Flight Prose & Poetry", "Footprints Without Feet", "Integrated Grammar Editing"]],
      ]),
      mkSubject("in_cbse_hin_9_10", "Hindi (Course A / Course B)", "CBSE-002", "languages", "mandatory", ["9","10"], "https://cbseacademic.nic.in", "CBSE Class 9–10 Hindi Kshitij/Kritika & Sparsh/Sanchayan with Vyakaran.", [
        ["in_cbse_9_hin_1", "Class 9 Hindi Vyakaran, Gadya & Kavya Khand", "Hindi", ["9"], 0.4, ["Apply Upasarga, Pratyaya, Samas, Alankar, and analyze Kshitij/Sparsh texts."], ["Upasarga, Pratyaya & Samas", "Arth ke Aadhar par Vakya Bhed", "Alankar & Sahitya Pathan"]],
        ["in_cbse_10_hin_1", "Class 10 Hindi Rachna, Padbandh & Board Literature", "Hindi", ["10"], 0.45, ["Identify Vakya Bhed, Vachya, Pad Parichay, Ras/Alankar, and write Anuchhed/Patra."], ["Rachna ke Aadhar par Vakya", "Vachya & Pad Parichay", "Kshitij / Sparsh Board Texts"]],
      ]),
      mkSubject("in_cbse_sst_9", "Social Science", "CBSE-087", "humanities", "mandatory", ["9"], "https://cbseacademic.nic.in", "CBSE Class 9 History, Geography, Political Science (Democratic Politics), and Economics.", [
        ["in_cbse_9_sst_1", "The French Revolution & Socialism in Europe", "History", ["9"], 0.45, ["Trace causes of 1789 French Revolution and rise of European socialism."], ["French Society & 1789 Revolution", "Russian Revolution & 1917", "Nazism and Rise of Hitler"]],
        ["in_cbse_9_sst_2", "India: Size, Location, Physical Features & Drainage", "Geography", ["9"], 0.4, ["Locate physiographic divisions, Himalayan/Peninsular rivers, and monsoon climate."], ["India Size & Location", "Physical Features of India", "Drainage, Climate & Population"]],
        ["in_cbse_9_sst_3", "Constitutional Design, Electoral Politics & Democratic Rights", "Political Science", ["9"], 0.4, ["Explain democratic institutions, elections, and fundamental rights."], ["What is Democracy? Why Democracy?", "Constitutional Design & Electoral Politics", "Working of Institutions & Rights"]],
        ["in_cbse_9_sst_4", "People as Resource, Poverty & Food Security in India", "Economics", ["9"], 0.4, ["Analyze human capital, poverty metrics, and Public Distribution System."], ["The Story of Village Palampur", "People as Resource", "Poverty as a Challenge & Food Security"]],
      ]),
      mkSubject("in_cbse_ca_9_10", "Computer Applications / Information Technology", "CBSE-165", "computing", "elective", ["9","10"], "https://cbseacademic.nic.in", "CBSE Class 9–10 Skill/Elective Computing: Cyber Ethics, HTML, CSS, Office Tools & Python basics.", [
        ["in_cbse_9_ca_1", "Computer Systems, Office Tools & Cyber Safety (Class 9)", "Computer Applications", ["9"], 0.35, ["Understand OS, networking, word processing, spreadsheets, and cyber safety."], ["Basics of Information Technology", "Cyber-safety & Privacy", "Office Productivity Tools"]],
        ["in_cbse_10_ca_1", "Networking, HTML/CSS & Cyber Ethics (Class 10)", "Computer Applications", ["10"], 0.45, ["Build structured web pages in HTML/CSS and explain internet protocols."], ["Internet Protocols & Web Services", "HTML Tables, Forms & Links", "CSS Styling & Cyber Ethics"]],
      ]),
      // Missing subjects for Class 11-12 CBSE
      mkSubject("in_cbse_eng_12", "English Core", "CBSE-301", "languages", "mandatory", ["12"], "https://cbseacademic.nic.in", "CBSE Class 12 English Core (Flamingo, Vistas, Reading & Creative Writing).", [
        ["in_cbse_12_eng_1", "Flamingo Prose & Poetry Analysis", "English Core", ["12"], 0.45, ["Analyze themes, tone, and literary devices in Flamingo prose and poetry."], ["The Last Lesson & Lost Spring", "Deep Water & The Rattrap", "My Mother at Sixty-Six & Keeping Quiet"]],
        ["in_cbse_12_eng_2", "Vistas Supplementary & Board Writing Skills", "English Core", ["12"], 0.45, ["Write notices, formal invitations, job applications, reports, and analyze Vistas."], ["The Third Level & The Tiger King", "On the Face of It", "Notices, Invitations, Reports & Letters"]],
      ]),
      mkSubject("in_cbse_econ_12", "Economics", "CBSE-030", "business_economics", "elective", ["12"], "https://cbseacademic.nic.in", "CBSE Class 12 Introductory Macroeconomics & Indian Economic Development.", [
        ["in_cbse_12_econ_1", "National Income and Related Aggregates", "Macroeconomics", ["12"], 0.55, ["Calculate GDP, GNP, NNP by Value Added, Income, and Expenditure methods."], ["Circular Flow of Income", "GDP & Welfare", "Three Methods of National Income"]],
        ["in_cbse_12_econ_2", "Money, Banking & Determination of Income and Employment", "Macroeconomics", ["12"], 0.55, ["Analyze credit creation, RBI monetary tools, AD-AS equilibrium, and investment multiplier."], ["Money Supply & Credit Creation", "RBI Monetary Policy Tools", "AD-AS & Investment Multiplier"]],
        ["in_cbse_12_econ_3", "Government Budget & Balance of Payments", "Macroeconomics", ["12"], 0.55, ["Classify revenue/capital receipts & deficits and analyze foreign exchange rates."], ["Revenue vs Capital Budget", "Fiscal & Primary Deficit", "Balance of Payments & Forex"]],
        ["in_cbse_12_econ_4", "Indian Economic Development (1947–Present)", "Indian Economy", ["12"], 0.5, ["Evaluate 1991 LPG reforms, human capital, rural development, and sustainable growth."], ["1950–1990 Planning & 1991 Reforms", "Human Capital & Rural Development", "Comparative Development: India, China, Pakistan"]],
      ]),
      mkSubject("in_cbse_hist_12", "History (Themes in Indian History I–III)", "CBSE-027", "humanities", "elective", ["12"], "https://cbseacademic.nic.in", "CBSE Class 12 Ancient, Medieval, and Modern Indian History.", [
        ["in_cbse_12_hist_1", "Bricks, Beads and Bones: The Harappan Civilisation", "Ancient History", ["12"], 0.45, ["Examine Harappan town planning, craft production, trade, and seals."], ["Harappan Urban Planning", "Subsistence & Craft Production", "Decline & Archaeological Discoveries"]],
        ["in_cbse_12_hist_2", "Kings, Farmers, Kinship & Bhakti-Sufi Traditions", "Ancient & Medieval", ["12"], 0.5, ["Analyze Mauryan inscriptions, Gupta polity, and Bhakti-Sufi movements."], ["Mauryan Empire & Ashokan Edicts", "Bhakti & Sufi Saints", "Vijayanagara Empire & Mughal Agrarian Society"]],
        ["in_cbse_12_hist_3", "Colonialism, 1857 Revolt, Mahatma Gandhi & Framing the Constitution", "Modern History", ["12"], 0.55, ["Trace 1857 rebellion, Gandhian mass movements, and Constituent Assembly debates."], ["Rebels and the Raj (1857)", "Mahatma Gandhi & Nationalist Movement", "Framing the Indian Constitution"]],
      ]),
      mkSubject("in_cbse_pol_12", "Political Science", "CBSE-028", "humanities", "elective", ["12"], "https://cbseacademic.nic.in", "CBSE Class 12 Contemporary World Politics & Politics in India Since Independence.", [
        ["in_cbse_12_pol_1", "End of Bipolarity, Alternative Centres of Power & UN", "World Politics", ["12"], 0.5, ["Analyze USSR disintegration, EU/ASEAN/China rise, and UN reform."], ["Disintegration of Soviet Union", "ASEAN, EU & China", "UN & Contemporary Security"]],
        ["in_cbse_12_pol_2", "Nation Building, Planned Development & Democratic Resurgence in India", "Indian Politics", ["12"], 0.5, ["Evaluate integration of princely states, 1975 Emergency, and coalition politics."], ["Challenges of Nation Building", "Crisis of Democratic Order", "Regional Aspirations & Coalition Era"]],
      ]),
      mkSubject("in_cbse_pe_12", "Physical Education", "CBSE-048", "health_pe", "elective", ["12"], "https://cbseacademic.nic.in", "CBSE Class 12 Management of Sporting Events, Yoga, Biomechanics, Psychology & Training.", [
        ["in_cbse_12_pe_1", "Management of Sporting Events, Children & Women in Sports", "Physical Education", ["12"], 0.4, ["Design knockout/league fixtures and address postural/nutritional health."], ["Knockout & League Fixtures", "Yoga & Lifestyle Disease Prevention", "Biomechanics, Kinesiology & Sports Training"]],
      ]),
      mkSubject("in_cbse_art_11_12", "Fine Arts / Painting", "CBSE-049", "arts", "elective", ["11","12"], "https://cbseacademic.nic.in", "CBSE Class 11–12 Miniature Schools, Pahari, Mughal, Deccan & Modern Indian Art.", [
        ["in_cbse_12_art_1", "Rajasthani, Pahari, Mughal & Bengal School of Painting", "Fine Arts", ["11","12"], 0.4, ["Analyze Indian art traditions from Ajanta/Miniature schools to Modern Indian artists."], ["Prehistoric & Ajanta Art", "Rajasthani, Pahari & Mughal Schools", "Bengal School & National Flag Evolution"]],
      ]),
    ],
  };

  // 3. Expand Maharashtra Board (in_maharashtra)
  const existingMh = byId.get("in_maharashtra");
  const mhExpanded = {
    ...existingMh,
    grades: [
      { id: "9", label: "Standard 9", shortLabel: "Std 9", stageName: "Secondary", numericGrade: 9, sortOrder: 9 },
      { id: "10", label: "Standard 10 (SSC Board)", shortLabel: "Std 10", stageName: "Secondary", numericGrade: 10, sortOrder: 10 },
      { id: "11", label: "Standard 11 (FYJC)", shortLabel: "Std 11", stageName: "Higher Secondary", numericGrade: 11, sortOrder: 11 },
      { id: "12", label: "Standard 12 (HSC Board)", shortLabel: "Std 12", stageName: "Higher Secondary", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: [
      mkSubject("in_mh_eng_9_10", "English (Kumarbharati)", "MSBSHSE-ENG", "languages", "mandatory", ["9","10"], "https://mahahsscboard.in", "Maharashtra State Board Std 9–10 English prose, poetry, grammar, and writing skills.", [
        ["in_mh_9_eng_1", "Std 9 Kumarbharati Prose, Poetry & Language Study", "English", ["9"], 0.4, ["Master appreciation of poems, unseen passages, and grammar transformations."], ["Prose Comprehension & Appreciation", "Figures of Speech & Grammar", "Letter, Dialogue & Report Writing"]],
        ["in_mh_10_eng_1", "Std 10 SSC Kumarbharati Board Reading & Writing", "English", ["10"], 0.45, ["Analyze SSC texts, draft speeches, news reports, and expansion of ideas."], ["Language Study & Grammar", "Poetry Appreciation", "Expansion of Idea & Speech Writing"]],
      ]),
      mkSubject("in_mh_mar_9_10", "Marathi (Aksharbharati / Kumarbharati)", "MSBSHSE-MAR", "languages", "mandatory", ["9","10"], "https://mahahsscboard.in", "Maharashtra State Board Std 9–10 Marathi Gadya, Padya, Sthoolvachan & Vyakaran.", [
        ["in_mh_9_mar_1", "Std 9 Marathi Vyakaran, Gadya & Padya", "Marathi", ["9"], 0.4, ["Apply Vakprachar, Samas, Vritta, and write Patra/Saransh."], ["Vakya Prakar & Samas", "Padya Rasagrahan", "Patra & Nibandh Lekhan"]],
        ["in_mh_10_mar_1", "Std 10 SSC Marathi Aksharbharati", "Marathi", ["10"], 0.45, ["Analyze SSC Gadya/Padya/Sthoolvachan and Upayojit Lekhan."], ["Vyakaran & Bhashabhyas", "Sthoolvachan", "Upayojit Lekhan (Batmi, Jahirat, Katha)"]],
      ]),
      mkSubject("in_mh_hin_9_10", "Hindi (Lokbharati / Lokvani)", "MSBSHSE-HIN", "languages", "mandatory", ["9","10"], "https://mahahsscboard.in", "Maharashtra State Board Std 9–10 Hindi Lokbharati prose, poetry, and Vyakaran.", [
        ["in_mh_9_10_hin_1", "Std 9–10 Hindi Lokbharati Vyakaran & Rachna", "Hindi", ["9","10"], 0.45, ["Analyze Hindi lessons and compose Patra, Gadyakalan, and Vrittant Lekhan."], ["Sandhi, Kaal & Avyay", "Muhavare & Vakya Shuddhikaran", "Upayojit Lekhan"]],
      ]),
      mkSubject("in_mh_eng_11_12", "English (Yuvakbharati)", "MSBSHSE-HSC-ENG", "languages", "mandatory", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Std 11–12 Compulsory English Yuvakbharati including Novel genre.", [
        ["in_mh_11_eng_1", "Std 11 Yuvakbharati Prose, Poetry & Drama", "English", ["11"], 0.45, ["Analyze HSC Std 11 prose, poetry, and history of English drama."], ["Prose & Unseen Summary", "Poetry Appreciation", "History of English Drama & E-mail/Blog Writing"]],
        ["in_mh_12_eng_1", "Std 12 HSC Yuvakbharati Prose, Poetry & Novel", "English", ["12"], 0.5, ["Analyze HSC Board prose, mind-mapping, and Section IV Literary Genre (Novel)."], ["Board Prose & Mind Mapping", "Poetic Devices & Appreciation", "History of Novel & To Sir With Love"]],
      ]),
      mkSubject("in_mh_bk_11_12", "Book-Keeping and Accountancy", "MSBSHSE-BK", "business_economics", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Commerce Book-Keeping & Accountancy (Std 11–12).", [
        ["in_mh_11_bk_1", "Journal, Ledger, Subsidiary Books & Final Accounts (Std 11)", "Accountancy", ["11"], 0.45, ["Record double-entry transactions, BRS, and sole proprietor final accounts."], ["Double Entry & Journal", "Ledger, Cash Book & BRS", "Depreciation & Final Accounts"]],
        ["in_mh_12_bk_1", "Partnership Final Accounts, NPO, Admission/Retirement & Dissolution (Std 12)", "Accountancy", ["12"], 0.55, ["Prepare Partnership Final Accounts, NPO accounts, Bills of Exchange & Company Accounts."], ["Partnership Final Accounts & NPO", "Admission, Retirement & Death of Partner", "Dissolution, Bills of Exchange & Issue of Shares"]],
      ], "Commerce"),
      mkSubject("in_mh_ocm_11_12", "Organisation of Commerce and Management (OCM)", "MSBSHSE-OCM", "business_economics", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Commerce business organisations, management principles, and marketing.", [
        ["in_mh_11_ocm_1", "Forms of Business Organisation & Trade (Std 11)", "Commerce", ["11"], 0.4, ["Compare sole proprietorship, partnership, joint stock company, and internal/external trade."], ["Business, Profession & Employment", "Forms of Business Organisation", "Internal & International Trade"]],
        ["in_mh_12_ocm_1", "Principles & Functions of Management, Entrepreneurship & Marketing (Std 12)", "Management", ["12"], 0.5, ["Apply Fayol's principles, POSDCORB, consumer protection, and 7Ps of marketing."], ["Principles & Functions of Management", "Business Services & Emerging Modes", "Consumer Protection & Marketing"]],
      ], "Commerce"),
      mkSubject("in_mh_econ_11_12", "Economics", "MSBSHSE-ECON", "business_economics", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Std 11 Indian Economy & Std 12 Micro and Macroeconomics.", [
        ["in_mh_11_econ_1", "Basic Concepts, Money, Partition Values & Indian Economy (Std 11)", "Economics", ["11"], 0.45, ["Analyze quartiles/deciles, rural development, and economic planning in India."], ["Basic Economic Concepts & Money", "Partition Values (Quartiles/Percentiles)", "Maharashtra & Indian Economic Policy"]],
        ["in_mh_12_econ_1", "Microeconomics: Utility, Demand, Elasticity, Supply & Market Forms (Std 12)", "Microeconomics", ["12"], 0.55, ["Analyze Diminishing Marginal Utility, Elasticity of Demand, and Perfect/Monopoly markets."], ["Law of DMU & Demand Analysis", "Elasticity of Demand & Supply", "Index Numbers, National Income & Public Finance"]],
      ], "Commerce & Humanities"),
      mkSubject("in_mh_sp_11_12", "Secretarial Practice (SP)", "MSBSHSE-SP", "business_economics", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC corporate law, company secretary duties, shares, debentures, and correspondence.", [
        ["in_mh_11_sp_1", "Company Formation, Documents & Correspondence (Std 11)", "Secretarial Practice", ["11"], 0.45, ["Draft Memorandum/Articles of Association and company director correspondence."], ["Role of Company Secretary", "Memorandum & Articles of Association", "Meetings & Correspondence"]],
        ["in_mh_12_sp_1", "Corporate Finance, Issue of Shares, Debentures & Depository System (Std 12)", "Corporate Finance", ["12"], 0.5, ["Explain share capital, allotment, dividend/interest, and stock exchange procedures."], ["Sources of Corporate Finance", "Issue of Shares & Debentures", "Depository System & Financial Markets"]],
      ], "Commerce"),
      mkSubject("in_mh_it_11_12", "Information Technology (IT)", "MSBSHSE-IT", "computing", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC IT for Science, Commerce & Arts: HTML5, CSS, JavaScript, DBMS, ERP & Tally.", [
        ["in_mh_11_it_1", "HTML5, Client-Side Scripting, DBMS & Cyber Law (Std 11)", "IT", ["11"], 0.45, ["Build HTML5 forms, relational tables in SQL/LibreOffice Base, and understand cyber laws."], ["Basics of IT & Linux/DBMS", "Impressive Web Designing (HTML5)", "Cyber Law & Ethics"]],
        ["in_mh_12_it_1", "Advanced Web Designing, SEO, E-Commerce, JavaScript & PHP (Std 12)", "IT", ["12"], 0.5, ["Implement CSS3, JavaScript DOM validation, SEO audits, and server-side PHP."], ["Advanced Web Designing & CSS", "SEO & E-Commerce Governance", "JavaScript & Server-Side Scripting (PHP)"]],
      ]),
      mkSubject("in_mh_hist_11_12", "History", "MSBSHSE-HIST", "humanities", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC History (Std 11 Ancient/Medieval Maharashtra & Std 12 Renaissance to Decolonization).", [
        ["in_mh_11_hist_1", "Ancient & Medieval India and Maharashtra (Std 11)", "History", ["11"], 0.45, ["Study Janapadas, Satavahanas, Rashtrakutas, and Maratha administration."], ["First Farmers & Harappan Cities", "Vedic to Mauryan & Satavahana Era", "Chhatrapati Shivaji Maharaj & Swarajya"]],
        ["in_mh_12_hist_1", "Renaissance, Colonialism, Social Reform & World Wars (Std 12)", "History", ["12"], 0.5, ["Trace European colonialism in India, Maharashtra social reformers, and Cold War."], ["European Renaissance & Colonialism", "India's Freedom Struggle & Social Reform", "World Wars, Decolonization & Cold War"]],
      ], "Arts & Humanities"),
      mkSubject("in_mh_pol_11_12", "Political Science", "MSBSHSE-POL", "humanities", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Political Science: State, Liberty, Constitution, and Global Governance.", [
        ["in_mh_11_pol_1", "The State, Liberty, Equality, Constitution & Executive (Std 11)", "Political Science", ["11"], 0.45, ["Define state sovereignty, justice, Indian judiciary, and public administration."], ["State, Nation & Liberty", "Indian Constitution & Legislature", "Executive, Judiciary & Public Administration"]],
        ["in_mh_12_pol_1", "World After 1991, Globalization, India & World Peace (Std 12)", "Political Science", ["12"], 0.5, ["Analyze post-Cold War multipolarity, national integration, and India's foreign policy."], ["World Since 1991 & Globalization", "Contemporary Challenges & National Integration", "India and the World"]],
      ], "Arts & Humanities"),
      mkSubject("in_mh_geog_11_12", "Geography", "MSBSHSE-GEOG", "humanities", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Physical Geography (Std 11) and Human & Economic Geography (Std 12).", [
        ["in_mh_11_geog_1", "Earth Movements, Weathering, Climate & Biomes (Std 11)", "Geography", ["11"], 0.45, ["Explain plate tectonics, agents of erosion, global winds, and ocean currents."], ["Earth Movements & Weathering", "Climatic Regions & Biomes", "Ocean Resources & Disaster Management"]],
        ["in_mh_12_geog_1", "Population, Land Use, Primary/Secondary/Tertiary Activities & Trade (Std 12)", "Geography", ["12"], 0.5, ["Analyze demographic transition, agriculture, industrial location, and global trade."], ["Population & Human Settlements", "Primary, Secondary & Tertiary Activities", "Transport, Trade & Regional Geography"]],
      ], "Arts & Science"),
      mkSubject("in_mh_psych_11_12", "Psychology", "MSBSHSE-PSY", "humanities", "elective", ["11","12"], "https://mahahsscboard.in", "Maharashtra HSC Psychology: Brain, Memory, Intelligence, Personality & Mental Health.", [
        ["in_mh_11_12_psych_1", "Foundations of Psychology, Intelligence, Personality & Stress (Std 11–12)", "Psychology", ["11","12"], 0.45, ["Explain research methods, memory models, IQ testing, Big Five, and psychological disorders."], ["Story of Psychology & Brain Behavior", "Intelligence & Personality", "Emotions, Stress Management & Psychological Disorders"]],
      ], "Arts & Humanities"),
    ],
  };

  // 4. Expand CISCE (in_cisce) preserving existing 4 subjects & chapters
  const existingCisce = byId.get("in_cisce");
  const cisceChaptersMap = new Map((existingCisce?.subjects || []).map((s) => [s.id, s]));
  const tagExisting = (subjId, gradeIds, req = "elective") => {
    const s = cisceChaptersMap.get(subjId);
    if (!s) return null;
    return {
      ...s,
      requirement: req,
      gradeIds,
      chapters: (s.chapters || []).map((ch) => ({ ...ch, gradeIds })),
    };
  };

  const cisceExpanded = {
    ...existingCisce,
    grades: [
      { id: "9", label: "Class 9 (ICSE)", shortLabel: "Class 9", stageName: "ICSE", numericGrade: 9, sortOrder: 9 },
      { id: "10", label: "Class 10 (ICSE Board)", shortLabel: "Class 10", stageName: "ICSE", numericGrade: 10, sortOrder: 10 },
      { id: "11", label: "Class 11 (ISC)", shortLabel: "Class 11", stageName: "ISC", numericGrade: 11, sortOrder: 11 },
      { id: "12", label: "Class 12 (ISC Board)", shortLabel: "Class 12", stageName: "ISC", numericGrade: 12, sortOrder: 12 },
    ],
    subjects: [
      tagExisting("in_icse_physics_10", ["9","10"], "elective"),
      tagExisting("in_icse_maths_10", ["9","10"], "elective"),
      tagExisting("in_isc_physics_12", ["11","12"], "elective"),
      tagExisting("in_isc_maths_12", ["11","12"], "elective"),
      mkSubject("in_cisce_english", "English (Language & Literature)", "CISCE-ENG", "languages", "mandatory", ["9","10","11","12"], "https://cisce.org", "CISCE compulsory English Paper 1 (Language) & Paper 2 (Literature: Shakespeare, Prose, Poetry).", [
        ["in_icse_eng_1", "ICSE English Language: Essays, Letters, Precis & Grammar (Classes 9–10)", "English", ["9","10"], 0.45, ["Compose narrative/argumentative essays, formal/informal letters, and transformation of sentences."], ["Composition & Directed Writing", "Comprehension & Summary", "Functional Grammar"]],
        ["in_icse_eng_2", "ICSE Literature in English: Julius Caesar & Treasure Chest (Classes 9–10)", "Literature", ["9","10"], 0.45, ["Analyze Shakespearean drama, short stories, and poems for ICSE."], ["Julius Caesar (Acts I–V)", "Treasure Chest Short Stories", "Treasure Chest Poems"]],
        ["in_isc_eng_1", "ISC English Language & Literature: Macbeth & Prism/Rhapsody (Classes 11–12)", "English", ["11","12"], 0.55, ["Analyze Macbeth, ISC short stories, and directed/proposal writing."], ["Proposal Writing & Directed Writing", "Macbeth Drama Analysis", "Prism Stories & Rhapsody Poetry"]],
      ]),
      mkSubject("in_cisce_hindi", "Hindi (Second Language)", "CISCE-HIN", "languages", "mandatory", ["9","10"], "https://cisce.org", "ICSE compulsory Second Language Hindi (Sahitya Sagar / Ekanki Sanchay & Vyakaran).", [
        ["in_icse_hin_1", "ICSE Hindi Vyakaran, Sahitya Sagar & Ekanki Sanchay (Classes 9–10)", "Hindi", ["9","10"], 0.45, ["Write Nibandh/Patra, apply Vyakaran, and analyze Sahitya Sagar texts."], ["Nibandh & Patra Lekhan", "Vyakaran & Muhavare", "Sahitya Sagar & Ekanki Sanchay"]],
      ]),
      mkSubject("in_cisce_chem", "Chemistry", "CISCE-CHEM", "sciences", "elective", ["9","10","11","12"], "https://cisce.org", "ICSE Chemistry (Classes 9–10) & ISC Chemistry (Classes 11–12).", [
        ["in_icse_chem_1", "Periodic Table, Chemical Bonding, Acids, Bases & Salts (Classes 9–10)", "Chemistry", ["9","10"], 0.5, ["Explain periodic trends, ionic/covalent bonding, and salt preparation."], ["Periodic Properties", "Chemical Bonding", "Acids, Bases and Salts"]],
        ["in_icse_chem_2", "Mole Concept, Electrolysis, Metallurgy & Organic Chemistry (Class 10)", "Chemistry", ["10"], 0.55, ["Solve stoichiometry problems, electrolysis equations, and IUPAC nomenclature."], ["Mole Concept & Stoichiometry", "Electrolysis & Metallurgy", "Study of Compounds (HCl, NH3, HNO3, H2SO4) & Organic Chemistry"]],
        ["in_isc_chem_1", "Solutions, Electrochemistry, Chemical Kinetics, d/f-Block & Biomolecules (Classes 11–12)", "Chemistry", ["11","12"], 0.65, ["Apply Raoult's Law, Nernst equation, rate laws, and organic reaction mechanisms."], ["Solutions & Colligative Properties", "Electrochemistry & Kinetics", "Coordination Compounds & Organic Synthesis"]],
      ]),
      mkSubject("in_cisce_bio", "Biology", "CISCE-BIO", "sciences", "elective", ["9","10","11","12"], "https://cisce.org", "ICSE Biology (Classes 9–10) & ISC Biology (Classes 11–12).", [
        ["in_icse_bio_1", "Cell Division, Genetics, Plant Physiology & Human Anatomy (Classes 9–10)", "Biology", ["9","10"], 0.5, ["Explain mitosis/meiosis, Mendel's laws, transpiration, photosynthesis, and nervous/endocrine systems."], ["Cell Cycle & Genetics", "Absorption, Transpiration & Photosynthesis", "Circulatory, Excretory, Nervous & Reproductive Systems"]],
        ["in_isc_bio_1", "Reproduction, Molecular Inheritance, Biotechnology & Ecology (Classes 11–12)", "Biology", ["11","12"], 0.6, ["Analyze DNA replication, recombinant DNA technology, and ecosystem dynamics."], ["Reproduction & Human Genetics", "Molecular Basis of Inheritance", "Biotechnology & Ecology"]],
      ]),
      mkSubject("in_cisce_hist_civ", "History & Civics / Political Science", "CISCE-HC", "humanities", "mandatory", ["9","10","11","12"], "https://cisce.org", "ICSE Compulsory History & Civics (9–10) and ISC History / Political Science (11–12).", [
        ["in_icse_hc_1", "The Union Parliament, Executive & Judiciary (Classes 9–10)", "Civics", ["9","10"], 0.45, ["Explain Lok Sabha/Rajya Sabha powers, President, Prime Minister, and Supreme Court."], ["The Union Parliament", "The Union Executive", "The Supreme Court & High Courts"]],
        ["in_icse_hc_2", "First War of Independence 1857, Indian National Movement & Contemporary World (Classes 9–10)", "History", ["9","10"], 0.5, ["Trace 1857 to 1947 freedom movement, WWI/WWII, and UN."], ["1857 Revolt & Gandhian Era", "World Wars & Rise of Dictatorships", "United Nations & Non-Aligned Movement"]],
        ["in_isc_hist_1", "ISC Modern Indian & World History (Classes 11–12)", "History", ["11","12"], 0.55, ["Analyze decolonization, Cold War, and post-independence India."], ["Indian Independence & Consolidation", "World War II & Cold War", "Decolonization in Asia & Africa"]],
      ]),
      mkSubject("in_cisce_geog", "Geography", "CISCE-GEOG", "humanities", "mandatory", ["9","10","11","12"], "https://cisce.org", "ICSE Compulsory Geography (Topographical Maps, Climate, Soil, Industries) & ISC Geography.", [
        ["in_icse_geog_1", "Topographical Maps, Climate of India, Soils, Natural Vegetation & Water Resources", "Geography", ["9","10"], 0.45, ["Read 4-figure/6-figure grid references and analyze Indian monsoons and soil types."], ["Interpretation of Topographical Maps", "Climate & Soils of India", "Natural Vegetation, Water, Minerals & Industries"]],
        ["in_isc_geog_1", "ISC Physical & Regional Economic Geography of India (Classes 11–12)", "Geography", ["11","12"], 0.55, ["Analyze Indian physiography, agriculture, infrastructure, and planning regions."], ["Physiography & Demographic Structure", "Resources, Transport & Regional Development"]],
      ]),
      mkSubject("in_cisce_cs", "Computer Applications / Computer Science", "CISCE-CS", "computing", "elective", ["9","10","11","12"], "https://cisce.org", "ICSE Java OOP (Classes 9–10) & ISC Data Structures, Boolean Algebra & Java Recursion (Classes 11–12).", [
        ["in_icse_cs_1", "Object-Oriented Programming in Java, Classes, Arrays & Strings (Classes 9–10)", "Computer Applications", ["9","10"], 0.5, ["Write Java programs using constructors, method overloading, arrays, and string manipulation."], ["Introduction to OOP & Java", "Conditional & Iterative Constructs", "User-Defined Methods, Constructors, Arrays & Strings"]],
        ["in_isc_cs_1", "Boolean Algebra, Propositional Logic, Recursion & Data Structures (Classes 11–12)", "Computer Science", ["11","12"], 0.65, ["Simplify K-maps, write recursive Java methods, and implement stacks, queues & trees."], ["Boolean Algebra & K-Maps", "Recursion & Complexity", "Stacks, Queues, Linked Lists & Binary Trees"]],
      ]),
      mkSubject("in_cisce_comm", "Economics, Commercial Studies & Accounts", "CISCE-COM", "business_economics", "elective", ["9","10","11","12"], "https://cisce.org", "ICSE Economics/Commercial Studies (9–10) and ISC Accountancy, Commerce & Economics (11–12).", [
        ["in_icse_comm_1", "ICSE Commercial Studies & Elementary Economics (Classes 9–10)", "Commerce", ["9","10"], 0.45, ["Explain demand/supply, banking, final accounts, and consumer awareness."], ["Stakeholders, Marketing & Advertising", "Banking, Capital Markets & Final Accounts", "Demand, Supply & Inflation"]],
        ["in_isc_acc_1", "ISC Accountancy: Partnership, Company Accounts & Cash Flow Statement (Classes 11–12)", "Accountancy", ["11","12"], 0.6, ["Prepare partnership reconstitution, share/debenture accounts, financial ratios, and cash flows."], ["Partnership & Goodwill Valuation", "Company Issue of Shares & Debentures", "Financial Statement Analysis & Cash Flow"]],
        ["in_isc_econ_1", "ISC Microeconomics, Macroeconomics, Money & National Income (Classes 11–12)", "Economics", ["11","12"], 0.55, ["Analyze indifference curves, market structures, fiscal policy, and national income."], ["Theory of Consumer Behaviour & Cost", "Market Forms & Factor Pricing", "Money, Banking, Fiscal Policy & National Income"]],
      ]),
      mkSubject("in_cisce_evs", "Environmental Science", "CISCE-EVS", "sciences", "elective", ["9","10","11","12"], "https://cisce.org", "ICSE & ISC Environmental Science: biodiversity, pollution control, sustainable agriculture & energy.", [
        ["in_cisce_evs_1", "Biodiversity Conservation, Pollution Control & Sustainable Development", "Environmental Science", ["9","10","11","12"], 0.45, ["Evaluate air/water/soil pollution mitigation, EIA, and renewable energy."], ["Biodiversity & Conservation", "Air, Water & Waste Management", "Sustainable Agriculture & Energy"]],
      ]),
    ].filter(Boolean),
  };

  const result = [];
  if (byId.has("in_cbse")) result.push(cbseExpanded);
  result.push(ncertPrimaryMiddle);
  if (byId.has("in_maharashtra")) result.push(mhExpanded);
  if (byId.has("in_cisce")) result.push(cisceExpanded);
  for (const id of ["in_jee_main", "in_jee_advanced", "in_neet"]) {
    if (byId.has(id)) result.push(byId.get(id));
  }
  return result;
}
