import type { ChangeEvent } from "react";
import { editorActions, useCurrentSlide, useEditorStore, useSelectedElement } from "../store";
import {
  type ModelElement,
  type ShapeElement,
  type SlideElement,
  type TextElement,
  Z_RANGE,
} from "../domain/presentation";

const TYPE_LABELS: Record<SlideElement["type"], string> = {
  text: "テキスト",
  shape: "図形",
  image: "画像",
  model: "3D モデル",
};

function asNum(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function PropertyPanel() {
  const slide = useCurrentSlide();
  const el = useSelectedElement();
  const isPlane = useEditorStore((s) => s.mode === "plane");

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Properties
        </span>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!el && slide && (
          <SlideProperties
            slideId={slide.id}
            background={slide.content.background}
            notes={slide.content.notes}
          />
        )}
        {el && <ElementProperties element={el} isPlane={isPlane} />}
      </div>
    </div>
  );
}

function SlideProperties({
  slideId,
  background,
  notes,
}: {
  slideId: string;
  background: string;
  notes: string;
}) {
  function update(patch: { background?: string; notes?: string }) {
    editorActions.updateSlideMeta(slideId, patch);
  }

  return (
    <>
      <div className="text-xs text-slate-500">スライド設定</div>
      <div className="mt-3 space-y-3">
        <label className="block">
          <span className="text-xs text-slate-600">背景色</span>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="color"
              className="h-8 w-10 cursor-pointer rounded border border-slate-200"
              value={background}
              onChange={(e) => update({ background: e.target.value })}
            />
            <input
              type="text"
              className="h-8 flex-1 rounded border border-slate-200 px-2 text-xs"
              value={background}
              onChange={(e) => update({ background: e.target.value })}
            />
          </div>
        </label>
        <label className="block">
          <span className="text-xs text-slate-600">カンペ (発表者ノート)</span>
          <textarea
            className="mt-1 h-24 w-full resize-none rounded border border-slate-200 px-2 py-1 text-xs"
            value={notes}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </label>
      </div>
      <p className="mt-6 text-xs text-slate-400">要素を選択すると個別プロパティが表示されます。</p>
    </>
  );
}

