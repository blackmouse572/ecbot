import * as Sentry from '@sentry/nestjs';
import { of, throwError } from 'rxjs';
import { KnowledgeLinkCheckService } from '@app/modules/knowledge-base/services/knowledge-link-check.service';
import { ENUM_KNOWLEDGE_LINK_CHECK_ERROR } from '@app/modules/knowledge-base/enums/knowledge-link-check-error.enum';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));
jest.mock('@app/common/utils/gcp-id-token.util', () => ({
    getInternalAuthHeader: jest.fn().mockResolvedValue({}),
}));

describe('KnowledgeLinkCheckService', () => {
    const post = jest.fn();
    const service = new KnowledgeLinkCheckService(
        { post } as any,
        { get: jest.fn().mockReturnValue('http://ai.test') } as any
    );

    beforeEach(() => post.mockReset());

    it('says an ordinary web page is not a shared file', async () => {
        post.mockReturnValue(of({ data: { data: null } }));

        await expect(service.check('https://lumi.vn/menu')).resolves.toEqual({
            found: false,
        });
        expect(post).toHaveBeenCalledWith(
            'http://ai.test/api/rag/links/check',
            { url: 'https://lumi.vn/menu' },
            // Long enough for a sleeping AI service to wake up.
            expect.objectContaining({ timeout: 90000 })
        );
    });

    it('returns the tabs and size of a shared sheet', async () => {
        post.mockReturnValue(
            of({
                data: {
                    data: {
                        provider: 'google_sheets',
                        title: 'Bảng giá',
                        parts: [{ name: 'Bánh kem', rows: 120 }],
                        rows: 120,
                        words: 2400,
                        error: null,
                    },
                },
            })
        );

        const result = await service.check(
            'https://docs.google.com/spreadsheets/d/abc/edit'
        );

        expect(result).toMatchObject({
            found: true,
            provider: 'google_sheets',
            parts: [{ name: 'Bánh kem', rows: 120 }],
            rows: 120,
        });
        expect(result.error).toBeUndefined();
    });

    it('passes on why a known file cannot be added', async () => {
        post.mockReturnValue(
            of({
                data: {
                    data: {
                        provider: 'google_sheets',
                        error: 'too_many_rows',
                        rows: 7420,
                    },
                },
            })
        );

        await expect(
            service.check('https://docs.google.com/spreadsheets/d/abc/edit')
        ).resolves.toMatchObject({
            found: true,
            error: ENUM_KNOWLEDGE_LINK_CHECK_ERROR.TOO_MANY_ROWS,
            rows: 7420,
        });
    });

    it('says the file could not be read when the AI service fails', async () => {
        post.mockReturnValue(throwError(() => new Error('502')));

        await expect(
            service.check('https://docs.google.com/document/d/abc/edit')
        ).resolves.toMatchObject({
            found: true,
            error: ENUM_KNOWLEDGE_LINK_CHECK_ERROR.UNREADABLE,
        });
        // The owner sees one card for every failure; Sentry keeps the cause,
        // with the host only (a shared file's path is its access key).
        expect(Sentry.captureException).toHaveBeenCalledWith(
            expect.any(Error),
            expect.objectContaining({
                tags: { feature: 'knowledge_link_check' },
                extra: { host: 'docs.google.com' },
            })
        );
    });
});
