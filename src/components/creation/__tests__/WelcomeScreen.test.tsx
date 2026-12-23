import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WelcomeScreen } from '../WelcomeScreen';

describe('WelcomeScreen', () => {
  it('offers exactly the three creation modes', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Build a character' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Random character' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Blank sheet' })).toBeInTheDocument();
  });

  it('Random character produces a complete character', () => {
    const onReady = vi.fn();
    render(<WelcomeScreen onCharacterReady={onReady} />);
    fireEvent.click(screen.getByRole('button', { name: 'Random character' }));
    expect(onReady).toHaveBeenCalledTimes(1);
    const character = onReady.mock.calls[0][0];
    // A fully generated character has a class, species, and a background applied.
    expect(character.classes?.[0]?.id).toBeTruthy();
    expect(character.species?.id).toBeTruthy();
    expect(character.backgroundSelection?.id).toBeTruthy();
    expect(character.name.length).toBeGreaterThan(0);
  });

  it('Guided Wizard mounts the wizard (shows the Class step)', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Build a character' }));
    expect(screen.getByRole('heading', { name: /Step 1: Class/ })).toBeInTheDocument();
  });

  it('Skip the Wizard creates a blank named character', () => {
    const onReady = vi.fn();
    render(<WelcomeScreen onCharacterReady={onReady} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blank sheet' }));
    const input = screen.getByRole('textbox', { name: 'Character name' });
    fireEvent.change(input, { target: { value: 'Grognard' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    expect(onReady).toHaveBeenCalledTimes(1);
    const character = onReady.mock.calls[0][0];
    expect(character.name).toBe('Grognard');
    // A blank sheet has no class/species/background chosen yet.
    expect(character.classes).toBeUndefined();
    expect(character.backgroundSelection).toBeUndefined();
  });

  it('Skip mode disables Create until a name is entered', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blank sheet' }));
    expect(screen.getByRole('button', { name: 'Create character' })).toBeDisabled();
  });

  it('shows no Cancel on first run (no onCancel supplied)', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('offers a Cancel that aborts creation when launched over existing characters', () => {
    const onCancel = vi.fn();
    const onReady = vi.fn();
    render(<WelcomeScreen onCharacterReady={onReady} onCancel={onCancel} />);
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.click(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
    // Cancelling must not fabricate a character.
    expect(onReady).not.toHaveBeenCalled();
  });
});
