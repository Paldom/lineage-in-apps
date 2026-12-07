<p align="center">
  <img src="assets/icon.svg" alt="lineage-in-apps icon" width="128"/>
</p>

# Lineage In Apps

**Every number in your data app can say which columns it comes from, and the build fails when that stops being true.**

[Quick start](#quick-start) · [What you get](#what-you-get) · [Skills](#skills) · [How it works](#how-it-works) · [Measured](#measured) · [Limitations](#limitations)

[![CI](https://github.com/Paldom/lineage-in-apps/actions/workflows/ci.yml/badge.svg)](https://github.com/Paldom/lineage-in-apps/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![skills.sh](https://skills.sh/b/Paldom/lineage-in-apps)](https://skills.sh/Paldom/lineage-in-apps)

![Catalog lineage runs from source columns to the serving table; the lineage registry continues through the app query and the app calculation to the tile, chart or table on screen](demo/how-it-works.png)

Lineage In Apps is a set of three Agent Skills for teams that build dashboards and data apps with a coding agent. Catalog lineage follows a column to the table your app queries (the serving table) and stops there. These skills make the agent record the rest as data (query, app-side calculation, element on screen), show it inside the app in both directions, and check it on every build.

## Quick start

You need an agent that loads [Agent Skills](https://agentskills.io), such as Claude Code, Codex or Cursor. Install the skills:

```bash
npx skills add Paldom/lineage-in-apps
```

Then ask in plain words, inside your app's repository:

```text
Add a Data mode to this dashboard so users can see where each number comes from.
```

![An agent is asked for a Data mode and the registry check prints problems: 0; then, in the dashboard, the toggle goes on, a lineage dot appears on each tile, and one opens a card with source columns and the app's formula](demo/lineage-mode.gif)

*Illustrative: the terminal half is compiled from [demo/session.json](demo/session.json), and nothing in it was executed. The app half is a recording of the demo dashboard in [demo/](demo/).*

The agent records which columns every tile, chart and table reads in two files under `lib/lineage/` (the registry), adds the toggle and the dots, and runs the registry check. On the demo dashboard the check prints this (lines cut at `...`):

```text
elements: 4
...
problems: 0
...
OK
```

| Other ways to install | Command |
| --- | --- |
| For specific agents | `npx skills add Paldom/lineage-in-apps -a codex -a pi` |
| GitHub CLI 2.90 or later | `gh skill install Paldom/lineage-in-apps` |
| One skill, pinned to a release | `gh skill install Paldom/lineage-in-apps <skill> --pin <tag>` |
| Claude Code plugin | `/plugin marketplace add Paldom/lineage-in-apps`, then `/plugin install lineage-in-apps@lineage-in-apps` |

## What you get

<table>
  <tr>
    <td width="50%"><img src="demo/shot-number.png" alt="Lineage card of the Discount rate tile: two source columns, the filters, and the formula with the function that computes it"><br><b>From a number to its columns</b><br>Every tile, chart and table gets a dot. Its card names the serving columns, the filters and the formula the app computes, down to the function.</td>
    <td width="50%"><img src="demo/shot-column.png" alt="Weekly sales table with the Net sales column outlined, and a message naming the column"><br><b>From a column to its screens</b><br>The schema browser lists the elements that read each column and jumps to one with the column outlined.</td>
  </tr>
</table>

**And a build that fails when the lineage stops being true.** Rename `net_sales` to `net_revenue` in the demo app's column dictionary, as a schema refresh would, and the check names every element and file that still reads the old column. These are the first three of its six problem lines; the run ends with `FAIL` and exit code 1:

```text
E-COLUMN kpi-net-sales: v_store_sales_weekly.net_sales is not in columns.json
E-COLUMN kpi-discount-rate: v_store_sales_weekly.net_sales is not in columns.json
E-COLUMN table-weekly-sales: v_store_sales_weekly.net_sales is not in columns.json
```

## Skills

| Skill | What you get | Ask it when |
| --- | --- | --- |
| [lineage-registry](skills/lineage-registry/) | Two checked-in JSON files that say which serving columns each tile, chart and table reads, a standard-library Python checker for your build, and coverage counts generated from the files | You want to map or update what feeds a widget, or check the record against the code |
| [lineage-data-mode](skills/lineage-data-mode/) | The Data mode toggle, a dot and a card on every element, and the schema browser with its column highlight | Users should see in the app where a number comes from, or which elements show a column |
| [lineage-document](skills/lineage-document/) | The upstream story in writing: each serving column traced to its sources with the SQL, the refresh chain and the impact of a change | You need lineage documented, or want to know what a source change breaks |

Each skill loads on a matching request, or by name with a slash (`/lineage-registry`), and works alone. Together they are one workflow; the registry comes first because everything else reads it:

1. **[Required]** Record the lineage and check it: `/lineage-registry` writes `elements.json` and `columns.json`, then runs its checker.
2. **[Required]** Show it in the app: `/lineage-data-mode` adds the toggle, a dot on every element, and the schema browser for the reverse direction.
3. **[Optional]** Write the upstream document: `/lineage-document`, from serving columns back to their sources.
4. **[Afterward]** Keep the checker in the project's own build, so a renamed table or an unregistered tile fails it.

A paste-ready `/goal` that runs these steps with a gate after each one is in [docs/setup-prompt.md](docs/setup-prompt.md).

## How it works

Unity Catalog, Snowflake and dbt record lineage between their own objects. A custom app, let alone one tile in it, is in that graph only if someone sends it there, so the hop from table to query to calculation to element exists only in your app's code. The registry writes that hop down, and the checker, the Data mode and the document all read it.

The contract is small: two files (`elements.json`, `columns.json`), three URL keys (`lineage`, `focus`, `fcol`) and two attributes (`data-lineage-anchor`, `data-lineage-col`). The reverse direction, an element's status and every count are derived from the files, never typed by hand. The full [registry contract](skills/lineage-registry/references/registry-contract.md) has every field.

## Measured

Each skill was run against a real agent before release, on 2026-12-04 with Claude Opus 5.5 in Claude Code 2.1.322: does its description get it loaded on the right requests, and do more tasks pass with it than without. The method is in [docs/evals.md](docs/evals.md); the raw record is each skill's `evals/evidence.jsonl`.

| Skill | Loaded when it should be | Loaded when it should not be | Tasks passed with the skill | Without it |
| --- | --- | --- | --- | --- |
| lineage-registry | 8 of 8 | 0 of 8 | 49 of 50 | 32 of 50 |
| lineage-data-mode | 7 of 8 | 0 of 8 | 40 of 40 | 19 of 40 |
| lineage-document | 7 of 8 | 0 of 8 | 15 of 15 | 10 of 15 |

Loading was judged on a sealed prompt set. The numbers describe that model on that harness and nothing else, and every run is kept, including the earlier ones that showed no measured effect before a skill or its test cases were corrected.

Run together through the setup prompt on two dashboards built without sight of the skills (Next.js 16.5 with Radix, and Vite with React Router and Base UI), the workflow passed every gate both times. Two runs show that it holds together; they are not a measurement.

## Limitations

| Use it when | Look elsewhere when |
| --- | --- |
| Your app is React or Next.js and reads serving tables through its own queries | The app is not React: the registry, the checker and the URL contract carry over, the bundled components do not |
| Users or auditors ask inside the app where a number comes from | You want a graph of the whole pipeline: that is your catalog's lineage view, and the registry links to it |
| You want lineage that fails the build when it drifts | You need the rows behind a number: lineage answers which column, not which records |
| You want the upstream story written down next to the code | You only need to know which apps read a model: a dbt exposure records that at model level |

- Table and column names are compared with the database only when you pass a CSV export of the schema. Without one the check prints `schema: NOT CHECKED`.
- The checker reads a `data-lineage-col` value from the attribute, or from the constant or prop it comes from. A tag or an id assembled at runtime is not seen.
- The bundled components expect shadcn/ui primitives, in the Radix or the Base UI flavour.

## Contributing and support

Proposals and pull requests are welcome: [CONTRIBUTING.md](CONTRIBUTING.md) has the skill-proposal process and the PR checklist, and the [Code of Conduct](CODE_OF_CONDUCT.md) applies. Questions and bugs start at [SUPPORT.md](SUPPORT.md); report a vulnerability through [SECURITY.md](SECURITY.md), not in a public issue.

To work in this repository, start from [AGENTS.md](AGENTS.md): `make check` is the gate CI runs, new skills follow [docs/skill-authoring.md](docs/skill-authoring.md), and every visual on this page regenerates from [demo/](demo/).

[Changelog](CHANGELOG.md) · [Issue templates](../../issues/new/choose) · [README standard](docs/readme-standard.md)

## License

[MIT](LICENSE) © 2026 Paldom

<!-- attribution:start -->
---

[![Built with skillskit](https://img.shields.io/badge/built%20with-skillskit-F5A623)](https://github.com/Paldom/skillskit)

Scaffolded with [skillskit](https://github.com/Paldom/skillskit) — eval-first Agent
Skills tooling. This line is yours to delete; nothing checks for it.
<!-- attribution:end -->
