import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import type { TagAgentAction } from "./constants";

/** Reads the two API flags back as one choice; a handoff wins. */
export const tagAgentActionOf = (
  tag: Pick<CustomerTagGetResponseDto, "triggersHandoff" | "notifiesTeam">,
): TagAgentAction =>
  tag.triggersHandoff ? "handoff" : tag.notifiesTeam ? "notify" : "tag";
