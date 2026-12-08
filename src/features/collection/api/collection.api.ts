import { fetcher } from "@/lib/fetcher";
import type { MochiCollectionResponse, DrawPool, DrawResultResponse } from "../types";

/** 모찌 뽑기 도감 (PRD 12). */
export function fetchMochiCollection(): Promise<MochiCollectionResponse> {
  return fetcher<MochiCollectionResponse>("/api/collection/mochi");
}

export function drawMochiCard(pool: DrawPool): Promise<DrawResultResponse> {
  const url = pool === "standard" ? "/api/collection/draw" : `/api/collection/draw?pool=${pool}`;
  return fetcher<DrawResultResponse>(url, { method: "POST" });
}
