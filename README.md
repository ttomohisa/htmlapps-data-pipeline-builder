# Data Pipeline Builder

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-data-pipeline-builder/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-data-pipeline-builder/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-0ea5e9)](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)

[日本語版 README](README.ja.md)

Connect file inputs, transformations, and outputs to build a table-processing pipeline. Save the steps as a Recipe to run next month’s file the same way. The data stays in your browser.

Current pipeline scope: `CSV / TSV / JSONL / Parquet Input → transforms → Join / Union → Group By → CSV Output / JSONL Output / Parquet Output`.

## 🚀 Live demo

### [Open Data Pipeline Builder on GitHub Pages](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)

GitHub Pages delivers the initial HTML. After it loads, file parsing, transforms, joins, aggregation, preview, Recipe execution, and output generation run locally in the browser. Files selected in the app are not uploaded by the app.

[![Nine sample café orders grouped by time of day and exported to CSV](assets/screenshot-en.png)](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)

[Phone view (Japanese)](assets/screenshot-mobile.png)

## Features

- **Build transformations visually** — Connect Input, Transform, Join / Union, Group By, and Output nodes instead of writing a one-off script for every file.
- **Work with common table formats** — Read CSV / TSV / JSONL / flat Parquet and write CSV / JSONL / flat Snappy-compressed Parquet.
- **Handle everyday cleanup steps** — Select or rename columns, sort, limit rows, cast types, clean text, deduplicate, filter rows, and handle Null values.
- **Combine and aggregate tables** — Join two inputs, Union 2–6 inputs, or group rows with Count / Sum / Average / Min / Max.
- **Inspect intermediate results** — Check column names, inferred types, Null / empty counts, Parquet physical types, and up to 100 preview rows while building the pipeline.
- **Reuse the same process** — Save a Pipeline JSON for backup or Git tracking, or keep a Recipe in the current browser and run it with different input files without replacing the current Canvas.
- **Create several outputs at once** — Fan out one pipeline to CSV / JSONL / Parquet outputs, run them together, preview the results, then save only the files you need.
- **Fully local processing** — The standalone app uses `connect-src 'none'`; selected data files stay in the browser and outputs are saved only when you explicitly choose to save them.

### Clean Text before matching keys

Connect Input → Clean Text → Deduplicate or Join. Select one or more columns, keep **Trim leading and trailing whitespace** on (the default), and optionally choose **Lowercase** or **Uppercase**. Case starts **Unchanged**. For example, ` Alice ` and `ALICE` both become `alice` with Trim + Lowercase.

Only strings change; Null, numbers, booleans, other columns, row order and row count stay unchanged. Trim runs first using standard JavaScript Unicode rules. This does not perform locale-specific case conversion or full-width/half-width normalization. Missing columns and empty selections are errors. Settings support Undo / Redo and are included in saved Pipeline JSON and Recipes.

## Quick start

### Use the web demo

Just [open the demo](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/). No installation or account is required.

### Use the standalone HTML

