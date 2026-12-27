import { Node, mergeAttributes } from '@tiptap/core';
import katex from 'katex';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    mathBlock: {
      insertMath: (latex: string, display?: boolean) => ReturnType;
    };
  }
}

export const MathNode = Node.create({
  name: 'mathNode',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: 'E = mc^2',
      },
      display: {
        default: false,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-math-latex]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-math-latex': node.attrs.latex,
        'data-math-display': node.attrs.display ? 'true' : 'false',
        class: `folio-math-node ${node.attrs.display ? 'block-math' : ''}`,
      }),
      node.attrs.latex,
    ];
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = `folio-math-node ${node.attrs.display ? 'block-math' : ''}`;
      dom.contentEditable = 'false';
      dom.setAttribute('data-math-latex', String(node.attrs.latex || ''));
      try {
        katex.render(String(node.attrs.latex || ''), dom, {
          throwOnError: false,
          displayMode: Boolean(node.attrs.display),
        });
      } catch {
        dom.textContent = String(node.attrs.latex || '');
      }
      return { dom };
    };
  },

  addCommands() {
    return {
      insertMath:
        (latex: string, display = false) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { latex, display },
          }),
    };
  },
});
