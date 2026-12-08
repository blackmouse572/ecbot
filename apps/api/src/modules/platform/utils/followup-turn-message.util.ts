import { ToolInvocationEntity } from '@app/modules/tool/repository/entities/tool-invocation.entity';
import { FOLLOWUP_TOOL_RESULT_MAX_CHARS } from '../constants/followup.constant';
import { toolResultText } from './tool-note.util';

/**
 * What the agent gets when a follow-up fires: the prompt it wrote, plus a
 * check that the need is still open. History is chat text only, so the
 * tool calls made around scheduling (a booking, a payment) are listed here,
 * or the agent would ask the customer for something already done.
 */
export function followupTurnMessage(
    prompt: string,
    invocations: ToolInvocationEntity[]
): string {
    const tools = invocations.map(
        i =>
            `- ${i.createdAt.toISOString()} ${i.actionName ?? i.tool?.slug ?? 'tool'}: ${toolResultText(i.outputResult, FOLLOWUP_TOOL_RESULT_MAX_CHARS)}`
    );
    const check = [
        '[Follow-up check] You scheduled this follow-up earlier.',
        `Before writing, read the conversation${tools.length ? ' and the tool results below' : ''}.`,
        'If what it is for has already happened (for example it asks the customer to book and the booking is made, or to pay and the payment is confirmed), call end_without_reply and send nothing.',
        'A reminder about a booking that is made still goes out.',
    ].join(' ');

    return [
        prompt,
        check,
        ...(tools.length
            ? [
                  `Tools that ran around and after when you scheduled it (UTC):\n${tools.join('\n')}`,
              ]
            : []),
    ].join('\n\n');
}
