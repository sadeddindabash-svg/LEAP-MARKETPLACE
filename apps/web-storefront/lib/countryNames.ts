/**
 * patch-ships-from-arabic-flag: a country's name in Arabic, from its English name (or two-letter code) as the supplier's profile has it,
 * so "Ships from" is all Arabic on the Arabic site ("يشحن من مستودع السعودية", never "... Saudi Arabia"). The Arabic name the admin typed
 * for the country always wins (countryNameFor); this list is the fallback. A country in neither keeps its English name.
 */
const AR: Record<string, string> = {
  "saudi arabia": "السعودية", ksa: "السعودية", sa: "السعودية",
  "united arab emirates": "الإمارات", uae: "الإمارات", ae: "الإمارات",
  kuwait: "الكويت", kw: "الكويت", qatar: "قطر", qa: "قطر", bahrain: "البحرين", bh: "البحرين", oman: "عُمان", om: "عُمان",
  jordan: "الأردن", jo: "الأردن", egypt: "مصر", eg: "مصر", iraq: "العراق", iq: "العراق", lebanon: "لبنان", lb: "لبنان",
  syria: "سوريا", morocco: "المغرب", ma: "المغرب", algeria: "الجزائر", tunisia: "تونس", libya: "ليبيا", yemen: "اليمن", sudan: "السودان",
  china: "الصين", cn: "الصين", prc: "الصين", "hong kong": "هونغ كونغ", taiwan: "تايوان", japan: "اليابان", jp: "اليابان",
  "south korea": "كوريا الجنوبية", korea: "كوريا الجنوبية", kr: "كوريا الجنوبية", india: "الهند", in: "الهند", pakistan: "باكستان",
  thailand: "تايلاند", th: "تايلاند", vietnam: "فيتنام", "viet nam": "فيتنام", vn: "فيتنام", malaysia: "ماليزيا", indonesia: "إندونيسيا",
  singapore: "سنغافورة", philippines: "الفلبين", turkey: "تركيا", "türkiye": "تركيا", turkiye: "تركيا", tr: "تركيا", iran: "إيران",
  germany: "ألمانيا", de: "ألمانيا", france: "فرنسا", fr: "فرنسا", italy: "إيطاليا", it: "إيطاليا", spain: "إسبانيا", es: "إسبانيا",
  portugal: "البرتغال", netherlands: "هولندا", nl: "هولندا", belgium: "بلجيكا", be: "بلجيكا", poland: "بولندا", pl: "بولندا",
  sweden: "السويد", se: "السويد", austria: "النمسا", switzerland: "سويسرا", "czech republic": "التشيك", czechia: "التشيك",
  hungary: "المجر", romania: "رومانيا", russia: "روسيا", "united kingdom": "المملكة المتحدة", uk: "المملكة المتحدة", gb: "المملكة المتحدة",
  "united states": "الولايات المتحدة", "united states of america": "الولايات المتحدة", usa: "الولايات المتحدة", us: "الولايات المتحدة",
  canada: "كندا", mexico: "المكسيك", brazil: "البرازيل", argentina: "الأرجنتين", "south africa": "جنوب أفريقيا", australia: "أستراليا",
};

/** The Arabic name for a country written in English (or its code); null when it is not in the list. "China Warehouse" counts as China. */
export function arabicCountryName(name: string | null | undefined): string | null {
  const key = (name ?? "").trim().toLowerCase().replace(/\s+warehouse$/, "").replace(/\s+/g, " ");
  return AR[key] ?? null;
}

/** The country as the buyer reads it: Arabic site = the admin's Arabic name, else the list above, else the English one; English site = English. */
export function countryNameFor(lang: string, name: string | null | undefined, nameAr?: string | null): string {
  const en = (name ?? "").trim();
  if (lang !== "ar") return en;
  return (nameAr ?? "").trim() || arabicCountryName(en) || en;
}
