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
