# Run from the repository root with GNU Make on Linux, macOS or WSL.
# Node.js 22.13+ (22.x) and npm are installed locally by "make setup-resolve" if missing.
# Bare "make" prints help. Only "resolve", "paste" and "sample" can call paid models.
.DEFAULT_GOAL := help
.PHONY: help setup-resolve install check-resolve setup resolve paste paste-offline offline sample sample-offline eval-offline test lint typecheck ci kb

# A Node.js downloaded by setup-resolve lives here and is used before any system copy.
export PATH := $(CURDIR)/.tools/node/bin:$(PATH)

MODEL_FLAGS := --tiers 1,3 --judge off --offline-kb

# Keep help next to the recipes. A double hash marks a user-facing description.
help: ## List available shortcuts.
	@awk -F ':.*## ' '/^[a-z-]+:.*## / {printf "  make %-16s %s\n", $$1, $$2}' Makefile
	@echo
	@echo '  First run:  make resolve path/to/tickets.json   or   make resolve paste'

setup-resolve: ## Check Node.js 22.13+ and npm; download them into .tools/node if missing.
	@sh scripts/make/setup-node.sh

# Reinstall only when the lockfile is newer than the installed tree.
node_modules/.package-lock.json: package-lock.json package.json | setup-resolve
	@npm ci || { echo 'npm ci failed. Check the network connection or proxy settings and free disk space, then run: make install' >&2; exit 1; }

install: setup-resolve node_modules/.package-lock.json ## Install locked dependencies (skipped when up to date).

# Do not source .env in Make. The CLI loads it without replacing shell settings.
check-resolve: install ## Create .env if absent and ask for an API key if none is set.
	@sh scripts/make/check-env.sh

setup: check-resolve ## Everything needed before the first resolve.

# "make resolve <file>" and "make resolve paste" pass a word after the target.
# Make reads every word as a goal, so when resolve comes first the extra word is
# taken as its argument and turned into a goal that does nothing. Use FILE= for a
# path that contains spaces. Make cannot accept "--paste": it parses dashes itself.
ifeq (resolve,$(firstword $(MAKECMDGOALS)))
RESOLVE_ARG := $(wordlist 2,$(words $(MAKECMDGOALS)),$(MAKECMDGOALS))
ifneq (,$(word 2,$(RESOLVE_ARG)))
$(error Give one file or the word paste. For a path with spaces use: make resolve FILE="my tickets.json")
endif
ifneq (,$(RESOLVE_ARG))
.PHONY: $(RESOLVE_ARG)
$(RESOLVE_ARG): ; @:
endif
endif
# Only FILE=... typed on the make command line counts. A FILE variable that happens
# to be exported in the shell must not replace the path given after the target.
ifneq (command line,$(origin FILE))
FILE := $(if $(filter-out paste,$(RESOLVE_ARG)),$(RESOLVE_ARG),out/tickets.json)
endif

# Hide successful preflight checks during inference. Keep setup prompts and errors visible.
resolve paste paste-offline offline sample sample-offline: export AYBI_QUIET_READY := 1

# The bundled KB keeps article lookup local. Tier 3 still uses the model API.
resolve: check-resolve ## Resolve a file: make resolve tickets.json. Or one pasted ticket: make resolve paste.
ifeq (paste,$(RESOLVE_ARG))
	@if test -t 0; then echo 'Paste one ticket, then press Enter and Ctrl+D.'; fi
	@npm --silent run resolve -- - $(MODEL_FLAGS) --out out/pasted-result.json
else
	@test -f "$(FILE)" || { echo 'No ticket file at "$(FILE)". Run: make resolve path/to/tickets.json   or   make resolve paste' >&2; exit 1; }
	@npm --silent run resolve -- "$(FILE)" $(MODEL_FLAGS) --out out/new-results.json
endif

# Read stdin directly. The ticket is never evaluated by Make or the shell.
ifneq (resolve,$(firstword $(MAKECMDGOALS)))
paste: check-resolve ## Same as "make resolve paste": one ticket from standard input (API usage).
	@if test -t 0; then echo 'Paste one ticket, then press Enter and Ctrl+D.'; fi
	@npm --silent run resolve -- - $(MODEL_FLAGS) --out out/pasted-result.json
endif

paste-offline: install ## Paste one ticket and run rules only, without credentials.
	@mkdir -p out
	@if test -t 0; then echo 'Paste one ticket, then press Enter and Ctrl+D.'; fi
	@npm --silent run resolve -- - --tiers 1 --offline-kb --out out/pasted-result-offline.json

# Use separate destinations so offline checks preserve the model-backed results.
offline: install ## Resolve FILE (default out/tickets.json) using only local rules, without credentials.
	@mkdir -p out
	@npm --silent run resolve -- "$(FILE)" --tiers 1 --offline-kb --out out/new-results-offline.json

sample: check-resolve ## Run the 34 bundled tickets with the recommended tiers (API usage).
	@npm --silent run resolve -- data/tickets.json $(MODEL_FLAGS) --out out/sample-results.json

sample-offline: install ## Try the bundled sample with no API calls.
	@mkdir -p out
	@npm --silent run resolve -- data/tickets.json --tiers 1 --offline-kb --out out/sample-results-offline.json

# Restrict routine evaluation to the two public regression sets.
eval-offline: install ## Score rules on development and Set 2 without model calls.
	npm run eval -- --set dev --tiers 1
	npm run eval -- --set challenge --tiers 1

test: install ## Run the test suite.
	npm test

lint: install ## Check lint and formatting without rewriting files.
	npm run lint
	npm run format:check

typecheck: install ## Check TypeScript without emitting build files.
	npm run typecheck

ci: install ## Run the full local CI suite and check documentation links.
	npm run ci
	npm run check:links

kb: install ## Start the local KB server in the foreground. Stop with Ctrl+C.
	npm run kb:serve
