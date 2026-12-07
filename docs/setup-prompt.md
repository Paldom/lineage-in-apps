# Setup prompt: add lineage mode to an app, end to end

The three skills compose into one workflow. Install them in the app's repository
(`npx skills add Paldom/lineage-in-apps`), then paste the block below into your
agent. It orders the skills, gates each one, and takes no git action.

Replace the three `<…>` values first. Everything else can stay.

```text
/goal Add a lineage mode to this data app using the lineage-in-apps skills, one skill at a time, in the order below. Finish a step's gate before starting the next. Work in the working tree only: never run git commit, git push or any deploy command.

App: <one line: what the app is and its stack>
Serving schema source: <path to DDL / dbt project / CSV export, or "none yet">
Who may see lineage: <"every user of the app" | "only <roles>">

Rules for every step:
- Read code and schema before writing a lineage fact. Unknown means marked unverified with the proof query, never guessed.
- Names of tables and columns are copied character for character.
- Numbers quoted anywhere come from the coverage check's output.
- If a gate fails twice, stop and report what blocks it.

1. /lineage-registry — create or update lib/lineage/elements.json and lib/lineage/columns.json for every page in the navigation, then run its check with --skip-wiring (no UI yet), and with --schema if an export exists.
   Gate: both files parse as JSON; every KPI tile, chart and table on every page has an entry or is listed as deliberately skipped; every element with client-side arithmetic has an appCalc with a codeRef; the check exits 0, or every remaining line is listed with the decision it needs from me. Report the generated counts and whether the schema was checked.

2. /lineage-data-mode — forward direction first: the Data mode toggle and a lineage dot on every registered element. Use the audience stated above to choose between the default loader and the server-authorized one.
   Gate: the production build passes and routes that were static are still static; with the mode off the page has no data-lineage-anchor node; with it on, every registered element on each wired page has a dot; the mode survives navigation between two pages; Tab, Enter and Escape work on a dot.

3. /lineage-data-mode — reverse direction: the Browse schema dialog, the click-through and the column highlight.
   Gate: clicking a column's element lands on its page with the column outlined and a message naming it; Clear removes it; a made-up ?fcol= value does nothing; a visible column no element shows appears as a gap.

4. /lineage-registry — run the check again, now with wiring, then add it to the command this project already uses to validate itself.
   Gate: exit code 0; the project's check command fails when I temporarily rename one id in elements.json, and passes again when restored.

5. /lineage-document — only if a serving schema source was given above: write docs/data-lineage.md.
   Gate: every column of every serving object has a row; no transformation is paraphrased; every unverified edge has a proof query.

Finish with a summary: files created or changed, the check's generated counts, every unverified entry and recorded gap, anything skipped and why. Do not commit.
```

## Notes

- The check in step 1 runs before any UI on purpose: a registry with unknown
  tables produces popovers that look authoritative and are wrong.
- Step 5 is independent of steps 2 to 4 and can run first if the upstream
  document is what you need.
- Each skill also works alone. Ask for it in plain words, or type its name.
