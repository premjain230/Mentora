/**
 * GENERATED FILE — Do not hand-edit. Run: node tools/sync-curriculum.mjs
 * Canonical Curriculum & Academic Options for Learning Allied Global Learning OS.
 */

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
  region: string;
  defaultTrack: string;
  defaultLocale: string;
}

export interface TrackOption {
  id: string;
  countryCode: string;
  name: string;
  shortName: string;
  description: string;
  defaultGrade: string;
}

export interface GradeOption {
  id: string;
  label: string;
}

export interface GoalOption {
  id: string;
  title: string;
  description: string;
  badge: string;
}

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  {
    "code": "IN",
    "name": "India",
    "flag": "🇮🇳",
    "region": "South Asia",
    "defaultTrack": "in_cbse",
    "defaultLocale": "en-IN"
  },
  {
    "code": "US",
    "name": "United States",
    "flag": "🇺🇸",
    "region": "North America",
    "defaultTrack": "us_ap",
    "defaultLocale": "en-US"
  },
  {
    "code": "GB",
    "name": "United Kingdom",
    "flag": "🇬🇧",
    "region": "Europe",
    "defaultTrack": "gb_gcse",
    "defaultLocale": "en-GB"
  },
  {
    "code": "CA",
    "name": "Canada",
    "flag": "🇨🇦",
    "region": "North America",
    "defaultTrack": "ca_ontario",
    "defaultLocale": "en-CA"
  },
  {
    "code": "AU",
    "name": "Australia",
    "flag": "🇦🇺",
    "region": "Oceania",
    "defaultTrack": "au_vce",
    "defaultLocale": "en-AU"
  },
  {
    "code": "NZ",
    "name": "New Zealand",
    "flag": "🇳🇿",
    "region": "Oceania",
    "defaultTrack": "nz_ncea",
    "defaultLocale": "en-NZ"
  },
  {
    "code": "SG",
    "name": "Singapore",
    "flag": "🇸🇬",
    "region": "Southeast Asia",
    "defaultTrack": "sg_secondary",
    "defaultLocale": "en-SG"
  },
  {
    "code": "AE",
    "name": "United Arab Emirates",
    "flag": "🇦🇪",
    "region": "Middle East",
    "defaultTrack": "ae_moe_national",
    "defaultLocale": "en-AE"
  },
  {
    "code": "SA",
    "name": "Saudi Arabia",
    "flag": "🇸🇦",
    "region": "Middle East",
    "defaultTrack": "sa_moe_masarat",
    "defaultLocale": "en-SA"
  },
  {
    "code": "MY",
    "name": "Malaysia",
    "flag": "🇲🇾",
    "region": "Southeast Asia",
    "defaultTrack": "my_kpm_spm",
    "defaultLocale": "en-MY"
  },
  {
    "code": "PK",
    "name": "Pakistan",
    "flag": "🇵🇰",
    "region": "South Asia",
    "defaultTrack": "pk_fbise",
    "defaultLocale": "en-PK"
  },
  {
    "code": "BD",
    "name": "Bangladesh",
    "flag": "🇧🇩",
    "region": "South Asia",
    "defaultTrack": "bd_nctb",
    "defaultLocale": "en-BD"
  },
  {
    "code": "ZA",
    "name": "South Africa",
    "flag": "🇿🇦",
    "region": "Africa",
    "defaultTrack": "za_caps",
    "defaultLocale": "en-ZA"
  },
  {
    "code": "NG",
    "name": "Nigeria",
    "flag": "🇳🇬",
    "region": "Africa",
    "defaultTrack": "ng_waec_nerdc",
    "defaultLocale": "en-NG"
  },
  {
    "code": "IE",
    "name": "Ireland",
    "flag": "🇮🇪",
    "region": "Europe",
    "defaultTrack": "ie_leaving_cert",
    "defaultLocale": "en-IE"
  }
];

