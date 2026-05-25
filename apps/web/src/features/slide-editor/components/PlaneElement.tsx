import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { editorActions, useEditorStore } from "../store";
import type { SlideElement } from "../domain/presentation";
import { ModelPreview3D } from "./ModelPreview3D";

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: readonly Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const HANDLE_CURSORS: Record<Handle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

interface Props {
  element: SlideElement;
  scale: number;
}

export function PlaneElement({ element, scale }: Props) {
  const isSelected = useEditorStore((s) => s.selectedElementId === element.id);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [editingText, setEditingText] = useState(false);

  const { position, rotation, scale: dim } = element.transform;

  const wrapperStyle: CSSProperties = {
    position: "absolute",
    left: `${position.x * scale}px`,
    top: `${position.y * scale}px`,
    width: `${dim.x * scale}px`,
    height: `${dim.y * scale}px`,
    transform: `rotate(${rotation.z}deg)`,
    transformOrigin: "center",
  };

  function startDrag(e: ReactPointerEvent) {
    e.stopPropagation();
    editorActions.selectElement(element.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const elStartX = position.x;
    const elStartY = position.y;

    function onMove(ev: PointerEvent) {
      const dx = (ev.clientX - startX) / scale;
      const dy = (ev.clientY - startY) / scale;
      editorActions.moveElement(element.id, {
        x: Math.round(elStartX + dx),
        y: Math.round(elStartY + dy),
      });
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startResize(e: ReactPointerEvent, handle: Handle) {
    e.stopPropagation();
    editorActions.selectElement(element.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const start = { x: position.x, y: position.y, width: dim.x, height: dim.y };

    function onMove(ev: PointerEvent) {
      const dx = (ev.clientX - startX) / scale;
      const dy = (ev.clientY - startY) / scale;

      let { x, y, width, height } = start;
      if (handle.includes("e")) width = Math.max(20, start.width + dx);
      if (handle.includes("s")) height = Math.max(20, start.height + dy);
      if (handle.includes("w")) {
        width = Math.max(20, start.width - dx);
        x = start.x + (start.width - width);
      }
      if (handle.includes("n")) {
        height = Math.max(20, start.height - dy);
        y = start.y + (start.height - height);
      }
      // 位置と寸法を同時に変えるので順番に dispatch (resize で undo を 1 つにまとめる必要は当面なし)
      editorActions.moveElement(element.id, { x: Math.round(x), y: Math.round(y) });
      editorActions.resizeElement(element.id, {
        x: Math.round(width),
        y: Math.round(height),
      });
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startRotate(e: ReactPointerEvent) {
    e.stopPropagation();
    editorActions.selectElement(element.id);
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const startRotation = rotation.z;

    function onMove(ev: PointerEvent) {
      const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      const delta = (angle - startAngle) * (180 / Math.PI);
      let next = Math.round(startRotation + delta);
      next = ((next % 360) + 360) % 360;
      if (next > 180) next -= 360;
      editorActions.rotateElement(element.id, { z: next });
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div
      ref={wrapperRef}
      data-element-wrapper
      style={wrapperStyle}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          editorActions.selectElement(element.id);
        }
      }}
    >
      <div
        className="relative h-full w-full select-none"
        style={{ cursor: editingText ? "text" : "move" }}
        onPointerDown={(e) => {
          if (editingText) return;
          startDrag(e);
        }}
        onDoubleClick={() => {
          if (element.type === "text") setEditingText(true);
        }}
      >
        {element.type === "text" && (
          <TextBody
            element={element}
            scale={scale}
            editing={editingText}
            onExitEdit={() => setEditingText(false)}
          />
        )}
        {element.type === "shape" && (
          <div
            className="h-full w-full"
            style={{
              background: element.fillColor,
              border:
                element.strokeWidth > 0
                  ? `${element.strokeWidth}px solid ${element.strokeColor}`
                  : "none",
              borderRadius: element.shape === "ellipse" ? "50%" : "4px",
            }}
          />
        )}
        {element.type === "image" && element.src && (
          <img
            src={element.src}
            alt={element.alt ?? ""}
            draggable={false}
            className="h-full w-full object-cover"
          />
        )}
        {element.type === "image" && !element.src && (
          <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-slate-300 bg-slate-50 text-[10px] text-slate-400">
            画像なし
          </div>
        )}
        {element.type === "model" && (
          <div className="relative h-full w-full overflow-hidden rounded border border-dashed border-sky-300 bg-gradient-to-br from-sky-50/40 to-slate-50/40">
            {element.src ? (
              <ModelPreview3D
                src={element.src}
                rotation={element.transform.rotation}
                width={element.transform.scale.x}
                height={element.transform.scale.y}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[10px] text-sky-700">
                モデル未読込
              </div>
            )}
            <div className="pointer-events-none absolute left-1 top-1 rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 shadow-sm">
              {element.displayName}
            </div>
          </div>
        )}
      </div>

      {isSelected && (
        <>
          <div className="pointer-events-none absolute -inset-px rounded ring-2 ring-sky-500" />
          {HANDLES.map((h) => (
            <div
              key={h}
              className="absolute z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-sky-600 bg-white"
              style={{
                left:
                  h === "w" || h === "nw" || h === "sw"
                    ? "0%"
                    : h === "n" || h === "s"
                      ? "50%"
                      : "100%",
                top:
                  h === "n" || h === "nw" || h === "ne"
                    ? "0%"
                    : h === "w" || h === "e"
                      ? "50%"
                      : "100%",
                cursor: HANDLE_CURSORS[h],
              }}
              onPointerDown={(e) => startResize(e, h)}
            />
          ))}
          <div
            className="absolute left-1/2 -top-7 z-10 h-3 w-3 -translate-x-1/2 cursor-grab rounded-full border border-sky-600 bg-white"
            onPointerDown={startRotate}
          />
          <div className="pointer-events-none absolute left-1/2 -top-4 h-4 w-px -translate-x-1/2 bg-sky-500/60" />
        </>
      )}
    </div>
  );
}

interface TextBodyProps {
  element: Extract<SlideElement, { type: "text" }>;
  scale: number;
  editing: boolean;
  onExitEdit: () => void;
}

function TextBody({ element, scale, editing, onExitEdit }: TextBodyProps) {
  const editableRef = useRef<HTMLDivElement | null>(null);

  // 編集に入ったタイミングでだけ DOM の textContent を初期化し、入力中は React 側から
  // children を書き戻さない (caret の飛び防止)
  useEffect(() => {
    if (editing && editableRef.current) {
      editableRef.current.textContent = element.text;
      editableRef.current.focus();
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(editableRef.current);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    // editing が true になった瞬間だけ初期化したい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const baseStyle: CSSProperties = {
    color: element.fontColor,
    fontSize: `${element.fontSize * scale}px`,
    fontFamily: element.fontFamily,
    fontWeight: element.fontWeight,
    textAlign: element.textAlign,
    outline: "none",
    whiteSpace: "pre-line",
    wordBreak: "break-word",
    overflow: "hidden",
    width: "100%",
    height: "100%",
  };

  if (editing) {
    return (
      <div
        ref={editableRef}
        contentEditable
        suppressContentEditableWarning
        style={{ ...baseStyle, cursor: "text" }}
        onInput={(e) =>
          editorActions.updateElement(element.id, {
            text: (e.currentTarget as HTMLDivElement).innerText,
          })
        }
        onBlur={onExitEdit}
        onPointerDown={(e) => e.stopPropagation()}
      />
    );
  }

  return <div style={baseStyle}>{element.text}</div>;
}
