"use client";

import { useState } from "react";
import { useT } from "@/components/LangProvider";
import { useLocRouter } from "@/components/useLocRouter";
import ModelPicker, { modelSearchHref, type ModelChoice } from "@/components/ModelPicker";      // patch-search-no-year

/**
 * The home page's vehicle picker: brand and model (no year: patch-search-no-year), then "Show parts" opens the search page filtered to that model.
 * patch-picker-navy: on a phone the box is NAVY (like the product cards) with a gold car icon and a white title, white boxes that get a gold ring
 * when tapped, the model box once a brand is chosen (ModelPicker progressive), and a button that says "Choose your car" (dashed) until a model is
 * chosen, then turns gold: "Show parts →". A computer keeps the white box.
 */
// patch-phone-shorter: a shorter box on a phone (40 px brand field and button, tighter spacing). patch-tablet-line: the tablet's smaller title is set from the box (the title keeps its own classes)
export default function HeroPicker() {
  const t = useT();
  const router = useLocRouter();
  const [choice, setChoice] = useState<ModelChoice | null>(null);
  return (
    <div data-testid="hero-picker" className="md:max-lg:[&_h2]:mb-1.5 md:max-lg:[&_h2]:text-base md:max-lg:flex md:max-lg:h-[170px] md:max-lg:flex-col md:max-lg:p-3.5 md:max-lg:[&_label]:mb-0.5 md:max-lg:[&_label]:text-xs md:max-lg:[&_select]:min-h-[38px] md:max-lg:[&_select]:text-sm rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 lg:flex lg:flex-col lg:p-4 lg:[&_label]:mb-1 lg:[&_label]:text-xs lg:[&_select]:min-h-[42px] lg:[&_select]:text-sm max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:px-3 max-md:py-2 max-md:[&_h2]:mb-1.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-10 max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30">          {/* a phone: no "Brand", "Model"... titles over the boxes (each box says "Choose a brand"...); screen readers still have them */}
      <h2 className="mb-4 text-xl font-bold lg:mb-2 lg:text-[19px] max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-signal md:hidden"><path d="M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></svg>
        {t("picker_title")}
      </h2>
      {/* patch-hero-row: on a computer the box is 200 px: less space, 42 px boxes, the button at the foot */}
      <form
        className="lg:flex lg:flex-1 lg:flex-col md:max-lg:flex md:max-lg:flex-1 md:max-lg:flex-col"      /* patch-tablet-home: 170 px high beside the numbers on a tablet */
        onSubmit={(e) => {
          e.preventDefault();
          if (choice) router.push(modelSearchHref(choice));
        }}
      >
        <ModelPicker idPrefix="hp" onChange={setChoice} progressive />
        <button type="submit" disabled={!choice} className="mt-4 min-h-13 w-full lg:mt-auto lg:min-h-11 md:max-lg:mt-auto md:max-lg:min-h-10 max-md:mt-1.5 max-md:min-h-10 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100">
          <span className="max-md:hidden">{t("home_picker_cta")}</span>
          <span className="md:hidden">{choice ? <>{t("home_picker_cta")} <span aria-hidden="true" className="inline-block rtl:rotate-180">→</span></> : t("picker_choose_car")}</span>
        </button>
      </form>
    </div>
  );
}
