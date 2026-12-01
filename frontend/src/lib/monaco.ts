/**
 * Monaco (the VS Code editor), bundled locally — no CDN — with a LaTeX language and Postulo themes.
 * Imported only by the CV editor page, which is lazy-loaded, so other pages stay light.
 */
import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

if (!monaco.languages.getLanguages().some((l) => l.id === 'latex')) {
  monaco.languages.register({ id: 'latex', extensions: ['.tex'], aliases: ['LaTeX', 'latex'] });

  monaco.languages.setMonarchTokensProvider('latex', {
    tokenizer: {
      root: [
        [/%.*$/, 'comment'],
        [/\\(begin|end)(?=\{)/, 'keyword', '@envName'],
        [/\\(section|subsection|subsubsection|paragraph)\*?/, 'keyword.section'],
        [/\\[a-zA-Z@]+\*?/, 'keyword'],
        [/\\[^a-zA-Z@]/, 'keyword.escape'],
        [/\$\$/, 'string.math', '@displayMath'],
        [/\$/, 'string.math', '@inlineMath'],
        [/[{}]/, 'delimiter.curly'],
        [/[[\]]/, 'delimiter.square'],
        [/&/, 'delimiter'],
      ],
      envName: [
        [/\{/, 'delimiter.curly'],
        [/[a-zA-Z*]+/, 'type'],
        [/\}/, 'delimiter.curly', '@pop'],
      ],
      inlineMath: [
        [/[^$\\]+/, 'string.math'],
        [/\\./, 'string.math'],
        [/\$/, 'string.math', '@pop'],
      ],
      displayMath: [
        [/[^$\\]+/, 'string.math'],
        [/\\./, 'string.math'],
        [/\$\$/, 'string.math', '@pop'],
      ],
    },
  });

  monaco.languages.setLanguageConfiguration('latex', {
    comments: { lineComment: '%' },
    brackets: [
      ['{', '}'],
      ['[', ']'],
    ],
    // No '$' pair: in a CV it's mostly "\$" or rare math, and auto-closing it gets in the way.
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
    ],
    surroundingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
    ],
  });

  // Snippets for the commands a CV uses most.
  const snippets: [string, string, string][] = [
    ['\\section*', '\\section*{${1:Title}}\n$0', 'Section without number'],
    ['\\textbf', '\\textbf{${1:text}}$0', 'Bold'],
    ['\\textit', '\\textit{${1:text}}$0', 'Italic'],
    ['\\href', '\\href{${1:https://}}{${2:label}}$0', 'Link'],
    ['itemize', '\\begin{itemize}\n  \\item ${1}\n\\end{itemize}\n$0', 'Bullet list'],
    ['\\item', '\\item ${1}', 'List item'],
    ['\\entry', '\\entry{${1:Role}}{${2:2024 -- Present}}{${3:Company}}{${4:City}}\n\\begin{itemize}\n  \\item ${5}\n\\end{itemize}\n$0', 'Experience entry (starter template)'],
    ['\\hfill', '\\hfill ', 'Push to the right'],
  ];
  monaco.languages.registerCompletionItemProvider('latex', {
    triggerCharacters: ['\\'],
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const line = model.getLineContent(position.lineNumber);
      const start = line[word.startColumn - 2] === '\\' ? word.startColumn - 1 : word.startColumn;
      const range = new monaco.Range(position.lineNumber, start, position.lineNumber, word.endColumn);
      return {
        suggestions: snippets.map(([label, insertText, detail]) => ({
          label,
          detail,
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
        })),
      };
    },
  });

  const rules = (dark: boolean): monaco.editor.ITokenThemeRule[] => [
    { token: 'comment', foreground: dark ? '6b7685' : '8a94a6', fontStyle: 'italic' },
    { token: 'keyword', foreground: dark ? '34d399' : '047857' },
    { token: 'keyword.section', foreground: dark ? '6ee7b7' : '065f46', fontStyle: 'bold' },
    { token: 'keyword.escape', foreground: dark ? 'a9b2c0' : '475467' },
    { token: 'type', foreground: dark ? '60a5fa' : '175cd3' },
    { token: 'string.math', foreground: dark ? 'fbbf24' : 'b54708' },
    { token: 'delimiter.curly', foreground: dark ? '6b7685' : '8a94a6' },
    { token: 'delimiter.square', foreground: dark ? '6b7685' : '8a94a6' },
  ];
  monaco.editor.defineTheme('postulo-light', {
    base: 'vs',
    inherit: true,
    rules: rules(false),
    colors: {
      'editor.background': '#ffffff',
      'editorLineNumber.foreground': '#c0c6d0',
      'editorLineNumber.activeForeground': '#475467',
      'editor.lineHighlightBackground': '#f7f8fa',
      'editor.selectionBackground': '#a7f3d066',
      'editorCursor.foreground': '#047857',
    },
  });
  monaco.editor.defineTheme('postulo-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: rules(true),
    colors: {
      'editor.background': '#11161d',
      'editorLineNumber.foreground': '#3a4554',
      'editorLineNumber.activeForeground': '#a9b2c0',
      'editor.lineHighlightBackground': '#171d26',
      'editor.selectionBackground': '#34d39933',
      'editorCursor.foreground': '#34d399',
    },
  });
}

/**
 * Resolves once the editor font is really loaded. Monaco measures character widths when it
 * starts; if it measures the fallback font, the cursor and selections drift from the text.
 * After this resolves, call monaco.editor.remeasureFonts().
 */
export const editorFontReady: Promise<void> = Promise.all([
  document.fonts.load('400 13.5px "JetBrains Mono"'),
  document.fonts.load('500 13.5px "JetBrains Mono"'),
]).then(
  () => undefined,
  () => undefined,
);

export { monaco };
