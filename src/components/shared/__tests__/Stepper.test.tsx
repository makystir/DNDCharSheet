import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Stepper } from '../Stepper';

describe('Stepper (UX report P30)', () => {
  it('steps down and up within its limits and names its buttons', () => {
    const onChange = vi.fn();
    render(<Stepper value={2} min={1} max={3} onChange={onChange} label="Quantity of Rope" />);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Quantity of Rope' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Quantity of Rope' }));
    expect(onChange).toHaveBeenNthCalledWith(1, 1);
    expect(onChange).toHaveBeenNthCalledWith(2, 3);
  });

  it('disables the buttons at the limits', () => {
    const { rerender } = render(<Stepper value={1} min={1} max={3} onChange={() => {}} label="Count" />);
    expect(screen.getByRole('button', { name: 'Decrease Count' })).toBeDisabled();
    rerender(<Stepper value={3} min={1} max={3} onChange={() => {}} label="Count" />);
    expect(screen.getByRole('button', { name: 'Increase Count' })).toBeDisabled();
  });

  it('still accepts typing, clamped to the minimum', () => {
    const onChange = vi.fn();
    render(<Stepper value={2} min={1} onChange={onChange} label="Count" />);
    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '' } });
    expect(onChange).toHaveBeenNthCalledWith(1, 7);
    expect(onChange).toHaveBeenNthCalledWith(2, 1);
  });
});