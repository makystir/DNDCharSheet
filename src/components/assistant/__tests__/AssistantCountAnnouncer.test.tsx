import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { AssistantCountAnnouncer } from '../AssistantCountAnnouncer';

describe('AssistantCountAnnouncer', () => {
  it('is a polite live region that stays silent on first render', () => {
    render(<AssistantCountAnnouncer count={3} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('');
  });

  it('announces the count when it changes', () => {
    const { rerender } = render(<AssistantCountAnnouncer count={3} />);
    rerender(<AssistantCountAnnouncer count={4} />);
    expect(screen.getByRole('status')).toHaveTextContent('4 suggestions');
    rerender(<AssistantCountAnnouncer count={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('1 suggestion');
    rerender(<AssistantCountAnnouncer count={0} />);
    expect(screen.getByRole('status')).toHaveTextContent('0 suggestions');
  });
});

describe('AssistantCountAnnouncer owed figure', () => {
  it('announces the owed figure with the count, and when only the owed figure changes', () => {
    const { rerender } = render(<AssistantCountAnnouncer count={3} owed={2} />);
    expect(screen.getByRole('status')).toHaveTextContent('');
    rerender(<AssistantCountAnnouncer count={3} owed={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('3 suggestions, 1 to do');
    rerender(<AssistantCountAnnouncer count={2} owed={0} />);
    expect(screen.getByRole('status')).toHaveTextContent('2 suggestions');
    expect(screen.getByRole('status')).not.toHaveTextContent('owed');
  });
});

describe('SuggestionItem touch targets (ui-layout steering)', () => {
  it('More and its menu items are at least 44px high', () => {
    const css = readFileSync(resolve(__dirname, '../SuggestionItem.module.css'), 'utf8');
    for (const selector of ['moreButton', 'menuItem', 'primaryAction']) {
      const rule = new RegExp('\\.' + selector + '\\s*\\{([^}]*)\\}').exec(css);
      expect(rule, selector).not.toBeNull();
      const minHeight = /min-height:\s*(\d+)px/.exec(rule![1]);
      expect(Number(minHeight?.[1]), selector).toBeGreaterThanOrEqual(44);
    }
  });
});
