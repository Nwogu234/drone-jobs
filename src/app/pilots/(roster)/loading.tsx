export default function PilotsLoading() {
  return (
    <div className="container-page pb-10 pt-6 lg:py-14" aria-busy="true">
      <p className="readout flex items-center gap-2 text-sm font-semibold text-brand-300">
        <span className="dj-blink h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
        Pulling the pilot roster...
      </p>
      <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <li key={n} className="card h-72 overflow-hidden">
            <div className="h-10 border-b border-slate-800 bg-slate-950/50" />
            <div className="space-y-3 p-5">
              <div className="h-5 w-2/3 rounded bg-slate-800" />
              <div className="h-4 w-1/3 rounded bg-slate-800/70" />
              <div className="mt-6 h-4 w-full rounded bg-slate-800/50" />
              <div className="h-4 w-5/6 rounded bg-slate-800/50" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
