"use client";

import dynamic from "next/dynamic";

// The existing Vite application reads location and localStorage during render.
export default dynamic(() => import("../../frontend/src/Connected"), {
  ssr: false,
  loading: () => <main role="status">Loading Barakah Scan…</main>,
});
