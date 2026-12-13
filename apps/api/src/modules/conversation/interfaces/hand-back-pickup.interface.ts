/**
 * Answers the messages staff left unanswered on a hand-back (platform's
 * MessageProcessorService provides it). A port, not the class: importing
 * the class into ConversationService would close an import cycle.
 */
export const HAND_BACK_PICKUP = Symbol('HAND_BACK_PICKUP');

export interface HandBackPickup {
    pickUpUnanswered(
        conversationId: string,
        rows: { id: string; text?: string | null; dateSent: Date }[]
    ): Promise<void>;
}
