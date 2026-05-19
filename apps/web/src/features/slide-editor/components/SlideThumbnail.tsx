import { useMemo } from "react";
import { SLIDE_HEIGHT, SLIDE_WIDTH, type Slide, type SlideElement } from "../domain/presentation";

interface Props {
  slide: Slide;
}

export function SlideThumbnail({ slide }: Props) {
  const sorted = useMemo<SlideElement[]>(() => {
    return [...slide.elements].sort((a, b) => {
      if (a.type === "model" && b.type !== "model") return 1;
      if (a.type !== "model" && b.type === "model") return -1;
      return a.z - b.z;
    });
  }, [slide.elements]);

  return (
    <div
      className="relative w-full overflow-hidden rounded"
      style={{
        paddingTop: `${(SLIDE_HEIGHT / SLIDE_WIDTH) * 100}%`,
        background: slide.background,
        containerType: "inline-size",
      }}
    >
      <div className="absolute inset-0">
        {sorted.map((el) => (
          <div
            key={el.id}
            className="absolute"
            style={{
              left: `${(el.x / SLIDE_WIDTH) * 100}%`,
              top: `${(el.y / SLIDE_HEIGHT) * 100}%`,
              width: `${(el.width / SLIDE_WIDTH) * 100}%`,
              height: `${(el.height / SLIDE_HEIGHT) * 100}%`,
              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              transformOrigin: "center",
            }}
          >
            {el.type === "text" && (
              <span
                className="block w-full overflow-hidden whitespace-pre-line leading-tight"
                style={{
                  color: el.fontColor,
                  fontSize: `${(el.fontSize / SLIDE_WIDTH) * 100 * 1.5}cqw`,
                  fontWeight: el.fontWeight,
                  textAlign: el.textAlign,
                  fontFamily: el.fontFamily,
                }}
              >
                {el.content}
              </span>
            )}
            {el.type === "shape" && (
              <div
                className="h-full w-full"
                style={{
                  background: el.fillColor,
                  borderRadius: el.shape === "ellipse" ? "50%" : "2px",
                }}
              />
            )}
            {el.type === "image" && (
              <img src={el.src} alt={el.alt ?? ""} className="h-full w-full object-cover" />
            )}
            {el.type === "model" && (
              <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-slate-400 bg-slate-200/60 text-[8px] text-slate-500">
                3D
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
