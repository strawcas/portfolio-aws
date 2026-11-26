import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import "./styles/site.css";
import "./styles/chat.css";

const root = document.getElementById("root");
const app = <App initialPath={window.location.pathname} />;

if (import.meta.env.DEV) createRoot(root).render(app);
else hydrateRoot(root, app);
