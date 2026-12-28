import { isSharedFileUrl } from '@app/modules/knowledge-base/utils/shared-file-url.util';

describe('isSharedFileUrl', () => {
    it('knows Google files and Notion pages', () => {
        expect(
            isSharedFileUrl(
                'https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7d/edit'
            )
        ).toBe(true);
        expect(
            isSharedFileUrl(
                'https://lumi.notion.site/Menu-Lumi-11111111111141118111111111111111'
            )
        ).toBe(true);
        expect(
            isSharedFileUrl(
                'https://www.notion.so/lumi/11111111-1111-4111-8111-111111111111?v=abc'
            )
        ).toBe(true);
    });

    it('leaves websites and look-alike hosts to the crawler', () => {
        expect(isSharedFileUrl('https://lumi.vn/menu')).toBe(false);
        expect(isSharedFileUrl('https://www.notion.so/lumi')).toBe(false);
        expect(
            isSharedFileUrl(
                'https://notion.site.evil.com/11111111111141118111111111111111'
            )
        ).toBe(false);
        expect(isSharedFileUrl(42)).toBe(false);
    });
});
