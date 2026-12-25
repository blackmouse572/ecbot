import { REFERRAL_CODE_PATTERN } from '../constants/referral.constant';

/** A link code from any channel, lowercase, or undefined when it does not
 *  look like one. */
export function referralCode(raw: string | undefined): string | undefined {
    const code = raw?.trim().toLowerCase();

    return code && REFERRAL_CODE_PATTERN.test(code) ? code : undefined;
}
