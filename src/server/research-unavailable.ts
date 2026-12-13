import "server-only";
import type { ResearchPack } from "@/contracts";

export const researchPack: ResearchPack = async () => ({
  ok: false, code: "provider_unavailable", reason: "Cannot load the research module.",
});
