import React from "react";
import ReactDOM from "react-dom/client";
import "@ionic/react/css/core.css";
import "@ionic/react/css/normalize.css";
import "./demo.css";
import { App } from "./App";
import { ErrorScreen, showFatal } from "./ErrorScreen";

// If anything fails while starting, say so on screen instead of leaving it black.
window.addEventListener("error", (e) => showFatal(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => showFatal(e.reason));

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </React.StrictMode>,
);