function ElementProperties({ element, isPlane }: { element: SlideElement; isPlane: boolean }) {
  const { position, rotation, scale } = element.transform;

  function move(patch: Partial<{ x: number; y: number; z: number }>) {
    editorActions.moveElement(element.id, patch);
  }
  function resize(patch: Partial<{ x: number; y: number }>) {
    editorActions.resizeElement(element.id, patch);
  }
  function rotate(patch: Partial<{ x: number; y: number; z: number }>) {
    editorActions.rotateElement(element.id, patch);
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-500">{TYPE_LABELS[element.type]}</div>
        <button
          type="button"
          className="text-xs text-red-500 hover:underline"
          onClick={() => editorActions.removeElement(element.id)}
        >
          削除
        </button>
      </div>

      <section className="mt-4">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Transform
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">X</span>
            <input
              type="number"
              className="rounded border border-slate-200 px-2 py-1 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!isPlane}
              value={position.x}
              onChange={(e: ChangeEvent<HTMLInputElement>) => move({ x: asNum(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">Y</span>
            <input
              type="number"
              className="rounded border border-slate-200 px-2 py-1 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!isPlane}
              value={position.y}
              onChange={(e) => move({ y: asNum(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">幅</span>
            <input
              type="number"
              className="rounded border border-slate-200 px-2 py-1 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!isPlane}
              value={scale.x}
              onChange={(e) => resize({ x: asNum(e.target.value) })}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">高さ</span>
            <input
              type="number"
              className="rounded border border-slate-200 px-2 py-1 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!isPlane}
              value={scale.y}
              onChange={(e) => resize({ y: asNum(e.target.value) })}
            />
          </label>
          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-slate-500">回転 (deg)</span>
            <input
              type="number"
              className="rounded border border-slate-200 px-2 py-1 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!isPlane}
              value={rotation.z}
              onChange={(e) => rotate({ z: asNum(e.target.value) })}
            />
          </label>
        </div>
      </section>

      <section
        className={`mt-5 rounded-md border p-3 ${
          !isPlane ? "border-sky-300 bg-sky-50/60" : "border-slate-200 bg-slate-50"
        }`}
      >
        <div className="mb-2 flex items-center justify-between">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wider ${
              !isPlane ? "text-sky-700" : "text-slate-400"
            }`}
          >
            奥行き (Z)
          </span>
          <span className={`font-mono text-xs ${!isPlane ? "text-sky-700" : "text-slate-500"}`}>
            {position.z}
          </span>
        </div>
        <input
          type="range"
          min={Z_RANGE.min}
          max={Z_RANGE.max}
          step={5}
          className="w-full disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isPlane}
          value={position.z}
          onChange={(e) => move({ z: asNum(e.target.value) })}
        />
        <div className="mt-1 flex justify-between text-[10px] text-slate-400">
          <span>奥</span>
          <span>手前</span>
        </div>
        {!isPlane ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="rounded border border-sky-200 bg-white py-1 text-xs text-sky-700 hover:bg-sky-50"
              onClick={() => move({ z: Math.max(Z_RANGE.min, position.z - 20) })}
            >
              奥へ -20
            </button>
            <button
              type="button"
              className="rounded border border-sky-200 bg-white py-1 text-xs text-sky-700 hover:bg-sky-50"
              onClick={() => move({ z: Math.min(Z_RANGE.max, position.z + 20) })}
            >
              手前へ +20
            </button>
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-slate-400">3D 編集モードで Z を調整できます</p>
        )}
      </section>

      {element.type === "text" && <TextProperties element={element} />}
      {element.type === "shape" && <ShapeProperties element={element} />}
      {element.type === "model" && <ModelProperties element={element} />}
    </>
  );
}

function TextProperties({ element }: { element: TextElement }) {
  function update(patch: Partial<TextElement>) {
    editorActions.updateElement(element.id, patch);
  }

  return (
    <section className="mt-5 space-y-3 text-xs">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Text</div>
      <label className="block">
        <span className="text-slate-500">テキスト</span>
        <textarea
          className="mt-1 h-20 w-full resize-none rounded border border-slate-200 px-2 py-1"
          value={element.text}
          onChange={(e) => update({ text: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">フォントサイズ</span>
          <input
            type="number"
            className="rounded border border-slate-200 px-2 py-1"
            value={element.fontSize}
            onChange={(e) => update({ fontSize: asNum(e.target.value) })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">太さ</span>
          <select
            className="rounded border border-slate-200 px-2 py-1"
            value={element.fontWeight}
            onChange={(e) => update({ fontWeight: e.target.value as TextElement["fontWeight"] })}
          >
            <option value="normal">Regular</option>
            <option value="bold">Bold</option>
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-slate-500">配置</span>
        <select
          className="rounded border border-slate-200 px-2 py-1"
          value={element.textAlign}
          onChange={(e) => update({ textAlign: e.target.value as TextElement["textAlign"] })}
        >
          <option value="left">左</option>
          <option value="center">中央</option>
          <option value="right">右</option>
        </select>
      </label>
      <label className="block">
        <span className="text-slate-500">文字色</span>
        <div className="mt-1 flex items-center gap-2">
          <input
            type="color"
            className="h-8 w-10 cursor-pointer rounded border border-slate-200"
            value={element.fontColor}
            onChange={(e) => update({ fontColor: e.target.value })}
          />
          <input
            type="text"
            className="h-8 flex-1 rounded border border-slate-200 px-2"
            value={element.fontColor}
            onChange={(e) => update({ fontColor: e.target.value })}
          />
        </div>
      </label>
    </section>
  );
}

function ShapeProperties({ element }: { element: ShapeElement }) {
  function update(patch: Partial<ShapeElement>) {
    editorActions.updateElement(element.id, patch);
  }
  return (
    <section className="mt-5 space-y-3 text-xs">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Shape</div>
      <label className="block">
        <span className="text-slate-500">塗りつぶし</span>
        <div className="mt-1 flex items-center gap-2">
          <input
            type="color"
            className="h-8 w-10 cursor-pointer rounded border border-slate-200"
            value={element.fillColor}
            onChange={(e) => update({ fillColor: e.target.value })}
          />
          <input
            type="text"
            className="h-8 flex-1 rounded border border-slate-200 px-2"
            value={element.fillColor}
            onChange={(e) => update({ fillColor: e.target.value })}
          />
        </div>
      </label>
    </section>
  );
}

function ModelProperties({ element }: { element: ModelElement }) {
  function update(patch: Partial<ModelElement>) {
    editorActions.updateElement(element.id, patch);
  }
  function rotate(patch: Partial<{ x: number; y: number; z: number }>) {
    editorActions.rotateElement(element.id, patch);
  }
  const rot = element.transform.rotation;
  // model の `src` は backend が response で埋める read-only。ローカルファイルアップロード
  // 経由だと blob URL になり、未設定のときは undefined になる。
  const fileLabel = element.src ? (element.src.split("/").pop() ?? element.src) : "(未読込)";

  return (
    <section className="mt-5 space-y-3 text-xs">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        3D Model
      </div>
      <label className="block">
        <span className="text-slate-500">表示名</span>
        <input
          type="text"
          className="mt-1 w-full rounded border border-slate-200 px-2 py-1"
          value={element.displayName}
          onChange={(e) => update({ displayName: e.target.value })}
        />
      </label>
      <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-500">
        ファイル: {fileLabel}
      </div>
      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          モデルの向き (3D 回転)
        </div>
        <div className="space-y-2">
          {(["x", "y", "z"] as const).map((axis) => (
            <label key={axis} className="block">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase text-slate-500">{axis}</span>
                <span className="font-mono text-[11px] text-slate-600">{rot[axis]}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                className="w-full"
                value={rot[axis]}
                onChange={(e) => rotate({ [axis]: asNum(e.target.value) })}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="mt-2 w-full rounded border border-slate-200 bg-white py-1 text-[11px] text-slate-600 hover:bg-slate-50"
          onClick={() => rotate({ x: 0, y: 0, z: 0 })}
        >
          向きをリセット
        </button>
      </div>
    </section>
  );
}
