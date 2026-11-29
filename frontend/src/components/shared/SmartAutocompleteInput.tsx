"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { normalizeVi, SuggestionItem } from "@/lib/data/cvSuggestions";

export interface SmartAutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  suggestions: SuggestionItem[];
  onSelectItem?: (value: string) => void;
  onEnterPress?: () => void;
  placeholder?: string;
  className?: string;
  wrapperClassName?: string;
  dropdownClassName?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  maxResults?: number;
  clearOnSelect?: boolean;
  openOnFocus?: boolean;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Shared text input with accent-insensitive Vietnamese autocomplete dropdown & keyboard navigation.
 */
export function SmartAutocompleteInput({
  value,
  onChange,
  suggestions,
  onSelectItem,
  onEnterPress,
  placeholder,
  className = "w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500",
  wrapperClassName = "relative flex-1 min-w-0",
  dropdownClassName = "",
  leftIcon,
  rightElement,
  maxResults = 8,
  clearOnSelect = false,
  openOnFocus = true,
  required = false,
  disabled = false,
  ariaLabel,
}: SmartAutocompleteInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeVi(value);
    if (!q) {
      return openOnFocus ? suggestions.slice(0, maxResults) : [];
    }
    const matches = suggestions.filter((item) => {
      if (normalizeVi(item.value).includes(q)) return true;
      if (item.subtitle && normalizeVi(item.subtitle).includes(q)) return true;
      if (item.keywords?.some((kw) => normalizeVi(kw).includes(q))) return true;
      return false;
    });
    return matches.slice(0, maxResults);
  }, [value, suggestions, maxResults, openOnFocus]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const selectSuggestion = (item: SuggestionItem) => {
    if (onSelectItem) {
      onSelectItem(item.value);
    } else {
      onChange(item.value);
    }
    if (clearOnSelect) {
      onChange("");
    }
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        if (filtered.length > 0) {
          setIsOpen(true);
          setHighlightIdx(0);
        }
      } else if (filtered.length > 0) {
        setHighlightIdx((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (isOpen && filtered.length > 0) {
        setHighlightIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    } else if (e.key === "Enter") {
      if (isOpen && filtered.length > 0 && filtered[highlightIdx]) {
        e.preventDefault();
        selectSuggestion(filtered[highlightIdx]);
      } else if (onEnterPress) {
        e.preventDefault();
        onEnterPress();
      }
    }
  };

  const shouldShowDropdown = isOpen && !disabled && filtered.length > 0;

  return (
    <div ref={containerRef} className={wrapperClassName}>
      {leftIcon}
      <input
        type="text"
        value={value}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel || placeholder}
        onFocus={() => {
          if (openOnFocus || value.trim().length > 0) {
            setIsOpen(true);
            setHighlightIdx(0);
          }
        }}
        onBlur={() => setIsOpen(false)}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          if (openOnFocus || next.trim().length > 0) {
            setIsOpen(true);
            setHighlightIdx(0);
          } else {
            setIsOpen(false);
          }
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={className}
      />
      {rightElement}

      {shouldShowDropdown && (
        <ul
          role="listbox"
          className={`absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1 divide-y divide-slate-50 ${dropdownClassName}`}
        >
          {filtered.map((item, idx) => {
            const isHighlighted = idx === highlightIdx;
            return (
              <li key={item.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectSuggestion(item);
                  }}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                    isHighlighted ? "bg-emerald-50 text-emerald-950 font-semibold" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="truncate">{item.value}</span>
                  {item.subtitle && (
                    <span className="text-[10px] text-slate-400 shrink-0 font-medium">
                      {item.subtitle}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
