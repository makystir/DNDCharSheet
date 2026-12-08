---
inclusion: always
---
# Workspace paths

This workspace also contains the unrelated app `d:\Git\PWACharSheet`. Work in this repo must
never touch it.

- Use absolute paths under `d:\Git\DNDCharSheet` for every file read, write, edit, search and
  shell command (`cwd` = `d:\Git\DNDCharSheet`). Do not rely on relative paths: a relative path
  can resolve against the other workspace root.
- Never create, edit, move or delete anything under `d:\Git\PWACharSheet` unless the user
  explicitly asks for it.
- Before committing, check that `git -C d:\Git\PWACharSheet status --short` is unchanged by
  your work. If a stray file appeared there, report it instead of committing around it.
