# ADR-0001: モノレポレイアウトと開発ツール選定

- 状態: Accepted
- 日付: 2026-05-18
- 関係者: 颯士, 和貴

## 背景

6 月発表会 MVP (2026-06-01) に向けて WebApp / Backend / MR の 3 コンポーネントを 2 週間で並行開発する。
リポジトリ構成・命名規則・開発ツールチェーンが決まっていなかったので、W0 で確定させる必要があった。

## 決定

### リポジトリ構成 (モノレポ)

```
unframe/
├── web/          # React WebApp (Vite+)
├── backend/      # Hono API + アセット配信
├── mr/           # Unity プロジェクト (Vite+ 対象外)
├── contracts/    # 共有型 (Zod スキーマ)
├── docs/
│   ├── notion/     # Notion 同期ミラー (自動上書き)
│   └── decisions/  # 人手 ADR
├── tools/
│   └── notion-sync/  # Notion → docs/notion/ 同期スクリプト
├── mise.toml
├── justfile
├── pnpm-workspace.yaml
├── package.json
└── tsconfig.base.json
```

- `apps/` のような中間階層は設けない (浅く保つ)
- `mr/` は同居 (LFS / 重い生成物は `.gitignore` で除外)

### 言語スタック

| 層 | 技術 |
|---|---|
| WebApp | React + Vite+ |
| Backend | Hono (6 月版は Node ローカル、Phase β で Cloudflare Workers) |
| MR | Unity (C#) |
| 共有型 | TypeScript + Zod (`contracts/`) |

### ツールチェーン (4 層構成)

| 役割 | ツール | 補足 |
|---|---|---|
| ランタイム / CLI バージョン管理 | **mise** | `mise.toml` で node / pnpm / just を pin |
| パッケージマネージャ | **pnpm** | workspace バックエンド。`vp install` も内部で pnpm 呼び出し |
| フロントエンドツールチェーン | **Vite+** (`vp`) | vite / vitest / oxlint / oxfmt / rolldown / tsdown を統合 |
| コマンドショートカット | **just** | `vp` ラッパ + Notion 同期等 `vp` 外タスクを集約 |

衝突回避ポリシー: Vite+ にも `vp env on` で Node を管理する機能があるが、**`vp env off` (システムファースト) を採用**し、Node / pnpm のバージョン管理は **mise 1 系統** に寄せる。初回セットアップ:

```bash
mise install   # node, pnpm, just を pin バージョンで導入
vp env off     # Vite+ の Node 管理を切り、mise の Node を使わせる
vp install     # = pnpm install (内部委譲)
```

または `just bootstrap` で 3 つを一括実行。

### コマンド早見表

| 操作 | `just` レシピ | 内部実行 |
|---|---|---|
| 初回セットアップ | `just bootstrap` | `mise install && vp env off && vp install` |
| 依存追加 | (直接) | `vp add <pkg> -F <package>` |
| Web 開発サーバ | `just dev-web` | `vp dev web` |
| Backend 開発サーバ | `just dev-backend` | `pnpm --filter ./backend dev` |
| 全パッケージビルド | `just build` | `vp run -r build` |
| 統合チェック | `just check` | `vp check` (typecheck + lint + test) |
| Lint | `just lint` | `vp lint` (Oxlint) |
| Format | `just fmt` | `vp fmt` (Oxfmt) |
| Test | `just test` | `vp test` (Vitest) |
| ライブラリビルド | `just pack` | `vp run -r pack` (tsdown for contracts) |
| Notion 同期 | `just notion-sync` | `pnpm notion:sync` |

### 命名規則

| 対象 | 規則 | 例 |
|---|---|---|
| ディレクトリ (TS 側) | kebab-case | `slide-editor`, `notion-sync` |
| ディレクトリ (Unity 側) | PascalCase | `PresentationLoader` |
| React コンポーネント | `PascalCase.tsx` | `FbxUploader.tsx` |
| React hooks | `use-xxx.ts` (中身は `useXxx`) | `use-slide-store.ts` |
| TS モジュール | kebab-case.ts | `manifest-schema.ts` |
| Unity C# | `PascalCase.cs` | `PresentationLoader.cs` |
| TS 型 | PascalCase | `PresentationManifest` |
| TS 変数 / 関数 | camelCase | `loadManifest` |
| 定数 / 環境変数 | SCREAMING_SNAKE_CASE | `BACKEND_URL` |
| API パス | kebab-case 複数形 | `/presentations/:id/assets` |
| JSON キー | camelCase | `{ "modelUrl": ..., "position": ... }` |
| Git ブランチ | `<type>/<scope>-<desc>` | `feat/web-fbx-upload`, `feat/mr-controller-input` |
| コミット scope | `web` / `backend` / `mr` / `contracts` / `docs` / `tools` | `feat(web): ...` |

## 根拠

- **Vite+ (VoidZero)**: Vite/Vitest/Oxlint/Oxfmt/Rolldown/tsdown を 1 つの統合ツールチェーンとして提供。`vp check` で typecheck/lint/test を一括検証できる。将来 rolldown-vite への移行も自動。
- **mise**: Node/pnpm/just のバージョンを 1 ファイル (`mise.toml`) で全員に揃えられる。Vite+ の Node 管理機能と被るが、CI や非 Vite+ 環境 (例: `tools/notion-sync` の GitHub Actions) でも同じバージョンを使えるので、再現可能性のために mise 側に寄せる。
- **pnpm catalog**: `vite` / `vitest` を Vite+ バンドル版 (`@voidzero-dev/vite-plus-core` / `@voidzero-dev/vite-plus-test`) に固定し、サブパッケージで個別バージョン指定する必要をなくす。
- **just**: 「リポジトリの操作集」を pnpm script より可読性高く列挙できる。`vp run` だけでなく Notion 同期や Unity 連携等の `vp` 外タスクも統一窓口に集約できる。
- **モノレポ + contracts/**: マニフェスト型を 1 箇所で定義することで、W0 オープン項目「マニフェスト型の合意」が `contracts/src/manifest.ts` 1 ファイルに集約される。
- **トップ直置き (apps/ なし)**: パスが浅く、IDE のタブやインポートが短い。`packages/` 階層が必要になったタイミングで再考する。

### 却下した代替案

- **Next.js**: SSR 不要な MVP には重い。Vite+ + React で十分。
- **個別 vite / vitest / oxlint インストール**: Vite+ で統合管理する方が catalog 経由で全パッケージ一致が保証される。
- **マルチリポ**: 型共有が面倒で MVP の縦スライス開発と相性が悪い。
- **`apps/` 中間階層**: パスが 1 段深くなるだけで、`packages/` 導入まで利点が薄い。
- **Bun / Deno**: Hono は動くが、Cloudflare Workers 移行を見据えると Node + Workers ランタイムの組み合わせが素直。
- **`vp env on` (Vite+ で Node 管理)**: mise と二重管理になるため不採用。

## 影響

- 全員 mise / Vite+ をインストールする (mise: `scoop install mise` / `winget` / `brew`、Vite+: `npm i -g vite-plus` か `mise install` 後の `pnpm dlx vp` 経由でも可)
- 初回セットアップは `just bootstrap` 1 コマンドで揃う
- CI (`.github/workflows/sync-notion.yml`) は現状 Node アクション直書きで動作中。mise / Vite+ 化は任意 (今は触らない)
- `contracts/` に Zod を導入予定 (scaffold 時に `vp add zod -F contracts`)
- Unity (`mr/`) の C# は Vite+ の対象外。Unity 側の Test Framework を別途使う
