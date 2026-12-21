export const CALLBACK = 'https://bot-api.kakao.com/v1/callback/abc123';

export function skillRequest(
    overrides: { utterance?: string; callbackUrl?: string | null } = {}
) {
    const callbackUrl =
        overrides.callbackUrl === undefined ? CALLBACK : overrides.callbackUrl;
    return JSON.stringify({
        intent: { id: 'i1', name: '폴백 블록' },
        userRequest: {
            timezone: 'Asia/Seoul',
            utterance: overrides.utterance ?? '내일 저녁 4명 예약 가능해요?',
            lang: 'ko',
            user: {
                id: 'bukUSER',
                type: 'botUserKey',
                properties: { botUserKey: 'bukUSER' },
            },
            ...(callbackUrl && { callbackUrl }),
        },
        bot: { id: 'bot-1', name: 'Mộc' },
        action: { id: 'a1', name: 'ecbot', params: {} },
    });
}
