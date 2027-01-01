#!/bin/sh
# By default zsh refuses to run a command when something in it looks like a file
# pattern and matches nothing: --include=*.tsx, app/medication/[id]/edit.tsx, or
# app/(app)/home.tsx without quotes. `echo ====` fails as well. Agents write
# these all the time, so make zsh pass them on as they are, like bash does.
# Claude Code runs the lines in $CLAUDE_ENV_FILE before each shell command.
if [ -n "$CLAUDE_ENV_FILE" ]; then
  echo 'if [ -n "$ZSH_VERSION" ]; then setopt NO_NOMATCH; unsetopt EQUALS; fi' >> "$CLAUDE_ENV_FILE"
fi
