import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Те же шрифты и стили, что у основного приложения (src/main.tsx).
import "@fontsource/manrope/cyrillic-400.css";
import "@fontsource/manrope/cyrillic-600.css";
import "@fontsource/manrope/cyrillic-700.css";
import "@fontsource/manrope/latin-400.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/rubik/hebrew-400.css";
import "@fontsource/rubik/hebrew-600.css";
import "@fontsource/rubik/hebrew-700.css";
import "../index.css";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { installErrorHandlers } from "../lib/telemetry";
import { initTheme } from "../lib/theme";
import { initTelegram } from "../telegram";
import { CameraApp } from "./CameraApp";

installErrorHandlers();
initTelegram();
initTheme();

const root = document.getElementById("root");
if (!root) throw new Error("Не найден контейнер #root");

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <CameraApp />
    </ErrorBoundary>
  </StrictMode>,
);
