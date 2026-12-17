// PeoplePilot logo: a gradient paper-plane mark plus a two-tone wordmark.
// tone="dark" is for dark backgrounds (sidebar, auth hero); "light" for white ones.

const SIZES = {
  sm: { box: 'h-8 w-8 rounded-lg', icon: 'h-4 w-4', text: 'text-base' },
  md: { box: 'h-9 w-9 rounded-xl', icon: 'h-[18px] w-[18px]', text: 'text-lg' },
  lg: { box: 'h-11 w-11 rounded-xl', icon: 'h-6 w-6', text: 'text-2xl' },
};

export function BrandMark({ size = 'md', className = '' }) {
  const s = SIZES[size];
  return (
    <span className={`relative flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-500/30 ring-1 ring-white/20 ${s.box} ${className}`}>
      <svg viewBox="0 0 24 24" fill="none" className={s.icon} aria-hidden="true">
        <path d="M3 11.2 20.5 3.5l-7.7 17.5-2.3-7.2L3 11.2Z" fill="currentColor" fillOpacity=".95" />
        <path d="M10.5 13.8 20.5 3.5" stroke="#7c3aed" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-white/80" />
    </span>
  );
}

export default function Brand({ tone = 'light', size = 'md', tagline, className = '' }) {
  const s = SIZES[size];
  const dark = tone === 'dark';
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <BrandMark size={size} />
      <div className="leading-none">
        <p className={`font-bold tracking-tight ${s.text}`}>
          <span className={dark ? 'text-white' : 'text-slate-900'}>People</span>
          <span className={`bg-gradient-to-r bg-clip-text text-transparent ${dark ? 'from-indigo-300 via-violet-300 to-fuchsia-300' : 'from-brand-600 via-violet-600 to-fuchsia-600'}`}>Pilot</span>
        </p>
        {tagline && <p className={`mt-1 text-[11px] font-medium ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{tagline}</p>}
      </div>
    </div>
  );
}
