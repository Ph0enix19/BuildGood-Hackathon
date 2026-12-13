import type { ReactNode } from "react";
import "../../frontend/src/index.css";

export const metadata = { title: "Barakah Scan | BuildGood" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
