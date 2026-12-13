import { decide, type PackContext } from "@/server/review";

export function POST(request: Request, context: PackContext) {
  return decide(request, context, "publish");
}
