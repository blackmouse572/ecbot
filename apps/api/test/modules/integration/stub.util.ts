/** The few members a unit under test calls, in place of the whole class. */
export function stub<T>(members: object): T {
    // SAFETY: test only. A member the spec left out throws when it is called.
    return members as T;
}
