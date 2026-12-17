import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";

// Central theme layer — same tokens and palettes as HRMS-Frontend.
import "./shared/theme/tokens.css";
import "./shared/theme/themes.css";
import { initTheme } from "./shared/theme/theme";

// Payroll screens (layout, cards, tables), then the bridge that points
// every payroll colour variable at the HRMS theme tokens, then the HRMS look
// (side menu and topbar shell).
import "./shared/styles/payroll.css";
import "./shared/theme/payroll-theme.css";
import "./shared/theme/hrms-look.css";

// HRMS-Frontend component styles, copied unchanged (cards, fields, buttons, status pills,
// DataTable, SearchBar, Pagination, KpiCard, PageTitle band, tabs), then the bridge that gives
// payroll's own class names the same values. hrms-bridge.css must load last.
import "./shared/styles/hrms/hrms-theme.css";
import "./shared/styles/hrms/ui-components.css";
import "./shared/styles/hrms/KpiCard.css";
import "./shared/styles/hrms/PageTitle.css";
import "./shared/styles/hrms/HrmsTabs.css";
import "./shared/styles/hrms/hrms-bridge.css";

// iPayroll screen styles (workflow forms, dashboards, payroll cycle, reports, transactions).
import "./shared/styles/ipayroll.css";
import "./shared/styles/cycle.css";
import "./shared/styles/reports.css";
import "./shared/styles/transactions.css";

initTheme();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
