# Architecture Decision Records

設計判断を記録する場所。Notion 同期 (`../notion/`) と異なり、ここは人手で書いて Git で履歴を残す。

## 書き方

1 決定 = 1 ファイル。連番 + kebab-case で命名する。

```
0001-monorepo-layout.md
0002-manifest-schema.md
0003-storage-abstraction.md
```

## テンプレ

```markdown
# ADR-XXXX: <タイトル>

- 状態: Proposed / Accepted / Superseded by ADR-YYYY
- 日付: YYYY-MM-DD
- 関係者: <名前>

## 背景
何が問題で、なぜ今決める必要があるか。

## 決定
何を決めたか。

## 根拠
なぜその選択か。検討した代替案と却下理由。

## 影響
この決定で変わること、増える作業、生まれる制約。
```
