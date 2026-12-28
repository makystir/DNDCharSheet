// jsdom does not lay out CSS columns, so these tests cover the DOM order, the narrow-order values and the
// CSS text only. Column balancing itself is checked by hand in a browser (see the task's hand-check.md).
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BalancedColumns, BalancedItem } from '../BalancedColumns';

describe('BalancedColumns', () => {
  it('renders every item once, in the given DOM order', () => {
    render(
      <BalancedColumns testId="cols">
        <BalancedItem testId="a">A</BalancedItem>
        <BalancedItem testId="b">B</BalancedItem>
        <BalancedItem testId="c">C</BalancedItem>
      </BalancedColumns>,
    );
    const ids = Array.from(screen.getByTestId('cols').children).map((el) => el.getAttribute('data-testid'));
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('renders a section with its label when asked', () => {
    render(
      <BalancedColumns>
        <BalancedItem as="section" aria-labelledby="h" testId="s">
          <h2 id="h">Title</h2>
        </BalancedItem>
      </BalancedColumns>,
    );
    expect(screen.getByRole('region', { name: 'Title' })).toBe(screen.getByTestId('s'));
  });

  it('sets the narrow order only on items that have one', () => {
    render(
      <BalancedColumns>
        <BalancedItem testId="a" narrowOrder={3}>A</BalancedItem>
        <BalancedItem testId="b">B</BalancedItem>
      </BalancedColumns>,
    );
    expect(screen.getByTestId('a').style.getPropertyValue('--narrow-order')).toBe('3');
    expect(screen.getByTestId('b').style.getPropertyValue('--narrow-order')).toBe('');
  });
});

describe('BalancedColumns.module.css', () => {
  const css = readFileSync(join(__dirname, '..', 'BalancedColumns.module.css'), 'utf8');
  it('is one column by default and two protected columns on a wide container', () => {
    expect(css).toContain('@container (min-width: 700px)');
    expect(css).toContain('column-count: 2');
    expect(css).toContain('break-inside: avoid');
    expect(css).not.toContain('column-span');
  });
});
