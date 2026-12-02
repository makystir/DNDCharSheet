/** Copies text to the clipboard. False when the browser refuses (no permission, or an insecure page). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The toast text after a copy attempt. */
export const copyResultText = (ok: boolean) => (ok ? 'Copied.' : 'Could not copy. Select the text instead.');
