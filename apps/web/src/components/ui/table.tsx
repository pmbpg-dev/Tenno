import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Responsive table.
 *  - md and up: a normal table (scrolls sideways inside its box only if it is wider than the screen).
 *  - phones: every row becomes a card, and every cell shows its column title next to its value.
 * Pages keep writing <Table><THead>..</THead><TBody><TR><TD>..</TD></TR></TBody></Table>; the column titles are read from the
 * header automatically. A column whose header is empty or screen-reader-only (for example the buttons column) gets no label.
 */

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement<{ children?: React.ReactNode; className?: string }>(node)) {
    if (typeof node.props.className === 'string' && node.props.className.split(/\s+/).includes('sr-only')) return '';
    return textOf(node.props.children);
  }
  return '';
}

type AnyEl = React.ReactElement<{ children?: React.ReactNode } & Record<string, unknown>>;

function headerLabels(children: React.ReactNode): string[] {
  for (const section of React.Children.toArray(children)) {
    if (!React.isValidElement(section) || section.type !== THead) continue;
    const row = React.Children.toArray((section as AnyEl).props.children).find((r) => React.isValidElement(r) && r.type === TR) as AnyEl | undefined;
    return row ? React.Children.toArray(row.props.children).map((th) => textOf(th).trim()) : [];
  }
  return [];
}

/** Gives every cell of every body row the title of its column. */
function labelBody(children: React.ReactNode, labels: string[]): React.ReactNode {
  return React.Children.map(children, (section) => {
    if (!React.isValidElement(section) || section.type !== TBody) return section;
    const body = section as AnyEl;
    const rows = React.Children.map(body.props.children, (row) => {
      if (!React.isValidElement(row) || row.type !== TR) return row;
      const tr = row as AnyEl;
      let col = 0;
      const cells = React.Children.map(tr.props.children, (cell) => {
        if (!React.isValidElement(cell) || cell.type !== TD) return cell;
        const label = labels[col++] ?? '';
        return React.cloneElement(cell as AnyEl, { 'data-label': label, ...(label ? {} : { 'data-nolabel': '' }) });
      });
      return React.cloneElement(tr, undefined, cells);
    });
    return React.cloneElement(body, undefined, rows);
  });
}

export function Table({ className, children, ...props }: React.ComponentProps<'table'>) {
  const labels = headerLabels(children);
  return (
    <div className="w-full overflow-x-auto rounded-card border bg-card max-md:overflow-visible max-md:rounded-none max-md:border-0 max-md:bg-transparent">
      <table className={cn('w-full border-collapse text-sm max-md:block md:min-w-[40rem]', className)} {...props}>
        {labelBody(children, labels)}
      </table>
    </div>
  );
}

export const THead = (p: React.ComponentProps<'thead'>) => <thead className="border-b bg-muted/50 text-xs text-muted-foreground max-md:hidden" {...p} />;
export const TBody = (p: React.ComponentProps<'tbody'>) => <tbody className="md:[&_tr:last-child]:border-0 max-md:block max-md:space-y-3" {...p} />;
export const TR = ({ className, ...p }: React.ComponentProps<'tr'>) => (
  <tr
    className={cn('border-b transition-colors hover:bg-muted/30 max-md:block max-md:rounded-card max-md:border max-md:bg-card max-md:px-4 max-md:py-2 max-md:hover:bg-card', className)}
    {...p}
  />
);
export const TH = ({ className, ...p }: React.ComponentProps<'th'>) => <th scope="col" className={cn('h-11 px-4 text-start font-medium', className)} {...p} />;

/**
 * `dir` is applied to the inner box, not to the <td>: on phones the cell is a flex row (title | value), and a
 * left-to-right `dir` on the cell itself would swap the two sides.
 */
export const TD = ({ className, children, dir, ...p }: React.ComponentProps<'td'>) => (
  <td
    className={cn(
      'group px-4 py-3 align-middle',
      'max-md:flex max-md:items-center max-md:justify-between max-md:gap-4 max-md:border-b max-md:border-border/60 max-md:px-0 max-md:py-2.5 max-md:last:border-b-0',
      'max-md:before:shrink-0 max-md:before:text-xs max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)] max-md:data-[nolabel]:before:hidden',
      className,
    )}
    {...p}
  >
    <div dir={dir} className="max-md:flex max-md:min-w-0 max-md:flex-col max-md:items-end max-md:text-end max-md:group-data-[nolabel]:w-full max-md:group-data-[nolabel]:items-start">
      {children}
    </div>
  </td>
);
