import curriculumData from "./global-curriculum.json";

export interface CurriculumCountry {
  code: string;
  name: string;
  slug: string;
  region: string;
  flagEmoji: string;
}

export interface CurriculumGrade {
  id: string;
  label: string;
  shortLabel?: string;
  stageName?: string;
  numericGrade?: number;
  sortOrder?: number;
}

export interface CurriculumChapter {
  id: string;
  title: string;
  gradeIds?: string[];
  description?: string;
}

export interface CurriculumSubject {
  id: string;
  name: string;
  category?: string;
  requirement?: string;
  gradeLevel?: string;
  gradeIds?: string[];
  description?: string;
  verificationStatus?: string;
  chapters?: CurriculumChapter[];
}

export interface CurriculumTrack {
  id: string;
  countryCode: string;
  name: string;
  shortName?: string;
  slug?: string;
  authorityType?: string;
  description?: string;
  officialUrl?: string;
  academicYear?: string;
  verificationStatus: string;
  supportedLocales?: string[];
  regionalConventions?: {
    locale?: string;
    spellingVariant?: string;
    mathTerminology?: {
      divisionOfOperations?: string;
    };
    examQuestionStyle?: string;
  };
  hierarchyTerminology?: {
    stageLabel?: string;
    gradeLabel?: string;
    subjectLabel?: string;
    chapterLabel?: string;
    lessonLabel?: string;
  };
  grades?: CurriculumGrade[];
  subjects?: CurriculumSubject[];
}

export const INTL_COUNTRY: CurriculumCountry = {
  code: "INTL",
  name: "International Curricula",
  slug: "international",
  region: "Global",
  flagEmoji: "🌐",
};

const ALL_COUNTRIES: CurriculumCountry[] = [
  ...(curriculumData.countries as CurriculumCountry[]),
  INTL_COUNTRY,
];

const ALL_TRACKS: CurriculumTrack[] = curriculumData.tracks as CurriculumTrack[];

export function getAllCountries(): CurriculumCountry[] {
  return ALL_COUNTRIES;
}

export function getAllTracks(): CurriculumTrack[] {
  return ALL_TRACKS;
}

export function findCountry(param: string): CurriculumCountry | undefined {
  const clean = String(param || "").trim();
  const upper = clean.toUpperCase();
  const lower = clean.toLowerCase();
  if (upper === "INTL" || lower === "international") return INTL_COUNTRY;
  return ALL_COUNTRIES.find(
    (c) => c.code.toUpperCase() === upper || c.slug.toLowerCase() === lower
  );
}

export function getTracksForCountry(countryCode: string): CurriculumTrack[] {
  const upper = String(countryCode || "").toUpperCase();
  return ALL_TRACKS.filter((t) => t.countryCode.toUpperCase() === upper);
}

export function findTrack(
  countryParam: string,
  trackParam: string
): { country: CurriculumCountry; track: CurriculumTrack } | null {
  const country = findCountry(countryParam);
  if (!country) return null;
  const trackId = String(trackParam || "").toLowerCase();
  const track = ALL_TRACKS.find(
    (t) =>
      t.id.toLowerCase() === trackId &&
      t.countryCode.toUpperCase() === country.code.toUpperCase()
  );
  if (!track) return null;
  return { country, track };
}

export function findSubject(
  countryParam: string,
  trackParam: string,
  subjectParam: string
): {
  country: CurriculumCountry;
  track: CurriculumTrack;
  subject: CurriculumSubject;
} | null {
  const match = findTrack(countryParam, trackParam);
  if (!match) return null;
  const subjId = String(subjectParam || "").toLowerCase();
  const subject = (match.track.subjects || []).find(
    (s) => s.id.toLowerCase() === subjId
  );
  if (!subject) return null;
  return { ...match, subject };
}

export function isTrackIndexable(track: CurriculumTrack): boolean {
  const isVerified =
    track.verificationStatus === "officially_verified" ||
    track.verificationStatus === "partially_verified";
  return isVerified && (track.subjects?.length || 0) > 0;
}

export function isSubjectIndexable(
  track: CurriculumTrack,
  subject: CurriculumSubject
): boolean {
  if (!isTrackIndexable(track)) return false;
  return (subject.chapters?.length || 0) > 0 || Boolean(subject.description);
}

export function getIndexableCountryCodes(): string[] {
  const codes = new Set<string>();
  for (const track of ALL_TRACKS) {
    if (isTrackIndexable(track) && track.countryCode) {
      codes.add(track.countryCode.toLowerCase());
    }
  }
  return Array.from(codes);
}
