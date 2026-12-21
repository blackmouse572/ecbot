/** The part of a Kakao chatbot skill request (v2) Ecbot reads. */
export interface KakaoSkillRequest {
    userRequest?: {
        utterance?: string;
        lang?: string | null;
        timezone?: string;
        user?: { id?: string; type?: string };
        /** One-use, valid 5 minutes; present when the block has Callback on. */
        callbackUrl?: string;
    };
    bot?: { id?: string; name?: string };
}

/** What Kakao answers a callback POST with. */
export interface KakaoCallbackResponse {
    taskId?: string;
    status?: 'SUCCESS' | 'FAIL' | 'ERROR';
    message?: string;
}

/** The skill's own answer: the reply comes later through the callback, and
 *  Kakao shows the waiting text set on the block meanwhile. */
export const KAKAO_USE_CALLBACK = { version: '2.0', useCallback: true };

/** A skill call that cannot wait (Callback off on the block): Kakao drops a
 *  skill that takes over 5 seconds, so it gets this line, the message
 *  still reaches the inbox, and the drop is reported so the shop turns
 *  Callback on. */
export const KAKAO_NO_CALLBACK_REPLY = {
    version: '2.0',
    template: {
        outputs: [
            {
                simpleText: {
                    text: '죄송합니다, 지금은 자동 답변을 드릴 수 없습니다. (Sorry, we cannot answer automatically right now.)',
                },
            },
        ],
    },
};
