import { useSlideEditorStore } from "./store";

export default function SlideEditorPage() {
  const text = useSlideEditorStore((s) => s.text);
  const setText = useSlideEditorStore((s) => s.setText);

  return (
    <div className="grid h-screen grid-cols-[1fr_320px]">
      <section className="relative bg-neutral-100">
        <div className="absolute inset-0 grid place-items-center text-sm text-neutral-500">
          3D プレビュー (Canvas) 配置予定
        </div>
      </section>
      <aside className="flex flex-col gap-4 border-l border-neutral-200 p-4">
        <header>
          <h1 className="text-lg font-semibold">Slide Editor</h1>
          <p className="text-xs text-neutral-500">
            scaffold のみ。3D / Form / API 接続は次ステップで実装。
          </p>
        </header>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">テキスト</span>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="rounded-md border border-neutral-300 px-2 py-1 outline-none focus:ring-2 focus:ring-neutral-900"
            placeholder="スライドのテキスト"
          />
        </label>
      </aside>
    </div>
  );
}
