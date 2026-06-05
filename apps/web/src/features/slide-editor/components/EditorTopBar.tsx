import { useCallback, useEffect, useRef, useState } from "react";
import { editorActions, useEditorStore, useHistoryFlags } from "../store";
import { createId, identityTransform, type SlideElement } from "../domain/presentation";
import { uploadAsset } from "../api/assets";
import { useSavePresentationMutation } from "../api/useSavePresentationMutation";
import type { EditorMode } from "../store";

const MODE_LABEL: Record<EditorMode, string> = {
  plane: "X / Y 編集モード",
  depth: "Z (奥行き) 編集モード",
};

export function EditorTopBar() {
  const presentation = useEditorStore((s) => s.presentation);
  const title = presentation?.title ?? "";
  const mode = useEditorStore((s) => s.mode);
  const { canUndo, canRedo } = useHistoryFlags();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sampleMenuOpen, setSampleMenuOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { mutate: save, isPending: isSaving } = useSavePresentationMutation();

  const handleSave = useCallback(() => {
    if (!presentation) return;
    save({ id: presentation.id, title: presentation.title, slides: presentation.slides });
  }, [presentation, save]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);
  // 現状サンプル .fbx は同梱しないため、サンプルメニューはアップロード導線のリマインダーとして空配列
  const samples: ReadonlyArray<{ src: string; name: string }> = [];

  function setMode(next: EditorMode) {
    editorActions.setMode(next);
  }

  function addText() {
    const el: SlideElement = {
      id: createId(),
      type: "text",
      transform: {
        position: { x: 200, y: 200, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 400, y: 80, z: 1 },
      },
      text: "テキストを入力",
      fontSize: 28,
      fontColor: "#1f2937",
      fontFamily: "Inter, sans-serif",
      fontWeight: "normal",
      textAlign: "center",
    };
    editorActions.addElement(el);
  }

  function addRect() {
    const el: SlideElement = {
      id: createId(),
      type: "shape",
      transform: {
        position: { x: 200, y: 200, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 280, y: 160, z: 1 },
      },
      shape: "rectangle",
      fillColor: "#38bdf8",
      strokeColor: "transparent",
      strokeWidth: 0,
    };
    editorActions.addElement(el);
  }

  function addEllipse() {
    const el: SlideElement = {
      id: createId(),
      type: "shape",
      transform: {
        position: { x: 220, y: 220, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 220, y: 220, z: 1 },
      },
      shape: "ellipse",
      fillColor: "#fb923c",
      strokeColor: "transparent",
      strokeWidth: 0,
    };
    editorActions.addElement(el);
  }

  function pickModelFile() {
    fileInputRef.current?.click();
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      // .fbx はブラウザが MIME を判定できず file.type が空になるため、octet-stream 固定で送る
      // (backend は filename 末尾が .fbx の octet-stream のみ許可)。
      const { assetId } = await uploadAsset(file, "application/octet-stream");
      // src はプレビュー用 blob URL。保存時は剥がされ、サーバ採番の assetId だけが永続化される。
      const previewUrl = URL.createObjectURL(file);
      const el: SlideElement = {
        id: createId(),
        type: "model",
        transform: {
          position: { x: 360, y: 220, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 320, y: 240, z: 1 },
        },
        assetId,
        displayName: file.name,
        src: previewUrl,
      };
      editorActions.addElement(el);
    } catch (err) {
      // アップロード失敗時は要素を追加しない (存在しない asset を参照すると保存が 400 になるため)。
      setUploadError(err instanceof Error ? err.message : "アップロードに失敗しました");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <header className="flex h-12 items-center gap-2 border-b border-slate-200 bg-white px-4">
      <div className="text-sm font-semibold text-slate-700">Presen Editor</div>
      <div className="text-xs text-slate-400">{title}</div>

      <div className="ml-6 flex items-center gap-1 rounded-md bg-slate-100 p-1 text-xs">
        <button
          type="button"
          className={`rounded px-3 py-1 transition ${
            mode === "plane"
              ? "bg-white text-slate-900"
              : "text-slate-500 hover:text-slate-900"
          }`}
          onClick={() => setMode("plane")}
        >
          2D 編集 (X, Y)
        </button>
        <button
          type="button"
          className={`rounded px-3 py-1 transition ${
            mode === "depth"
              ? "bg-white text-slate-900"
              : "text-slate-500 hover:text-slate-900"
          }`}
          onClick={() => setMode("depth")}
        >
          3D 編集 (Z)
        </button>
      </div>

      <div className="ml-2 text-xs text-slate-400">{MODE_LABEL[mode]}</div>

      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
            onClick={addText}
          >
            + テキスト
          </button>
          <button
            type="button"
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
            onClick={addRect}
          >
            + 矩形
          </button>
          <button
            type="button"
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
            onClick={addEllipse}
          >
            + 楕円
          </button>
          <button
            type="button"
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-40"
            onClick={pickModelFile}
            disabled={uploading}
          >
            {uploading ? "アップロード中…" : "+ 3D モデル (.fbx)"}
          </button>
          {uploadError && (
            <span className="text-rose-500" role="alert">
              {uploadError}
            </span>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".fbx"
            className="hidden"
            onChange={onFileChange}
          />
          {samples.length > 0 && (
            <div className="relative">
              <button
                type="button"
                className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
                onClick={() => setSampleMenuOpen((v) => !v)}
              >
                + サンプル ▾
              </button>
              {sampleMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-md border border-slate-200 bg-white">
                  {samples.map((s) => {
                    const transform = identityTransform();
                    transform.position = { x: 360, y: 220, z: 0 };
                    transform.scale = { x: 320, y: 240, z: 1 };
                    return (
                      <button
                        key={s.src}
                        type="button"
                        className="block w-full px-3 py-1.5 text-left text-xs hover:bg-slate-50"
                        onClick={() => {
                          editorActions.addElement({
                            id: createId(),
                            type: "model",
                            transform,
                            assetId: createId(),
                            displayName: s.name,
                            src: s.src,
                          });
                          setSampleMenuOpen(false);
                        }}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-40"
            disabled={!canUndo}
            onClick={() => editorActions.undo()}
          >
            Undo
          </button>
          <button
            type="button"
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-40"
            disabled={!canRedo}
            onClick={() => editorActions.redo()}
          >
            Redo
          </button>
        </div>

        <button
          type="button"
          className="rounded bg-slate-800 px-3 py-1 text-xs text-white hover:bg-slate-700 disabled:opacity-40"
          disabled={!presentation || isSaving}
          onClick={handleSave}
        >
          {isSaving ? "保存中…" : "保存"}
        </button>
      </div>
    </header>
  );
}
