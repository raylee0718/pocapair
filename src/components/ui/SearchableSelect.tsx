"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

interface SearchableSelectProps {
  options: string[];
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "請選擇",
  searchPlaceholder = "輸入關鍵字搜尋...",
  emptyText = "找不到符合的項目",
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const normQ = q.replace(/[\s*\-()'’&.]/g, "");
    return options.filter((opt) => {
      const lower = opt.toLowerCase();
      if (lower.includes(q)) return true;
      return normQ.length > 0 && lower.replace(/[\s*\-()'’&.]/g, "").includes(normQ);
    });
  }, [options, query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#e2dde9] bg-white px-2.5 py-2 text-left text-xs font-semibold text-[#242936] outline-none transition-colors hover:border-[#cfd6e8] focus:border-[#8fa8d6]"
      >
        <span className="truncate">{value || placeholder}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#8a92a4] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[#e2dde9] bg-white shadow-xl">
          <div className="flex items-center gap-1.5 border-b border-[#f0ecf6] bg-[#faf9fc] px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#9ca3b5]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-[#242936] placeholder-[#9ca3b5] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-[#9ca3b5] hover:text-[#242936]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-[11px] text-[#9ca3b5]">
                {emptyText}
              </div>
            ) : (
              filtered.map((opt) => {
                const selected = opt === value;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors ${
                      selected
                        ? "bg-[#fdf2f6] font-bold text-[#cf5e85]"
                        : "text-[#242936] hover:bg-[#f4f7fd]"
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
