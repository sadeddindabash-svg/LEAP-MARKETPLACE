"use client";
// patch-visitors: two optional questions on the account page, gender and age range (services/api: GET/PUT /visitors/me/about).
// Admin > Visitors shows them only for buyers who answered; LEAP never guesses them. "Not set" clears an answer.
import { useEffect, useState } from "react";
import { getAuthToken } from "@/components/AuthProvider";
import { useT } from "@/components/LangProvider";
import InfoDot from "@/components/InfoDot";      // patch-info-dots

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");
type About = { gender: string | null; ageRange: string | null };
const AGES = ["18-24", "25-34", "35-44", "45-54", "55+"];

export default function AboutYouCard() {
  const t = useT();
  const [about, setAbout] = useState<About | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    let live = true;
    fetch(`${API}/visitors/me/about`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && d) setAbout({ gender: d.gender ?? null, ageRange: d.ageRange ?? null }); })
      .catch(() => { /* the card simply stays hidden */ });
    return () => { live = false; };
  }, []);
  if (!about) return null;

  const save = async (next: About) => {
    const token = getAuthToken();
    if (!token) return;
    setAbout(next); setState("saving");
    try {
      const r = await fetch(`${API}/visitors/me/about`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(next) });
      if (!r.ok) throw new Error();
      setState("saved");
    } catch { setState("error"); }
  };
  const select = "min-h-11 w-full rounded-[10px] border-[1.5px] border-line bg-white px-3 text-base text-ink focus:border-navy";
  return (
    <section data-testid="about-you" aria-labelledby="about-you-h" className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
      <div className="mb-4 flex items-center"><h2 id="about-you-h" className="text-lg font-bold text-navy">{t("about_you_title")}</h2><InfoDot text={t("about_you_text")} tone="gold" label={t("more_info")} /></div>{/* patch-info-dots */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-bold text-ink">{t("about_gender")}
          <select className={`${select} mt-1.5`} value={about.gender ?? ""} onChange={(e) => save({ ...about, gender: e.target.value || null })}>
            <option value="">{t("about_not_set")}</option>
            <option value="male">{t("about_male")}</option>
            <option value="female">{t("about_female")}</option>
            <option value="prefer_not">{t("about_prefer_not")}</option>
          </select>
        </label>
        <label className="block text-sm font-bold text-ink">{t("about_age")}
          <select className={`${select} mt-1.5`} value={about.ageRange ?? ""} onChange={(e) => save({ ...about, ageRange: e.target.value || null })}>
            <option value="">{t("about_not_set")}</option>
            {AGES.map((a) => <option key={a} value={a}>{a.replace("-", "–")}</option>)}
          </select>
        </label>
      </div>
      <p role="status" className={`mt-2 min-h-5 text-sm font-semibold ${state === "error" ? "text-[#a12a21]" : "text-[#0f6b49]"}`}>
        {state === "saved" ? t("about_saved") : state === "error" ? t("about_save_failed") : ""}
      </p>
    </section>
  );
}
