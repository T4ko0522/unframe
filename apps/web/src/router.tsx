import { lazy, Suspense } from "react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";

const SlideEditorPage = lazy(() => import("./features/slide-editor/page"));
const NewPresentationPage = lazy(() => import("./features/slide-editor/new-page"));

const rootRoute = createRootRoute({
  component: () => (
    <Suspense fallback={null}>
      <Outlet />
    </Suspense>
  ),
});

// `/` は新規プレゼンを即時作成する `/editor/new` に振り向ける (handover §5C / 設計 A)
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/editor/new" });
  },
});

const editorNewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/editor/new",
  component: NewPresentationPage,
});

const editorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/editor/$presentationId",
  component: SlideEditorPage,
});

const routeTree = rootRoute.addChildren([indexRoute, editorNewRoute, editorRoute]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
