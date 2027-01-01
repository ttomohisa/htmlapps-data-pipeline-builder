# Data Pipeline Builder / データ変換パイプライン

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-data-pipeline-builder/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-data-pipeline-builder/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-0ea5e9)](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)

[English README](README.md)

表の読み込み、変換、書き出しをノードでつなぐアプリです。たとえば毎月の売上を店舗別に集計するとき、手順をRecipeに保存しておけば、翌月はファイルを選び直すだけで同じ集計ができます。データは端末の外に送りません。

現在の対応範囲: `CSV / TSV / JSONL / Parquet Input → 各種変換 → Join / Union（縦に連結）→ Group By / グループ集計（件数・合計・平均・最小・最大）→ CSV / JSONL / Parquet Output`。CSV出力 / JSONL出力 / Parquet出力を同じパイプラインからまとめて作成できます。

## 🚀 デモ

### [GitHub PagesでData Pipeline Builderを開く](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)

GitHub Pagesから最初のHTMLを読み込んだ後、ファイル解析、変換、Join / Union、集計、途中結果Preview、Recipe実行、出力生成はブラウザ内で行われます。アプリで選択したファイルが外部サーバーへ送信されることはありません。

[![架空のカフェ注文9件を時間帯別に集計し、CSVへ書き出した画面](assets/screenshot.png)](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)

[スマートフォンでの表示](assets/screenshot-mobile.png)

## 主な機能

- **データ変換の手順をノードで組む** — Input、変換、Join / Union、Group By、Outputをつなぎ、毎回スクリプトを書かずに処理手順を作れます。
- **よく使う表形式を入出力** — CSV / TSV / JSONL / フラットなParquetを読み込み、CSV / JSONL / フラットなSnappy圧縮Parquetへ出力できます。
- **日常的な整形をまとめて処理** — 列選択、列名変更、並び替え、行数制限、型変換、文字列の整形、重複除去、行の絞り込み、Null処理に対応します。
- **複数の表を結合・集計** — 2入力のJoin、2〜6入力のUnion、Count / Sum / Average / Min / Maxを使ったGroup Byに対応します。
- **途中結果を確認しながら作る** — 列名、推定型、Null / 空値件数、Parquet物理型、先頭100行までのPreviewを確認できます。
- **同じ手順を別ファイルで再利用** — Pipeline JSONでバックアップやGit管理を行うほか、端末内Recipeとして保存し、現在のCanvasを変えずに別ファイルへ実行できます。
- **複数形式をまとめて出力** — 1つの処理結果からCSV / JSONL / Parquetへ分岐し、まとめて実行した後、必要な結果だけ保存できます。
- **完全ローカル処理** — 単一HTML版は `connect-src 'none'`。入力ファイルはブラウザ内で扱い、結果も明示的に保存したときだけダウンロードします。

### 結合キーを「文字列を整える」で統一

入力 → 文字列を整える → 重複除去またはJoinの順につなぎます。対象列を1列以上選び、初期状態でONの「前後の空白を除去」と、必要に応じて「小文字にする」または「大文字にする」を設定します。大文字・小文字の初期値は「変更しない」です。例えば ` Alice ` と `ALICE` は空白除去＋小文字変換でともに `alice` になります。

文字列だけを変更し、Null・数値・真偽値、未選択列、行順・行数は変えません。標準JavaScriptのUnicode規則で空白除去を先に実行します。言語別変換や全角・半角の統一は行いません。未選択や存在しない列はエラーとして表示します。設定はUndo / Redoに対応し、Pipeline JSONとRecipeにも保存されます。

## すぐに使う

### Webで使う

