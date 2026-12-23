import type { ToolListResponseDto } from "@/hooks/api/tools";
import type { AccountListResponseDto } from "@repo/client";
import type { ComponentType } from "react";
import type { GETTING_STARTED_STEPS } from "./constants";

export type GettingStartedStepKey =
  (typeof GETTING_STARTED_STEPS)[number]["key"];

export type GettingStartedStep = {
  key: GettingStartedStepKey;
  icon: ComponentType;
  /** Absolute link to where the owner does this step. */
  to: string;
  done: boolean;
};

export type AttentionKey =
  "connections" | "waiting" | "orders" | "knowledgeGaps" | "priceAsks";

export type AttentionTile = { key: AttentionKey; count: number };

/** A row of "Kết nối bị lỗi": a channel or a tool that stopped working. */
export type BrokenConnection =
  | { kind: "account"; account: AccountListResponseDto }
  | { kind: "tool"; tool: ToolListResponseDto };

/** How many broken channels and tools did not fit in the tile's rows. */
export type BrokenConnectionsLeft = { accounts: number; tools: number };
