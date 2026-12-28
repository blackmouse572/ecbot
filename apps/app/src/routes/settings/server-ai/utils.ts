/** A model as people read it: `claude:claude-sonnet-5-6` shows its model part. */
export const modelName = (model: string): string =>
  /^[a-z0-9][a-z0-9-]*:(\S+)$/.exec(model)?.[1] ?? model;