[デモを開く](https://ttomohisa.github.io/htmlapps-data-pipeline-builder/)だけで利用できます。インストールやアカウント登録は不要です。

### 単一HTMLで使う

1. [GitHub Releases](https://github.com/ttomohisa/htmlapps-data-pipeline-builder/releases/latest) からアプリをダウンロードします。ZIP版は展開し、中の `dist/index.html` を使います。自分でビルドすることもできます。
2. 現在のブラウザで開きます。
3. Inputノードを追加してローカルファイルを選び、必要な変換ノードとOutputノードをつなぎます。
4. **すべての出力を実行** を押し、結果一覧から必要なファイルを保存します。

単一HTML版のデータ処理にはサーバーが不要で、実行時の外部ネットワーク依存もありません。[オフラインでの動作確認手順](VERIFY_OFFLINE.md)も同梱しています。

### Self-extract版を使う

`dist/index.self-extract.html` には通常の単一HTMLをgzip圧縮して内包しています。`DecompressionStream` に対応したブラウザで開くと、端末内でHTMLを復元して通常版と同じアプリを起動します。

## 使い方

1. 空のキャンバスで **入力を選ぶ** を押し、CSV / TSV、JSONL、Parquetのいずれかを押します。PCではノードをドラッグして置くこともできます。
2. 入力の設定でファイルを選びます。スマートフォンでもファイル選択ボタンが使えます。PCではファイルをその欄にドロップしてもかまいません。
3. 必要な変換ノードをつなぎます。途中結果Previewで列や値を確認しながら進められます。
4. 複数の入力を扱う場合はJoinまたはUnion、集計する場合はGroup Byを追加します。
5. CSV / JSONL / Parquet Outputをつなぎます。1つの上流データから複数Outputへ分岐できます。
6. **すべての出力を実行** を押します。実行しただけではファイルは自動ダウンロードされません。
7. 結果を確認し、必要なら **保存ファイル名** を変更して保存します。

プレビューには先頭100行までを表示します。JSONL・CSV・TSVの列は入力全体から調べるため、たとえば150行目で初めて現れる列も選べます。下線のある値はクリックやタップで全文を表示できます。キーボードではTabで選んでEnterを押します。拡大表示でも同じ操作が使えます。

実行中に入力・設定・接続を変えると、変更前の結果は破棄されます。処理が終わったら、変更後の手順を実行できます。

画面例では、1行が1件の注文で「時間帯」列があるCSVを使っています。**CSV入力 → グループ集計 → CSV出力** とつなぎ、「グループにする列」に「時間帯」を指定します。集計は件数のまま、出力する列の名前を「注文数」にします。朝3件・昼4件・夜2件なら、9行の明細が3行の集計になります。スマートフォンでは、出力側の丸、次のノードの入力側の丸の順にタップして接続できます。キーボードならそれぞれにフォーカスしてEnterまたはSpace、接続をやめるときはEscです。

Canvasの結果カード・結果一覧・Quick Recipeの結果から、再実行せずに出力ごとの保存名を変更できます。CSV / JSONL / Parquetの拡張子は生成済みの形式に合わせて整え、入力済みでも重複させません。安全でない文字は置換し、空の名前は `output` にします。変更は現在の結果だけに適用し、出力設定・Pipeline JSON・Recipe・Undo / Redoは変更しません。再実行時は出力設定の名前に戻ります。

### Recipeで同じ処理を繰り返す

作業エリアの上にある **保存した手順・JSON** を開き、**Recipeに保存** を押します。このブラウザに残るのはノードの構成と設定です。入力ファイル本体とファイル名はRecipeへ保存しません。

保存済みRecipeを展開すると、必要なInputごとにファイルを選択またはドラッグ＆ドロップできます。その後、次の2通りで利用できます。

- **このRecipeを使う** — 現在のCanvasを変更せず、指定した別ファイルでRecipeを実行します。
- **Canvasに反映** — 確認後、保存済みRecipeと選んだファイル、その時点の列名の対応をCanvasに引き継ぎます。

今月のファイルだけ列名が違うときは、ファイルを選んで **列名を対応付け** を開きます。たとえば新しいCSVの「商品コード」をRecipeの「品番」に対応付ければ、手順を作り直さずに集計できます。読み替え後の列名は重複しないようにします。元のファイルは変わりません。列名の対応はRecipeやPipeline JSONには保存されず、ファイルを差し替えるかページを再読み込みすると解除されます。

[画面例：「商品コード」を「品番」として使う](assets/screenshot-mapping-ja.png)

保存したRecipeは再読み込み後も使えます。保存していないキャンバスの編集内容、選んだファイル、実行結果は残りません。サイトデータを消すとRecipeも消えます。保存済みの一覧を読み取れないときは警告を表示し、元のデータを守るために書き込みを止めます。現在の手順はPipeline JSONとして手元に保存できます。

### 結合前に結果の行数を確認する

読み込んだ手順に未対応の結合方法がある場合は、行数の確認や実行の前にInner・Left・Right・Fullのいずれかを選び直してください。

Joinノードで結合の種類とキーを指定し、**結合後の行数を確認** を押します。売上明細に同じ品番が2行あり、商品マスタにもその品番が2行あれば、結合するとその品番だけで4行になります。結合結果を作る前に、予定行数、重複しているキー、一致相手のない行数を確認できます。重複を自動で取り除いたり、結合条件を変えたりはしません。Joinを含む保存済みRecipeでも、ファイルを割り当てたうえで確認できます。列名を対応付けた場合はその指定を使います。

[画面例：左右2行ずつ一致する品番が4行になる場合](assets/screenshot-join-ja.png)

### Pipeline JSON

Pipeline JSONにはノード、設定、接続、配置を保存します。入力ファイル本体や実行結果は含みません。開いたら、実行前に入力ファイルを選び直してください。列名、絞り込み条件に書いた値、出力ファイル名は設定として残るので、JSONを人に渡す前に確認してください。

### 対応する処理

| 分類 | ノード / 処理 |
| --- | --- |
| 入力 | CSV / TSV、JSONL、Parquet |
| 基本変換 | 列を選択、列名を変更、並び替え、行数を制限、型を変換、文字列を整える、重複を除去 |
| 絞り込み | 行を絞り込む、欠損値を処理 |
| 結合 | Join（Inner / Left / Right / Full）、Union（列名 / 列順） |
| 集計 | Group By + Count / Sum / Average / Min / Max |
| 出力 | CSV、JSONL、Parquet |

## GitHub Pagesとリリース

変更はPRにまとめます。`main` にマージすると、検証とGitHub Pagesへのデプロイが始まります。Pagesの公開元には **GitHub Actions** を指定してください。PRのプレビューではタグやReleaseは作りません。

リリース時は `app.config.json` と `package.json` のバージョンを上げ、[CHANGELOG.md](CHANGELOG.md) にその版の変更を書きます。公開された通常版・自己展開版のHTMLが検証済みのファイルと一致したら、そのコミットに `vX.Y.Z` タグを付け、通常版HTML・自己展開版HTML・ZIP・SHA-256チェックサムをGitHub Releaseに載せます。バージョンが変わらないマージでは新しいReleaseは作らず、同名のタグが別のコミットを指していた場合も移動しません。

## 開発とビルド

```text
.
├─ src/
│  ├─ index.template.html        # アプリ本体テンプレート
│  ├─ core/node-editor-core.mjs  # Node Editor Core
│  ├─ data-table-utils.mjs       # 表データ変換 / CSV / JSONL処理
│  ├─ parquet-lite.mjs           # 軽量なフラットParquet Reader
│  ├─ parquet-write-lite.mjs     # 軽量なフラットParquet Writer
│  └─ recipe-utils.mjs           # Recipe / Pipeline保存処理
├─ tests/                        # Nodeベースの変換・Runtimeテスト
├─ assets/favicon.svg            # アプリアイコン / favicon
├─ app.config.json               # アプリ情報・単一HTMLビルド設定
├─ build-standalone.bat          # Windows用ビルド入口
├─ build-standalone.ps1          # 単一HTML生成
├─ scripts/                      # Repository / Offline / Self-extract検証
└─ dist/
   ├─ index.html                 # 生成される通常単一HTML
   └─ index.self-extract.html    # 生成されるSelf-extract版
```

### テスト

```powershell
npm test
```

### 単一HTMLを生成する

```powershell
.\build-standalone.bat
```

ビルド時にNode Editor Core、表データ処理、Recipe utilities、軽量Parquet Reader / Writer、アプリアイコン、設定済み依存assetを単一HTMLへ内包します。Repository checkではCSP、未置換placeholder、実行時ネットワーク制限、Self-extract版も検証します。

## プライバシーと外部通信

生成されるアプリは完全ローカル処理を前提にしています。

- 選択したファイルはBrowser File APIで読み込み、このアプリから外部へアップロードしません。
- 単一HTML版は `connect-src 'none'` で実行時通信を遮断します。
- DuckDB-WASMやApache Arrowを実行時に取得しません。
- `File` objectは実行中のメモリにだけ保持し、Pipeline JSONやRecipeへ保存しません。
- 出力は端末内で生成し、ユーザーが明示的に保存操作をした場合だけダウンロードします。

GitHub Pages版では最初にHTMLを取得する通信は発生します。ネットワークを切った状態で使う場合は、生成済みの `dist/index.html` をローカルで開いてください。

## 制限事項

- 入力はCSV / TSV / JSONL / Parquet、出力はCSV / JSONL / Parquetです。
- 文字コードはUTF-8を基本対応とします。
- Parquet入力はフラットなSchemaのみ対応し、ネスト / Repeated列は黙って展開せずエラーにします。
- Parquet入力は、現在のフラットSchema対応範囲でUncompressed / Snappy / GZIPのページを扱います。
- Parquet出力はフラット形式・Snappy圧縮です。
- Sum / Averageの対象に数値以外が含まれる場合は、黙って型変換せずエラーにします。
- Nullと空文字は別の値として扱います。
- Previewは先頭100行までです。1つのJoinの結果が100万行または1,000万セルを超えると、全件の出力は作成前に止まります。一部の行だけを出力することはありません。予定行数の確認と、そのJoinのプレビューには、結合結果を全件展開する必要はありません。ただし上流の処理には入力全体が必要な場合があり、制限内でも端末のメモリが不足することがあります。
- 実用的なファイルサイズはブラウザや端末のメモリに依存します。
- Recipeは現在のブラウザプロファイル内に保存されるため、必要に応じてPipeline JSONでもバックアップしてください。

## 使用しているコード / 参考実装

汎用データベースエンジンは内包せず、CSV / TSV / JSONL処理とフラットParquet Writerはアプリ内で実装しています。軽量Parquet Readerでは、以下のMITライセンスプロジェクトの一部ロジックを参考・移植しています。

| プロジェクト | 参照バージョン | ライセンス | 用途 |
| --- | ---: | --- | --- |
| Node Editor Core | 1.1.0 | MIT | Node Canvas、Viewport、Port、Validation、Serialization |
| hyparquet | 1.30.1 | MIT | フラットParquet解析ロジックの参考 |
| snappyjs | — | MIT | Snappy展開ロジックの参考 |

詳細は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を確認してください。

## コントリビューション

バグ報告や機能提案はGitHub Issuesからお願いします。開発への参加方法は [CONTRIBUTING.md](CONTRIBUTING.md) を確認してください。

## ライセンス

Copyright © 2026 ttomohisa

このプロジェクトは [MIT License](LICENSE) で公開されています。

## バージョンとライセンス

ヘルプの「アプリ情報」で、このファイルの版、生成日時（UTC）、本体のライセンス全文とソースコードの入手先を確認できます。画面幅が820px以下のときも同じ場所から開けます。「バージョン情報をコピー」に含まれるのは公開ビルド情報だけです。入力内容やファイル名は含みません。同梱ソフトウェア・素材の利用条件は、各項目の原文と帰属表示をご確認ください。

## v1.1.1

CSVの区切り文字に日英の名前を付け、ノードの選択と接続線の状態を区別し、設定や接続の通知を選択言語に合わせました。

## v1.1.2

各ノードの名前と選択状態を保ち、支援技術からノード一覧と設定パネルを区別できるようにしました。

## v1.1.3

別々のタブから手順を追加しても、先に保存した手順を残します。上書きや削除の確認中に対象が変わったときは、操作を止めて最新の一覧を表示します。

## v1.1.4

接続する丸をタップすると、その丸にフォーカスが移ります。接続を取り消すには、同じ丸をもう一度タップするか、Escキーを押します。
