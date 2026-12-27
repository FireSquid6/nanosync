import { createBridge } from "../bridge.ts";
import { dashboardBridge } from "./adapter.ts";
import { mountDashboard } from "./dashboard.ts";

const root = document.getElementById("app");
if (!root) throw new Error("Missing application root");
const dashboard = mountDashboard(root, dashboardBridge(createBridge()));
window.addEventListener("pagehide", () => dashboard.dispose(), { once: true });
