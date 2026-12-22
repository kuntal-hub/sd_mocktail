---
name: phase
description: Build or resume one phase of the SD Mocktail project. Use when the user says "Phase N", "start phase N" or "continue phase N".
argument-hint: "[phase number]"
---

Build phase $ARGUMENTS of this project.

1. Read CLAUDE.md, docs/PROGRESS.md and docs/DECISIONS.md.
2. In requirements.md, read section 0.1, section 0.3 and the entry for phase $ARGUMENTS in section 23.
3. Read only the sections that phase lists, plus docs/ARCHITECTURE.md.
4. Follow the session protocol in section 0.1 to the end, including the phase gate.

If no number was given, read docs/PROGRESS.md and continue the phase in progress, or tell the user the next one.

## Finding things quickly

- The phase entry starts at the line `### Phase $ARGUMENTS:` in requirements.md (search for it; do not read the whole file).
- A section such as 9.2 starts at `### 9.2`; a top-level section such as 9 starts at `## 9.`. Read from that heading to the next heading of the same level.
- docs/phases/phase-$ARGUMENTS.md already holds the outline checklist, the files each task touches, the extra docs to read and the decisions that apply. Refine it at the start of the session (protocol step 6), then build.
- docs/DATA-MODEL.md is split by area; read only the collections the phase lists.
- Open questions (Q-n) and client assumptions (A-n) are at the end of docs/DECISIONS.md. Use the recorded default until the user answers.
