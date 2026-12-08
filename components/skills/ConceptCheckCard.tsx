"use client";

import React, { useState } from "react";
import type { LessonConceptCheck } from "@/lib/skills/types";

export function ConceptCheckCard({ check }: { check: LessonConceptCheck }) {
  const [selected, setSelected] = useState<number | null>(null);
  const answered = selected !== null;
  const isCorrect = selected === check.correctIndex;

  return (
    <div className="skills-concept-card" aria-label="Quick intuition check">
      <div className="skills-concept-head">
        <span className="ws-pill ws-pill-accent">Intuition Check</span>
        {answered && (
          <span className={`ws-pill ${isCorrect ? "ws-pill-ok" : "ws-pill-warn"}`}>
            {isCorrect ? "Spot on" : "Review insight"}
          </span>
        )}
      </div>

      <p className="skills-concept-q">{check.question}</p>

      <div className="skills-concept-options">
        {check.options.map((opt, idx) => {
          const isPicked = selected === idx;
          const isRightOption = idx === check.correctIndex;
          let cls = "skills-concept-opt";
          if (answered) {
            if (isRightOption) cls += " correct";
            else if (isPicked) cls += " wrong";
          }
          return (
            <button
              key={idx}
              type="button"
              className={cls}
              onClick={() => setSelected(idx)}
            >
              <span className="skills-concept-letter">
                {String.fromCharCode(65 + idx)}
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="skills-concept-explain">
          {check.explanation}
        </div>
      )}
    </div>
  );
}