export const TRACK_OPTIONS_BY_COUNTRY: Record<string, TrackOption[]> = {
  "IN": [
    {
      "id": "in_cbse",
      "countryCode": "IN",
      "name": "Central Board of Secondary Education (CBSE)",
      "shortName": "CBSE",
      "description": "National syllabus adhering to NCERT 2026–27 rationalized framework for Classes 9–12.",
      "defaultGrade": "Class 12 (Board Exam)"
    },
    {
      "id": "in_ncert_primary_middle",
      "countryCode": "IN",
      "name": "NCERT / CBSE Primary & Middle Stage (Classes 1–8)",
      "shortName": "CBSE / NCERT (Classes 1–8)",
      "description": "NEP 2020 / NCF-SE 2023 NCERT curriculum for Foundational (1–2), Preparatory (3–5), and Middle (6–8) stages.",
      "defaultGrade": "Class 8 (Middle)"
    },
    {
      "id": "in_maharashtra",
      "countryCode": "IN",
      "name": "Maharashtra State Board (MSBSHSE / Balbharati)",
      "shortName": "Maharashtra State Board",
      "description": "State curriculum by MSBSHSE and Balbharati for Secondary (Std. 9–10) and Higher Secondary (Std. 11–12).",
      "defaultGrade": "Standard 12 (HSC Board)"
    },
    {
      "id": "in_cisce",
      "countryCode": "IN",
      "name": "Council for the Indian School Certificate Examinations (CISCE)",
      "shortName": "ICSE / ISC",
      "description": "ICSE (Classes 9–10) and ISC (Classes 11–12) comprehensive syllabus with extensive English and Science focus.",
      "defaultGrade": "Class 12 (ISC Board)"
    },
    {
      "id": "in_jee_main",
      "countryCode": "IN",
      "name": "Joint Entrance Examination (JEE Main)",
      "shortName": "JEE Main",
      "description": "NTA competitive engineering entrance syllabus covering Physics, Chemistry, and Mathematics.",
      "defaultGrade": "All Levels"
    },
    {
      "id": "in_jee_advanced",
      "countryCode": "IN",
      "name": "Joint Entrance Examination Advanced (JEE Advanced)",
      "shortName": "JEE Advanced",
      "description": "IIT engineering entrance test syllabus with multi-concept analytical depth and variable marking schemes.",
      "defaultGrade": "All Levels"
    },
    {
      "id": "in_neet",
      "countryCode": "IN",
      "name": "National Eligibility cum Entrance Test (NEET-UG)",
      "shortName": "NEET-UG",
      "description": "NMC / NTA medical entrance syllabus covering Physics, Chemistry, Botany, and Zoology.",
      "defaultGrade": "All Levels"
    }
  ],
  "US": [
    {
      "id": "us_ap",
      "countryCode": "US",
      "name": "College Board Advanced Placement (AP)",
      "shortName": "AP Courses",
      "description": "College Board Advanced Placement courses and exams for high school students earning college credit.",
      "defaultGrade": "All Levels"
    },
    {
      "id": "us_ccss_ngss",
      "countryCode": "US",
      "name": "US High School Standards (CCSS & NGSS)",
      "shortName": "Common Core & NGSS",
      "description": "Common Core State Standards for Mathematics/ELA and Next Generation Science Standards for High School.",
      "defaultGrade": "Grade 12 (Senior)"
    },
    {
      "id": "us_sat",
      "countryCode": "US",
      "name": "College Board SAT Prep",
      "shortName": "Digital SAT",
      "description": "Digital SAT Suite covering Reading & Writing and Math modules with adaptive multistage testing.",
      "defaultGrade": "All Levels"
    }
  ],
  "GB": [
    {
      "id": "gb_national_ks1_ks3",
      "countryCode": "GB",
      "name": "England National Curriculum (Primary KS1–KS2 & KS3)",
      "shortName": "National Curriculum (Y1–Y9)",
      "description": "Department for Education statutory National Curriculum for Key Stages 1–2 (Years 1–6) and Key Stage 3 (Years 7–9).",
      "defaultGrade": "Year 9 (Key Stage 3)"
    },
    {
      "id": "gb_gcse",
      "countryCode": "GB",
      "name": "England GCSE (AQA / Edexcel / OCR)",
      "shortName": "GCSE (England)",
      "description": "General Certificate of Secondary Education for Key Stage 4 (Years 10–11) graded 9 to 1.",
      "defaultGrade": "Year 11 (GCSE Exam Year)"
    },
    {
      "id": "gb_alevel",
      "countryCode": "GB",
      "name": "England GCE A-Levels (AQA / Edexcel / OCR)",
      "shortName": "A-Levels (England)",
      "description": "General Certificate of Education Advanced Level qualifications for Sixth Form (Years 12–13).",
      "defaultGrade": "Year 13 (A-Level Final Year)"
    },
    {
      "id": "gb_scotland_sqa",
      "countryCode": "GB",
      "name": "Scotland SQA (Curriculum for Excellence)",
      "shortName": "Scottish Highers & Nat 5",
      "description": "Scottish Qualifications Authority National 5 and Higher qualifications under CfE.",
      "defaultGrade": "S5/S6 — Higher & Advanced Higher"
    }
  ],
  "CA": [
    {
      "id": "ca_ontario",
      "countryCode": "CA",
      "name": "Ontario Ministry of Education (OSSD)",
      "shortName": "Ontario Curriculum",
      "description": "Ontario Secondary School Diploma (OSSD) Grades 9–12 provincial courses and curriculum strands.",
      "defaultGrade": "Grade 12 (4U / 4M OSSD)"
    },
    {
      "id": "ca_bc",
      "countryCode": "CA",
      "name": "British Columbia Ministry of Education",
      "shortName": "BC Curriculum",
      "description": "British Columbia K–12 Curriculum focused on Core Competencies, Big Ideas, and Curricular Competencies.",
      "defaultGrade": "Grade 12 (Dogwood Final)"
    }
  ],
  "AU": [
    {
      "id": "au_acara",
      "countryCode": "AU",
      "name": "Australian Curriculum v9.0 (ACARA)",
      "shortName": "Australian Curriculum",
      "description": "National curriculum framework for Foundation to Year 10 developed by ACARA.",
      "defaultGrade": "Year 10"
    },
    {
      "id": "au_vce",
      "countryCode": "AU",
      "name": "Victorian Certificate of Education (VCAA VCE)",
      "shortName": "VCE (Victoria)",
      "description": "Victorian Certificate of Education Units 1 to 4 senior secondary study designs.",
      "defaultGrade": "Year 12 (VCE Units 3 & 4 ATAR)"
    },
    {
      "id": "au_nsw_hsc",
      "countryCode": "AU",
      "name": "NSW Higher School Certificate (NESA HSC)",
      "shortName": "NSW HSC",
      "description": "New South Wales Education Standards Authority (NESA) Preliminary & HSC courses.",
      "defaultGrade": "Year 12 (HSC Exam Year)"
    }
  ],
  "NZ": [
    {
      "id": "nz_te_mataiaho",
      "countryCode": "NZ",
      "name": "New Zealand Curriculum (Te Mātaiaho Years 1–10)",
      "shortName": "Te Mātaiaho (Years 1–10)",
      "description": "Refreshed New Zealand Curriculum (Te Mātaiaho) across all 8 Learning Areas for Primary & Junior Secondary (Years 1–10).",
      "defaultGrade": "Year 10 (NCEA Prep)"
    },
    {
      "id": "nz_ncea",
      "countryCode": "NZ",
      "name": "New Zealand NZQA & Te Mātaiaho (NCEA)",
      "shortName": "NZQA NCEA",
      "description": "National Certificate of Educational Achievement Levels 1, 2, and 3 aligned to Te Mātaiaho.",
      "defaultGrade": "NCEA Level 3 (Year 13 & UE)"
    }
  ],
  "SG": [
    {
      "id": "sg_primary",
      "countryCode": "SG",
      "name": "Singapore MOE Primary & PSLE (Primary 1–6)",
      "shortName": "MOE Primary / PSLE",
      "description": "Singapore Ministry of Education Primary curriculum leading to the Primary School Leaving Examination (PSLE). Science begins in Primary 3.",
      "defaultGrade": "Primary 5–6 (Upper Primary / PSLE)"
    },
    {
      "id": "sg_secondary",
      "countryCode": "SG",
      "name": "Singapore MOE & SEAB (Full SBB & GCE O-Level)",
      "shortName": "Singapore MOE / O-Level",
      "description": "Singapore MOE Full Subject-Based Banding (G1, G2, G3) and Singapore-Cambridge GCE O-Level.",
      "defaultGrade": "Secondary 4 (O-Level / SEC Exam Year)"
    },
    {
      "id": "sg_jc",
      "countryCode": "SG",
      "name": "Singapore Junior College (GCE A-Level H1 / H2)",
      "shortName": "Singapore A-Level (JC)",
      "description": "Singapore-Cambridge GCE A-Level curriculum for JC1 & JC2 across H1 General Paper and H2 STEM/Humanities subjects.",
      "defaultGrade": "JC2 (A-Level Exam Year)"
    }
  ],
  "AE": [
    {
      "id": "ae_moe_national",
      "countryCode": "AE",
      "name": "UAE Ministry of Education (MoE) Curriculum",
      "shortName": "UAE MoE National",
      "description": "UAE MoE national curriculum across General and Advanced streams for Cycle 3 (Grades 9–12).",
      "defaultGrade": "Grade 12 (EmSAT / MoE Final)"
    }
  ],
  "SA": [
    {
      "id": "sa_moe_primary_intermediate",
      "countryCode": "SA",
      "name": "Saudi Ministry of Education (Primary & Intermediate Grades 1–9)",
      "shortName": "Saudi MoE (Grades 1–9)",
      "description": "Saudi national curriculum for Primary (Grades 1–6) and Intermediate (Grades 7–9) across Mathematics, Science, Arabic, English, Islamic Studies, Social Studies & Digital Skills.",
      "defaultGrade": "Intermediate Stage (Grades 7–9)"
    },
    {
      "id": "sa_moe_masarat",
      "countryCode": "SA",
      "name": "Saudi Ministry of Education (Masarat Pathways)",
      "shortName": "Saudi MoE Masarat",
      "description": "Saudi secondary school pathways (General, Computer Science & Engineering, Health & Life, Business).",
      "defaultGrade": "Third Secondary Year (Graduation & Tahsili)"
    }
  ],
  "MY": [
    {
      "id": "my_kpm_kssr",
      "countryCode": "MY",
      "name": "Malaysia KPM KSSR Primary (Tahun 1–6)",
      "shortName": "KPM KSSR (Primary)",
      "description": "Kurikulum Standard Sekolah Rendah (KSSR Semakan) for Malaysian Primary Years 1–6.",
      "defaultGrade": "Tahap 2 (Tahun 4–6)"
    },
    {
      "id": "my_kpm_spm",
      "countryCode": "MY",
      "name": "Malaysia KPM KSSM (SPM / Sijil Pelajaran Malaysia)",
      "shortName": "KPM KSSM (SPM)",
      "description": "Kurikulum Standard Sekolah Menengah (KSSM) for Form 4–5 culminating in the national SPM examination.",
      "defaultGrade": "Tingkatan 5 (SPM Exam Year)"
    }
  ],
  "PK": [
    {
      "id": "pk_ncc_foundation",
      "countryCode": "PK",
      "name": "Pakistan National Curriculum (Primary & Middle Classes 1–8)",
      "shortName": "Pakistan NCC (Classes 1–8)",
      "description": "National Curriculum of Pakistan (SNC/NCC) for Primary (Classes 1–5) and Middle (Classes 6–8).",
      "defaultGrade": "Middle Stage (Classes 6–8)"
    },
    {
      "id": "pk_fbise",
      "countryCode": "PK",
      "name": "Pakistan Federal Board (FBISE SSC & HSSC)",
      "shortName": "FBISE (Pakistan)",
      "description": "Federal Board of Intermediate and Secondary Education Islamabad curriculum for Matric and Intermediate.",
      "defaultGrade": "Class 12 (HSSC-II Intermediate)"
    }
  ],
  "BD": [
    {
      "id": "bd_nctb",
      "countryCode": "BD",
      "name": "Bangladesh NCTB Curriculum (SSC & HSC)",
      "shortName": "NCTB (SSC & HSC)",
      "description": "National Curriculum and Textbook Board (NCTB) syllabus for Secondary and Higher Secondary.",
      "defaultGrade": "Class 12 (HSC Exam Year)"
    }
  ],
  "ZA": [
    {
      "id": "za_caps",
      "countryCode": "ZA",
      "name": "South Africa DBE CAPS (FET Phase Grades 10–12)",
      "shortName": "CAPS / NSC Matric",
      "description": "Curriculum and Assessment Policy Statement (CAPS) leading to the National Senior Certificate (NSC).",
      "defaultGrade": "Grade 12 (NSC Matric)"
    }
  ],
  "NG": [
    {
      "id": "ng_waec_nerdc",
      "countryCode": "NG",
      "name": "Nigeria NERDC & WAEC (WASSCE / JAMB UTME)",
      "shortName": "WAEC WASSCE & JAMB",
      "description": "NERDC Senior Secondary Curriculum (SS1–SS3) evaluated by WAEC WASSCE and JAMB UTME.",
      "defaultGrade": "Senior Secondary 3 (WASSCE & JAMB UTME)"
    }
  ],
  "IE": [
    {
      "id": "ie_ncca_primary_jc",
      "countryCode": "IE",
      "name": "Ireland NCCA Primary & Junior Cycle (1st–3rd Year)",
      "shortName": "NCCA Primary & Junior Cycle",
      "description": "Irish Primary Curriculum and NCCA Junior Cycle (1st–3rd Year) across compulsory English, Gaeilge, Mathematics, History, Geography, Science & options.",
      "defaultGrade": "Junior Cycle (1st–3rd Year)"
    },
    {
      "id": "ie_leaving_cert",
      "countryCode": "IE",
      "name": "Ireland NCCA & SEC Leaving Certificate",
      "shortName": "Leaving Certificate",
      "description": "Senior Cycle curriculum by NCCA and State Examinations Commission (SEC) Leaving Certificate examination.",
      "defaultGrade": "6th Year (Leaving Certificate Exam Year)"
    }
  ]
};

