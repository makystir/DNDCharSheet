import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WelcomeScreen } from '../WelcomeScreen';

describe('WelcomeScreen', () => {
  it('offers the creation modes: Quick build, step by step, random and blank', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Quick build (recommended for new players)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Step by step' })).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', { name: 'Step by step' }));
    expect(screen.getByRole('heading', { name: /Step 1: Class/ })).toBeInTheDocument();
  });

  it('puts Quick build (recommended for new players) first, focused, with its description', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    const quick = screen.getByRole('button', { name: 'Quick build (recommended for new players)' });
    expect(quick).toHaveFocus();
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toBe(quick);
    expect(quick).toHaveAccessibleDescription(/Pick a class, background and species\. We fill in the rest with suggested choices\. You can change anything\./);
  });
  it('Quick build mounts the wizard in Quick mode', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quick build (recommended for new players)' }));
    expect(screen.getByRole('heading', { name: /Step 1: Class/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Quick build (recommended for new players)' })).toBeChecked();
  });
  it('Step by step mounts the wizard with Step by step selected', () => {
    render(<WelcomeScreen onCharacterReady={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Step by step' }));
    expect(screen.getByRole('radio', { name: 'Step by step' })).toBeChecked();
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
