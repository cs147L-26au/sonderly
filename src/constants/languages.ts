// Language tags stored in user_preferences.
export const languages: Readonly<Record<string, string>> = {
  ar: "Arabic",
  bn: "Bengali",
  yue: "Cantonese",
  en: "English",
  fr: "French",
  de: "German",
  hi: "Hindi",
  id: "Indonesian",
  it: "Italian",
  ja: "Japanese",
  ko: "Korean",
  zh: "Mandarin Chinese",
  fa: "Persian",
  pt: "Portuguese",
  pa: "Punjabi",
  ru: "Russian",
  es: "Spanish",
  tl: "Tagalog",
  ta: "Tamil",
  te: "Telugu",
  th: "Thai",
  tr: "Turkish",
  uk: "Ukrainian",
  ur: "Urdu",
  vi: "Vietnamese",
};

export function languageName(tag: string): string {
  if (Object.hasOwn(languages, tag)) return languages[tag];
  try {
    return new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(tag) ?? "Other language";
  } catch {
    return "Other language";
  }
}
