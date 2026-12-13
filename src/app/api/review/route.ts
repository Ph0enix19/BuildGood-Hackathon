import { json } from "@/server/http";
import { reviewQueue } from "@/server/review";
import { withReviewer } from "@/server/reviewer";

export function GET(request: Request) {
  return withReviewer(request, async reviewer => json(await reviewQueue(reviewer)));
}
