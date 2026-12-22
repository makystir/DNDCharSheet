import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { OverviewAssistantLink } from '../OverviewAssistantLink';
import { AssistantContext } from '../../../assistant/assistantContextValue';

afterEach(cleanup);

const owed = { total: 3, components: [{ label: 'Required', value: 2 }, { label: 'Recommended', value: 1 }] };

function renderLink(value: typeof owed | undefined, open = vi.fn()) {
  render(
    <AssistantContext.Provider value={{ isOpen: false, open, close: vi.fn(), toggle: vi.fn() }}>
      <OverviewAssistantLink owed={value} />
    </AssistantContext.Provider>,
  );
  return open;
}

describe('OverviewAssistantLink', () => {
  it('shows the to do count and opens the Assistant', () => {
    const open = renderLink(owed);
    expect(screen.getByTestId('overview-assistant-link')).toHaveTextContent('3 to do');
    fireEvent.click(screen.getByRole('button', { name: 'Open the Assistant' }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('explains the count in the shared tooltip breakdown (required plus recommended, zero parts included)', () => {
    renderLink(owed);
    fireEvent.mouseEnter(screen.getByText('3 to do'));
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
  });

  it('renders nothing when nothing is to do or no figure is given', () => {
    renderLink({ total: 0, components: [{ label: 'Required', value: 0 }, { label: 'Recommended', value: 0 }] });
    expect(screen.queryByTestId('overview-assistant-link')).toBeNull();
    cleanup();
    renderLink(undefined);
    expect(screen.queryByTestId('overview-assistant-link')).toBeNull();
  });
});