export const GRADE_OPTIONS_BY_TRACK: Record<string, GradeOption[]> = {
  "in_cbse": [
    {
      "id": "Class 9",
      "label": "Class 9 (Secondary)"
    },
    {
      "id": "Class 10",
      "label": "Class 10 (Board Exam)"
    },
    {
      "id": "Class 11",
      "label": "Class 11 (Senior Secondary)"
    },
    {
      "id": "Class 12",
      "label": "Class 12 (Board Exam)"
    }
  ],
  "in_ncert_primary_middle": [
    {
      "id": "Class 1",
      "label": "Class 1 (Foundational)"
    },
    {
      "id": "Class 2",
      "label": "Class 2 (Foundational)"
    },
    {
      "id": "Class 3",
      "label": "Class 3 (Preparatory)"
    },
    {
      "id": "Class 4",
      "label": "Class 4 (Preparatory)"
    },
    {
      "id": "Class 5",
      "label": "Class 5 (Preparatory)"
    },
    {
      "id": "Class 6",
      "label": "Class 6 (Middle)"
    },
    {
      "id": "Class 7",
      "label": "Class 7 (Middle)"
    },
    {
      "id": "Class 8",
      "label": "Class 8 (Middle)"
    }
  ],
  "in_maharashtra": [
    {
      "id": "Std 9",
      "label": "Standard 9"
    },
    {
      "id": "Std 10",
      "label": "Standard 10 (SSC Board)"
    },
    {
      "id": "Std 11",
      "label": "Standard 11 (FYJC)"
    },
    {
      "id": "Std 12",
      "label": "Standard 12 (HSC Board)"
    }
  ],
  "in_cisce": [
    {
      "id": "Class 9",
      "label": "Class 9 (ICSE)"
    },
    {
      "id": "Class 10",
      "label": "Class 10 (ICSE Board)"
    },
    {
      "id": "Class 11",
      "label": "Class 11 (ISC)"
    },
    {
      "id": "Class 12",
      "label": "Class 12 (ISC Board)"
    }
  ],
  "in_jee_main": [
    {
      "id": "Grade 9",
      "label": "Grade 9 / Year 9"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 / Year 10"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 / Year 11"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 / Year 12"
    }
  ],
  "in_jee_advanced": [
    {
      "id": "Grade 9",
      "label": "Grade 9 / Year 9"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 / Year 10"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 / Year 11"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 / Year 12"
    }
  ],
  "in_neet": [
    {
      "id": "Grade 9",
      "label": "Grade 9 / Year 9"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 / Year 10"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 / Year 11"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 / Year 12"
    }
  ],
  "us_ap": [
    {
      "id": "Grade 9",
      "label": "Grade 9 / Year 9"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 / Year 10"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 / Year 11"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 / Year 12"
    }
  ],
  "us_ccss_ngss": [
    {
      "id": "K-2",
      "label": "Grades K–2 (Early Elementary)"
    },
    {
      "id": "3-5",
      "label": "Grades 3–5 (Upper Elementary)"
    },
    {
      "id": "6-8",
      "label": "Grades 6–8 (Middle School)"
    },
    {
      "id": "Grade 9",
      "label": "Grade 9 (Freshman)"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 (Sophomore)"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 (Junior)"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 (Senior)"
    }
  ],
  "us_sat": [
    {
      "id": "Grade 9",
      "label": "Grade 9 / Year 9"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 / Year 10"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 / Year 11"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 / Year 12"
    }
  ],
  "gb_national_ks1_ks3": [
    {
      "id": "Years 1-2",
      "label": "Key Stage 1 (Years 1–2)"
    },
    {
      "id": "Years 3-6",
      "label": "Key Stage 2 (Years 3–6)"
    },
    {
      "id": "Year 7",
      "label": "Year 7 (Key Stage 3)"
    },
    {
      "id": "Year 8",
      "label": "Year 8 (Key Stage 3)"
    },
    {
      "id": "Year 9",
      "label": "Year 9 (Key Stage 3)"
    }
  ],
  "gb_gcse": [
    {
      "id": "Year 10",
      "label": "Year 10 (GCSE Year 1)"
    },
    {
      "id": "Year 11",
      "label": "Year 11 (GCSE Exam Year)"
    }
  ],
  "gb_alevel": [
    {
      "id": "Year 12",
      "label": "Year 12 (AS / Sixth Form Year 1)"
    },
    {
      "id": "Year 13",
      "label": "Year 13 (A-Level Final Year)"
    }
  ],
  "gb_scotland_sqa": [
    {
      "id": "S4 (National 5)",
      "label": "S4 — National 5"
    },
    {
      "id": "S5-S6 (Higher)",
      "label": "S5/S6 — Higher & Advanced Higher"
    }
  ],
  "ca_ontario": [
    {
      "id": "1-8",
      "label": "Grades 1–8 (Elementary)"
    },
    {
      "id": "Grade 9",
      "label": "Grade 9 (De-streamed / OSSD)"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 (OSSD)"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 (3U / 3M)"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 (4U / 4M OSSD)"
    }
  ],
  "ca_bc": [
    {
      "id": "K-9",
      "label": "Grades K–9 (Foundational & Intermediate)"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 (Graduation Program)"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 (Graduation Program)"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 (Dogwood Final)"
    }
  ],
  "au_acara": [
    {
      "id": "F-Year 6",
      "label": "Foundation to Year 6 (Primary)"
    },
    {
      "id": "Years 7-8",
      "label": "Years 7–8 (Junior Secondary)"
    },
    {
      "id": "Year 9",
      "label": "Year 9"
    },
    {
      "id": "Year 10",
      "label": "Year 10"
    }
  ],
  "au_vce": [
    {
      "id": "Year 11",
      "label": "Year 11 (VCE Units 1 & 2)"
    },
    {
      "id": "Year 12",
      "label": "Year 12 (VCE Units 3 & 4 ATAR)"
    }
  ],
  "au_nsw_hsc": [
    {
      "id": "Year 11",
      "label": "Year 11 (Preliminary HSC)"
    },
    {
      "id": "Year 12",
      "label": "Year 12 (HSC Exam Year)"
    }
  ],
  "nz_te_mataiaho": [
    {
      "id": "Years 1-6",
      "label": "Years 1–6 (Primary)"
    },
    {
      "id": "Years 7-8",
      "label": "Years 7–8 (Intermediate)"
    },
    {
      "id": "Year 9",
      "label": "Year 9 (Junior Secondary)"
    },
    {
      "id": "Year 10",
      "label": "Year 10 (NCEA Prep)"
    }
  ],
  "nz_ncea": [
    {
      "id": "NCEA Level 1",
      "label": "NCEA Level 1 (Year 11)"
    },
    {
      "id": "NCEA Level 2",
      "label": "NCEA Level 2 (Year 12)"
    },
    {
      "id": "NCEA Level 3",
      "label": "NCEA Level 3 (Year 13 & UE)"
    }
  ],
  "sg_primary": [
    {
      "id": "P1-P2",
      "label": "Primary 1–2 (Lower Primary)"
    },
    {
      "id": "P3-P4",
      "label": "Primary 3–4 (Middle Primary)"
    },
    {
      "id": "P5-P6",
      "label": "Primary 5–6 (Upper Primary / PSLE)"
    }
  ],
  "sg_secondary": [
    {
      "id": "Sec 1-2",
      "label": "Secondary 1–2 (Lower Secondary Full SBB)"
    },
    {
      "id": "Sec 3",
      "label": "Secondary 3 (Upper Secondary / G1–G3)"
    },
    {
      "id": "Sec 4",
      "label": "Secondary 4 (O-Level / SEC Exam Year)"
    }
  ],
  "sg_jc": [
    {
      "id": "JC1",
      "label": "JC1 (Year 1)"
    },
    {
      "id": "JC2",
      "label": "JC2 (A-Level Exam Year)"
    }
  ],
  "ae_moe_national": [
    {
      "id": "Cycle 1 (G1-4)",
      "label": "Cycle 1 (Grades 1–4)"
    },
    {
      "id": "Cycle 2 (G5-8)",
      "label": "Cycle 2 (Grades 5–8)"
    },
    {
      "id": "Grade 9",
      "label": "Grade 9 (Cycle 3)"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 (Cycle 3)"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 (General / Advanced)"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 (EmSAT / MoE Final)"
    }
  ],
  "sa_moe_primary_intermediate": [
    {
      "id": "Grades 1-6",
      "label": "Primary Stage (Grades 1–6)"
    },
    {
      "id": "Grades 7-9",
      "label": "Intermediate Stage (Grades 7–9)"
    }
  ],
  "sa_moe_masarat": [
    {
      "id": "Secondary Year 1",
      "label": "First Secondary Year (Common Year)"
    },
    {
      "id": "Secondary Year 2",
      "label": "Second Secondary Year (Masarat)"
    },
    {
      "id": "Secondary Year 3",
      "label": "Third Secondary Year (Graduation & Tahsili)"
    }
  ],
  "my_kpm_kssr": [
    {
      "id": "Tahun 1-3",
      "label": "Tahap 1 (Tahun 1–3)"
    },
    {
      "id": "Tahun 4-6",
      "label": "Tahap 2 (Tahun 4–6)"
    }
  ],
  "my_kpm_spm": [
    {
      "id": "Form 1-3",
      "label": "Tingkatan 1–3 (Menengah Rendah)"
    },
    {
      "id": "Form 4",
      "label": "Tingkatan 4 (SPM Year 1)"
    },
    {
      "id": "Form 5",
      "label": "Tingkatan 5 (SPM Exam Year)"
    }
  ],
  "pk_ncc_foundation": [
    {
      "id": "Classes 1-5",
      "label": "Primary Stage (Classes 1–5)"
    },
    {
      "id": "Classes 6-8",
      "label": "Middle Stage (Classes 6–8)"
    }
  ],
  "pk_fbise": [
    {
      "id": "Class 9",
      "label": "Class 9 (SSC-I Matric)"
    },
    {
      "id": "Class 10",
      "label": "Class 10 (SSC-II Matric)"
    },
    {
      "id": "Class 11",
      "label": "Class 11 (HSSC-I FSc / ICS / I.Com / FA)"
    },
    {
      "id": "Class 12",
      "label": "Class 12 (HSSC-II Intermediate)"
    }
  ],
  "bd_nctb": [
    {
      "id": "Classes 1-5",
      "label": "Primary Stage (Classes 1–5)"
    },
    {
      "id": "Classes 6-8",
      "label": "Junior Secondary (Classes 6–8)"
    },
    {
      "id": "Class 9",
      "label": "Class 9 (SSC)"
    },
    {
      "id": "Class 10",
      "label": "Class 10 (SSC Exam Year)"
    },
    {
      "id": "Class 11",
      "label": "Class 11 (HSC 1st Year)"
    },
    {
      "id": "Class 12",
      "label": "Class 12 (HSC Exam Year)"
    }
  ],
  "za_caps": [
    {
      "id": "Grades 4-6",
      "label": "Intermediate Phase (Grades 4–6)"
    },
    {
      "id": "Grades 7-9",
      "label": "Senior Phase (Grades 7–9)"
    },
    {
      "id": "Grade 10",
      "label": "Grade 10 (FET Phase)"
    },
    {
      "id": "Grade 11",
      "label": "Grade 11 (FET Phase)"
    },
    {
      "id": "Grade 12",
      "label": "Grade 12 (NSC Matric)"
    }
  ],
  "ng_waec_nerdc": [
    {
      "id": "JSS 1-3",
      "label": "Junior Secondary (JSS 1–3 / BECE)"
    },
    {
      "id": "SS 1",
      "label": "Senior Secondary 1 (SS 1)"
    },
    {
      "id": "SS 2",
      "label": "Senior Secondary 2 (SS 2)"
    },
    {
      "id": "SS 3",
      "label": "Senior Secondary 3 (WASSCE & JAMB UTME)"
    }
  ],
  "ie_ncca_primary_jc": [
    {
      "id": "Primary (1st-6th Class)",
      "label": "Primary School (1st–6th Class)"
    },
    {
      "id": "Junior Cycle (1st-3rd Year)",
      "label": "Junior Cycle (1st–3rd Year)"
    }
  ],
  "ie_leaving_cert": [
    {
      "id": "5th Year",
      "label": "5th Year (Senior Cycle Year 1)"
    },
    {
      "id": "6th Year",
      "label": "6th Year (Leaving Certificate Exam Year)"
    }
  ],
  "intl_cambridge": [
    {
      "id": "IGCSE",
      "label": "Cambridge IGCSE (Ages 14–16)"
    },
    {
      "id": "International A-Level",
      "label": "Cambridge International AS & A-Level (Ages 16–19)"
    }
  ],
  "intl_ib": [
    {
      "id": "IB MYP (Years 1-5)",
      "label": "IB Middle Years Programme (MYP Ages 11–16)"
    },
    {
      "id": "IB DP (Years 1-2)",
      "label": "IB Diploma Programme (DP1 & DP2 SL/HL)"
    }
  ]
};

