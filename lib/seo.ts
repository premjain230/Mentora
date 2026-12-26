import { Metadata } from "next";

export const SITE_URL = "https://www.learningallied.world";
export const STUDY_SITE_URL = "https://study.learningallied.world";

export interface PageSeoProps {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
  ogImage?: string;
  type?: "website" | "article";
  keywords?: string[];
  publishedTime?: string;
  modifiedTime?: string;
  siteUrl?: string;
  siteName?: string;
  absoluteTitle?: boolean;
}

export function constructMetadata({
  title,
  description,
  path,
  noIndex = false,
  ogImage,
  type = "website",
  keywords,
  publishedTime,
  modifiedTime,
  siteUrl = SITE_URL,
  siteName = "Learning Allied",
  absoluteTitle = false,
}: PageSeoProps): Metadata {
  const baseUrl = siteUrl.replace(/\/+$/, "");
  const canonicalPath = path === "/" ? "/" : path.startsWith("/") ? path : `/${path}`;
  const canonicalUrl = `${baseUrl}${canonicalPath}`;
  const resolvedOgImage = ogImage || `${baseUrl}/opengraph-image`;

  const defaultMainKeywords = [
    "learning allied",
    "learningallied",
    "learningallied.world",
    "universal ai workspace",
    "ai research workspace",
    "project-based ai research",
    "ai planning and roadmaps",
    "personal knowledge library",
  ];

  const defaultStudyKeywords = [
    "learning allied study",
    "learningallied study",
    "ai study partner",
    "socratic ai tutor",
    "learning hub",
    "adaptive quiz arena",
    "spaced repetition revision",
    "curriculum study platform",
  ];

  const isStudy = baseUrl === STUDY_SITE_URL;
  const resolvedKeywords = keywords || (isStudy ? defaultStudyKeywords : defaultMainKeywords);
  const titleTemplate = isStudy ? "%s | Learning Allied Study" : "%s | Learning Allied";
  const suffixLength = isStudy ? " | Learning Allied Study".length : " | Learning Allied".length;
  const useAbsoluteTitle =
    canonicalPath === "/" || absoluteTitle || title.length + suffixLength > 60;

  return {
    title: useAbsoluteTitle
      ? { absolute: title }
      : {
          default: title,
          template: titleTemplate,
        },
    description,
    keywords: resolvedKeywords,
    authors: [{ name: "Prem Jain", url: `${SITE_URL}/founder` }],
    creator: "Prem Jain",
    publisher: siteName,
    metadataBase: new URL(baseUrl),
    alternates: {
      canonical: canonicalUrl,
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
          nocache: true,
        }
      : {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
          "max-video-preview": -1,
        },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName,
      images: [
        {
          url: resolvedOgImage,
          width: 1200,
          height: 630,
          alt: `${title} - ${siteName}`,
        },
      ],
      locale: isStudy ? "en_IN" : "en_US",
      type,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [resolvedOgImage],
      creator: "@itzprem109",
      site: "@itzprem109",
    },
  };
}

export function constructStudyMetadata(props: PageSeoProps): Metadata {
  return constructMetadata({
    ...props,
    siteUrl: STUDY_SITE_URL,
    siteName: "Learning Allied Study",
  });
}

export const createSEOMetadata = constructMetadata;

