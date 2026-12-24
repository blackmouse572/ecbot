/** What happens when the agent applies a tag, as one choice (10g). */
export const TAG_AGENT_ACTIONS = ["tag", "notify", "handoff"] as const;

export type TagAgentAction = (typeof TAG_AGENT_ACTIONS)[number];

/** The two API flags each choice saves. A handoff already notifies the team. */
export const TAG_AGENT_ACTION_FLAGS: Record<
  TagAgentAction,
  { triggersHandoff: boolean; notifiesTeam: boolean }
> = {
  tag: { triggersHandoff: false, notifiesTeam: false },
  notify: { triggersHandoff: false, notifiesTeam: true },
  handoff: { triggersHandoff: true, notifiesTeam: false },
};
