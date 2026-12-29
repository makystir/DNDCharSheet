// jsdom does not lay out CSS, so this checks the CSS text only. Overflow and widths were measured in headless
// Chrome (see .agents/tasks/other-gear-layout/report.md).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
const magic = readFileSync(join(__dirname, '..', 'MagicItemControls.module.css'), 'utf8');
const inventory = readFileSync(join(__dirname, '..', 'InventoryPage.module.css'), 'utf8');
describe('Other gear card layout CSS', () => {
  it('lets the Magic item select shrink to its card and keeps the label on one line', () => {
    expect(magic).toMatch(/\.select \{[^}]*min-width: 0;/);
    expect(magic).toMatch(/\.field > span \{\s*white-space: nowrap;/);
    expect(magic).toMatch(/\.field \{[^}]*flex-wrap: wrap;/);
  });
  it('sizes gear cards so a card never exceeds the grid, and lets the controls wrap', () => {
    expect(inventory).toMatch(/\.gearGrid \{[^}]*minmax\(min\(100%, 14rem\), 1fr\)/);
    expect(inventory).toMatch(/\.gearControls \{[^}]*flex-wrap: wrap;/);
  });
  it('keeps remove and edit buttons at 44px on coarse pointers', () => {
    expect(inventory).toMatch(/@media \(pointer: coarse\) \{\s*\.deleteBtn,\s*\.editBtn \{\s*min-width: 44px;\s*min-height: 44px;/);
  });
});