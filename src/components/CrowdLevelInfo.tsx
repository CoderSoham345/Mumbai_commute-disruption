/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useId, useRef, useState } from "react";
import { Info } from "lucide-react";
import { CROWD_DISCLAIMER } from "../utils/crowdComfort";

/**
 * Small (i) popover next to crowd labels explaining that the levels are
 * heuristics from time, direction, and corridor — not live sensor data.
 * Opens on click or keyboard focus, and closes with Escape or blur.
 */
export function CrowdLevelInfo() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <span
      className="relative inline-flex shrink-0 align-middle"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label="How crowd levels are estimated"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((value) => !value);
        }}
        onFocus={() => setOpen(true)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-white/10 text-slate-300 backdrop-blur transition-colors hover:bg-white/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <Info size={12} aria-hidden="true" />
      </button>
      {open && (
        <span
          id={popoverId}
          role="tooltip"
          className="absolute left-0 top-full z-50 mt-2 w-72 rounded-xl border border-white/15 bg-slate-950/90 p-3 text-left shadow-xl backdrop-blur-md"
        >
          <span className="mb-1 block text-[11px] font-bold text-white">
            How crowd levels are estimated
          </span>
          <span className="mb-2 block text-[11px] leading-relaxed text-slate-300">
            {CROWD_DISCLAIMER}
          </span>
          <span className="block space-y-1 text-[11px] leading-relaxed text-slate-300">
            <span className="block">
              <strong className="text-rose-300">High</strong> — peak-direction travel: inbound in the
              morning peak (08:00–11:00 IST) or outbound in the evening peak (17:30–21:00 IST).
            </span>
            <span className="block">
              <strong className="text-amber-300">Moderate</strong> — counter-peak or unknown
              direction during peaks, or an unparsable departure time.
            </span>
            <span className="block">
              <strong className="text-emerald-300">Low</strong> — off-peak departure times.
            </span>
          </span>
          <span className="mt-2 block text-[11px] leading-relaxed text-slate-400">
            Direction is inferred only when both stations are on the same Central, Western, or
            Harbour corridor. Service type is shown in the reason text but does not change the level.
          </span>
        </span>
      )}
    </span>
  );
}
