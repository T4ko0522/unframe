# Unframe コマンドランナー
# 使い方: `just` でレシピ一覧。 `just <recipe>` で実行。
#
# 役割: vp (Vite+) コマンドの可読ラッパ + vp 外タスク (Notion 同期等) を集約する。
# vp / pnpm を直接叩いても全く問題ない。just はあくまで「共通操作の入り口」。

set windows-shell := ["pwsh.exe", "-NoLogo", "-NoProfile", "-Command"]

# === default ===

default:
    @just --list

# === setup ===

# 初回セットアップ (mise + Vite+ env off + 依存インストール)
bootstrap:
    mise install
    vp env off
    vp install

# 依存セットアップ (Vite+ 経由で pnpm install)
install:
    vp install

# === dev (各アプリ) ===

# WebApp 開発サーバ (Vite+)
dev-web:
    vp dev apps/web

# Backend 開発サーバ (Hono on Vite+ / @hono/vite-dev-server)
dev-backend:
    pnpm --filter ./apps/backend dev

# Web と Backend を同時起動 (フォアグラウンド)
dev:
    pnpm -r --parallel --filter "./apps/web" --filter "./apps/backend" dev

# === build / check ===

# 全パッケージのビルド (依存順序つき)
build:
    vp run -r build

# Vite+ 統合チェック (typecheck + lint + test)
check:
    vp check

# === lint / format / test (個別) ===

lint:
    vp lint

fmt:
    vp fmt

test:
    vp test

# === ライブラリビルド (packages/contracts/ 等) ===

pack:
    vp run -r pack

# === DB (ローカル Postgres + Drizzle) ===

# Postgres コンテナを起動 (docker compose up -d postgres)
db-up:
    docker compose up -d postgres

# Postgres コンテナを停止 (データは保持)
db-down:
    docker compose stop postgres

# DB スキーマ変更からマイグレーション SQL を生成 (packages/contracts/src/db/schema.ts → apps/backend/drizzle/)
db-generate:
    pnpm --filter ./apps/backend db:generate

# マイグレーションを適用
db-migrate:
    pnpm --filter ./apps/backend db:migrate

# Drizzle Studio (Web UI)
db-studio:
    pnpm --filter ./apps/backend db:studio

# === notion sync ===

notion-sync:
    pnpm notion:sync

# === housekeeping ===

# 全パッケージの node_modules / dist / Vite キャッシュ一掃
clean:
    pnpm -r exec rm -rf node_modules dist .turbo .vite
    rm -rf node_modules
