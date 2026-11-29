'use client';

import Editor from '@monaco-editor/react';

/**
 * Editor de codigo del participante.
 *
 * Todas las ayudas inteligentes de Monaco quedan desactivadas de forma explicita
 * (autocompletado, sugerencias, snippets, cierre automatico de parentesis y
 * comillas). Es una decision de validez: si el editor completara codigo, parte
 * de la asistencia que recibe el participante vendria de la herramienta y no de
 * la condicion experimental, y la variable manipulada dejaria de ser la unica
 * fuente de ayuda.
 */
export function CodeEditor({
  value,
  onChange,
  readOnly = false,
}: {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}) {
  return (
    <Editor
      height="100%"
      language="python"
      theme="vs-dark"
      value={value}
      onChange={(next) => onChange(next ?? '')}
      loading={<div className="p-4 text-sm text-[var(--color-muted)]">Cargando editor...</div>}
      options={{
        readOnly,
        fontSize: 14,
        lineHeight: 22,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 4,
        insertSpaces: true,
        renderWhitespace: 'selection',
        padding: { top: 12, bottom: 12 },

        // Ayudas desactivadas a proposito (ver comentario del componente).
        quickSuggestions: false,
        suggestOnTriggerCharacters: false,
        acceptSuggestionOnEnter: 'off',
        tabCompletion: 'off',
        wordBasedSuggestions: 'off',
        parameterHints: { enabled: false },
        suggest: { showWords: false, showSnippets: false, showFunctions: false },
        inlineSuggest: { enabled: false },
        autoClosingBrackets: 'never',
        autoClosingQuotes: 'never',
        autoSurround: 'never',
        snippetSuggestions: 'none',
        codeLens: false,
        contextmenu: false,
      }}
    />
  );
}
