# Unframe Backend — リクエスト / レスポンス例

`apps/backend/` が提供する HTTP API のリクエスト・レスポンス例集。スキーマの
正本は [`packages/contracts/`](../../packages/contracts/) の Zod スキーマ、API
の設計判断は [ADR-0001](../decisions/0001-backend-mvp-design.md) と
[ADR-0002](../decisions/0002-supabase-storage-and-db.md) を参照。

実装の OpenAPI ドキュメントは `wrangler dev` 起動後、`http://localhost:8787/docs`
(Scalar UI) / `http://localhost:8787/openapi.json` で確認できる。

---

## 共通事項

- **Base URL** (例): `http://localhost:8787`
- **Content-Type**: 受理する body は常に `application/json`。レスポンスも常に
  `application/json; charset=UTF-8`
- **Origin**: `CORS_ORIGINS` 環境変数で許可する。デフォルトは
  `http://localhost:5173,http://localhost:3000`
- **時刻フィールド**: ISO 8601 / UTC (`...Z`)
- **UUID**: バージョン 4 の文字列

### 共通エラー形

ステータスコードによらず、エラー応答は必ず以下の形を取る:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed",
    "details": [
      { "path": ["sizeBytes"], "message": "Number must be less than or equal to 52428800", "code": "too_big" }
    ]
  }
}
```

`details` は省略可能 (Zod issues / 補助情報を入れる枠)。

| code | HTTP | 用途 |
| --- | --- | --- |
| `validation_error` | 400 | Zod パース失敗、参照不整合 (`assetId` が存在しない等) |
| `not_found` | 404 | 指定 ID のリソースなし |
| `conflict` | 409 | `UNIQUE (presentation_id, order_index)` 違反など整合性エラー |
| `payload_too_large` | 413 | `sizeBytes > 50MB` |
| `unsupported_media_type` | 415 | 許可外 `contentType`、または `application/octet-stream` で末尾が `.fbx` でない |
| `internal_error` | 500 | 想定外。`pino` でなく `console.log` (構造化 JSON) に出力される |

---

## システム

### `GET /health`

プロセスの liveness を返す。DB / Supabase の到達確認はしない。

**Response 200**

```json
{
  "status": "ok",
  "uptime": 123.456,
  "timestamp": "2026-05-19T12:00:00.000Z"
}
```

---

## アセット (`/assets`)

### `POST /assets/init`

アップロード前のメタ申告。Backend は許可 MIME / サイズを検証し、`assets` 表に
pending 行を作って Supabase Storage の **signed upload URL** を発行する
(ADR-0002 §5)。バイトは Worker を経由しない。

**Request (.fbx)**

```json
{
  "filename": "model.fbx",
  "contentType": "application/octet-stream",
  "sizeBytes": 4096
}
```

**Response 201**

```json
{
  "assetId": "3f8a0c0a-1111-4222-8333-444455556666",
  "uploadUrl": "https://<ref>.supabase.co/storage/v1/upload/sign/assets/3f8a0c0a-1111-4222-8333-444455556666.fbx?token=<jwt>",
  "expiresAt": "2026-05-19T13:00:00.000Z",
  "storageKey": "assets/3f8a0c0a-1111-4222-8333-444455556666.fbx"
}
```

**Request (PNG サムネ)**

```json
{
  "filename": "thumb.png",
  "contentType": "image/png",
  "sizeBytes": 2048
}
```

**Response 201** (拡張子は `contentType` から決まる → `.png`)

```json
{
  "assetId": "aaaaaaaa-1111-4222-8333-444455556666",
  "uploadUrl": "https://<ref>.supabase.co/storage/v1/upload/sign/assets/aaaaaaaa-1111-4222-8333-444455556666.png?token=<jwt>",
  "expiresAt": "2026-05-19T13:00:00.000Z",
  "storageKey": "assets/aaaaaaaa-1111-4222-8333-444455556666.png"
}
```

**Response 415** — 許可外 MIME

```json
{
  "error": {
    "code": "unsupported_media_type",
    "message": "Content type \"text/plain\" is not allowed"
  }
}
```

**Response 415** — `application/octet-stream` だがファイル名が `.fbx` で終わらない

```json
{
  "error": {
    "code": "unsupported_media_type",
    "message": "Content type \"application/octet-stream\" is not allowed for filename \"x.bin\""
  }
}
```

**Response 413** — `sizeBytes > 50MB`

```json
{
  "error": {
    "code": "payload_too_large",
    "message": "sizeBytes 52428801 exceeds the 52428800 byte limit"
  }
}
```

### (Step 2) Supabase Storage への直接 PUT

`POST /assets/init` で得た `uploadUrl` に対して **Backend を経由せず** クライアント
が直接 PUT する。Backend には届かない。

```http
PUT https://<ref>.supabase.co/storage/v1/upload/sign/assets/<assetId>.fbx?token=<jwt>
Content-Type: application/octet-stream

