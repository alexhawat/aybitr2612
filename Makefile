# Run from the repository root with GNU Make, Node.js 22.13+ (22.x) and npm.
# Bare "make" prints help. Only "resolve", "paste" and "sample" can call paid models.
.DEFAULT_GOAL := help
.PHONY: help setup install resolve paste paste-offline offline sample sample-offline eval-offline test lint typecheck ci kb

# Keep help next to the recipes. A double hash marks a user-facing description.
help: ## List available shortcuts.
	@awk -F ':.*## ' '/^[a-z-]+:.*## / {printf "  make %-16s %s\n", $$1, $$2}' Makefile

install: ## Install locked runtime and development dependencies.
	npm ci

# Do not source .env in Make. The CLI loads it without replacing shell settings.
setup: install ## Install dependencies, prepare out/ and create .env only if absent.
	@mkdir -p out
	@test -e .env || (umask 077 && cp -n .env.example .env)
	@echo 'Set OPENAI_API_KEY in .env for Luna. Save new tickets in out/tickets.json.'

# The bundled KB keeps article lookup local. Tier 3 still uses the model API.
resolve: ## Resolve out/tickets.json with rules then the configured matcher, judging off.
	npm run resolve -- out/tickets.json --tiers 1,3 --judge off --offline-kb --out out/new-results.json

# Read stdin directly. The ticket is never evaluated by Make or the shell.
paste: ## Paste one ticket, press Enter then Ctrl+D. Rules then matcher (API usage).
	@if test -t 0; then echo 'Paste one ticket, then press Enter and Ctrl+D.'; fi
	npm run resolve -- - --tiers 1,3 --judge off --offline-kb --out out/pasted-result.json

paste-offline: ## Paste one ticket and run rules only, without credentials.
	@if test -t 0; then echo 'Paste one ticket, then press Enter and Ctrl+D.'; fi
	npm run resolve -- - --tiers 1 --offline-kb --out out/pasted-result-offline.json

# Use separate destinations so offline checks preserve the model-backed results.
offline: ## Resolve out/tickets.json using only local rules, without credentials.
	npm run resolve -- out/tickets.json --tiers 1 --offline-kb --out out/new-results-offline.json

sample: ## Run the 34 bundled tickets with the recommended tiers (API usage).
	npm run resolve -- data/tickets.json --tiers 1,3 --judge off --offline-kb --out out/sample-results.json

sample-offline: ## Try the bundled sample with no API calls.
	npm run resolve -- data/tickets.json --tiers 1 --offline-kb --out out/sample-results-offline.json

# Restrict routine evaluation to the two public regression sets.
eval-offline: ## Score rules on development and Set 2 without model calls.
	npm run eval -- --set dev --tiers 1
	npm run eval -- --set challenge --tiers 1

test: ## Run the test suite.
	npm test

lint: ## Check lint and formatting without rewriting files.
	npm run lint
	npm run format:check

typecheck: ## Check TypeScript without emitting build files.
	npm run typecheck

ci: ## Run the full local CI suite and check documentation links.
	npm run ci
	npm run check:links

kb: ## Start the local KB server in the foreground. Stop with Ctrl+C.
	npm run kb:serve
