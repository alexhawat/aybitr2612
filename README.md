# aybi-ticket-resolver
Failed pipeline ticket resolution (Mastra)

## Status

Design and specifications. No code yet.

## Documents

Read in this order:

1. [Project overview](docs/PROJECT_OVERVIEW.md): the problem, the design in prose, examples.
2. [Fixes to the design](docs/DESIGN_FIXES.md): five changes to the overview, plus one experiment.
3. [Architecture](docs/ARCHITECTURE.md): components, workflow structure, source layout, failure handling.
4. [Specifications](docs/specs/README.md): step-level behaviour and required tests.
5. [Decision log](docs/DECISIONS.md): each decision with alternatives and reasons.
6. [Build plan](docs/BUILD_PLAN.md): build order and what blocks coding.

## Data

- `data/kb-articles.json`: snapshot of the 27 knowledge base articles.
- The 34 sample tickets are not in the repository yet. They are needed before coding starts.

## Setup

Not runnable yet. The intended setup is in [specs/07](docs/specs/07-cli-and-config.md); `.env.example` lists the settings.
