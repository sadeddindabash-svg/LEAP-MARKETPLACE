// Compare puts 2 to 4 parts side by side (the mobile app compares 2 to 4). The parts are named in the address (?ids=a,b,c), so a comparison can be shared or bookmarked.
export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;
/** On a phone or a tablet held upright (a screen under 1024 px wide, PHONE_MAX_WIDTH and below) only 2 parts are compared; the comparison table is not
 * wide enough for more (patch-tablet-tidy: was phones only, under 768 px). */
export const COMPARE_MAX_PHONE = 2;
export const PHONE_MAX_WIDTH = 1023;

/** The ids in ?ids=a,b,c: trimmed, without blanks or duplicates, at most four. */
export function parseIds(raw: string | undefined): string[] {
  return [...new Set((raw ?? "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, COMPARE_MAX);
}

/** The address of a comparison of these parts. */
export function compareHref(ids: string[], max: number = COMPARE_MAX): string {
  return `/compare?ids=${ids.slice(0, max).map(encodeURIComponent).join(",")}`;
}
