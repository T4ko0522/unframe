import { create } from "zustand";

export type Vec3 = [number, number, number];

export type Transform = {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
};

export const initialTransform: Transform = {
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
};

type SlideEditorState = {
  text: string;
  modelUrl: string | null;
  transform: Transform;
  setText: (text: string) => void;
  setModelUrl: (url: string | null) => void;
  setTransform: (patch: Partial<Transform>) => void;
  reset: () => void;
};

export const useSlideEditorStore = create<SlideEditorState>((set) => ({
  text: "",
  modelUrl: null,
  transform: initialTransform,
  setText: (text) => set({ text }),
  setModelUrl: (modelUrl) => set({ modelUrl }),
  setTransform: (patch) => set((state) => ({ transform: { ...state.transform, ...patch } })),
  reset: () => set({ text: "", modelUrl: null, transform: initialTransform }),
}));
