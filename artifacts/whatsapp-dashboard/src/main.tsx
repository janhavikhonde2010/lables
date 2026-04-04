import { createRoot } from "react-dom/client";
import { setBaseUrl } from "@workspace/api-client-react";
import App from "./App";
import "./index.css";

// The Vite proxy will handle routing /api/* requests to the API server
// So we just use the current origin for API calls
setBaseUrl(window.location.origin);

createRoot(document.getElementById("root")!).render(<App />);
