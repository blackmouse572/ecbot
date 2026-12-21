import {
    decryptWechatMessage,
    isWechatSignature,
} from '../../../src/modules/platform/adapters/wechat/wechat-crypto.util';
import { parseWechatXml } from '../../../src/modules/platform/adapters/wechat/wechat-xml.util';
import {
    AES_KEY,
    APP_ID,
    encryptLikeWechat,
    sha1Sorted,
} from './wechat.fixtures';

describe('isWechatSignature', () => {
    it('accepts the sha1 of the sorted parts', () => {
        const sig = sha1Sorted('tok', '1700000000', 'nonce1');
        expect(isWechatSignature(sig, ['tok', '1700000000', 'nonce1'])).toBe(
            true
        );
    });

    it('rejects another signature, a missing one, or a missing part', () => {
        const sig = sha1Sorted('tok', '1700000000', 'nonce1');
        expect(isWechatSignature(sig, ['tok', '1700000001', 'nonce1'])).toBe(
            false
        );
        expect(isWechatSignature(undefined, ['tok', '1', 'n'])).toBe(false);
        expect(isWechatSignature(sig, ['tok', undefined, 'nonce1'])).toBe(
            false
        );
    });
});

describe('decryptWechatMessage', () => {
    it('reads back what WeChat encrypted', () => {
        const xml = '<xml><Content><![CDATA[你好 xin chào]]></Content></xml>';
        expect(
            decryptWechatMessage(encryptLikeWechat(xml), AES_KEY, APP_ID)
        ).toBe(xml);
    });

    it('refuses a message sealed for another app', () => {
        const sealed = encryptLikeWechat('<xml/>', AES_KEY, 'wxOTHER');
        expect(() => decryptWechatMessage(sealed, AES_KEY, APP_ID)).toThrow();
    });

    it('refuses garbage', () => {
        expect(() =>
            decryptWechatMessage('bm90IGVuY3J5cHRlZA==', AES_KEY, APP_ID)
        ).toThrow();
    });
});

describe('parseWechatXml', () => {
    it('reads CDATA and plain fields of a flat message', () => {
        expect(
            parseWechatXml(
                '<xml><ToUserName><![CDATA[gh_1]]></ToUserName><CreateTime>1700000000</CreateTime><Content><![CDATA[a < b & "c"]]></Content></xml>'
            )
        ).toEqual({
            ToUserName: 'gh_1',
            CreateTime: '1700000000',
            Content: 'a < b & "c"',
        });
    });

    it('returns nothing for a body that is not xml', () => {
        expect(parseWechatXml('{"a":1}')).toEqual({});
    });
});
