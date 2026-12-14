"use client";

import React, { useState } from "react";
import { IconX } from "./SocialSvgs";

interface TagChipInputProps {
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
  maxItems?: number;
  suggestions?: string[];
}

export function TagChipInput({
  label,
  placeholder,
  values,
  onChange,
  maxItems = 12,
  suggestions = [],
}: TagChipInputProps) {
  const [draft, setDraft] = useState("");

  const addTag = (raw: string) => {
    const clean = raw.replace(/\s+/g, " ").trim().slice(0, 48);
    if (!clean) return;
    if (values.some((v) => v.toLowerCase() === clean.toLowerCase())) {
      setDraft("");
      return;
    }
    if (values.length >= maxItems) return;
    onChange([...values, clean]);
    setDraft("");
  };

  const removeTag = (idx: number) => {
    onChange(values.filter((_, i) => i !== idx));
  };

  const unusedSuggestions = suggestions.filter(
    (s) => !values.some((v) => v.toLowerCase() === s.toLowerCase())
  );

  return (
    <div className="ws-field">
      <label className="ws-label">{label}</label>
      <div className="la-tag-box">
        {values.map((tag, i) => (
          <span key={tag} className="la-tag-chip">
            <span>{tag}</span>
            <button
              type="button"
              className="la-tag-remove"
              aria-label={`Remove ${tag}`}
              onClick={() => removeTag(i)}
            >
              <IconX size={11} />
            </button>
          </span>
        ))}
        <input
          type="text"
          className="la-tag-input"
          value={draft}
          placeholder={values.length >= maxItems ? `Max ${maxItems} items` : placeholder}
          disabled={values.length >= maxItems}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addTag(draft);
            }
          }}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
        />
      </div>
      {unusedSuggestions.length > 0 && values.length < maxItems ? (
        <div className="la-tag-suggestions">
          {unusedSuggestions.slice(0, 6).map((s) => (
            <button
              key={s}
              type="button"
              className="la-tag-suggest-btn"
              onClick={() => addTag(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
