interface LicencePreviewProps {
  flag: string;
  regulatorShort: string;
  /** "Preview" while the pilot is filling the form in, "Issued" once listed. */
  status: string;
  businessName: string;
  base: string;
  tier: string;
  rangeKm: number;
  services: string[];
  insured: boolean;
  className?: string;
}

function Value({ value, className = "" }: { value: string; className?: string }) {
  return value ? (
    <dd key={value} className={`dj-rise mt-0.5 break-words text-sm font-semibold leading-snug ${className || "text-white"}`}>
      {value}
    </dd>
  ) : (
    <dd className="mt-0.5 text-sm text-slate-600" aria-label="Not set yet">
      · · ·
    </dd>
  );
}

/**
 * The pilot's directory listing as a licence card that fills in while they
 * type, the pilot-side twin of the client's job ticket.
 */
export default function LicencePreview({
  flag,
  regulatorShort,
  status,
  businessName,
  base,
  tier,
  rangeKm,
  services,
  insured,
  className = "",
}: LicencePreviewProps) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-dashed border-amber-400/40 bg-slate-950/60 ${className}`}
      aria-label="Your licence card"
    >
      <div className="flex items-center justify-between gap-3 border-b border-dashed border-amber-400/30 bg-gradient-to-r from-amber-400/10 to-transparent px-4 py-2">
        <p className="readout text-[11px] font-semibold text-slate-300">
          <span aria-hidden="true">{flag}</span> {regulatorShort} · Commercial operator
        </p>
        <p className="readout text-[11px] font-semibold text-amber-300">{status}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-4 py-3">
        <div className="col-span-2">
          <dt className="readout-label">Operator</dt>
          <Value value={businessName.trim()} />
        </div>
        <div>
          <dt className="readout-label">Base</dt>
          <Value value={base.trim()} />
        </div>
        <div>
          <dt className="readout-label">Range</dt>
          <Value value={`${rangeKm} km`} />
        </div>
        <div className="col-span-2">
          <dt className="readout-label">Licence tier</dt>
          <Value value={tier} className="text-brand-200" />
        </div>
        <div>
          <dt className="readout-label">Insurance</dt>
          <Value value={insured ? "Commercial cover" : ""} className="text-emerald-300" />
        </div>
        <div>
          <dt className="readout-label">Services</dt>
          <Value value={services.join(", ")} />
        </div>
      </dl>
    </div>
  );
}
