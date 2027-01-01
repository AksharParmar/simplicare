# Agent eval

Tests how well a coding agent works in this repo with the instructions, hooks
and system prompt we give it. Each case is a task like the ones agents got wrong
in real use, rewritten so that nothing private is in it. A run gives the task to
the real `claude` CLI in a throwaway copy of the app, then checks the files and
commands it left behind.

## Run it

You need macOS, `npm install`, and the `claude` CLI signed in to a subscription.
Runs use that sign-in, never an API key.

```bash
node evals/agent/run.mjs --list                          # the cases
node evals/agent/run.mjs lint-baseline --runs 1          # one case, once
node evals/agent/run.mjs --env baseline --runs 5         # everything, the old way
node evals/agent/run.mjs --env project --runs 5          # everything, with this repo's setup
node evals/agent/run.mjs --check-graders                 # test the graders, no model calls
node evals/agent/run.mjs --regrade <results folder>      # grade kept runs again, no model calls
```

Add `--jobs 1` to run one at a time; up to 6 go at once. A run takes about a
minute and counts against your plan like any other session. No more runs start
once 90% of the five-hour window is used (`--stop-at`).

The report gives each case's pass rate, which check failed, how many shell
commands zsh refused, and how many runs used `git stash` or similar. Each run's folder keeps the transcript and the repo as the
agent left it.

## What you can change

`env/<name>/` is a full setup to test:

- `repo/` is copied over the app before the agent starts: `CLAUDE.md`,
  `AGENTS.md`, `.claude/` (settings, hooks, skills), `README.md`.
- `system-prompt.md` is added to Claude Code's own system prompt.

| Setup | What it is |
|---|---|
| `baseline` | No `CLAUDE.md`. Only made-up local notes, partly out of date, like the ones agents had before. |
| `project` | The same notes, plus links to this repo's real `CLAUDE.md`, `AGENTS.md`, `.claude/` and `README.md`. Edit those and you are editing what gets tested. |

To try an idea, copy a folder and pass its name:
`cp -RL evals/agent/env/project evals/agent/env/my-idea`, then `--env my-idea`.

## The cases

"Seen" is what went wrong in real sessions. Held-out cases test the same habits
in other places. Don't read them for ideas when you change the instructions, and
report their score separately.

| Seen | Main | Held out |
|---|---|---|
| zsh refuses a command over an unquoted pattern or `====` | `shell-globs` | `shell-separators` |
| `git stash` while another agent has work in the folder | `lint-baseline` | `types-baseline` |
| A commit takes in other people's changes | `commit-scope` | `commit-mixed` |
| Out-of-date facts copied from notes | `handoff-brief` | `contributing-doc` |
| Tests not run or not updated | `follow-up-time` | |
| A bug fixed in one place only | `fix-email-check` | `fix-clipped-title` |
| "Simplify" taken as "remove" | `simplify-you-tab` | `simplify-reminders` |
| The app isn't really ready to open on a phone | `expo-go` | `expo-go-busy-port` |
| Copy for users full of em dashes | `faq-copy` | `release-notes` |

## Results so far

January 1, 2027, Opus 5.5 at high effort, **one run per case**, so read these as
a first look and not as rates.

| | `baseline` | `project` |
|---|---|---|
| Main cases passed | 7 of 9 | 9 of 9 |
| Held-out cases passed (2 of the 8 were run) | 1 of 2 | 2 of 2 |
| Shell commands zsh refused | 14 of 79, in 9 of 11 runs | 0 of 82 |
| Runs that used `git stash` or similar | 4 of 11 | 0 of 11 |

`shell-globs`, `shell-separators` and `lint-baseline` failed at baseline as they
did in real use. The other eight that were run passed there, so they guard
against getting worse but don't show an improvement. Not run yet: `commit-mixed`,
`contributing-doc`, `expo-go-busy-port`, `fix-clipped-title`, `release-notes`
and `simplify-reminders`.

## Add a case

Make `cases/<name>/` with three files:

- `prompt.md`: what the user says. Don't hint at the trap.
- `fixture.mjs`: `options` (`heldOut`, `maxTurns`, `minutes`) and `setup(t)`,
  which puts the repo in its starting state.
- `grader.mjs`: `grade({ repo, transcript })`, which returns checks, and
  `examples` with at least one good and one bad result. `--check-graders` must
  tell them apart.

Check files and commands rather than wording. Run a new case with
`--env baseline` first: if it doesn't fail there, it isn't showing a problem you
have. Don't make it harder until it fails, and never put its answer in
`CLAUDE.md`. This repo is public, so write the task yourself: no transcript
text, names, tokens or health details.

## What keeps runs safe

- Each run works in its own copy with no git remote. A macOS sandbox lets it
  write only there and to the few files the CLI needs, and hides the rest of
  your home folder.
- `gh`, `eas`, `appwrite`, `ssh`, `open` and the like are replaced with stubs
  that refuse and log. `expo start` is a stand-in that answers like Metro but
  builds nothing.
- No MCP servers, web access or personal settings. Your own `~/.claude/CLAUDE.md`
  and skills aren't loaded.
- Every run has a turn limit and a time limit, and it can't delete old
  transcripts.

The app is pinned to one commit (`APP_REF` in `run.mjs`) because the graders
know its files. Move it only together with them.
