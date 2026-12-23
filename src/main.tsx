import { createRoot } from "react-dom/client";
import App from "./App";
import type { View } from "../shared/model";

// The proxy authorizes this same path for HTML, assets and each relative API call.
const views = new Map<string, View>([
  ["/api/gudang-app/request-pengiriman/sales/index.html", "sales"],
  ["/api/gudang-app/request-pengiriman/finance/index.html", "finance"],
  ["/api/gudang-app/request-pengiriman/index.html", "admin"],
]);
createRoot(document.getElementById("root")!).render(<App embeddedView={views.get(window.location.pathname)} />);
