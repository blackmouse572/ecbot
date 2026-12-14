/**
 * What staff read when a customer is handed to them, instead of the whole
 * chat. Written by apps/ai at handover and again as the customer keeps
 * writing; cleared when staff hand the conversation back.
 */
export interface IHandoffBrief {
    /** What the customer wants from staff now. */
    needs: string;
    /** Details the customer already gave. */
    given: string;
    /** What the bot told the customer staff would do. */
    promised: string;
    /** Customer questions nobody answered yet, newest last. */
    unanswered: string[];
    /** When it was written (ISO). */
    writtenAt: string;
    /** When the newest message it read was sent (ISO): a brief from older
     *  messages never replaces it. */
    untilAt: string;
}