export const SUBJECTS_BY_TRACK: Record<string, string[]> = {
  "in_cbse": [
    "Mathematics",
    "Science",
    "Social Science",
    "Physics",
    "Chemistry",
    "Biology",
    "Applied Mathematics",
    "English Core",
    "Accountancy",
    "Business Studies",
    "Economics",
    "Computer Science",
    "Informatics Practices",
    "History",
    "Geography",
    "Political Science",
    "Psychology",
    "Sociology",
    "Physical Education",
    "English (Language & Literature)",
    "Hindi (Course A / Course B)",
    "Computer Applications / Information Technology",
    "History (Themes in Indian History I–III)",
    "Fine Arts / Painting"
  ],
  "in_ncert_primary_middle": [
    "English (Mridang / Santoor / Poorvi)",
    "Hindi (Sarangi / Veena / Malhar)",
    "Mathematics (Joyful / Ganita Prakash)",
    "The World Around Us / Environmental Studies (EVS)",
    "Science (Curiosity)",
    "Social Science (Exploring Society: India & Beyond)",
    "Sanskrit (Deepakam / Ruchira)",
    "Computer & Coding Foundations (ICT)"
  ],
  "in_maharashtra": [
    "Science & Technology - Part 1",
    "Science & Technology - Part 2",
    "Mathematics - Part 1",
    "Mathematics - Part 2",
    "History",
    "Political Science",
    "Geography",
    "Science & Technology",
    "Mathematics - Part 1 (Algebra)",
    "Mathematics - Part 2 (Geometry)",
    "History and Political Science",
    "Physics",
    "Chemistry",
    "Biology",
    "Mathematics",
    "English (Kumarbharati)",
    "Marathi (Aksharbharati / Kumarbharati)",
    "Hindi (Lokbharati / Lokvani)",
    "English (Yuvakbharati)",
    "Book-Keeping and Accountancy",
    "Organisation of Commerce and Management (OCM)",
    "Economics",
    "Secretarial Practice (SP)",
    "Information Technology (IT)",
    "Psychology"
  ],
  "in_cisce": [
    "English (Language & Literature)",
    "Hindi (Second Language)",
    "Chemistry",
    "Biology",
    "History & Civics / Political Science",
    "Geography",
    "Computer Applications / Computer Science",
    "Economics, Commercial Studies & Accounts",
    "Environmental Science"
  ],
  "in_jee_main": [
    "Physics",
    "Chemistry",
    "Mathematics"
  ],
  "in_jee_advanced": [
    "Physics",
    "Chemistry",
    "Mathematics"
  ],
  "in_neet": [
    "Physics",
    "Chemistry",
    "Biology"
  ],
  "us_ap": [
    "AP Calculus BC",
    "AP Physics 1: Algebra-Based",
    "AP Chemistry",
    "AP Biology",
    "AP Computer Science A",
    "AP Calculus AB",
    "AP Precalculus",
    "AP Statistics",
    "AP Physics 2: Algebra-Based",
    "AP Physics C: Mechanics",
    "AP Environmental Science",
    "AP Computer Science Principles",
    "AP English Language and Composition",
    "AP English Literature and Composition",
    "AP United States History",
    "AP World History: Modern",
    "AP Macroeconomics",
    "AP Microeconomics",
    "AP United States Government and Politics",
    "AP Psychology",
    "AP Human Geography",
    "AP Spanish Language and Culture",
    "AP Art History"
  ],
  "us_ccss_ngss": [
    "Common Core Algebra I",
    "Common Core Geometry",
    "Common Core Algebra II",
    "High School Biology (NGSS Life Sciences)",
    "High School Physics (NGSS Physical Sciences)",
    "High School Chemistry (NGSS Physical Sciences)",
    "Elementary English Language Arts (CCSS ELA K–5)",
    "Elementary Mathematics (CCSS Math K–5)",
    "Elementary Science (NGSS K–5)",
    "Middle School English Language Arts (Grades 6–8)",
    "Middle School Mathematics & Pre-Algebra (Grades 6–8)",
    "Middle School Integrated Science (NGSS 6–8)",
    "Middle School Social Studies (US & World History, Civics)",
    "High School English Language Arts (ELA 9–12)",
    "Precalculus & Trigonometry",
    "High School Earth & Space Science (NGSS)",
    "United States History",
    "World History",
    "US Government, Civics & Economics",
    "Computer Science & Programming",
    "World Languages: Spanish I–III",
    "Visual Arts & Health / Physical Education"
  ],
  "us_sat": [
    "Digital SAT Mathematics",
    "Digital SAT Reading and Writing"
  ],
  "gb_national_ks1_ks3": [
    "English",
    "Mathematics",
    "Science",
    "Computing",
    "History",
    "Geography",
    "Modern Foreign Languages (French / Spanish)",
    "Art & Design, Design Technology & Physical Education"
  ],
  "gb_gcse": [
    "GCSE Physics",
    "GCSE Mathematics",
    "GCSE Chemistry",
    "GCSE Biology",
    "GCSE English Language",
    "GCSE English Literature",
    "GCSE Combined Science: Trilogy",
    "GCSE Computer Science (8525 / J277)",
    "GCSE History (8145 / 1HI0)",
    "GCSE Geography",
    "GCSE Business",
    "GCSE Economics (8136 / J205)",
    "GCSE French / Spanish (8658 / 8698)",
    "GCSE Psychology",
    "GCSE Religious Studies",
    "GCSE Art & Design and GCSE Physical Education"
  ],
  "gb_alevel": [
    "A-Level Mathematics (9MA0)",
    "A-Level Physics (7408)",
    "A-Level Chemistry (7405)",
    "A-Level Further Mathematics (9FM0)",
    "A-Level Biology (7402)",
    "A-Level Computer Science (H446 / 7517)",
    "A-Level Economics (9EC0 / 7136)",
    "A-Level Psychology (7182)",
    "A-Level English Literature (7712 / 9ET0)",
    "A-Level History (7042 / 9HI0)",
    "A-Level Geography (7037)",
    "A-Level Business (7132)",
    "A-Level Politics (7152 / 9PL0)",
    "A-Level Sociology (7192)"
  ],
  "gb_scotland_sqa": [
    "SQA Higher Mathematics",
    "SQA Higher Physics",
    "SQA National 5 & Higher English",
    "SQA National 5 Mathematics",
    "SQA National 5 & Higher Chemistry",
    "SQA National 5 & Higher Biology / Human Biology",
    "SQA National 5 & Higher Computing Science",
    "SQA History, Geography & Modern Studies",
    "SQA Business Management & Economics"
  ],
  "ca_ontario": [
    "Physics (SPH4U)",
    "Advanced Functions (MHF4U)",
    "Calculus and Vectors (MCV4U)",
    "Chemistry (SCH4U)",
    "Biology (SBI4U)",
    "Ontario Elementary Core (Language, Math, Science & Social Studies 1–8)",
    "English (ENL1W / ENG2D / ENG3U / ENG4U)",
    "Mathematics (MTH1W / MPM2D / MCR3U)",
    "Science (SNC1W / SNC2D)",
    "Physics (SPH3U)",
    "Chemistry (SCH3U)",
    "Biology (SBI3U)",
    "Canadian Geography, History & Civics (CGC1W / CHC2D / CHV2O)",
    "French as a Second Language (FSF1D–FSF4U)",
    "Computer Science (ICS2O / ICS3U / ICS4U)",
    "Accounting, Business & Economics (BAF3M / BAT4M / CIA4U)",
    "Health & Physical Education, Kinesiology & The Arts"
  ],
  "ca_bc": [
    "Pre-Calculus 12",
    "Physics 12",
    "BC K–9 Core (ELA, Math, Science, Social Studies & ADST)",
    "English Language Arts 10–12 (English Studies 12)",
    "Foundations of Math & Pre-Calculus 10–11 & Calculus 12",
    "Science 10, Physics 11, Chemistry 11–12 & Anatomy/Physiology 12",
    "Social Studies 10, 20th Century World History 12 & Economics/Law 12",
    "Computer Programming 11–12, Accounting & Physical Education"
  ],
  "au_acara": [
    "Australian Curriculum Science (Year 10)",
    "Australian Curriculum Mathematics (Year 10)",
    "Australian Curriculum English (F–Year 10)",
    "Australian Curriculum Mathematics (F–Year 8)",
    "Australian Curriculum Science (F–Year 8)",
    "Humanities and Social Sciences (HASS: History, Geography, Civics & Economics)",
    "Technologies (Digital Technologies & Design and Technologies)",
    "Health & Physical Education (HPE), The Arts & Languages"
  ],
  "au_vce": [
    "VCE Physics (Units 3 & 4)",
    "Mathematical Methods (Units 3 & 4)",
    "VCE English & Literature (Units 1–4)",
    "VCE Specialist Mathematics (Units 1–4)",
    "VCE General Mathematics (Units 1–4)",
    "VCE Chemistry (Units 1–4)",
    "VCE Biology (Units 1–4)",
    "VCE Psychology (Units 1–4)",
    "VCE Accounting, Business Management & Economics",
    "VCE Legal Studies, History & Applied Computing"
  ],
  "au_nsw_hsc": [
    "NSW HSC Mathematics Advanced",
    "NSW HSC Physics",
    "NSW HSC English (Standard & Advanced)",
    "NSW HSC Chemistry",
    "NSW HSC Biology",
    "NSW HSC Economics, Business Studies & Legal Studies",
    "NSW HSC Software Engineering & PDHPE"
  ],
  "nz_te_mataiaho": [
    "English (Literacy & Communication)",
    "Mathematics and Statistics",
    "Science (Nature of Science & Physical/Living/Earth Worlds)",
    "Social Sciences & Aotearoa New Zealand's Histories",
    "Technology (Digital Tech), Te Reo Māori, Health & PE, and The Arts"
  ],
  "nz_ncea": [
    "Mathematics with Calculus (Level 3)",
    "NCEA Level 3 Physics",
    "NCEA English (Levels 1–3)",
    "NCEA Mathematics & Statistics (Levels 1–2 & Level 3 Statistics)",
    "NCEA Physics (Levels 1–2)",
    "NCEA Chemistry (Levels 1–3)",
    "NCEA Biology (Levels 1–3)",
    "NCEA Earth and Space Science (Levels 2–3)",
    "NCEA History, Geography, Economics & Accounting (Levels 1–3)",
    "NCEA Digital Technologies, Te Reo Māori & Physical Education (Levels 1–3)"
  ],
  "sg_primary": [
    "English Language (Primary / PSLE)",
    "Mathematics (Primary / PSLE Model Method)",
    "Science (Primary 3–6 / PSLE)",
    "Mother Tongue Languages (Chinese / Malay / Tamil)",
    "Social Studies, CCE, Art, Music & Physical Education"
  ],
  "sg_secondary": [
    "Pure Physics (6091)",
    "Additional Mathematics (4049)",
    "Pure Chemistry (6092)",
    "English Language (1184 / G1–G3)",
    "Mathematics / Elementary Mathematics (4052 / G1–G3)",
    "Lower Secondary Science (G1 / G2 / G3)",
    "Pure Biology (6093 / G3)",
    "Combined Science (Physics/Chemistry & Chemistry/Biology 5086/5088)",
    "Humanities: Social Studies, History, Geography & Literature in English",
    "Principles of Accounts (7087 / G2–G3)",
    "Computing (7155) & Mother Tongue Languages"
  ],
  "sg_jc": [
    "H1 General Paper (8881)",
    "H2 Mathematics (9758)",
    "H2 Physics (9749)",
    "H2 Chemistry (9729)",
    "H2 Biology (9744)",
    "H2 Economics (9570)",
    "H2 Computing (9569)"
  ],
  "ae_moe_national": [
    "Physics (Advanced Stream)",
    "Mathematics (Advanced Stream)",
    "Chemistry (Advanced Stream)",
    "UAE MoE Cycle 1 & 2 Foundation Core (Math, Science, Arabic, English, Social Studies)",
    "Arabic Language (Cycle 3 Grades 9–12)",
    "English Language (Cycle 3 Grades 9–12 / EmSAT)",
    "Islamic Education & UAE Social Studies / Moral Education",
    "Biology (General & Advanced Streams)",
    "Mathematics (Grades 9–10 Foundation & General Stream)",
    "Computer Science, Artificial Intelligence & Design Innovation",
    "Business Studies, Economics, Accounting & Health Sciences (Electives)"
  ],
  "sa_moe_primary_intermediate": [
    "Mathematics (الرياضيات — Grades 1–9)",
    "Science (العلوم — Grades 1–9)",
    "Arabic (لغتي), English, Islamic Studies, Social Studies & Digital Skills"
  ],
  "sa_moe_masarat": [
    "Physics 2 (Computer Science & Engineering Pathway)",
    "Mathematics 3 (Masarat)",
    "Chemistry (Masarat)",
    "Arabic Language & Literature (الكفايات اللغوية)",
    "English Language (Mega Goal — Masarat)",
    "Islamic Studies, Social Studies & Critical Thinking",
    "Biology & Health Sciences (الأحياء وعلوم الصحة — Masarat)",
    "Earth and Space Sciences (علم الأرض والفضاء)",
    "Digital Technology, Programming & Cybersecurity (التقنية الرقمية)",
    "Business Administration, Economics, Accounting & Financial Literacy"
  ],
  "my_kpm_kssr": [
    "Bahasa Melayu (KSSR)",
    "English Language (CEFR KSSR)",
    "Matematik (Mathematics KSSR)",
    "Sains (Science KSSR)",
    "Sejarah & Pendidikan Islam / Moral & RBT"
  ],
  "my_kpm_spm": [
    "Physics (Fizik KSSM Form 5)",
    "Additional Mathematics (Matematik Tambahan KSSM)",
    "Bahasa Melayu (KSSM 1103)",
    "English Language (1119 CEFR SPM)",
    "Matematik (Mathematics KSSM 1449)",
    "Sains (Science KSSM 1511)",
    "Sejarah (History KSSM 1249 — Wajib Lulus SPM)",
    "Kimia (Chemistry KSSM 4541)",
    "Biologi (Biology KSSM 4551)",
    "Sains Komputer (Computer Science KSSM 3770)",
    "Prinsip Perakaunan (3756), Ekonomi (3767) & Perniagaan (3766)",
    "Geografi, Pendidikan Islam / Pendidikan Moral & Pendidikan Seni Visual"
  ],
  "pk_ncc_foundation": [
    "English (Classes 1–8)",
    "Urdu (اردو — Classes 1–8)",
    "Mathematics (Classes 1–8)",
    "General Science (Classes 4–8)",
    "Islamiyat, Social Studies & Computer Education (Classes 1–8)"
  ],
  "pk_fbise": [
    "Physics (SSC-II Class 10)",
    "Physics (SSC-I Class 9)",
    "Mathematics (SSC-II Class 10)",
    "Mathematics (SSC-I Class 9)",
    "English (Compulsory — SSC & HSSC)",
    "Urdu (Compulsory — SSC & HSSC)",
    "Pakistan Studies & Islamiyat (Compulsory — SSC & HSSC)",
    "Chemistry (SSC & HSSC FSc)",
    "Biology (SSC & HSSC FSc Pre-Medical)",
    "Physics (HSSC-I & HSSC-II FSc)",
    "Mathematics (HSSC-I & HSSC-II FSc / ICS)",
    "Computer Science (SSC & HSSC ICS)",
    "Principles of Accounting, Economics & Commerce (I.Com / FA)"
  ],
  "bd_nctb": [
    "Physics (SSC Classes 9–10)",
    "Higher Mathematics (SSC Classes 9–10)",
    "NCTB Primary & Junior Secondary Core (Classes 1–8)",
    "Bangla (1st & 2nd Paper — SSC & HSC)",
    "English (1st & 2nd Paper — SSC & HSC)",
    "General Mathematics (SSC Classes 9–10)",
    "Information and Communication Technology (ICT — SSC & HSC)",
    "Chemistry (SSC & HSC 1st/2nd Paper)",
    "Biology (SSC & HSC Botany & Zoology)",
    "HSC Physics & Higher Mathematics (Classes 11–12)",
    "Bangladesh & Global Studies, History, Geography, Economics & Civics",
    "Accounting, Business Studies & Finance and Banking (SSC & HSC)"
  ],
  "za_caps": [
    "Physical Sciences (Physics & Chemistry)",
    "Mathematics (Grade 12 CAPS)",
    "GET Phase Core (English, Math, Natural Sciences, Social Sciences & EMS — Grades 4–9)",
    "English Home Language & First Additional Language (Grades 10–12)",
    "First Additional Language (Afrikaans / isiZulu — Grades 10–12)",
    "Mathematical Literacy (Grades 10–12)",
    "Life Sciences (Biology — Grades 10–12)",
    "Life Orientation (Compulsory NSC — Grades 10–12)",
    "Accounting (Grades 10–12)",
    "Business Studies & Economics (Grades 10–12)",
    "History & Geography (Grades 10–12)",
    "Information Technology (IT) & Computer Applications Technology (CAT)"
  ],
  "ng_waec_nerdc": [
    "Physics (WASSCE Syllabus)",
    "General Mathematics (WASSCE Syllabus)",
    "Junior Secondary Core (English, Math, Basic Science, Tech & Social Studies — JSS 1–3)",
    "English Language (Compulsory — WASSCE & JAMB)",
    "Civic Education / Citizenship & Heritage Studies (Compulsory)",
    "Chemistry (WASSCE & JAMB UTME)",
    "Biology (WASSCE & JAMB UTME)",
    "Further Mathematics (WASSCE)",
    "Economics (WASSCE & JAMB)",
    "Financial Accounting & Commerce (WASSCE)",
    "Government, Literature-in-English, History & Geography",
    "Computer Studies / Digital Technologies & Agricultural Science"
  ],
  "ie_ncca_primary_jc": [
    "English (Primary & Junior Cycle)",
    "Gaeilge (Irish — Compulsory T1 / T2)",
    "Mathematics (Primary & Junior Cycle)",
    "Science (Nature of Science, Physical, Chemical, Biological & Earth/Space)",
    "History & Geography (Compulsory Junior Cycle)",
    "Business Studies, Modern Languages (French/Spanish/German) & Wellbeing"
  ],
  "ie_leaving_cert": [
    "Physics (Leaving Certificate)",
    "Mathematics (Leaving Certificate Higher Level)",
    "English (Leaving Certificate Higher & Ordinary Level)",
    "Gaeilge (Irish — Leaving Certificate Compulsory)",
    "Chemistry (Leaving Certificate)",
    "Biology (Leaving Certificate)",
    "Applied Mathematics (Leaving Certificate)",
    "Computer Science (Leaving Certificate)",
    "Accounting, Business & Economics (Leaving Certificate)",
    "History, Geography, Politics & Society and Modern Languages (French/German/Spanish)"
  ],
  "intl_cambridge": [
    "Cambridge IGCSE Physics (0625)",
    "Cambridge IGCSE Mathematics (0580)",
    "Cambridge International A Level Physics (9702)",
    "Cambridge IGCSE First Language English (0500) & Literature (0475)",
    "Cambridge IGCSE (0620) & A-Level (9701) Chemistry",
    "Cambridge IGCSE (0610) & A-Level (9700) Biology",
    "Cambridge International AS & A-Level Mathematics (9709)",
    "Cambridge IGCSE (0478) & A-Level (9618) Computer Science",
    "Cambridge IGCSE & A-Level Economics (0455/9708), Business (0450/9609) & Accounting",
    "Cambridge IGCSE & A-Level History (0470/9489), Geography (0460/9696) & Environmental Management (0680)"
  ],
  "intl_ib": [
    "IB DP Physics (HL/SL)",
    "IB DP Mathematics: Analysis and Approaches (HL/SL)",
    "IB DP English A: Language and Literature (HL / SL)",
    "IB DP Mathematics: Applications and Interpretation (HL / SL)",
    "IB DP Chemistry (HL / SL)",
    "IB DP Biology (HL / SL)",
    "IB DP Computer Science (HL / SL)",
    "IB DP Economics & Business Management (HL / SL)",
    "IB DP History, Psychology & Theory of Knowledge (TOK)"
  ]
};

