# aybi-ticket-resolver
Failed pipeline ticket resolution (Mastra)

## Status

In progress. The data contracts (`src/lib/schemas.ts`) and the file structure exist; the other modules are typed stubs. The tool does not resolve tickets yet.

```bash
npm install
```

```bash
npm test
```

```bash
npm run typecheck
```

## Documents

Read in this order:

1. [Assignment](assignment/senior-ai-engineer-assignment.md): the brief, as received.
2. [Project overview](docs/PROJECT_OVERVIEW.md): the problem, the design in prose, examples.
3. [Workflow diagram](docs/workflow.svg): the three-tier flow as an SVG.
4. [Fixes to the design](docs/DESIGN_FIXES.md): five changes to the overview, plus one experiment.
5. [Architecture](docs/ARCHITECTURE.md): components, workflow structure, source layout, failure handling.
6. [Specifications](docs/specs/README.md): step-level behaviour and required tests.
7. [Decision log](docs/DECISIONS.md): each decision with alternatives and reasons.
8. [Build plan](docs/BUILD_PLAN.md): build order and a done-check per stage.

## Data

- `data/tickets.json`: the 34 sample tickets.
- `data/kb-articles.json`: snapshot of the 27 knowledge base articles.
- `eval/expected.json` and `eval/expected.md`: expected result per ticket, with evidence and notes.
- `hitl/`: review workflow and source items for confirming the labels by hand.

## Setup

Requires Node 22.13 or later. The intended reviewer setup is in [specs/07](docs/specs/07-cli-and-config.md); `.env.example` lists the settings.
