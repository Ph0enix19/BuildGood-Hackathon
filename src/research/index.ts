import {
  WorkerResult,
  type PackIdentity,
  type ResearchDraft,
  type ResearchPack
} from "@/contracts";
import { runResearch } from "./pipeline";

export type { PackIdentity, ResearchDraft };

/** Live research: Tavily search, Gemini extraction, deterministic citation validation. */
export const researchPack: ResearchPack = async (pack) => {
  const result = await runResearch(pack);
  return WorkerResult.parse(result);
};
