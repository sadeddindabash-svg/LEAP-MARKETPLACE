import type { ReactElement } from "react";
import type { FlagCode } from "@/lib/countryFlags";

/**
 * A small flag (21 x 14 px) drawn as a picture of its own: no emoji (Windows does not draw flag emoji), no download. Each is a simple shape, drawn to the official colours and proportions as closely as a 21 px flag allows.
 * Only the flags that can be drawn faithfully are here (see lib/countryFlags.ts); any other country keeps the globe.
 */
const FLAGS: Record<FlagCode, ReactElement> = {
  CN: (<><rect width="30" height="20" fill="#de2910" /><g fill="#ffde00"><path d="M5.00 2.00L5.67 4.07L7.85 4.07L6.09 5.35L6.76 7.43L5.00 6.15L3.24 7.43L3.91 5.35L2.15 4.07L4.33 4.07Z" /><path d="M9.14 2.51L9.62 1.97L9.25 1.34L9.91 1.63L10.39 1.08L10.33 1.80L11.00 2.09L10.29 2.25L10.22 2.97L9.85 2.35Z" /><path d="M11.01 4.14L11.66 3.82L11.56 3.10L12.07 3.62L12.72 3.30L12.38 3.95L12.88 4.47L12.17 4.34L11.83 4.99L11.73 4.27Z" /><path d="M11.04 6.73L11.76 6.70L11.96 6.00L12.21 6.68L12.94 6.66L12.37 7.10L12.62 7.79L12.01 7.38L11.44 7.83L11.64 7.13Z" /><path d="M9.22 8.38L9.90 8.63L10.35 8.06L10.32 8.79L11.00 9.05L10.30 9.24L10.26 9.96L9.87 9.36L9.16 9.55L9.62 8.98Z" /></g></>),
  JP: (<><rect width="30" height="20" fill="#fff" /><circle cx="15" cy="10" r="6" fill="#bc002d" /></>),
  DE: (<><rect width="30" height="20" fill="#000" /><rect y="6.67" width="30" height="13.33" fill="#dd0000" /><rect y="13.33" width="30" height="6.67" fill="#ffce00" /></>),
  FR: (<><rect width="30" height="20" fill="#fff" /><rect width="10" height="20" fill="#0055a4" /><rect x="20" width="10" height="20" fill="#ef4135" /></>),
  IT: (<><rect width="30" height="20" fill="#fff" /><rect width="10" height="20" fill="#009246" /><rect x="20" width="10" height="20" fill="#ce2b37" /></>),
  AE: (<><rect width="30" height="20" fill="#fff" /><rect x="7.5" width="22.5" height="6.67" fill="#00732f" /><rect x="7.5" y="13.33" width="22.5" height="6.67" fill="#000" /><rect width="7.5" height="20" fill="#f00" /></>),
  TR: (<><rect width="30" height="20" fill="#e30a17" /><circle cx="10.5" cy="10" r="5" fill="#fff" /><circle cx="11.9" cy="10" r="4" fill="#e30a17" /><path d="M13.70 10.00L15.43 9.44L15.43 7.62L16.50 9.09L18.22 8.53L17.15 10.00L18.22 11.47L16.50 10.91L15.43 12.38L15.43 10.56Z" fill="#fff" /></>),
  VN: (<><rect width="30" height="20" fill="#da251d" /><path d="M15.00 3.80L16.39 8.08L20.90 8.08L17.25 10.73L18.64 15.02L15.00 12.37L11.36 15.02L12.75 10.73L9.10 8.08L13.61 8.08Z" fill="#ff0" /></>),
  TH: (<><rect width="30" height="20" fill="#a51931" /><rect y="3.33" width="30" height="13.33" fill="#f4f5f8" /><rect y="6.67" width="30" height="6.67" fill="#2d2a4a" /></>),
  IN: (<><rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#f93" /><rect y="13.33" width="30" height="6.67" fill="#138808" /><circle cx="15" cy="10" r="2.3" fill="none" stroke="#000080" strokeWidth="0.6" /><circle cx="15" cy="10" r="0.5" fill="#000080" /></>),
  US: (<><rect width="30" height="20" fill="#fff" />{[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} y={(i * 20) / 13} width="30" height={20 / 13} fill="#b22234" />)}<rect width="12" height="10.77" fill="#3c3b6e" />{[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => <circle key={`${r}${c}`} cx={1.4 + c * 2.3} cy={1.5 + r * 2.4} r="0.5" fill="#fff" />))}</>),
  GB: (<><rect width="30" height="20" fill="#012169" /><path d="M0 0L30 20M30 0L0 20" stroke="#fff" strokeWidth="3.4" /><path d="M0 0L30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.2" /><path d="M15 0V20M0 10H30" stroke="#fff" strokeWidth="5.6" /><path d="M15 0V20M0 10H30" stroke="#c8102e" strokeWidth="3.2" /></>),
  // patch-ships-from-arabic-flag: more flags, each a simple shape in its official colours
  SA: (<><rect width="30" height="20" fill="#006c35" /><path d="M8 7.2q1.2-1.4 2.4 0t2.4 0 2.4 0 2.4 0 2.4 0 2.4 0" fill="none" stroke="#fff" strokeWidth="1.1" /><path d="M8.5 13h12.5l1.5-.9" fill="none" stroke="#fff" strokeWidth="1" /><rect x="9.6" y="12.3" width="0.8" height="1.6" fill="#fff" /></>),
  KW: (<><rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#007a3d" /><rect y="13.33" width="30" height="6.67" fill="#ce1126" /><path d="M0 0L7.5 6.67V13.33L0 20Z" fill="#000" /></>),
  QA: (<><rect width="30" height="20" fill="#8a1538" /><path d="M0 0H8.5L11 1.11L8.5 2.22L11 3.33L8.5 4.44L11 5.56L8.5 6.67L11 7.78L8.5 8.89L11 10L8.5 11.11L11 12.22L8.5 13.33L11 14.44L8.5 15.56L11 16.67L8.5 17.78L11 18.89L8.5 20H0Z" fill="#fff" /></>),
  BH: (<><rect width="30" height="20" fill="#ce1126" /><path d="M0 0H7.5L10.5 2L7.5 4L10.5 6L7.5 8L10.5 10L7.5 12L10.5 14L7.5 16L10.5 18L7.5 20H0Z" fill="#fff" /></>),
  OM: (<><rect width="30" height="20" fill="#db161b" /><rect x="7.5" width="22.5" height="6.67" fill="#fff" /><rect x="7.5" y="13.33" width="22.5" height="6.67" fill="#008000" /></>),
  JO: (<><rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#000" /><rect y="13.33" width="30" height="6.67" fill="#007a3d" /><path d="M0 0L15 10L0 20Z" fill="#ce1126" /><circle cx="5" cy="10" r="1.3" fill="#fff" /></>),
  EG: (<><rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#ce1126" /><rect y="13.33" width="30" height="6.67" fill="#000" /><rect x="13.6" y="7.6" width="2.8" height="4.8" rx="0.6" fill="#c09300" /></>),
  KR: (<><rect width="30" height="20" fill="#fff" /><circle cx="15" cy="10" r="5" fill="#0047a0" /><path d="M10 10a5 5 0 0 1 10 0a2.5 2.5 0 0 1-5 0a2.5 2.5 0 0 0-5 0Z" fill="#cd2e3a" /><g stroke="#000" strokeWidth="1"><path d="M4 4l2.5-1.8M4.6 4.9l2.5-1.8M5.2 5.8l2.5-1.8" /><path d="M22.3 14l2.5 1.8M22.9 13.1l2.5 1.8M23.5 12.2l2.5 1.8" /><path d="M4 16l2.5 1.8M4.6 15.1l2.5 1.8M5.2 14.2l2.5 1.8" /><path d="M22.3 6l2.5-1.8M22.9 6.9l2.5-1.8M23.5 7.8l2.5-1.8" /></g></>),
  ES: (<><rect width="30" height="20" fill="#aa151b" /><rect y="5" width="30" height="10" fill="#f1bf00" /></>),
  NL: (<><rect width="30" height="20" fill="#fff" /><rect width="30" height="6.67" fill="#ae1c28" /><rect y="13.33" width="30" height="6.67" fill="#21468b" /></>),
  BE: (<><rect width="30" height="20" fill="#fdda24" /><rect width="10" height="20" fill="#000" /><rect x="20" width="10" height="20" fill="#ef3340" /></>),
  PL: (<><rect width="30" height="20" fill="#fff" /><rect y="10" width="30" height="10" fill="#dc143c" /></>),
  SE: (<><rect width="30" height="20" fill="#006aa7" /><rect x="9" width="3.5" height="20" fill="#fecc00" /><rect y="8.25" width="30" height="3.5" fill="#fecc00" /></>),
};

export default function CountryFlag({ code }: { code: FlagCode }) {
  return (
    <svg aria-hidden="true" data-testid="country-flag" data-flag={code} viewBox="0 0 30 20" width="21" height="14" overflow="hidden" className="shrink-0 rounded-[2px] shadow-[0_0_0_1px_#d7e0e6]">
      {FLAGS[code]}
    </svg>
  );
}
