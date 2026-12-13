import React from "react";
import ReactDOM from "react-dom/client";
import Connected from "./Connected";
import "./index.css";

async function mount() {
  const App = import.meta.env.DEV && import.meta.env.MODE === "prototype"
    ? (await import("./App")).default
    : Connected;

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void mount();
