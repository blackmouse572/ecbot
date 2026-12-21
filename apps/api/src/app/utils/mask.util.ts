// Shared masking for anything sent to Sentry: the exception filters'
// provider failures (provider-failure.util) and the beforeSend backstop
// (sentry-scrub.util). Each passes its own key pattern.

// A token echoed inside a message (Meta's are 100+ characters).
const TOKEN_LIKE = /[A-Za-z0-9_-]{40,}/g;
// A Telegram bot token, `<digits>:<secret>`, whose URL form is
// /bot<token>/method (the colon may arrive encoded). Its 35-character secret
// is under TOKEN_LIKE's threshold and the colon splits the run. The digits are
// bounded because `\d+` rescans a long run of them from every digit.
const TELEGRAM_BOT_TOKEN = /\d{5,20}(?::|%3A)[A-Za-z0-9_-]{35,}/gi;
// A credential in a query string or form body, whatever its length: Meta and
// Zalo app secrets are 32 characters, under TOKEN_LIKE's threshold.
const SECRET_PARAM =
    /([A-Za-z_-]*(?:token|secret|password|api[-_]?key)=)[^&\s"']+/gi;
// A credential carried as a path segment: the last segment of a KakaoTalk
// skill URL (/webhooks/kakao/<accountKey>/<secret>) is its only auth.
const SECRET_PATH = /(\/webhooks\/kakao\/[^/\s?#"']+\/)[^/\s?#"']+/g;
const MAX_DEPTH = 6;

/** Masks credentials that a URL carries in its path. */
export function maskUrl(url: string): string {
    return url.replace(SECRET_PATH, '$1***');
}

/** Masks credentials inside free text: named parameters and token-like runs. */
export function maskText(text: string): string {
    return maskUrl(text)
        .replace(TELEGRAM_BOT_TOKEN, '***')
        .replace(SECRET_PARAM, '$1***')
        .replace(TOKEN_LIKE, '***');
}

export interface IMaskKeysOptions {
    /** Also run maskText over every string the value holds. */
    maskLeafText?: boolean;
    /**
     * Mask only string values under a matching key. For provider bodies,
     * whose numeric `error.code` is worth keeping; otherwise any non-null
     * value (a number, an array of headers) under a secret key is masked.
     */
    secretStringsOnly?: boolean;
}

/** Copies `value`, replacing what sits under a key matching `keyPattern` by '***'. */
export function maskKeys(
    value: unknown,
    keyPattern: RegExp,
    options: IMaskKeysOptions = {},
    depth = 0
): unknown {
    if (typeof value === 'string') {
        return options.maskLeafText ? maskText(value) : value;
    }
    if (depth > MAX_DEPTH || value === null || typeof value !== 'object') {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map(item =>
            maskKeys(item, keyPattern, options, depth + 1)
        );
    }

    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
            key,
            isSecret(key, item, keyPattern, options)
                ? '***'
                : maskKeys(item, keyPattern, options, depth + 1),
        ])
    );
}

function isSecret(
    key: string,
    item: unknown,
    keyPattern: RegExp,
    options: IMaskKeysOptions
): boolean {
    if (!keyPattern.test(key)) return false;

    return options.secretStringsOnly
        ? typeof item === 'string'
        : item !== null && item !== undefined;
}
