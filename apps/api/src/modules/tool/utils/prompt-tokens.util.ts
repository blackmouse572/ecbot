import type { ToolEntity } from 'src/modules/tool/repository/entities/tool.entity';
import { ENUM_TOOL_KIND } from 'src/modules/tool/enums/tool-kind.enum';
import { ENUM_TOOL_STATUS } from 'src/modules/tool/enums/tool-status.enum';

/**
 * Rough tokens a tool adds to every model call for one agent: the AI service
 * sends each action it has on (name, description, input schema) with the
 * prompt. About four characters a token, the same estimate the app makes
 * while you tick actions, close enough to tell a 2k tool from a 20k one.
 */
const estimate = (spec: {
    name?: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
}): number => Math.ceil(JSON.stringify(spec).length / 4);

export const chatbotToolPromptTokens = (
    tool: Pick<
        ToolEntity,
        | 'kind'
        | 'status'
        | 'slug'
        | 'description'
        | 'httpInputSchema'
        | 'discoveredActions'
    >,
    enabledActions: string[] | null | undefined
): number => {
    // REVOKED is the admin off switch: the AI service sends none of it.
    if (tool.status === ENUM_TOOL_STATUS.REVOKED) return 0;

    if (tool.kind === ENUM_TOOL_KIND.HTTP) {
        return estimate({
            name: tool.slug,
            description: tool.description,
            inputSchema: tool.httpInputSchema,
        });
    }

    // null = every action except destructive ones (#177), as the AI service reads it.
    const isOn = (a: { name: string; destructive?: boolean }) =>
        enabledActions == null
            ? !a.destructive
            : enabledActions.includes(a.name);

    return (tool.discoveredActions ?? [])
        .filter(isOn)
        .reduce(
            (sum, { name, description, inputSchema }) =>
                sum + estimate({ name, description, inputSchema }),
            0
        );
};
