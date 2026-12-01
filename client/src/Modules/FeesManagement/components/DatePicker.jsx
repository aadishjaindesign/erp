import React, { useRef, useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';

/**
 * DatePicker with strict DD/MM/YYYY formatting:
 * - Displays DD/MM/YYYY format in the text input box
 * - Allows typing in DD/MM/YYYY directly
 * - Hidden native date picker for the interactive calendar popup
 * - Automatically keeps formatted display text and ISO YYYY-MM-DD in sync
 */
const DatePicker = ({
  label = '',
  value = '',
  onChange,
  className = '',
  placeholder = 'DD/MM/YYYY',
  ...props
}) => {
  const hiddenInputRef = useRef(null);

  // Convert YYYY-MM-DD or date string to DD/MM/YYYY for display
  const toDisplayFormat = (val) => {
    if (!val) return '';
    // If already in DD/MM/YYYY format
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) return val;
    // If in YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
      const parts = val.split('T')[0].split('-');
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  // Convert DD/MM/YYYY to YYYY-MM-DD
  const toIsoFormat = (val) => {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const parts = val.split('/');
    if (parts.length === 3 && parts[2].length === 4) {
      const day = parts[0].padStart(2, '0');
      const month = parts[1].padStart(2, '0');
      const year = parts[2];
      return `${year}-${month}-${day}`;
    }
    return val;
  };

  const [displayText, setDisplayText] = useState(() => toDisplayFormat(value));

  useEffect(() => {
    setDisplayText(toDisplayFormat(value));
  }, [value]);

  const handleTextChange = (e) => {
    const raw = e.target.value;
    
    if (raw === '') {
      setDisplayText('');
      onChange && onChange('');
      return;
    }

    // Auto-slash formatting logic
    const clean = raw.replace(/\D/g, '');
    const isDeleting = displayText && raw.length < displayText.length;
    let formatted = '';

    if (isDeleting) {
      if (clean.length <= 2) {
        formatted = clean;
      } else if (clean.length <= 4) {
        formatted = `${clean.slice(0, 2)}/${clean.slice(2)}`;
      } else {
        formatted = `${clean.slice(0, 2)}/${clean.slice(2, 4)}/${clean.slice(4, 8)}`;
      }
    } else {
      if (clean.length <= 2) {
        formatted = clean.length === 2 ? `${clean}/` : clean;
      } else if (clean.length <= 4) {
        formatted = clean.length === 4 ? `${clean.slice(0, 2)}/${clean.slice(2)}/` : `${clean.slice(0, 2)}/${clean.slice(2)}`;
      } else {
        formatted = `${clean.slice(0, 2)}/${clean.slice(2, 4)}/${clean.slice(4, 8)}`;
      }
    }

    setDisplayText(formatted);

    // If matches DD/MM/YYYY
    const parts = formatted.split('/');
    if (parts.length === 3 && parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const year = parseInt(parts[2], 10);
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= 2100) {
        const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        onChange && onChange(iso);
      }
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      onChange && onChange(formatted);
    }
  };

  const handleCalendarPickerChange = (e) => {
    const selectedIso = e.target.value;
    if (selectedIso) {
      setDisplayText(toDisplayFormat(selectedIso));
      onChange && onChange(selectedIso);
    }
  };

  // Desktop browsers (Chrome/Edge) need showPicker() to open the calendar on click.
  // On phones the tap lands directly on the native date input, which opens the system picker.
  const openCalendar = (e) => {
    const input = e?.currentTarget || hiddenInputRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') input.showPicker();
    } catch {
      // Not allowed/supported (e.g. iOS) — the native tap already opens the picker
    }
  };

  const isoValue = toIsoFormat(value);

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide">{label}</label>}
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          value={displayText}
          onChange={handleTextChange}
          placeholder={placeholder}
          className="w-full pl-11 pr-4 py-2 border border-[#DEDCD8] bg-white rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-300 transition-all font-mono"
          {...props}
        />
        {/* Calendar trigger: a transparent native date input sits exactly over the icon,
            so a tap/click on the icon opens the real calendar on every device */}
        <div className="absolute inset-y-0 left-0 w-10 flex items-center justify-center z-10 group">
          <Calendar size={15} className="text-slate-400 group-hover:text-amber-500 transition-colors pointer-events-none" />
          <input
            ref={hiddenInputRef}
            type="date"
            value={/^\d{4}-\d{2}-\d{2}$/.test(isoValue) ? isoValue : ''}
            onChange={handleCalendarPickerChange}
            onClick={openCalendar}
            disabled={props.disabled}
            aria-label="Open calendar"
            title="Open Calendar"
            className="date-picker-overlay absolute inset-0 w-full h-full opacity-0 cursor-pointer appearance-none bg-transparent border-0 p-0 m-0"
          />
        </div>
      </div>
    </div>
  );
};

export default DatePicker;
