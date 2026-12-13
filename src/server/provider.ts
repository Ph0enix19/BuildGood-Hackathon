import "server-only";
import type { ResearchPack } from "@/contracts";
import { researchPack as unavailable } from "./research-unavailable";

// The ordered tsconfig paths choose the team's entry point or the fallback at build time.
// Delay module initialization until a worker has claimed an eligible pack.
export const provider: ResearchPack = async pack => {
  const module = await import("@buildgood/research").catch(() => null);
  return typeof module?.researchPack === "function" ? module.researchPack(pack) : unavailable(pack);
};
