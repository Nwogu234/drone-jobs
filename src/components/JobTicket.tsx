interface TicketField {
  label: string;
  /** Empty string while the visitor has not answered yet. */
  value: string;
}

interface JobTicketProps {
  /** "Draft" before sending, the job reference after. */
  reference: string;
  fields: TicketField[];
  className?: string;
}

/** The brief as a tear-off job ticket that fills in as the visitor answers. */
export default function JobTicket({ reference, fields, className = "" }: JobTicketProps) {
  return (
    <div className={`ticket px-4 py-3 ${className}`} aria-label="Your job ticket">
      <div className="flex items-center justify-between gap-3">
        <p className="readout-label !text-slate-400">Job ticket</p>
        <p className="readout text-[11px] font-semibold text-brand-300">{reference}</p>
      </div>
      <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-dashed border-slate-800 pt-2.5">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="readout-label">{field.label}</dt>
            {field.value ? (
              <dd key={field.value} className="dj-rise mt-0.5 break-words text-sm font-semibold leading-snug text-white">
                {field.value}
              </dd>
            ) : (
              <dd className="mt-0.5 text-sm text-slate-600" aria-label="Not set yet">
                · · ·
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}