export const GOAL_OPTIONS: GoalOption[] = [
  {
    "id": "top_percentile",
    "title": "Competitive Exam Excellence",
    "description": "Target top 1% rank in university entrance exams (JEE, NEET, SAT, ATAR, etc.)",
    "badge": "Top 1%"
  },
  {
    "id": "board_honors",
    "title": "Board & Academic High Honors",
    "description": "Target 95%+ marks, A* grades, or high GPA across all core subjects",
    "badge": "95%+ / A*"
  },
  {
    "id": "deep_mastery",
    "title": "Deep Conceptual Understanding",
    "description": "Master first principles, visual intuition, and problem-solving reasoning",
    "badge": "First Principles"
  },
  {
    "id": "daily_consistency",
    "title": "Daily Study Habit & Clear Backlog",
    "description": "Build an unbreakable daily study streak, revise spaced flashcards, and finish syllabus",
    "badge": "Daily Streak"
  }
];

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    "code": "en",
    "name": "English",
    "nativeName": "English (Global)"
  },
  {
    "code": "hi",
    "name": "Hindi",
    "nativeName": "हिंदी"
  },
  {
    "code": "hinglish",
    "name": "Hinglish",
    "nativeName": "Hinglish (English + Hindi)"
  },
  {
    "code": "es",
    "name": "Spanish",
    "nativeName": "Español"
  },
  {
    "code": "fr",
    "name": "French",
    "nativeName": "Français"
  },
  {
    "code": "ar",
    "name": "Arabic",
    "nativeName": "العربية"
  }
];

