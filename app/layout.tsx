import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "@/lib/dom-guard";
import "katex/dist/katex.min.css";
import "./globals.css";
import {
  SHARED_JSONLD_GRAPH,
  STUDY_JSONLD_GRAPH,
  SITE_URL,
  STUDY_SITE_URL,
} from "@/lib/seo";
import { getRequestHostFromHeaders, isStudyHost } from "@/lib/workspace/host";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  interactiveWidget: "resizes-content",
};

export async function generateMetadata(): Promise<Metadata> {
  let host = "";
  try {
    host = getRequestHostFromHeaders(headers());
  } catch {}
  const study = isStudyHost(host);

  const baseUrl = study ? STUDY_SITE_URL : SITE_URL;
  const googleToken = study
    ? process.env.NEXT_PUBLIC_STUDY_GSC_VERIFICATION ||
      process.env.NEXT_PUBLIC_GSC_VERIFICATION ||
      "googlea0922a137d66d3af"
    : process.env.NEXT_PUBLIC_GSC_VERIFICATION || "googlea0922a137d66d3af";
  const verification = {
    google: googleToken,
    other: {
      ...(process.env.NEXT_PUBLIC_BING_VERIFICATION
        ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_VERIFICATION }
        : {}),
    },
  };

  if (study) {
    return {
      metadataBase: new URL(STUDY_SITE_URL),
      title: {
        default: "Learning Allied Study — AI-Powered Personal Learning Platform",
        template: "%s | Learning Allied Study",
      },
      description:
        "An AI-powered personal learning platform that helps students understand, practise, improve, and master what they study across Learning Hub, Arena, and Socratic AI Tutor.",
      keywords: [
        "learning allied study",
        "ai study partner",
        "socratic ai tutor",
        "learning hub",
        "adaptive quiz arena",
        "spaced repetition revision",
        "curriculum study guide",
      ],
      authors: [{ name: "Prem Jain", url: `${SITE_URL}/founder` }],
      creator: "Prem Jain",
      publisher: "Learning Allied Study",
      icons: {
        icon: "/favicon.ico",
        shortcut: "/favicon.ico",
        apple: "/learningallied-white.svg",
      },
      alternates: {
        canonical: `${STUDY_SITE_URL}/`,
        languages: {
          en: `${STUDY_SITE_URL}/`,
          "x-default": `${STUDY_SITE_URL}/`,
        },
      },
      openGraph: {
        title: "Learning Allied Study — Understand, Practise & Master What You Study",
        description:
          "AI-powered personal learning platform with Learning Hub, Arena, Socratic AI Tutor, Study Planner, and Spaced Review.",
        url: STUDY_SITE_URL,
        siteName: "Learning Allied Study",
        images: [
          {
            url: `${STUDY_SITE_URL}/opengraph-image`,
            width: 1200,
            height: 630,
            alt: "Learning Allied Study",
          },
        ],
        locale: "en_IN",
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title: "Learning Allied Study — Personal AI Learning Platform",
        description:
          "Understand, practise, improve, and master what you study with Learning Hub, Arena, and Socratic AI Tutor.",
        images: [`${STUDY_SITE_URL}/opengraph-image`],
        creator: "@itzprem109",
        site: "@itzprem109",
      },
      robots: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
      verification,
    };
  }

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: "Learning Allied — Universal AI Learning, Research & Productivity Workspace",
      template: "%s | Learning Allied",
    },
    description:
      "A universal AI workspace where project-based research, structured roadmaps and strategies, general AI chat, and your personal knowledge library work together.",
    keywords: [
      "universal ai workspace",
      "ai research platform",
      "project-based research ai",
      "structured planning ai",
      "personal knowledge library",
      "learning allied",
    ],
    authors: [{ name: "Prem Jain", url: `${SITE_URL}/founder` }],
    creator: "Prem Jain",
    publisher: "Learning Allied",
    icons: {
      icon: "/favicon.ico",
      shortcut: "/favicon.ico",
      apple: "/learningallied-white.svg",
    },
    alternates: {
      canonical: SITE_URL,
      languages: {
        en: SITE_URL,
        "x-default": SITE_URL,
      },
    },
    openGraph: {
      title: "Learning Allied — Universal AI Learning, Research & Productivity Workspace",
      description:
        "Conduct project-based research with verified sources, build reviewable plans and roadmaps, chat with AI, and organize your knowledge library.",
      url: SITE_URL,
      siteName: "Learning Allied",
      images: [
        {
          url: `${SITE_URL}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: "Learning Allied Universal AI Workspace",
        },
      ],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Learning Allied — Universal AI Learning, Research & Productivity Workspace",
      description:
        "Project-based research, structured planning, general AI chat, and personal knowledge library in one connected workspace.",
      images: [`${SITE_URL}/opengraph-image`],
      creator: "@itzprem109",
      site: "@itzprem109",
    },
    robots: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
    verification,
  };
}

const ROOT_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    SHARED_JSONLD_GRAPH.website,
    SHARED_JSONLD_GRAPH.softwareApplication,
  ],
};

const STUDY_ROOT_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    STUDY_JSONLD_GRAPH.website,
    STUDY_JSONLD_GRAPH.softwareApplication,
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let host = "";
  try {
    host = getRequestHostFromHeaders(headers());
  } catch {}
  const study = isStudyHost(host);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="dark light" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(study ? STUDY_ROOT_JSON_LD : ROOT_JSON_LD),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var v=localStorage.getItem('learning-allied-theme')||localStorage.getItem('aquila-theme');if(v==='dark'){document.documentElement.classList.remove('light-mode');}else{document.documentElement.classList.add('light-mode');}}catch(e){}})();(function(){try{if(typeof window!=='undefined'&&window.Node){var p=Node.prototype;if(!p.__react_dom_guard__){p.__react_dom_guard__=true;var rc=p.removeChild;p.removeChild=function(c){if(c&&c.parentNode!==this){return c.parentNode?c.parentNode.removeChild(c):c;}return rc.apply(this,arguments);};var ib=p.insertBefore;p.insertBefore=function(n,r){if(r&&r.parentNode!==this){return r.parentNode?r.parentNode.insertBefore(n,r):this.appendChild(n);}return ib.apply(this,arguments);};var rep=p.replaceChild;p.replaceChild=function(n,o){if(o&&o.parentNode!==this){return o.parentNode?o.parentNode.replaceChild(n,o):this.appendChild(n);}return rep.apply(this,arguments);};}}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