<...bytes...>
```

Supabase が 200 を返したら、その `storageKey` は manifest / プレゼン一覧から
返される Public URL (`${SUPABASE_URL}/storage/v1/object/public/${storageKey}`)
で即時取得可能になる。

---

## プレゼン (`/presentations`)

### `POST /presentations`

タイトル + 1 スライド + 任意のサムネで新規作成。`content.elements[].assetId` と
`thumbnailAssetId` は同一トランザクション内で `assets` 表に対して存在確認される
(ADR-0001 P2 / P3)。

**Request**

```json
{
  "title": "Demo",
  "thumbnailAssetId": "aaaaaaaa-1111-4222-8333-444455556666",
  "slide": {
    "content": {
      "elements": [
        {
          "id": "e1111111-1111-4111-8111-111111111111",
          "type": "text",
          "transform": {
            "position": { "x": 0, "y": 1.5, "z": -2 },
            "rotation": { "x": 0, "y": 0, "z": 0 },
            "scale":    { "x": 1, "y": 1, "z": 1 }
          },
          "text": "Hello MR"
        },
        {
          "id": "e2222222-2222-4222-8222-222222222222",
          "type": "model",
          "transform": {
            "position": { "x": 0, "y": 1, "z": -1.5 },
            "rotation": { "x": 0, "y": 90, "z": 0 },
            "scale":    { "x": 0.5, "y": 0.5, "z": 0.5 }
          },
          "assetId": "3f8a0c0a-1111-4222-8333-444455556666"
        }
      ]
    }
  }
}
```

**Response 201**

```json
{ "id": "p0000000-0000-4000-8000-000000000001" }
```

**Response 400** — `content.elements[].assetId` が存在しない

```json
{
  "error": {
    "code": "validation_error",
    "message": "Unknown asset(s) referenced by slide.content.elements[].assetId / thumbnailAssetId",
    "details": {
      "field": "slide.content.elements[].assetId / thumbnailAssetId",
      "missing": ["00000000-0000-4000-8000-000000000000"]
    }
  }
}
```

**Response 400** — `thumbnailAssetId` が存在しない (上記と同形、`missing` にその id)

**Response 400** — Zod バリデーション失敗 (例: 未知の element `type`)

```json
{
  "error": {
    "code": "validation_error",
    "message": "Request validation failed",
    "details": [
      { "path": ["slide", "content", "elements", 0, "type"], "message": "Invalid discriminator value. Expected 'text' | 'model' | 'image'", "code": "invalid_union_discriminator" }
    ]
  }
}
```

### `PUT /presentations/{id}`

`title` / `thumbnailAssetId` / `content` をそれぞれ任意で更新。`content` は
**全置換** (部分パッチ不可 / ADR-0001 §更新ポリシー)。少なくとも 1 フィールド
必須。

**Request — content を差し替え**

```json
{
  "content": {
    "elements": [
      {
        "id": "e3333333-3333-4333-8333-333333333333",
        "type": "text",
        "transform": {
          "position": { "x": 0.2, "y": 1.4, "z": -2 },
          "rotation": { "x": 0,   "y": 0,   "z": 0 },
          "scale":    { "x": 1,   "y": 1,   "z": 1 }
        },
        "text": "Hello MR v2"
      }
    ]
  }
}
```

**Request — サムネだけ差し替え**

```json
{ "thumbnailAssetId": "bbbbbbbb-1111-4222-8333-444455556666" }
```

**Request — サムネを外す (アセット本体は削除しない)**

```json
{ "thumbnailAssetId": null }
```

**Response 200** — 更新後の最新状態を返す (shape は `GET /presentations/{id}` と同じ)

**Response 400** — 空 body / Zod 失敗 / `assetId` 不整合 (上記と同形)

**Response 404**

```json
{
  "error": {
    "code": "not_found",
    "message": "Presentation p0000000-0000-4000-8000-000000000001 not found"
  }
}
```

### `GET /presentations/{id}`

WebApp の編集再開用。`thumbnailUrl` は Supabase の Public URL 絶対 (未設定なら
`null`)。

**Response 200**

```json
{
  "id": "p0000000-0000-4000-8000-000000000001",
  "title": "Demo",
  "thumbnailUrl": "https://<ref>.supabase.co/storage/v1/object/public/assets/aaaaaaaa-1111-4222-8333-444455556666.png",
  "slide": {
    "id": "s0000000-0000-4000-8000-000000000001",
    "orderIndex": 0,
    "content": {
      "elements": [
        {
          "id": "e1111111-1111-4111-8111-111111111111",
          "type": "text",
          "transform": {
            "position": { "x": 0, "y": 1.5, "z": -2 },
            "rotation": { "x": 0, "y": 0, "z": 0 },
            "scale":    { "x": 1, "y": 1, "z": 1 }
          },
          "text": "Hello MR"
        },
        {
          "id": "e2222222-2222-4222-8222-222222222222",
          "type": "model",
          "transform": {
            "position": { "x": 0, "y": 1, "z": -1.5 },
            "rotation": { "x": 0, "y": 90, "z": 0 },
            "scale":    { "x": 0.5, "y": 0.5, "z": 0.5 }
          },
          "assetId": "3f8a0c0a-1111-4222-8333-444455556666"
        }
      ]
    }
  },
  "createdAt": "2026-05-19T11:50:00.000Z",
  "updatedAt": "2026-05-19T12:30:00.000Z"
}
```

**Response 404** — 上記と同形

### `GET /presentations`

WebApp の一覧 UI 用。`created_at desc` で並び、各要素に `thumbnailUrl` を含む。

**Response 200**

```json
{
  "presentations": [
    {
      "id": "p0000000-0000-4000-8000-000000000002",
      "title": "Second",
      "thumbnailUrl": null,
      "createdAt": "2026-05-19T12:30:00.000Z",
      "updatedAt": "2026-05-19T12:30:00.000Z"
    },
    {
      "id": "p0000000-0000-4000-8000-000000000001",
      "title": "Demo",
      "thumbnailUrl": "https://<ref>.supabase.co/storage/v1/object/public/assets/aaaaaaaa-1111-4222-8333-444455556666.png",
      "createdAt": "2026-05-19T11:50:00.000Z",
      "updatedAt": "2026-05-19T12:30:00.000Z"
    }
  ]
}
```

---

## マニフェスト

### `GET /presentations/{id}/manifest`

MR (Unity) が消費する統合ビュー。`slides.content` jsonb と `assets` を join し、
`content.elements[].assetId` を **解決済みの `asset` オブジェクト** (URL 付き)
に展開する。`text` 要素は `text` を持ち、`model` / `image` 要素は `asset` を持つ。

サムネは **含まれない** (MR では不要、WebApp の一覧 UI 用)。

**Response 200**

```json
{
  "presentationId": "p0000000-0000-4000-8000-000000000001",
  "title": "Demo",
  "slides": [
    {
      "id": "s0000000-0000-4000-8000-000000000001",
      "orderIndex": 0,
      "elements": [
        {
          "type": "text",
          "id": "e1111111-1111-4111-8111-111111111111",
          "transform": {
            "position": { "x": 0, "y": 1.5, "z": -2 },
            "rotation": { "x": 0, "y": 0, "z": 0 },
            "scale":    { "x": 1, "y": 1, "z": 1 }
          },
          "text": "Hello MR"
        },
        {
          "type": "model",
          "id": "e2222222-2222-4222-8222-222222222222",
          "transform": {
            "position": { "x": 0, "y": 1, "z": -1.5 },
            "rotation": { "x": 0, "y": 90, "z": 0 },
            "scale":    { "x": 0.5, "y": 0.5, "z": 0.5 }
          },
          "asset": {
            "assetId": "3f8a0c0a-1111-4222-8333-444455556666",
            "url": "https://<ref>.supabase.co/storage/v1/object/public/assets/3f8a0c0a-1111-4222-8333-444455556666.fbx",
            "filename": "model.fbx",
            "mimeType": "application/octet-stream",
            "sizeBytes": 4096
          }
        },
        {
          "type": "image",
          "id": "e4444444-4444-4444-8444-444444444444",
          "transform": {
            "position": { "x": 1, "y": 1.2, "z": -1.8 },
            "rotation": { "x": 0, "y": 0, "z": 0 },
            "scale":    { "x": 1, "y": 1, "z": 1 }
          },
          "asset": {
            "assetId": "cccccccc-1111-4222-8333-444455556666",
            "url": "https://<ref>.supabase.co/storage/v1/object/public/assets/cccccccc-1111-4222-8333-444455556666.png",
            "filename": "diagram.png",
            "mimeType": "image/png",
            "sizeBytes": 2048
          }
        }
      ]
    }
  ],
  "updatedAt": "2026-05-19T12:30:00.000Z"
}
```

**Response 200 — テキスト要素 0 件のスライド** (空でも 200 を返す)

```json
{
  "presentationId": "p0000000-0000-4000-8000-000000000003",
  "title": "Empty",
  "slides": [
    { "id": "s0000000-0000-4000-8000-000000000003", "orderIndex": 0, "elements": [] }
  ],
  "updatedAt": "2026-05-19T12:00:00.000Z"
}
```

**Response 404** — 上記と同形

---

## E2E フロー (WebApp 視点 / ADR-0001 §「2 段階アップロード」)

```
1. WebApp →  POST /assets/init { filename, contentType, sizeBytes }
            ← 201 { assetId, uploadUrl, expiresAt, storageKey }

2. WebApp →  PUT <uploadUrl>  body: file bytes                (Supabase 直)
            ← 200

3. WebApp →  POST /presentations { title, thumbnailAssetId?, slide: { content } }
            ← 201 { id }

4. WebApp →  PUT  /presentations/{id} { content: { elements: [...] } }  (編集中の保存)
            ← 200 { ...PresentationSchema }

5. MR     →  GET  /presentations/{id}/manifest
            ← 200 { presentationId, title, slides[], updatedAt }

6. MR     →  GET <asset.url>                                  (Supabase Public URL 直)
            ← 200  .fbx / image bytes
```

サムネを差し替える / 外すときは `PUT /presentations/{id}` で `thumbnailAssetId`
を上書きする。アセット本体 (`assets` 行 / Storage 内のオブジェクト) は
**MVP では削除しない** (ADR-0001 §FK ルール再定義)。
