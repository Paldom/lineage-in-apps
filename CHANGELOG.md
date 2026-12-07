# Changelog

All notable changes to this repository's skills are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning: [SemVer](https://semver.org) on the plugin manifest
(breaking skill-interface change → major, new skill → minor, fix → patch).

## [Unreleased]

## [0.1.0] - 2026-12-07

### Added
- Repository scaffolded from the skills template.
- `lineage-registry` — writes, updates and checks the lineage registry (`elements.json`, `columns.json`): which serving columns every KPI tile, chart and table reads, with a bundled stdlib checker that fails on drift and prints generated counts.
- `lineage-data-mode` — the in-app lineage UI in both directions: a Data mode toggle, a lineage dot and popover per element, and a schema browser that jumps from a column to the elements showing it, with a persistent column highlight.
- `lineage-document` — the upstream lineage document: column-level lineage with verbatim SQL, refresh chain, impact analysis, unverified edges.
- `docs/setup-prompt.md` — a paste-ready `/goal` that runs the three skills in order with a gate after each.
- `demo/` — the README visuals and their sources, in one theme: a mocked terminal storyboard and the app tour it is joined with, the how-it-works diagram spec, and the app the tour is recorded from.
