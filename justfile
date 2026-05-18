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
    vp dev web

# Backend 開発サーバ (Hono, Vite+ 対象外なので pnpm 直)
dev-backend:
    pnpm --filter ./backend dev

# Web と Backend を同時起動 (フォアグラウンド)
dev:
    pnpm -r --parallel --filter "./web" --filter "./backend" dev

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

# === ライブラリビルド (contracts/ 等) ===

pack:
    vp run -r pack

# === notion sync ===

notion-sync:
    pnpm notion:sync

# === housekeeping ===

# 全パッケージの node_modules / dist / Vite キャッシュ一掃
clean:
    pnpm -r exec rm -rf node_modules dist .turbo .vite
    rm -rf node_modules
