import { ToolInvocationEntity } from '@app/modules/tool/repository/entities/tool-invocation.entity';
import { FOLLOWUP_TOOL_RESULT_MAX_CHARS } from '../constants/followup.constant';

/** apps/ai wraps a tool's output as `[{ text }]`; show the text, else JSON. */
function resultText(output: unknown): string {
    const texts = Array.isArray(output)
        ? output.map(part =>
              typeof part?.text === 'string' ? part.text : undefined
          )
        : [];
    const text =
        texts.length && texts.every(Boolean)
            ? texts.join(' ')
            : JSON.stringify(output ?? null);
    return text.length > FOLLOWUP_TOOL_RESULT_MAX_CHARS
        ? `${text.slice(0, FOLLOWUP_TOOL_RESULT_MAX_CHARS)}...`
        : text;
}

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
            `- ${i.createdAt.toISOString()} ${i.actionName ?? i.tool?.slug ?? 'tool'}: ${resultText(i.outputResult)}`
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
