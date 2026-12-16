import { Suspense, lazy, type ReactNode } from "react";
import { Route, HashRouter, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RouteLoadingFallback } from "./components/RouteLoadingFallback";
import { ToastProvider } from "./design/toast";
import { ReportProvider } from "./lib/ReportContext";

// Route-level code splitting: recharts (the largest dependency) loads only
// with the Overview, not before the first paint of every page.
const Overview = lazy(() => import("./pages/Overview").then((m) => ({ default: m.Overview })));
const Variance = lazy(() => import("./pages/Variance").then((m) => ({ default: m.Variance })));
const Close = lazy(() => import("./pages/Close").then((m) => ({ default: m.Close })));
const Outputs = lazy(() => import("./pages/Outputs").then((m) => ({ default: m.Outputs })));
const Import = lazy(() => import("./pages/Import").then((m) => ({ default: m.Import })));
const Scenarios = lazy(() => import("./pages/Scenarios").then((m) => ({ default: m.Scenarios })));

const page = (el: ReactNode) => <Suspense fallback={<RouteLoadingFallback />}>{el}</Suspense>;

// HashRouter, not BrowserRouter: a static, single-command deploy with no
// server-side routing, so a direct link to #/variance works on any host.
function App() {
  return (
    <ReportProvider>
      <ToastProvider>
        <HashRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={page(<Overview />)} />
              <Route path="variance" element={page(<Variance />)} />
              <Route path="close" element={page(<Close />)} />
              <Route path="outputs" element={page(<Outputs />)} />
              <Route path="import" element={page(<Import />)} />
              <Route path="scenarios" element={page(<Scenarios />)} />
              <Route path="*" element={page(<Overview />)} />
            </Route>
          </Routes>
        </HashRouter>
      </ToastProvider>
    </ReportProvider>
  );
}

export default App;
