import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../Button';

const css = readFileSync(join(__dirname, '..', 'Button.module.css'), 'utf8');

describe('Button', () => {
  it('is a plain button that does not submit forms by default', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button');
  });

  it('calls onClick and respects disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button onClick={onClick} disabled>
        Go
      </Button>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('applies a class per variant and size', () => {
    render(
      <>
        <Button variant="primary">P</Button>
        <Button variant="secondary">S</Button>
        <Button variant="danger">D</Button>
        <Button variant="quiet" size="sm" fullWidth>
          Q
        </Button>
      </>,
    );
    const classes = ['P', 'S', 'D', 'Q'].map((n) => screen.getByRole('button', { name: n }).className);
    expect(new Set(classes).size).toBe(4);
    expect(screen.getByRole('button', { name: 'Q' }).className).toMatch(/sm/);
    expect(screen.getByRole('button', { name: 'Q' }).className).toMatch(/fullWidth/);
  });

  it('gives touch screens a 44px target and fine pointers a denser one', () => {
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{[^}]*\.button\s*\{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.button\s*\{[^}]*min-height:\s*36px/);
    expect(css).toMatch(/\.sm\s*\{[^}]*min-height:\s*28px/);
  });
});
