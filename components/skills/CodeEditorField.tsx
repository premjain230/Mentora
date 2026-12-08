"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import type { SkillFile } from "@/lib/skills/types";

const QUICK_SYMBOLS = ["{", "}", "(", ")", "[", "]", ":", "=", ";", "<", ">", "/"];

export function CodeEditorField({
  file,
  onChange,
  onRun,
  onSave,
  errorLine,
  height = "320px",
  readOnly = false,
}: {
  file: SkillFile;
  onChange: (nextContent: string) => void;
  onRun?: () => void;
  onSave?: () => void;
  errorLine?: number | null;
  height?: string;
  readOnly?: boolean;
}) {
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const [isLight, setIsLight] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      setIsLight(document.documentElement.classList.contains("light-mode"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  // Scroll & highlight cursor to errorLine when requested
  useEffect(() => {
    if (!errorLine || errorLine < 1) return;
    const view = editorRef.current?.view;
    if (!view) return;
    const doc = view.state.doc;
    if (errorLine <= doc.lines) {
      const lineInfo = doc.line(errorLine);
      view.dispatch({
        selection: { anchor: lineInfo.from },
        scrollIntoView: true,
      });
    }
  }, [errorLine]);

  const extensions = useMemo(() => {
    switch (file.language) {
      case "html":
        return [html()];
      case "css":
        return [css()];
      case "javascript":
        return [javascript()];
      case "python":
        return [python()];
      default:
        return [];
    }
  }, [file.language]);

  const insertSymbol = (sym: string) => {
    const view = editorRef.current?.view;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: sym },
      selection: { anchor: from + sym.length },
    });
    view.focus();
  };

  const handleKeyDownCapture = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      if (onRun) {
        e.preventDefault();
        e.stopPropagation();
        onRun();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      if (onSave) {
        e.preventDefault();
        e.stopPropagation();
        onSave();
      }
    }
  };

  return (
    <div onKeyDownCapture={handleKeyDownCapture}>
      <div className="skills-symbol-bar" role="toolbar" aria-label="Quick code symbols">
        <button
          type="button"
          className="skills-symbol-btn"
          onClick={() => insertSymbol("    ")}
          aria-label="Insert indent"
        >
          Tab
        </button>
        {QUICK_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            className="skills-symbol-btn"
            onClick={() => insertSymbol(sym)}
          >
            {sym}
          </button>
        ))}
      </div>
      <div className="skills-editor-wrap">
        <CodeMirror
          ref={editorRef}
          value={file.content}
          height={height}
          theme={isLight ? "light" : oneDark}
          extensions={extensions}
          readOnly={readOnly}
          onChange={(val) => onChange(val)}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            autocompletion: true,
            bracketMatching: true,
            closeBrackets: true,
            indentOnInput: true,
            tabSize: 4,
          }}
        />
      </div>
    </div>
  );
}