export const SHARED_JSONLD_GRAPH = {
  organization: {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: "Learning Allied",
    alternateName: ["LearningAllied", "learningallied.world", "Learning Allied Technologies"],
    legalName: "Learning Allied Technologies",
    disambiguatingDescription:
      "Learning Allied (also written LearningAllied, domain learningallied.world) is an independent universal AI workspace for research, planning, live practice, mental models, and interactive skills founded by Prem Jain — unrelated to Learning Ally.",
    url: `${SITE_URL}/`,
    logo: {
      "@type": "ImageObject",
      "@id": `${SITE_URL}/#logo`,
      url: `${SITE_URL}/learningallied-white.svg`,
      contentUrl: `${SITE_URL}/learningallied-white.svg`,
      caption: "Learning Allied Logo",
    },
    description:
      "Learning Allied is a connected learning and building platform bringing together a visual thinking Notebook, structured Courses, Build Studio, Live Practice, Mental Model Builder, and context-aware AI.",
    founder: { "@id": `${SITE_URL}/founder#person` },
    foundingDate: "2024",
    areaServed: ["Worldwide"],
    sameAs: [
      "https://youtube.com/@learningalliedoffical?si=x677FCu-oWGE0aEY",
      "https://discord.gg/vDvrJhUzud",
      "https://teenfounders.in/user/learningallied",
      "https://www.linkedin.com/in/prem-jain-603173426/",
      "https://github.com/premjain230/Mentora",
    ],
  },
  founder: {
    "@type": "Person",
    "@id": `${SITE_URL}/founder#person`,
    name: "Prem Jain",
    url: `${SITE_URL}/founder`,
    jobTitle: "Founder & Lead Architect",
    worksFor: { "@id": `${SITE_URL}/#organization` },
    sameAs: [
      "https://youtube.com/@learningalliedoffical?si=x677FCu-oWGE0aEY",
      "https://www.linkedin.com/in/prem-jain-603173426/",
      "https://github.com/premjain230",
    ],
  },
  website: {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: "Learning Allied",
    alternateName: ["LearningAllied", "learningallied.world"],
    url: `${SITE_URL}/`,
    description:
      "Connected learning and building workspace bringing together a visual thinking Notebook, structured Courses, Build Studio, Live Practice, and context-aware AI.",
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
  },
  softwareApplication: {
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/#application`,
    name: "Learning Allied",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    url: `${SITE_URL}/`,
    publisher: { "@id": `${SITE_URL}/#organization` },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList:
      "Visual Thinking Notebook, Structured Interactive Courses with prior-knowledge onboarding, Plain-English Build Studio with live preview, Context-aware AI Chat and Jarvis with Turbo/Auto/Request Review modes, Mental Model Builder, Crucible Live Practice simulations, Proof of Work certificates",
  },
};

export const STUDY_JSONLD_GRAPH = {
  website: {
    "@type": "WebSite",
    "@id": `${STUDY_SITE_URL}/#website`,
    name: "Learning Allied Study",
    alternateName: ["LearningAllied Study", "study.learningallied.world"],
    url: `${STUDY_SITE_URL}/`,
    description:
      "An AI-powered personal learning platform that helps students understand, practise, improve, and master what they study.",
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${STUDY_SITE_URL}/learning-hub?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  },
  softwareApplication: {
    "@type": "SoftwareApplication",
    "@id": `${STUDY_SITE_URL}/#application`,
    name: "Learning Allied Study",
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, Android",
    url: `${STUDY_SITE_URL}/`,
    publisher: { "@id": `${SITE_URL}/#organization` },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
    },
    featureList:
      "Socratic AI Tutor for guided step-by-step understanding, Learning Hub with interactive concept roadmaps across 15+ countries, Concept Mastery Arena with chapter battles and adaptive quizzes, Spaced Review Queue and adaptive Study Planner",
  },
};

/**
 * Generate BreadcrumbList Schema JSON-LD
 */
export function createBreadcrumbsJsonLd(
  items: { name: string; path: string }[],
  baseUrl: string = SITE_URL
) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path.startsWith("http") ? item.path : `${baseUrl}${item.path}`,
    })),
  };
}

/**
 * Generate FAQPage Schema JSON-LD
 */
export function createFaqJsonLd(faqs: { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.a,
      },
    })),
  };
}

/**
 * Generate Article Schema JSON-LD
 */
export function createArticleJsonLd({
  title,
  description,
  path,
  datePublished,
  dateModified,
  ogImage = `${SITE_URL}/opengraph-image`,
  authorName = "Prem Jain",
  authorUrl = `${SITE_URL}/founder`,
  baseUrl = SITE_URL,
  inLanguage = "en",
}: {
  title: string;
  description: string;
  path: string;
  datePublished: string;
  dateModified?: string;
  ogImage?: string;
  authorName?: string;
  authorUrl?: string;
  baseUrl?: string;
  inLanguage?: string;
}) {
  const url = `${baseUrl}${path}`;
  return {
    "@type": "Article",
    "@id": `${url}#article`,
    headline: title,
    description,
    url,
    inLanguage,
    datePublished,
    dateModified: dateModified || datePublished,
    image: ogImage,
    author: {
      "@type": "Person",
      name: authorName,
      url: authorUrl,
    },
    publisher: SHARED_JSONLD_GRAPH.organization,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
  };
}

/**
 * Generate Course Schema JSON-LD for Global Curricula (Study Subdomain)
 */