1. Get the app from [GitHub Releases](https://github.com/ttomohisa/htmlapps-data-pipeline-builder/releases/latest). If you download the ZIP, extract it and open `dist/index.html`. You can also build the file yourself.
2. Open the file in a current browser.
3. Add an Input node, select a local file, connect the transforms you need, then connect one or more Output nodes.
4. Choose **Run all outputs** and save the generated files from the result list.

The standalone HTML does not need a server for data processing and has no runtime network dependency. See [Offline verification](VERIFY_OFFLINE.md) to check the downloaded files yourself.

### Use a self-extracting HTML

`dist/index.self-extract.html` contains a gzip-compressed copy of the normal standalone HTML. Open it in a browser with `DecompressionStream` support; it restores the app locally and then runs the same standalone build.

## Usage

1. On the empty canvas, press **Choose input**. Click or tap a CSV / TSV, JSONL, or Parquet input to add it. On desktop, you can also drag a node onto the canvas.
2. Select a local file in the input settings. The file picker also works on a phone; dragging a file is optional.
3. Connect the transform nodes you need. Intermediate previews help you confirm the result before export.
4. For two or more inputs, use Join or Union. For summaries, add Group By and configure one or more aggregations.
5. Connect CSV, JSONL, or Parquet Output nodes. One upstream table can fan out to several outputs.
6. Select **Run all outputs**. Running the pipeline does not automatically download anything.
7. Review each output, edit **Save filename** if needed, and save the files you want.

The preview shows the first 100 rows. The app checks the whole JSONL, CSV or TSV input for columns, so a field that first appears on row 150 is still available in the column pickers. Click or tap an underlined value to read it in full, or focus it with Tab and press Enter. This also works in the enlarged preview.

If you change an input, setting or connection during a run, the app discards the old results. You can run the updated pipeline when processing finishes.

To reproduce the screenshot, use a CSV with one order per row and a column named `Time`. Connect **CSV Input → Group By → CSV Output**. Under **Group columns**, select `Time`; keep the **Count** aggregation and name its output `Orders`. Nine orders (3 morning, 4 lunch, 2 evening) become three rows. To connect nodes on a phone, tap the output port and then the next input port. With a keyboard, focus each port and press Enter or Space; Escape cancels a pending connection.

The Canvas result cards, result list, and Quick Recipe results let you rename each generated download without running the pipeline again. CSV / JSONL / Parquet extensions follow the generated format, including when an extension was already entered. Unsafe filename characters are replaced; an empty name becomes `output`. These names last for the current results only and do not change Output settings, Pipeline JSON, Recipes, or Undo / Redo. Running again starts from the saved Output settings.

### Reuse with Recipes

Open **Saved recipes & JSON** above the workspace. Use **Save Recipe** to keep the current graph structure and settings in this browser. Input file contents and filenames are not stored in the Recipe.

When you expand a saved Recipe, assign each required input with the file picker or drag and drop. Then choose:

- **Use this Recipe** — Run it with the assigned files without replacing the current Canvas.
- **Apply to Canvas** — After confirmation, load the saved pipeline, assigned files and their current column mappings on the Canvas.

If this month’s file uses a different header, choose the file for that input and open **Map columns**. For example, match the file’s `Product code` to the recipe’s `SKU`. Each resulting column name must be unique. The source file stays unchanged. Mappings last until you replace that file or reload the page. Recipes and Pipeline JSON omit them.

[Example: map Product code to SKU](assets/screenshot-mapping-en.png)

Saved Recipes remain available after reloading. Unsaved Canvas edits, selected files and generated results disappear on reload. Clearing site data can remove Recipes. If the app cannot read the saved list, it shows a warning and blocks writes to protect the list. You can still save the current pipeline as JSON.

### Check how many rows a join will produce

If an imported pipeline uses an unsupported join type, choose Inner, Left, Right or Full before checking the size or running the join.

Choose the Join node, set its type and keys, then use **Check join size** before running the pipeline. If two sales rows and two product-master rows share the same SKU, those rows make four matches, not two. The check counts rows from both inputs and reports the projected output, repeated keys and unmatched rows without building this join’s output table. It neither removes duplicate rows nor changes the join. A saved Recipe that contains a Join also lets you check it with the files you just assigned, including their column mappings.

[Example: how two rows on each side become four matches](assets/screenshot-join-en.png)

### Pipeline JSON

Pipeline JSON stores nodes, settings, connections, and layout. It intentionally excludes source `File` objects and generated output data. Opening a Pipeline JSON restores the graph; select the input files again to run it. If you share a Pipeline JSON, review column names, filter values, and output filenames first: these are settings and are included.

### Supported transforms

| Category | Nodes / operations |
| --- | --- |
| Input | CSV / TSV, JSONL, Parquet |
| Basic transforms | Select Columns, Rename Columns, Sort, Limit, Cast, Clean Text, Deduplicate |
| Filtering | Filter Rows, Null Handling |
| Combine | Join (Inner / Left / Right / Full), Union by name or position |
| Aggregate | Group By with Count / Sum / Average / Min / Max |
| Output | CSV, JSONL, Parquet |

## GitHub Pages and releases

Open a PR for changes; merging to `main` runs the Pages build and repository checks. Pages must use **GitHub Actions** as its source. The PR preview is not a public release.

For a release, bump the stable version in `app.config.json` and `package.json` and add its section to [CHANGELOG.md](CHANGELOG.md). After deployment, the workflow verifies that both HTML files served by Pages match the tested build. It then tags that exact commit (`vX.Y.Z`) and publishes the readable HTML, self-extracting HTML, ZIP and SHA-256 checksums. A same-version merge does not publish a new release; a conflicting tag is not moved.

## Development and build layout

```text
.
├─ src/
│  ├─ index.template.html        # Application template
│  ├─ core/node-editor-core.mjs  # Embedded node editor runtime
│  ├─ data-table-utils.mjs       # Table transforms / CSV / JSONL helpers
│  ├─ parquet-lite.mjs           # Lightweight flat Parquet reader
│  ├─ parquet-write-lite.mjs     # Lightweight flat Parquet writer
│  └─ recipe-utils.mjs           # Recipe / Pipeline serialization helpers
├─ tests/                        # Node-based transform/runtime tests
├─ assets/favicon.svg            # App icon / favicon
├─ app.config.json               # App metadata and standalone build settings
├─ build-standalone.bat          # Windows build entry point
├─ build-standalone.ps1          # Standalone HTML builder
├─ scripts/                      # Repository, offline and self-extract verification
└─ dist/
   ├─ index.html                 # Generated standalone app
   └─ index.self-extract.html    # Generated self-extracting app
```

### Run tests

```powershell
npm test
```

### Build the standalone files

```powershell
.\build-standalone.bat
```

The build embeds Node Editor Core, table utilities, Recipe utilities, the lightweight Parquet reader / writer, the app icon, and configured dependency assets into the standalone HTML. The repository checks also validate CSP, unresolved placeholders, runtime-network restrictions, and the self-extract build.

## Privacy and runtime network protection

The generated app is designed for fully local processing:

- Selected files are read with browser file APIs and are not uploaded by this app.
- `connect-src 'none'` blocks runtime network connections from the standalone app.
- No DuckDB-WASM or Apache Arrow runtime is downloaded.
- `File` objects stay in runtime memory and are excluded from Pipeline JSON and Recipes.
- Outputs are generated locally and are downloaded only after an explicit save action.

The GitHub Pages version still requires the initial request to load the HTML page. For use with the network disconnected, open the generated `dist/index.html` locally.

## Limitations

- Input formats are CSV / TSV / JSONL / Parquet. Output formats are CSV / JSONL / Parquet.
- UTF-8 is the primary supported text encoding.
- Parquet input is limited to flat schemas; nested / repeated columns are rejected instead of being silently flattened.
- Parquet input supports Uncompressed, Snappy, and GZIP-compressed pages within the currently implemented flat-schema scope.
- Parquet output is flat and Snappy-compressed.
- Sum and Average require numeric values; invalid aggregate input is reported instead of being coerced silently.
- Null and empty strings are treated as different values.
- Preview shows up to 100 rows. In any join mode, if the complete result would exceed 1,000,000 rows or 10,000,000 cells, the app stops before building that result. It does not return a shortened file. The size check and the selected Join’s limited preview do not need the full output table. Upstream steps can still need the entire input, so a smaller job may also exceed available memory.
- Practical file size depends on browser and device memory because processing is local.
- Recipes live only in the current browser profile unless you also keep a Pipeline JSON backup.

## Dependencies and adapted code

The runtime intentionally avoids a general-purpose database engine. CSV / TSV / JSONL handling and the flat Parquet writer are built into the app. The lightweight Parquet reader adapts selected logic from the MIT-licensed projects below.

| Project | Reference version | License | Purpose |
| --- | ---: | --- | --- |
| Node Editor Core | 1.1.0 | MIT | Node canvas, viewport, ports, validation, serialization |
| hyparquet | 1.30.1 | MIT | Reference logic for flat Parquet parsing |
| snappyjs | — | MIT | Reference logic for Snappy decompression |

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for details.

## Contributing

Bug reports and feature proposals are welcome through GitHub Issues. See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidance.

## License

Copyright © 2026 ttomohisa

Licensed under the [MIT License](LICENSE).

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details. Input and filenames stay out of the clipboard. Review the separate credits and licenses for bundled software or assets.

## v1.1.1

Label the CSV delimiter, distinguish current nodes from pressed connections and announce editor actions in the selected language.

## v1.1.2

Nodes keep their names and selection state. Assistive technology can distinguish the node palette from the settings panel.

## v1.1.3

Saving a recipe keeps recipes added in another tab. If the selected recipe changes during confirmation, the list refreshes without overwriting or deleting it.

## v1.1.4

Tap a connector to focus it and start a connection. To cancel, tap the same connector again or press Esc.
