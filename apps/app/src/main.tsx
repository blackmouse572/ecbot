import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { startErrorTracking } from "./modules/error-tracking";
import { listenForInstallPrompt, registerServiceWorker } from "./modules/pwa";

startErrorTracking();

listenForInstallPrompt();
registerServiceWorker();

createRoot(document.getElementById("root")!).render(<App />);
