import { useRef, useState } from "react";
import { editorActions, useEditorStore, useHistoryFlags } from "../store";
import { createId, identityTransform, type SlideElement } from "../domain/presentation";
import type { EditorMode } from "../store";

const MODE_LABEL: Record<EditorMode, string> = {
  plane: "X / Y 編集モード",
  depth: "Z (奥行き) 編集モード",
};

export function EditorTopBar() {
  const title = useEditorStore((s) => s.presentation?.title ?? "");
  const mode = useEditorStore((s) => s.mode);
  const { canUndo, canRedo } = useHistoryFlags();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sampleMenuOpen, setSampleMenuOpen] = useState(false);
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

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    // MVP: blob URL を src に入れてローカル表示する。backend に永続化する経路は別 PR。
    // assetId は UUID 必須 (contracts) なので createId() で採番。
    const el: SlideElement = {
      id: createId(),
      type: "model",
      transform: {
        position: { x: 360, y: 220, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 320, y: 240, z: 1 },
      },
      assetId: createId(),
      displayName: file.name,
      src: url,
    };
    editorActions.addElement(el);
    e.target.value = "";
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
              ? "bg-white text-slate-900 shadow"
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
              ? "bg-white text-slate-900 shadow"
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
            className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
            onClick={pickModelFile}
          >
            + 3D モデル (.fbx)
          </button>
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
                <div className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg">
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
      </div>
    </header>
  );
}