export function createCourseJsonLd({
  name,
  description,
  path,
  courseCode,
  provider = "Learning Allied Study",
  educationalCredentialAwarded,
  academicYear = "2026-2027",
}: {
  name: string;
  description: string;
  path: string;
  courseCode?: string;
  provider?: string;
  educationalCredentialAwarded?: string;
  academicYear?: string;
}) {
  const url = `${STUDY_SITE_URL}${path}`;
  return {
    "@type": "Course",
    "@id": `${url}#course`,
    name,
    description,
    url,
    courseCode: courseCode || name,
    provider: {
      "@type": "Organization",
      name: provider,
      sameAs: STUDY_SITE_URL,
    },
    educationalCredentialAwarded,
    timeRequired: "P3M",
    inLanguage: "en",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      category: "Free",
      price: "0",
      priceCurrency: "USD",
    },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: "PT2H",
      instructor: {
        "@type": "EducationalOrganization",
        name: "Learning Allied Study AI Socratic Engine",
      },
      startDate: `${academicYear.split("-")[0]}-08-01`,
    },
  };
}

/**
 * Generate EducationalOccupationalProgram Schema JSON-LD (Study Subdomain)
 */
export function createProgramJsonLd({
  name,
  description,
  path,
  timeToComplete = "P1Y",
  educationalCredentialAwarded,
}: {
  name: string;
  description: string;
  path: string;
  timeToComplete?: string;
  educationalCredentialAwarded?: string;
}) {
  const url = `${STUDY_SITE_URL}${path}`;
  return {
    "@type": "EducationalOccupationalProgram",
    "@id": `${url}#program`,
    name,
    description,
    url,
    provider: { "@id": `${SITE_URL}/#organization` },
    timeToComplete,
    educationalCredentialAwarded,
  };
}

/**
 * Generate LearningResource + TechArticle Schema JSON-LD for Skills tutorials & labs
 */
export function createLearningResourceJsonLd({
  name,
  description,
  path,
  educationalLevel = "Beginner",
  learningResourceType = "Interactive Tutorial",
  programmingLanguage,
  teaches,
  aboutNames = [],
  baseUrl = SITE_URL,
}: {
  name: string;
  description: string;
  path: string;
  educationalLevel?: string;
  learningResourceType?: string;
  programmingLanguage?: string;
  teaches?: string;
  aboutNames?: string[];
  baseUrl?: string;
}) {
  const url = `${baseUrl}${path}`;
  return [
    {
      "@type": "TechArticle",
      "@id": `${url}#tech-article`,
      headline: name,
      description,
      url,
      inLanguage: "en",
      datePublished: "2026-11-01",
      dateModified: "2026-12-01",
      image: `${baseUrl}/skills/opengraph-image`,
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": url,
      },
      isPartOf: { "@id": `${baseUrl}/#website` },
    },
    {
      "@type": "LearningResource",
      "@id": `${url}#learning-resource`,
      name,
      description,
      url,
      inLanguage: "en",
      isAccessibleForFree: true,
      educationalLevel,
      learningResourceType,
      ...(programmingLanguage ? { programmingLanguage } : {}),
      ...(teaches ? { teaches } : {}),
      ...(aboutNames.length > 0
        ? {
            about: aboutNames.map((topic) => ({
              "@type": "Thing",
              name: topic,
            })),
          }
        : {}),
      provider: { "@id": `${SITE_URL}/#organization` },
    },
  ];
}

/**
 * Generate ItemList of Courses JSON-LD for Skills hub & category pages
 */
export function createSkillItemListJsonLd({
  name,
  path,
  items,
  baseUrl = SITE_URL,
}: {
  name: string;
  path: string;
  items: { name: string; description: string; path: string }[];
  baseUrl?: string;
}) {
  const url = `${baseUrl}${path}`;
  return {
    "@type": "ItemList",
    "@id": `${url}#itemlist`,
    name,
    url,
    numberOfItems: items.length,
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "Course",
        name: item.name,
        description: item.description,
        url: `${baseUrl}${item.path}`,
        provider: {
          "@type": "Organization",
          name: "Learning Allied",
          sameAs: SITE_URL,
        },
        offers: {
          "@type": "Offer",
          category: "Free",
          price: "0",
          priceCurrency: "USD",
        },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "online",
          courseWorkload: "PT2H",
        },
      },
    })),
  };
}
