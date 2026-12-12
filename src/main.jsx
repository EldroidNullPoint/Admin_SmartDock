import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { PolicyProvider } from "./hooks/PolicyProvider";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/layout.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <PolicyProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </PolicyProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
