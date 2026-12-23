# Offline / local-only verification

If you downloaded the release, extract the ZIP and start at step 6 with `dist/index.html`. Repeat with `dist/index.self-extract.html` in a browser that supports `DecompressionStream`. Steps 1–5 are for source builds.

1. Run `npm test`.
2. Build the standalone HTML with `build-standalone.bat` on Windows/PowerShell.
3. Confirm the generated HTML contains no unresolved `__...__` build placeholders.
4. Confirm the CSP contains `connect-src 'none'`.
5. Confirm no DuckDB-WASM or Apache Arrow runtime is embedded.
6. Open the standalone HTML offline and test CSV / TSV, JSONL and Parquet input.
7. For Parquet, test a supported flat file and verify unsupported nested/repeated schemas fail with an explanatory error.
8. Verify Preview and Select Columns work without network access.
9. Connect CSV, JSONL, and Parquet Output nodes, run all outputs, and verify the result list shows every generated file.
10. Save each result explicitly and confirm running a pipeline never triggers an automatic download.
11. Open a generated Parquet output with the bundled Parquet input reader and confirm flat scalar data round-trips.

## Recipe input names and join size (v1.1.0)

1. Make a Recipe that groups a CSV by `SKU` and counts its rows. Give it a replacement CSV with a `Product code` header and values A, A, B. In the Recipe’s file assignment, map `Product code` to `SKU`. Run it and verify that the saved CSV contains A: 2 and B: 1. Confirm that the source header and saved Recipe are unchanged.
2. Replace the file, then reload and reopen the Recipe. Verify that neither the selected file nor the mapping is silently reused. An older saved Recipe with matching column names must still run without a mapping.
3. Connect two inputs to a Join using a single key. Use A, A, B on the left and A, A, C on the right. Before running the join, check its size: 3 input rows on each side, 1 repeated key on each side and 1 unmatched row on each side. Switch the join type: expect 4 rows for Inner, 5 for Left or Right, 6 for Full. Compare each number with the actual CSV. Checking the size alone must not create a download or remove duplicates.
4. Save the same Join as a Recipe, assign its two input files and repeat the size check without applying the Recipe to the canvas. A column mapping must affect the count for this run but not the saved graph. For a guard check, use 1,001 copies of A on both sides: 1,002,001 rows are projected, but running the output must show an error instead of allocating that result or offering a partial download.

## Workspace and saved Recipes

- Open both distributed HTML variants with the network disconnected. At 320px and on desktop, switch between Japanese and English. Check that the title and keyboard focus stay visible, and that Help can be closed with ×, Escape, or its backdrop. The version and UTC build time should match the artifact, not the time it was opened. On the empty canvas, the diagram above the input chooser should show one continuous connection between two nodes. The header should retain v1.0.3’s tint in both languages.
- From the empty canvas, choose an input and use the file picker. Cancel once, then select a CSV. Connect it to Group By and CSV Output, run it and save the result. Confirm that the generated counts match the source.
- Close and reopen the Recipe/JSON section. Save a Recipe, reload and run the saved steps with another file. No source file should be selected on reload. Open an older Pipeline JSON and confirm its nodes, connections, positions and settings remain intact.
- With browser storage writes rejected, saving, overwriting or deleting a Recipe must leave the previous list unchanged. The app must report the failure, not success. Pipeline JSON download remains available.
- During a slow run, replace an input and run again. Only the new input’s result should appear; if a later output in a batch fails, earlier outputs from that unfinished batch must not be offered for saving. Run two Quick Recipes in succession and confirm that the older run cannot replace the newer result.
- These are repeatable verification steps, not a guarantee about every browser, device or input file.

## v1.0.0 Stable Release

Stable-release checks cover the existing CSV / TSV / JSONL / Parquet paths, transforms, Join / Union / Group By, Recipes, Pipeline JSON, Multi Output, Japanese / English UI, narrow-screen layout, CSP, readable standalone HTML, screenshots, and self-extract restoration. The v0.9.0 accessibility and reduced-motion fixes remain part of the final regression set.

## v0.8.1 Recipe / Pipeline JSON / UX

- Canvasでノードを選択し、ノード上部の **削除** を押すと、削除確認が表示され実際に削除できること。
- Delete / Backspaceでも削除確認の実行ボタンに **削除** と表示されること。
- 確認ダイアログがPC / スマートフォンで画面外にはみ出さず、外側クリックはキャンセル扱いになること。
- 保存済みRecipeを展開し、必要なInputへファイルをドラッグ＆ドロップして割り当てられること。

- Recipe definitions are stored only in browser local storage. Input `File` objects and filenames are excluded.
- Pipeline JSON includes graph/settings/positions/connections/output settings, but not input files or generated results.
- Quick Recipe execution evaluates an isolated graph and does not mutate the current Canvas.
