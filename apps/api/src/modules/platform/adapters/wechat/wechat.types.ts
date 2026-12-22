/** The JSON every WeChat API answers with; `errcode` 0 or absent is success. */
export interface WechatApiResponse {
    errcode?: number;
    errmsg?: string;
}

export interface WechatTokenResponse extends WechatApiResponse {
    access_token?: string;
    expires_in?: number;
}

export interface WechatMediaUploadResponse extends WechatApiResponse {
    media_id?: string;
}

/** WeChat's codes for a token that is no longer good. */
export const WECHAT_STALE_TOKEN_CODES = new Set([40001, 40014, 42001]);

/** The customer has not written in 48 hours, or the 5 replies to their
 *  message are used up. */
export const WECHAT_WINDOW_CLOSED_CODES = new Set([45015, 45047]);

/** WeChat refused the app: bad AppID or AppSecret. */
export const WECHAT_CREDENTIAL_CODES = new Set([40013, 40125]);

/** Our IP is not on the Official Account's whitelist. */
export const WECHAT_IP_NOT_WHITELISTED_CODES = new Set([40164, 61004]);
