import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Styled replacement for a native <select>, with full keyboard support.
 * options: [{ value, label, icon?, hint? }]; onChange receives the value.
 */
export default function Dropdown({ value, onChange, options, label }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef(null);
  const list = useRef(null);
  const id = useId();
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);
  useEffect(() => { if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [open, active]);

  const show = () => { setActive(selectedIndex); setOpen(true); };
  const choose = (i) => { onChange(options[i].value); setOpen(false); };

  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    const last = options.length - 1;
    const move = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last }[e.key];
    if (move !== undefined) { e.preventDefault(); setActive(move); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } // close the list, not the surrounding modal
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) {
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setActive(i);
    }
  };

  const SelectedIcon = selected?.icon;
  return (
    <div className="relative" ref={root}>
      <button type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown}
        className={`input flex items-center gap-2.5 text-left ${open ? 'border-brand-500 ring-2 ring-brand-100' : ''}`}>
        {SelectedIcon && <SelectedIcon className="h-4 w-4 shrink-0 text-brand-600" />}
        <span className="flex-1 truncate">{selected?.label}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="absolute z-20 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          {options.map((o, i) => {
            const isSelected = o.value === value;
            return (
              <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={isSelected} onMouseEnter={() => setActive(i)} onClick={() => choose(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-sm ${i === active ? 'bg-brand-50' : ''} ${isSelected ? 'font-medium text-brand-700' : 'text-slate-700'}`}>
                {o.icon && <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${isSelected ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}><o.icon className="h-4 w-4" /></span>}
                <span className="flex-1">{o.label}</span>
                {o.hint && <span className="text-xs font-normal text-slate-500">{o.hint}</span>}
                <Check className={`h-4 w-4 shrink-0 text-brand-600 ${isSelected ? '' : 'invisible'}`} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
