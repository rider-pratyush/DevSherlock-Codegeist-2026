// Convert between plain text and Atlassian Document Format (the rich text used by Jira).

export interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: AdfNode[];
}
export interface AdfDoc extends AdfNode {
  type: 'doc';
  version: 1;
  content: AdfNode[];
}

const STACK_LINE = /^\s*at\s+\S+\(/m;

function inline(line: string): AdfNode[] {
  return line
    .split(/(https?:\/\/\S+)/)
    .filter((part) => part !== '')
    .map((part) =>
      /^https?:\/\//.test(part)
        ? { type: 'text', text: part, marks: [{ type: 'link', attrs: { href: part } }] }
        : { type: 'text', text: part },
    );
}

/** Blank lines split paragraphs; a block with stack frames becomes a code block. */
export function textToAdf(text: string): AdfDoc {
  const content = text
    .split(/\n{2,}/)
    .filter((block) => block.trim() !== '')
    .map((block): AdfNode => {
      if (STACK_LINE.test(block)) return { type: 'codeBlock', content: [{ type: 'text', text: block }] };
      return {
        type: 'paragraph',
        content: block.split('\n').flatMap((line, i) => (i === 0 ? inline(line) : [{ type: 'hardBreak' }, ...inline(line)])),
      };
    });
  return { type: 'doc', version: 1, content };
}

const BLOCKS = new Set(['paragraph', 'heading', 'codeBlock', 'listItem', 'tableRow', 'blockquote', 'panel', 'rule']);

export function adfToText(node: AdfNode | null | undefined): string {
  const walk = (current: AdfNode): string => {
    if (current.type === 'text') return current.text ?? '';
    if (current.type === 'hardBreak') return '\n';
    if (current.type === 'inlineCard') return String(current.attrs?.url ?? '');
    const text = (current.content ?? []).map(walk).join('');
    return BLOCKS.has(current.type) ? `${text}\n` : text;
  };
  return node ? walk(node).replace(/\n{3,}/g, '\n\n').trim() : '';
}
