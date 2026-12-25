import { referralCode } from '../../../../src/modules/platform/utils/referral.util';

describe('referralCode', () => {
    it('gives every channel the code in lowercase', () => {
        expect(referralCode(' To-Roi-Tet ')).toBe('to-roi-tet');
    });

    it('drops a value that cannot be a link code', () => {
        expect(referralCode(undefined)).toBeUndefined();
        expect(referralCode('')).toBeUndefined();
        expect(referralCode('ads_campaign')).toBeUndefined();
        expect(referralCode('<script>')).toBeUndefined();
        expect(referralCode('a'.repeat(65))).toBeUndefined();
    });
});
