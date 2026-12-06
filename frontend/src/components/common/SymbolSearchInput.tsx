import { useEffect, useRef, useState } from "react";

import { searchMarketSymbols } from "../../services/market";
import type { SymbolSearchItem } from "../../types/market";

interface SymbolSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectSymbol: (symbol: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  inputClassName?: string;
  wrapperClassName?: string;
}

export function SymbolSearchInput({
  value,
  onChange,
  onSelectSymbol,
  placeholder = "Ticker or company (Apple, AAPL)",
  ariaLabel,
  inputClassName = "w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#EEF2FF] placeholder-[#7F8EA8] focus:border-[#7C5CFF] focus:outline-none",
  wrapperClassName = "relative flex-1",
}: SymbolSearchInputProps) {
  const [results, setResults] = useState<SymbolSearchItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  useEffect(() => {
    const trimmed = value.trim();
    if (!dirtyRef.current) {
      return;
    }
    if (trimmed.length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchMarketSymbols(trimmed, 6);
        if (!cancelled) {
          setResults(res.results);
          setOpen(res.results.length > 0);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
          setOpen(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value]);

  const handlePick = (item: SymbolSearchItem) => {
    dirtyRef.current = false;
    onChange(item.symbol);
    setOpen(false);
    setResults([]);
    onSelectSymbol(item.symbol);
  };

  return (
    <div ref={rootRef} className={wrapperClassName}>
      <input
        type="text"
        value={value}
        onChange={(e) => {
          dirtyRef.current = true;
          onChange(e.target.value);
        }}
        onFocus={() => {
          if (results.length > 0) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Enter") {
            dirtyRef.current = false;
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        className={inputClassName}
      />

      {open && (results.length > 0 || loading) && (
        <div
          role="listbox"
          aria-label="Company search suggestions"
          className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-md border border-[#1A2338] bg-[#090E1A] shadow-xl"
        >
          {results.map((item) => (
            <button
              key={item.symbol}
              type="button"
              role="option"
              aria-selected={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handlePick(item)}
              className="flex w-full items-center justify-between gap-2 border-b border-[#1A2338]/60 px-2.5 py-2 text-left text-xs last:border-b-0 hover:bg-[#7C5CFF]/15"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#22C55E]">{item.symbol}</span>
                  <span className="truncate font-medium text-[#EEF2FF]">{item.name}</span>
                </div>
                <div className="text-[10px] text-[#7F8EA8]">
                  {item.exchange || "Market"} · {item.quote_type}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
