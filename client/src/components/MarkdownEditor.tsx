import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { autocompletion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { tags } from '@lezer/highlight';
import { NoteSummary } from '../types';

export interface MarkdownEditorHandle {
  insertAtCursor: (snippet: string) => void;
}

interface MarkdownEditorProps {
  value: string;
  notes: NoteSummary[];
  onChange: (nextValue: string) => void;
  onClickWikilink: (target: string) => void;
  onUploadImage?: (file: File) => Promise<void>;
}

const obsidianHighlight = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.6em', fontWeight: '700', color: '#ffffff' },
  { tag: tags.heading2, fontSize: '1.3em', fontWeight: '700', color: '#f3f4f6' },
  { tag: tags.heading3, fontSize: '1.12em', fontWeight: '600', color: '#e5e7eb' },
  { tag: tags.strong, fontWeight: '700', color: '#ffffff' },
  { tag: tags.emphasis, fontStyle: 'italic', color: '#d8dee9' },
  { tag: tags.link, color: '#7dd3fc' },
  { tag: tags.url, color: '#7dd3fc' },
  { tag: tags.monospace, fontFamily: 'JetBrains Mono, monospace', color: '#c4b5fd' },
  { tag: tags.quote, color: '#9aa4bf', fontStyle: 'italic' },
  { tag: tags.meta, color: '#66708a' },
]);

const obsidianTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#0d0f14',
      color: '#eceff6',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#8b7cf6',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(139, 124, 246, 0.28)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.025)',
    },
  },
  { dark: true },
);

export const MarkdownEditor = forwardRef<MarkdownEditorHandle, MarkdownEditorProps>(
  ({ value, notes, onChange, onClickWikilink, onUploadImage }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const notesRef = useRef<NoteSummary[]>(notes);
    const onChangeRef = useRef(onChange);
    const onClickWikilinkRef = useRef(onClickWikilink);
    const onUploadImageRef = useRef(onUploadImage);

    notesRef.current = notes;
    onChangeRef.current = onChange;
    onClickWikilinkRef.current = onClickWikilink;
    onUploadImageRef.current = onUploadImage;

    useImperativeHandle(ref, () => ({
      insertAtCursor: (snippet: string) => {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: snippet },
          selection: { anchor: from + snippet.length },
        });
        view.focus();
      },
    }));

    useEffect(() => {
      if (!containerRef.current) return;

      const wikilinkCompletion = (context: CompletionContext): CompletionResult | null => {
        const match = context.matchBefore(/\[\[[^\]\n]*/);
        if (!match) return null;
        const query = match.text.slice(2).toLowerCase();
        const options = notesRef.current
          .filter((n) => !query || n.title.toLowerCase().includes(query) || n.folder.toLowerCase().includes(query))
          .slice(0, 25)
          .map((n) => ({
            label: n.title,
            detail: n.folder || 'Raiz',
            type: 'text',
            apply: `${n.title}]]`,
          }));

        return {
          from: match.from + 2,
          options,
          validFor: /^[^\]\n]*$/,
        };
      };

      const domHandlers = EditorView.domEventHandlers({
        mousedown: (event, view) => {
          if (!event.ctrlKey && !event.metaKey) return false;
          const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
          if (pos === null) return false;
          const line = view.state.doc.lineAt(pos);
          const offset = pos - line.from;
          const regex = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
          for (const m of line.text.matchAll(regex)) {
            const start = m.index ?? 0;
            const end = start + m[0].length;
            if (offset >= start && offset <= end && m[1]) {
              event.preventDefault();
              onClickWikilinkRef.current(m[1].trim());
              return true;
            }
          }
          return false;
        },
        paste: (event) => {
          const items = event.clipboardData?.items;
          if (!items || !onUploadImageRef.current) return false;
          for (const item of items) {
            if (item.type.startsWith('image/')) {
              const file = item.getAsFile();
              if (file) {
                event.preventDefault();
                void onUploadImageRef.current(file);
                return true;
              }
            }
          }
          return false;
        },
        drop: (event) => {
          const files = event.dataTransfer?.files;
          if (!files || files.length === 0 || !onUploadImageRef.current) return false;
          const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
          if (imageFile) {
            event.preventDefault();
            void onUploadImageRef.current(imageFile);
            return true;
          }
          return false;
        },
      });

      const state = EditorState.create({
        doc: value,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          markdown(),
          syntaxHighlighting(obsidianHighlight),
          obsidianTheme,
          EditorView.lineWrapping,
          placeholder('Comece a escrever... Use [[ para conectar notas, cole imagens ou insira tabelas.'),
          autocompletion({
            override: [wikilinkCompletion],
            activateOnTyping: true,
          }),
          domHandlers,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: containerRef.current,
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    return <div ref={containerRef} className="editor-host" />;
  },
);

MarkdownEditor.displayName = 'MarkdownEditor';
