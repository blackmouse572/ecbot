/** One marketplace toolkit suggested for a new agent, with a line on why. */
export interface IAgentBuilderToolPick {
    slug: string;
    /** What the agent would do with it, in the owner's language; empty when none was written. */
    reason: string;
}

export interface IAgentBuilderToolPicks {
    tools: IAgentBuilderToolPick[];
}