export function getCountryOption(code: string): CountryOption {
  const upper = (code || "IN").toUpperCase();
  return COUNTRY_OPTIONS.find((c) => c.code === upper) || COUNTRY_OPTIONS[0];
}

export function getTracksForCountry(countryCode: string): TrackOption[] {
  const upper = (countryCode || "IN").toUpperCase();
  return TRACK_OPTIONS_BY_COUNTRY[upper] || TRACK_OPTIONS_BY_COUNTRY["IN"];
}

export function getGradesForTrack(trackId: string): GradeOption[] {
  if (!trackId) return GRADE_OPTIONS_BY_TRACK["in_cbse"];
  return GRADE_OPTIONS_BY_TRACK[trackId] || GRADE_OPTIONS_BY_TRACK["in_cbse"];
}

export function getSubjectsForTrack(trackId: string): string[] {
  if (!trackId) return SUBJECTS_BY_TRACK["in_cbse"];
  return SUBJECTS_BY_TRACK[trackId] || ["Mathematics", "Physics", "Chemistry", "Biology"];
}

export function getTrackInfo(trackId: string): TrackOption | undefined {
  for (const tracks of Object.values(TRACK_OPTIONS_BY_COUNTRY)) {
    const found = tracks.find((t) => t.id === trackId);
    if (found) return found;
  }
  return undefined;
}
