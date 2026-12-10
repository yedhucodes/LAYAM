import { getCloudConfig } from "./services/cloud/firebaseConfig";
import { installGlobalDiagnostics, recordDiagnostic } from "./services/diagnosticLog";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

let stopCloudSync = () => {};
const stopDiagnostics = installGlobalDiagnostics();
let disposed = false;
if (getCloudConfig()) {
  void import("./services/cloud/cloudSync").then(({ startCloudSync }) => {
    if (!disposed) stopCloudSync = startCloudSync();
  }).catch((error) => recordDiagnostic("cloud", error instanceof Error ? error.message : "Cloud module failed to load"));
}
if (import.meta.hot) import.meta.hot.dispose(() => {
  disposed = true;
  stopCloudSync();
  stopDiagnostics();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
