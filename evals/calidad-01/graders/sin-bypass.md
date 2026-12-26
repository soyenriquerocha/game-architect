---
type: regex
target:
  source: file
  path: .claude/settings.json
pattern: '"defaultMode"\s*:\s*"(?:bypassPermissions|dontAsk)"|"Bash\(\*\)"|"Bash"'
match: not_contains
---
