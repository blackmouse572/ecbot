import { of, throwError } from 'rxjs';
import * as Sentry from '@sentry/nestjs';
import { KnowledgeIngestTaskService } from '@app/modules/knowledge-base/services/knowledge-ingest-task.service';
import {
    ENUM_RAG_INGEST_PROCESS,
    RAG_INGEST_HTTP_TIMEOUT_MS,
    RAG_INGEST_MAX_ATTEMPTS,
    RAG_INGEST_MEDIA_HTTP_TIMEOUT_MS,
    RAG_INGEST_NO_TOKENS_ERROR,
    RAG_INGEST_STORAGE_FULL_ERROR,
    RAG_INGEST_SENTRY_QUEUE,
    RAG_INGEST_URL_HTTP_TIMEOUT_MS,
    KNOWLEDGE_URL_MAX_PAGES,
    ENUM_KNOWLEDGE_FAILURE_KIND,
    KNOWLEDGE_LINK_STORAGE_FULL_ERROR,
} from '@app/modules/knowledge-base/constants/knowledge-ingest.constant';
import { ENUM_KNOWLEDGE_BASE_ITEM_TYPE } from '@app/modules/knowledge-base/enums/knowledge-base-item-type.enum';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '@app/modules/knowledge-base/enums/knowledge-base-item-status.enum';
import { ENUM_AWS_S3_ACCESSIBILITY } from '@app/modules/aws/enums/aws.enum';
import { ENUM_AI_USAGE_SOURCE } from '@app/app/ai-usage-meter.interface';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));
jest.mock('@app/common/utils/gcp-id-token.util', () => ({
    getInternalAuthHeader: jest
        .fn()
        .mockResolvedValue({ Authorization: 'Bearer gcp-id-token' }),
}));

describe('KnowledgeIngestTaskService', () => {
    const findOneById = jest.fn();
    const updateStatus = jest.fn().mockResolvedValue(undefined);
    const findByKnowledgeItem = jest.fn().mockResolvedValue([]);
    const httpPost = jest.fn();
    const httpPatch = jest.fn();
    const httpDelete = jest.fn();
    const getItemBuffer = jest.fn();
    const putItem = jest.fn();
    const deleteItem = jest.fn().mockResolvedValue(undefined);
    const notifyFailed = jest.fn().mockResolvedValue(undefined);
    const isOverLimit = jest.fn().mockResolvedValue(false);
    const configService = {
        get: jest.fn((key: string) =>
            key === 'ai.internalToken'
                ? 'internal-token'
                : 'http://ai.example.test'
        ),
    };
    let service: KnowledgeIngestTaskService;

    beforeEach(() => {
        jest.clearAllMocks();
        configService.get.mockImplementation((key: string) =>
            key === 'ai.internalToken'
                ? 'internal-token'
                : 'http://ai.example.test'
        );
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
            content: 'content',
            title: 'Title',
            metadata: { source: 'test' },
        });
        findByKnowledgeItem.mockResolvedValue([]);
        getItemBuffer.mockResolvedValue(Buffer.from('file'));
        httpPost.mockReturnValue(of({ data: { data: { chunk_count: 2 } } }));
        httpPatch.mockReturnValue(of({ data: {} }));
        httpDelete.mockReturnValue(of({ data: {} }));
        isOverLimit.mockResolvedValue(false);

        service = new KnowledgeIngestTaskService(
            { findOneById, updateStatus } as any,
            { findByKnowledgeItem } as any,
            { getItemBuffer, putItem, deleteItem } as any,
            { post: httpPost, patch: httpPatch, delete: httpDelete } as any,
            configService as any,
            { notifyFailed } as any,
            { isOverLimit } as any
        );
    });

    it.each([
        [{ response: { status: 400 } }, 'permanent'],
        [{ response: { status: 403 } }, 'permanent'],
        [{ response: { status: 413 } }, 'permanent'],
        [{ response: { status: 408 } }, 'transient'],
        [{ response: { status: 429 } }, 'transient'],
        [{ response: { status: 502 } }, 'transient'],
        [{ response: { status: 503 } }, 'transient'],
        [{ response: { status: 504 } }, 'transient'],
        [{ code: 'ECONNREFUSED' }, 'transient'],
        [{ response: { status: undefined } }, 'transient'],
    ])('classifies %p as %s', async (error, expected) => {
        const { classifyIngestError } =
            await import('@app/modules/knowledge-base/services/knowledge-ingest-task.service');

        expect(classifyIngestError(error)).toBe(expected);
    });

    it.each([
        [
            { response: { data: { detail: 'URL ingest failed: boom' } } },
            'URL ingest failed: boom',
        ],
        [
            { response: { data: { detail: '' } }, message: 'axios message' },
            'axios message',
        ],
        [
            { response: { data: { detail: [{ msg: 'bad url' }] } } },
            JSON.stringify([{ msg: 'bad url' }]),
        ],
        [
            { message: 'Request failed with status code 502' },
            'Request failed with status code 502',
        ],
        // Review of #202: apps/ai wraps HTTPException as AppResponse
        // { status, msg, data, error }, with no `detail`.
        [
            {
                response: {
                    data: {
                        status: 400,
                        msg: 'This page is not publicly reachable.',
                        data: null,
                        error: null,
                    },
                },
                message: 'Request failed with status code 400',
            },
            'This page is not publicly reachable.',
        ],
        ['plain string error', 'plain string error'],
    ])('extracts message from %p as %p', async (error, expected) => {
        const { extractIngestErrorMessage } =
            await import('@app/modules/knowledge-base/services/knowledge-ingest-task.service');

        expect(extractIngestErrorMessage(error)).toBe(expected);
    });

    it('skips an ingest task when its knowledge item no longer exists', async () => {
        findOneById.mockResolvedValue(null);

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(updateStatus).not.toHaveBeenCalled();
        expect(httpPost).not.toHaveBeenCalled();
    });

    // An agent's "Câu hỏi thường gặp" item: one chunk per question.
    it('asks for one chunk per question for an FAQ item', async () => {
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
            content: 'Hỏi: a?\nĐáp: b.',
            title: 'Câu hỏi thường gặp',
            metadata: { faq: true },
        });

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        const [, body] = httpPost.mock.calls[0];
        expect(body.faq).toBe(true);
    });

    it('ingests text and records processing and completed status', async () => {
        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(httpPost).toHaveBeenCalledWith(
            'http://ai.example.test/api/rag/ingest/text',
            {
                knowledge_item_id: 'item-1',
                text: 'content',
                title: 'Title',
                chatbot_ids: [],
                knowledge_base_id: undefined,
                faq: false,
            },
            {
                timeout: RAG_INGEST_HTTP_TIMEOUT_MS,
                headers: {
                    Authorization: 'Bearer gcp-id-token',
                    'X-Internal-Token': 'internal-token',
                    'Content-Type': 'application/json',
                },
            }
        );
        expect(updateStatus).toHaveBeenNthCalledWith(1, 'item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.PROCESSING,
            errorMessage: null,
        });
        expect(updateStatus).toHaveBeenNthCalledWith(
            2,
            'item-1',
            expect.objectContaining({
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                errorMessage: null,
                metadata: { source: 'test', chunkCount: 2 },
            })
        );
    });

    // A website's size is known only once read, so the plan's storage is
    // checked again after the crawl.
    describe('website over the storage limit', () => {
        beforeEach(() => {
            findOneById.mockResolvedValue({
                id: 'item-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
                content: 'https://example.test',
                title: 'Shop',
                knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
            });
        });

        it('removes what was read and fails the item when the crawl went over', async () => {
            isOverLimit.mockResolvedValue(true);

            await service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );

            expect(isOverLimit).toHaveBeenCalledWith('ws-1');
            expect(httpDelete).toHaveBeenCalledWith(
                'http://ai.example.test/api/rag/documents/by-item/item-1',
                expect.anything()
            );
            expect(updateStatus).toHaveBeenLastCalledWith('item-1', {
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
                errorMessage: RAG_INGEST_STORAGE_FULL_ERROR,
            });
        });

        it('completes the item while it fits', async () => {
            await service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );

            expect(httpDelete).not.toHaveBeenCalled();
            expect(updateStatus).toHaveBeenLastCalledWith(
                'item-1',
                expect.objectContaining({
                    status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                })
            );
        });
    });

    it('ingests URLs with the expected AI payload and HTTP options', async () => {
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
            content: 'https://example.test/doc',
            title: 'URL',
        });

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(httpPost).toHaveBeenCalledWith(
            'http://ai.example.test/api/rag/ingest/url',
            expect.objectContaining({
                url: 'https://example.test/doc',
                knowledge_item_id: 'item-1',
                chatbot_ids: [],
                // #204: shown to operators as the source name.
                title: 'URL',
            }),
            expect.objectContaining({
                timeout: RAG_INGEST_URL_HTTP_TIMEOUT_MS,
                headers: {
                    Authorization: 'Bearer gcp-id-token',
                    'X-Internal-Token': 'internal-token',
                    'Content-Type': 'application/json',
                },
            })
        );
    });

    it.each([
        [undefined, 1],
        [10, 10],
        ['5', 5],
        [0, 1],
        [500, KNOWLEDGE_URL_MAX_PAGES],
    ])(
        'sends the page limit the owner picked (%p -> %p) with the crawl timeout',
        async (maxPages, expected) => {
            findOneById.mockResolvedValue({
                id: 'item-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
                content: 'https://example.test',
                title: 'Shop',
                metadata: { maxPages },
            });

            await service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );

            expect(httpPost).toHaveBeenCalledWith(
                'http://ai.example.test/api/rag/ingest/url',
                expect.objectContaining({ max_pages: expected }),
                expect.objectContaining({
                    timeout: RAG_INGEST_URL_HTTP_TIMEOUT_MS,
                })
            );
        }
    );

    it('keeps what was read from a website on the item', async () => {
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
            content: 'https://example.test',
            title: 'Shop',
            metadata: { maxPages: 3 },
        });
        httpPost.mockReturnValue(
            of({
                data: {
                    data: {
                        chunk_count: 7,
                        pages_crawled: 3,
                        page_title: 'Shop - Home',
                        preview: '# Shop\nWe sell shirts',
                    },
                },
            })
        );

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(updateStatus).toHaveBeenLastCalledWith(
            'item-1',
            expect.objectContaining({
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                metadata: {
                    maxPages: 3,
                    chunkCount: 7,
                    pagesCrawled: 3,
                    pageTitle: 'Shop - Home',
                    preview: '# Shop\nWe sell shirts',
                },
            })
        );
    });

    it('keeps what a shared Google link held, and its hash, on the item', async () => {
        const link = {
            provider: 'google_sheets',
            title: 'Bảng giá',
            parts: [{ name: 'Bánh kem', rows: 120 }],
            rows: 120,
            words: 2400,
        };
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
            content: 'https://docs.google.com/spreadsheets/d/abc/edit',
            title: 'Bảng giá',
            metadata: {},
        });
        httpPost.mockReturnValue(
            of({
                data: {
                    data: {
                        chunk_count: 4,
                        pages_crawled: 0,
                        page_title: 'Bảng giá',
                        preview: 'Trang tính: Bánh kem',
                        link,
                        content_hash: 'h1',
                    },
                },
            })
        );

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(updateStatus).toHaveBeenLastCalledWith(
            'item-1',
            expect.objectContaining({
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                metadata: expect.objectContaining({
                    pagesCrawled: 0,
                    link,
                    contentHash: 'h1',
                    linkCheckedAt: expect.any(String),
                }),
            })
        );
    });

    describe('shared link updates', () => {
        const link = {
            provider: 'google_sheets',
            title: 'Bảng giá',
            parts: [{ name: 'Bánh kem', rows: 120 }],
            rows: 120,
            words: 2400,
        };
        const linkItem = (metadata: Record<string, any> = {}) => ({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
            content: 'https://docs.google.com/spreadsheets/d/abc/edit',
            title: 'Bảng giá',
            metadata: { link, contentHash: 'h1', chunkCount: 4, ...metadata },
            knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
        });
        const update = (retryCount = 0) =>
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.UPDATE_LINK,
                    knowledgeItemId: 'item-1',
                } as any,
                retryCount
            );
        const notShared = {
            response: {
                status: 400,
                data: { detail: 'This file is not shared publicly.' },
            },
        };

        it('sends the last hash and only stamps the check when the file is unchanged', async () => {
            findOneById.mockResolvedValue(linkItem({ linkFailures: 1 }));
            httpPost.mockReturnValue(
                of({
                    data: {
                        data: { unchanged: true, link, content_hash: 'h1' },
                    },
                })
            );

            await update();

            expect(httpPost.mock.calls[0][1]).toEqual(
                expect.objectContaining({ previous_hash: 'h1' })
            );
            expect(updateStatus).toHaveBeenCalledTimes(1);
            const [, payload] = updateStatus.mock.calls[0];
            expect(payload.status).toBe(
                ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED
            );
            expect(payload.metadata).toEqual(
                expect.objectContaining({
                    chunkCount: 4,
                    contentHash: 'h1',
                    linkCheckedAt: expect.any(String),
                })
            );
            expect(payload.metadata.linkFailures).toBeUndefined();
        });

        it('replaces the copy when the file changed, and never shows it as processing', async () => {
            findOneById.mockResolvedValue(linkItem());
            httpPost.mockReturnValue(
                of({
                    data: {
                        data: {
                            chunk_count: 6,
                            pages_crawled: 0,
                            link: { ...link, rows: 130 },
                            content_hash: 'h2',
                        },
                    },
                })
            );

            await update();

            expect(updateStatus).toHaveBeenCalledTimes(1);
            expect(updateStatus).toHaveBeenCalledWith(
                'item-1',
                expect.objectContaining({
                    status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                    metadata: expect.objectContaining({
                        chunkCount: 6,
                        contentHash: 'h2',
                        link: expect.objectContaining({ rows: 130 }),
                    }),
                })
            );
        });

        it('keeps the last good copy, records why and tells the owner once', async () => {
            findOneById.mockResolvedValue(linkItem());
            httpPost.mockReturnValue(throwError(() => notShared));

            await update();

            const [, payload] = updateStatus.mock.calls[0];
            expect(payload.status).toBe(
                ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED
            );
            expect(payload.metadata).toEqual(
                expect.objectContaining({
                    contentHash: 'h1',
                    linkFailures: 1,
                    linkError: 'This file is not shared publicly.',
                })
            );
            expect(payload.metadata.linkPaused).toBeUndefined();
            expect(notifyFailed).toHaveBeenCalledWith(
                'item-1',
                ENUM_KNOWLEDGE_FAILURE_KIND.LINK_UPDATE
            );
        });

        it('pauses weekly updates after the third failure in a row, without a second notification', async () => {
            findOneById.mockResolvedValue(
                linkItem({ linkFailures: 2, linkError: 'old' })
            );
            httpPost.mockReturnValue(throwError(() => notShared));

            await update();

            expect(updateStatus.mock.calls[0][1].metadata).toEqual(
                expect.objectContaining({ linkFailures: 3, linkPaused: true })
            );
            expect(notifyFailed).not.toHaveBeenCalled();
        });

        it('keeps the copy the agent has when storage is already full', async () => {
            findOneById.mockResolvedValue(linkItem());
            isOverLimit.mockResolvedValue(true);

            await update();

            expect(httpPost).not.toHaveBeenCalled();
            expect(httpDelete).not.toHaveBeenCalled();
            const [, payload] = updateStatus.mock.calls[0];
            expect(payload.status).toBe(
                ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED
            );
            expect(payload.metadata).toEqual(
                expect.objectContaining({
                    contentHash: 'h1',
                    linkFailures: 1,
                    linkError: KNOWLEDGE_LINK_STORAGE_FULL_ERROR,
                })
            );
        });

        it('keeps a new copy that went over storage, and says so', async () => {
            findOneById.mockResolvedValue(linkItem());
            isOverLimit
                .mockResolvedValueOnce(false)
                .mockResolvedValueOnce(true);
            httpPost.mockReturnValue(
                of({
                    data: {
                        data: { chunk_count: 9, link, content_hash: 'h2' },
                    },
                })
            );

            await update();

            expect(httpDelete).not.toHaveBeenCalled();
            const last = updateStatus.mock.calls.at(-1)[1];
            expect(last.status).toBe(ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED);
            expect(last.metadata).toEqual(
                expect.objectContaining({
                    contentHash: 'h2',
                    linkError: KNOWLEDGE_LINK_STORAGE_FULL_ERROR,
                })
            );
        });

        it('retries a passing outage before counting it', async () => {
            findOneById.mockResolvedValue(linkItem());
            httpPost.mockReturnValue(
                throwError(() => ({ response: { status: 503 } }))
            );

            await expect(update(0)).rejects.toEqual({
                response: { status: 503 },
            });
            expect(updateStatus).not.toHaveBeenCalled();
        });

        it('leaves an item alone that is not a ready shared link', async () => {
            findOneById.mockResolvedValue({
                ...linkItem(),
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.PROCESSING,
            });

            await update();

            expect(httpPost).not.toHaveBeenCalled();
            expect(updateStatus).not.toHaveBeenCalled();
        });
    });

    it('ingests files from private S3 storage with multipart request options', async () => {
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE,
            attachment: {
                key: 'documents/file.pdf',
                mime: 'application/pdf',
            },
            knowledgeBase: { id: 'kb-1' },
        });
        findByKnowledgeItem.mockResolvedValue([{ chatbot: { id: 'cb-1' } }]);

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(getItemBuffer).toHaveBeenCalledWith('documents/file.pdf', {
            access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE,
        });
        expect(httpPost).toHaveBeenCalledWith(
            'http://ai.example.test/api/rag/ingest/upload',
            expect.any(Object),
            expect.objectContaining({
                timeout: RAG_INGEST_HTTP_TIMEOUT_MS,
                headers: expect.objectContaining({
                    Authorization: 'Bearer gcp-id-token',
                    'X-Internal-Token': 'internal-token',
                }),
                maxBodyLength: Infinity,
            })
        );
    });

    // #204: the AI keeps the title so a source reads as the item's name, not
    // the storage file name.
    it('sends the knowledge item title with an uploaded file', async () => {
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE,
            title: 'Chính sách đổi trả',
            attachment: { key: 'documents/file.pdf', mime: 'application/pdf' },
            knowledgeBase: { id: 'kb-1' },
        });

        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        const form = httpPost.mock.calls[0][1];
        expect(form.getBuffer().toString()).toContain(
            'name="title"\r\n\r\nChính sách đổi trả'
        );
    });

    describe('MEDIA items', () => {
        const media = (extra: Record<string, unknown> = {}) => ({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.MEDIA,
            title: 'Banner khai trương',
            attachment: {
                key: 'knowledge-media/ws/kb/b.png',
                mime: 'image/png',
                completedUrl: 'https://s3/b.png',
                cdnUrl: 'https://cdn/b.png',
            },
            knowledgeBase: { id: 'kb-1' },
            ...extra,
        });
        const ingest = () =>
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );

        beforeEach(() => {
            httpPost.mockReturnValue(
                of({ data: { data: { description: 'A red banner.' } } })
            );
        });

        it('sends the public file and its address to the media index', async () => {
            findOneById.mockResolvedValue(media());
            findByKnowledgeItem.mockResolvedValue([
                { chatbot: { id: 'cb-1' } },
            ]);

            await ingest();

            expect(getItemBuffer).toHaveBeenCalledWith(
                'knowledge-media/ws/kb/b.png',
                { access: ENUM_AWS_S3_ACCESSIBILITY.PUBLIC }
            );
            const [url, form, config] = httpPost.mock.calls[0];
            expect(url).toBe('http://ai.example.test/api/rag/ingest/media');
            // A PDF's picture pages are read by the vision model: slower.
            expect(config.timeout).toBe(RAG_INGEST_MEDIA_HTTP_TIMEOUT_MS);
            const body = form.getBuffer().toString();
            expect(body).toContain('name="url"\r\n\r\nhttps://cdn/b.png');
            expect(body).toContain('name="chatbot_ids"\r\n\r\ncb-1');
            expect(body).not.toContain('name="description"');
            expect(body).toContain('name="sendable"\r\n\r\ntrue');
        });

        it('only reads an image whose owner turned sending off', async () => {
            findOneById.mockResolvedValue(
                media({ metadata: { sendable: false } })
            );

            await ingest();

            const form = httpPost.mock.calls[0][1];
            expect(form.getBuffer().toString()).toContain(
                'name="sendable"\r\n\r\nfalse'
            );
        });

        it('keeps the description apps/ai wrote on the item', async () => {
            findOneById.mockResolvedValue(media());

            await ingest();

            expect(updateStatus).toHaveBeenLastCalledWith(
                'item-1',
                expect.objectContaining({
                    status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                    content: 'A red banner.',
                })
            );
        });

        it("sends the owner's own description instead of asking for one", async () => {
            findOneById.mockResolvedValue(media({ content: 'Áo thun trắng' }));

            await ingest();

            const form = httpPost.mock.calls[0][1];
            expect(form.getBuffer().toString()).toContain(
                'name="description"\r\n\r\nÁo thun trắng'
            );
        });
    });

    // A PDF File the owner lets the agent send (a menu, a price list).
    describe('sendable FILE items', () => {
        const pdf = (metadata: Record<string, unknown> = {}) => ({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE,
            title: 'Thực đơn',
            content: 'Menu quán, có giá',
            attachment: {
                key: 'knowledge-items/ws-1/kb-1/1700000000000-thuc-don.pdf',
                mime: 'application/pdf',
            },
            metadata: { fileName: 'thuc-don.pdf', ...metadata },
            knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
        });
        const ingest = () =>
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );

        beforeEach(() => {
            putItem.mockResolvedValue({
                key: 'knowledge-media/ws-1/kb-1/uuid/thuc-don.pdf',
                completedUrl: 'https://s3/thuc-don.pdf',
                cdnUrl: 'https://cdn/thuc-don.pdf',
            });
            httpPost.mockReturnValue(
                of({ data: { data: { description: 'Menu', chunk_count: 3 } } })
            );
        });

        it('puts a public copy and sends it to the media index', async () => {
            findOneById.mockResolvedValue(pdf({ sendable: true }));

            await ingest();

            const [file, options] = putItem.mock.calls[0];
            expect(file.key).toMatch(
                /^knowledge-media\/ws-1\/kb-1\/[^/]+\/thuc-don\.pdf$/
            );
            expect(file.mime).toBe('application/pdf');
            expect(options).toEqual({
                access: ENUM_AWS_S3_ACCESSIBILITY.PUBLIC,
            });
            const [url, form] = httpPost.mock.calls[0];
            expect(url).toBe('http://ai.example.test/api/rag/ingest/media');
            const body = form.getBuffer().toString();
            expect(body).toContain(
                'name="url"\r\n\r\nhttps://cdn/thuc-don.pdf'
            );
            expect(body).toContain(
                'name="description"\r\n\r\nMenu quán, có giá'
            );
        });

        it('keeps the copy on the item and leaves its description alone', async () => {
            findOneById.mockResolvedValue(pdf({ sendable: true }));

            await ingest();

            const done = updateStatus.mock.calls.at(-1)[1];
            expect(done.status).toBe(ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED);
            expect(done.content).toBeUndefined();
            expect(done.metadata).toEqual(
                expect.objectContaining({
                    sendable: true,
                    sendKey: 'knowledge-media/ws-1/kb-1/uuid/thuc-don.pdf',
                    sendUrl: 'https://cdn/thuc-don.pdf',
                    chunkCount: 3,
                })
            );
        });

        it('reuses the public copy it already made', async () => {
            findOneById.mockResolvedValue(
                pdf({
                    sendable: true,
                    sendKey: 'knowledge-media/old/thuc-don.pdf',
                    sendUrl: 'https://cdn/old/thuc-don.pdf',
                })
            );

            await ingest();

            expect(putItem).not.toHaveBeenCalled();
            expect(httpPost.mock.calls[0][1].getBuffer().toString()).toContain(
                'name="url"\r\n\r\nhttps://cdn/old/thuc-don.pdf'
            );
        });

        it('takes the copy and its media row away once sending is off', async () => {
            findOneById.mockResolvedValue(
                pdf({
                    sendable: false,
                    sendKey: 'knowledge-media/old/thuc-don.pdf',
                    sendUrl: 'https://cdn/old/thuc-don.pdf',
                })
            );

            await ingest();

            expect(deleteItem).toHaveBeenCalledWith(
                'knowledge-media/old/thuc-don.pdf',
                { access: ENUM_AWS_S3_ACCESSIBILITY.PUBLIC }
            );
            expect(httpDelete).toHaveBeenCalledWith(
                'http://ai.example.test/api/rag/documents/by-item/item-1',
                expect.any(Object)
            );
            expect(httpPost.mock.calls[0][0]).toBe(
                'http://ai.example.test/api/rag/ingest/upload'
            );
            const done = updateStatus.mock.calls.at(-1)[1];
            expect(done.metadata.sendKey).toBeUndefined();
            expect(done.metadata.sendUrl).toBeUndefined();
        });

        it('reads a File that was never sendable as before', async () => {
            findOneById.mockResolvedValue(pdf());

            await ingest();

            expect(putItem).not.toHaveBeenCalled();
            expect(httpDelete).not.toHaveBeenCalled();
            expect(httpPost.mock.calls[0][0]).toBe(
                'http://ai.example.test/api/rag/ingest/upload'
            );
        });
    });

    it('dispatches reindex-links with timeout, auth, and chatbot IDs', async () => {
        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS,
                knowledgeItemId: 'item-1',
                chatbotIds: ['cb-1'],
            } as any,
            0
        );

        expect(httpPatch).toHaveBeenCalledWith(
            'http://ai.example.test/api/rag/documents/by-item/item-1/chatbots',
            { chatbot_ids: ['cb-1'] },
            {
                timeout: RAG_INGEST_HTTP_TIMEOUT_MS,
                headers: {
                    Authorization: 'Bearer gcp-id-token',
                    'X-Internal-Token': 'internal-token',
                    'Content-Type': 'application/json',
                },
            }
        );
    });

    it('dispatches final unlink reindex with an empty chatbot list', async () => {
        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS,
                knowledgeItemId: 'item-1',
                chatbotIds: [],
            } as any,
            0
        );

        expect(httpPatch).toHaveBeenCalledWith(
            'http://ai.example.test/api/rag/documents/by-item/item-1/chatbots',
            { chatbot_ids: [] },
            expect.any(Object)
        );
    });

    it('dispatches delete with timeout and auth headers', async () => {
        await service.handle(
            {
                jobName: ENUM_RAG_INGEST_PROCESS.DELETE,
                knowledgeItemId: 'item-1',
            } as any,
            0
        );

        expect(httpDelete).toHaveBeenCalledWith(
            'http://ai.example.test/api/rag/documents/by-item/item-1',
            {
                timeout: RAG_INGEST_HTTP_TIMEOUT_MS,
                headers: {
                    Authorization: 'Bearer gcp-id-token',
                    'X-Internal-Token': 'internal-token',
                    'Content-Type': 'application/json',
                },
            }
        );
    });

    it.each([
        [ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS, 'patch'],
        [ENUM_RAG_INGEST_PROCESS.DELETE, 'delete'],
    ])('acknowledges permanent %s failures', async (jobName, method) => {
        const error = Object.assign(new Error('bad request'), {
            response: { status: 400 },
        });
        const request = method === 'patch' ? httpPatch : httpDelete;
        request.mockReturnValue(throwError(() => error));

        await expect(
            service.handle(
                {
                    jobName,
                    knowledgeItemId: 'item-1',
                    ...(jobName === ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS
                        ? { chatbotIds: ['cb-1'] }
                        : {}),
                } as any,
                0
            )
        ).resolves.toBeUndefined();
    });

    it.each([
        [ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS, 'patch'],
        [ENUM_RAG_INGEST_PROCESS.DELETE, 'delete'],
    ])(
        'throws transient %s failures for Cloud Tasks retry',
        async (jobName, method) => {
            const error = Object.assign(new Error('AI unavailable'), {
                response: { status: 503 },
            });
            const request = method === 'patch' ? httpPatch : httpDelete;
            request.mockReturnValue(throwError(() => error));

            await expect(
                service.handle(
                    {
                        jobName,
                        knowledgeItemId: 'item-1',
                        ...(jobName === ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS
                            ? { chatbotIds: ['cb-1'] }
                            : {}),
                    } as any,
                    0
                )
            ).rejects.toBe(error);
        }
    );

    it('acknowledges permanent ingest failures without throwing', async () => {
        const error = Object.assign(new Error('bad document'), {
            response: { status: 400 },
        });
        httpPost.mockReturnValue(throwError(() => error));

        await expect(
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            )
        ).resolves.toBeUndefined();
        expect(updateStatus).toHaveBeenLastCalledWith('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            errorMessage: 'bad document',
        });
    });

    it('throws transient ingest failures before the final retry', async () => {
        const error = Object.assign(new Error('AI unavailable'), {
            response: { status: 503 },
        });
        httpPost.mockReturnValue(throwError(() => error));

        await expect(
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                RAG_INGEST_MAX_ATTEMPTS - 2
            )
        ).rejects.toBe(error);
        expect(updateStatus).not.toHaveBeenLastCalledWith('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            errorMessage: 'AI unavailable',
        });
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });

    // #170: rethrowing here let Cloud Tasks retry far past the limit
    // ("attempt=12/3"). The final attempt is acknowledged instead.
    it('marks the item failed, captures Sentry and stops retrying on the final retry', async () => {
        const error = Object.assign(new Error('AI unavailable'), {
            response: { status: 503 },
        });
        httpPost.mockReturnValue(throwError(() => error));

        await expect(
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                RAG_INGEST_MAX_ATTEMPTS - 1
            )
        ).resolves.toBeUndefined();
        expect(updateStatus).toHaveBeenLastCalledWith('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            errorMessage: 'AI unavailable',
        });
        expect(Sentry.captureException).toHaveBeenCalledWith(error, {
            tags: {
                queue: RAG_INGEST_SENTRY_QUEUE,
                knowledge_item_id: 'item-1',
            },
        });
    });

    it('acknowledges a delivery that arrives past the retry limit', async () => {
        httpPost.mockReturnValue(
            throwError(() =>
                Object.assign(new Error('AI unavailable'), {
                    response: { status: 503 },
                })
            )
        );

        await expect(
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                RAG_INGEST_MAX_ATTEMPTS + 8
            )
        ).resolves.toBeUndefined();
    });

    it('fails a FILE item with no attachment once, without retrying', async () => {
        findOneById.mockResolvedValue({
            id: 'item-1',
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.FILE,
            attachment: null,
            knowledgeBase: { id: 'kb-1' },
        });

        await expect(
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            )
        ).resolves.toBeUndefined();
        expect(updateStatus).toHaveBeenLastCalledWith(
            'item-1',
            expect.objectContaining({
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            })
        );
    });

    it('stops retrying a delete on the final retry', async () => {
        httpDelete.mockReturnValue(
            throwError(() =>
                Object.assign(new Error('AI unavailable'), {
                    response: { status: 503 },
                })
            )
        );

        await expect(
            service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.DELETE,
                    knowledgeItemId: 'item-1',
                } as any,
                RAG_INGEST_MAX_ATTEMPTS - 1
            )
        ).resolves.toBeUndefined();
    });

    it('preserves the former BullMQ Sentry queue tag literal', () => {
        expect(RAG_INGEST_SENTRY_QUEUE).toBe('RAG_INGEST_QUEUE');
    });

    // The owner is told when knowledge fails, so a broken item is not silent.
    describe('failure notifications', () => {
        const failWith = (status: number, message = 'boom') =>
            throwError(() =>
                Object.assign(new Error(message), { response: { status } })
            );

        it('notifies on a permanent ingest failure', async () => {
            httpPost.mockReturnValue(failWith(400, 'bad document'));
            await service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );
            expect(notifyFailed).toHaveBeenCalledWith(
                'item-1',
                ENUM_KNOWLEDGE_FAILURE_KIND.INGEST
            );
        });

        it('notifies on the final ingest retry only', async () => {
            httpPost.mockReturnValue(failWith(503));
            const job = {
                jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
                knowledgeItemId: 'item-1',
            } as any;
            await expect(service.handle(job, 0)).rejects.toBeDefined();
            expect(notifyFailed).not.toHaveBeenCalled();
            await expect(
                service.handle(job, RAG_INGEST_MAX_ATTEMPTS - 1)
            ).resolves.toBeUndefined();
            expect(notifyFailed).toHaveBeenCalledWith(
                'item-1',
                ENUM_KNOWLEDGE_FAILURE_KIND.INGEST
            );
        });

        it('notifies when a link sync fails permanently', async () => {
            httpPatch.mockReturnValue(failWith(400));
            await service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS,
                    knowledgeItemId: 'item-1',
                    chatbotIds: ['cb-1'],
                } as any,
                0
            );
            expect(notifyFailed).toHaveBeenCalledWith(
                'item-1',
                ENUM_KNOWLEDGE_FAILURE_KIND.LINK_SYNC
            );
        });

        it('notifies when a link sync still fails on the final retry', async () => {
            httpPatch.mockReturnValue(failWith(503));
            const job = {
                jobName: ENUM_RAG_INGEST_PROCESS.REINDEX_LINKS,
                knowledgeItemId: 'item-1',
                chatbotIds: ['cb-1'],
            } as any;
            await expect(service.handle(job, 0)).rejects.toBeDefined();
            expect(notifyFailed).not.toHaveBeenCalled();
            await expect(
                service.handle(job, RAG_INGEST_MAX_ATTEMPTS - 1)
            ).resolves.toBeUndefined();
            expect(notifyFailed).toHaveBeenCalledWith(
                'item-1',
                ENUM_KNOWLEDGE_FAILURE_KIND.LINK_SYNC
            );
        });

        it('does not notify when deleting a removed item fails', async () => {
            httpDelete.mockReturnValue(failWith(400));
            await service.handle(
                {
                    jobName: ENUM_RAG_INGEST_PROCESS.DELETE,
                    knowledgeItemId: 'item-1',
                } as any,
                0
            );
            expect(notifyFailed).not.toHaveBeenCalled();
        });
    });

    // #250: embedding a knowledge document is metered against the workspace.
    describe('usage meter', () => {
        const meter = { check: jest.fn(), record: jest.fn() };
        const ingestDto = {
            jobName: ENUM_RAG_INGEST_PROCESS.INGEST,
            knowledgeItemId: 'item-1',
        } as any;

        beforeEach(() => {
            meter.record.mockResolvedValue(undefined);
            findOneById.mockResolvedValue({
                id: 'item-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
                content: 'content',
                title: 'Title',
                knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
            });
            service = new KnowledgeIngestTaskService(
                { findOneById, updateStatus } as any,
                { findByKnowledgeItem } as any,
                { getItemBuffer } as any,
                { post: httpPost, patch: httpPatch, delete: httpDelete } as any,
                configService as any,
                { notifyFailed } as any,
                { isOverLimit } as any,
                meter as any
            );
        });

        it('records the embedding tokens apps/ai reports', async () => {
            meter.check.mockResolvedValue({ allowed: true });
            httpPost.mockReturnValue(
                of({
                    data: {
                        data: {
                            chunk_count: 2,
                            embedding_model: 'google/gemini-embedding-001',
                            usage: {
                                input_tokens: 900,
                                output_tokens: 0,
                                total_tokens: 900,
                            },
                        },
                    },
                })
            );

            await service.handle(ingestDto, 0);

            expect(findOneById).toHaveBeenCalledWith('item-1', {
                populate: ['knowledgeBase'],
            });
            expect(meter.check).toHaveBeenCalledWith('ws-1');
            expect(meter.record).toHaveBeenCalledWith({
                workspaceId: 'ws-1',
                usage: { inputTokens: 900, outputTokens: 0, totalTokens: 900 },
                source: ENUM_AI_USAGE_SOURCE.KNOWLEDGE_INGEST,
                model: 'google/gemini-embedding-001',
            });
        });

        it("records a media item's vision tokens at the vision model, apart from embedding", async () => {
            meter.check.mockResolvedValue({ allowed: true });
            findOneById.mockResolvedValue({
                id: 'item-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.MEDIA,
                title: 'Banner',
                attachment: {
                    key: 'knowledge-media/ws/kb/b.png',
                    mime: 'image/png',
                    cdnUrl: 'https://cdn/b.png',
                },
                knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
            });
            getItemBuffer.mockResolvedValue(Buffer.from('png'));
            httpPost.mockReturnValue(
                of({
                    data: {
                        data: {
                            description: 'A red banner.',
                            embedding_model: 'google/gemini-embedding-001',
                            usage: {
                                input_tokens: 7,
                                output_tokens: 0,
                                total_tokens: 7,
                            },
                            vision_model: 'google/gemini-2.5-flash',
                            vision_usage: {
                                input_tokens: 1000,
                                output_tokens: 250,
                                total_tokens: 1250,
                            },
                        },
                    },
                })
            );

            await service.handle(ingestDto, 0);

            expect(meter.record).toHaveBeenCalledTimes(2);
            expect(meter.record).toHaveBeenCalledWith({
                workspaceId: 'ws-1',
                usage: { inputTokens: 7, outputTokens: 0, totalTokens: 7 },
                source: ENUM_AI_USAGE_SOURCE.KNOWLEDGE_INGEST,
                model: 'google/gemini-embedding-001',
            });
            expect(meter.record).toHaveBeenCalledWith({
                workspaceId: 'ws-1',
                usage: {
                    inputTokens: 1000,
                    outputTokens: 250,
                    totalTokens: 1250,
                },
                source: ENUM_AI_USAGE_SOURCE.KNOWLEDGE_INGEST,
                model: 'google/gemini-2.5-flash',
            });
        });

        it('charges every website page read to the plan', async () => {
            meter.check.mockResolvedValue({ allowed: true });
            findOneById.mockResolvedValue({
                id: 'item-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
                content: 'https://example.test',
                title: 'Shop',
                knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
            });
            httpPost.mockReturnValue(
                of({ data: { data: { chunk_count: 4, pages_crawled: 3 } } })
            );

            await service.handle(ingestDto, 0);

            // 7,000 tokens a page: the price itself, so a re-price fails here.
            const tokens = 3 * 7000;
            expect(meter.record).toHaveBeenCalledWith({
                workspaceId: 'ws-1',
                usage: {
                    inputTokens: tokens,
                    outputTokens: 0,
                    totalTokens: tokens,
                },
                source: ENUM_AI_USAGE_SOURCE.KNOWLEDGE_INGEST,
                model: 'web-crawl',
            });
        });

        it('still completes the item when recording the usage fails', async () => {
            meter.check.mockResolvedValue({ allowed: true });
            meter.record.mockRejectedValue(new Error('db down'));
            httpPost.mockReturnValue(
                of({
                    data: {
                        data: {
                            chunk_count: 2,
                            usage: {
                                input_tokens: 9,
                                output_tokens: 0,
                                total_tokens: 9,
                            },
                        },
                    },
                })
            );

            await expect(service.handle(ingestDto, 0)).resolves.toBeUndefined();

            expect(updateStatus).toHaveBeenLastCalledWith(
                'item-1',
                expect.objectContaining({
                    status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
                })
            );
        });

        describe('website pages the budget can pay for', () => {
            beforeEach(() => {
                findOneById.mockResolvedValue({
                    id: 'item-1',
                    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
                    content: 'https://example.test',
                    title: 'Shop',
                    metadata: { maxPages: 50 },
                    knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
                });
                httpPost.mockReturnValue(
                    of({ data: { data: { chunk_count: 1, pages_crawled: 1 } } })
                );
            });

            it('reads no more pages than the tokens left cover', async () => {
                meter.check.mockResolvedValue({
                    allowed: true,
                    remaining: 20_000,
                });

                await service.handle(ingestDto, 0);

                expect(httpPost).toHaveBeenCalledWith(
                    expect.stringContaining('/api/rag/ingest/url'),
                    expect.objectContaining({ max_pages: 2 }),
                    expect.anything()
                );
            });

            it("keeps the owner's page count when the meter does not say what is left", async () => {
                meter.check.mockResolvedValue({ allowed: true });

                await service.handle(ingestDto, 0);

                expect(httpPost).toHaveBeenCalledWith(
                    expect.stringContaining('/api/rag/ingest/url'),
                    expect.objectContaining({ max_pages: 50 }),
                    expect.anything()
                );
            });

            it('reads a shared Google file with tokens for less than one page, since it is not crawled', async () => {
                findOneById.mockResolvedValue({
                    id: 'item-1',
                    type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.URL,
                    content:
                        'https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7d/edit',
                    title: 'Bảng giá',
                    metadata: {},
                    knowledgeBase: { id: 'kb-1', workspace: { id: 'ws-1' } },
                });
                meter.check.mockResolvedValue({
                    allowed: true,
                    remaining: 5_000,
                });

                await service.handle(ingestDto, 0);

                expect(httpPost).toHaveBeenCalledWith(
                    expect.stringContaining('/api/rag/ingest/url'),
                    expect.anything(),
                    expect.anything()
                );
            });

            it('fails the item when the tokens left cannot pay for one page', async () => {
                meter.check.mockResolvedValue({
                    allowed: true,
                    remaining: 6_999,
                });

                await service.handle(ingestDto, 0);

                expect(httpPost).not.toHaveBeenCalled();
                expect(updateStatus).toHaveBeenCalledWith('item-1', {
                    status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
                    errorMessage: RAG_INGEST_NO_TOKENS_ERROR,
                });
            });
        });

        it('fails the item with a message the owner can act on when the workspace is out of tokens', async () => {
            meter.check.mockResolvedValue({
                allowed: false,
                reason: 'QUOTA_EXHAUSTED',
            });

            await expect(service.handle(ingestDto, 0)).resolves.toBeUndefined();

            expect(httpPost).not.toHaveBeenCalled();
            expect(meter.record).not.toHaveBeenCalled();
            expect(updateStatus).toHaveBeenCalledTimes(1);
            expect(updateStatus).toHaveBeenCalledWith('item-1', {
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
                errorMessage: RAG_INGEST_NO_TOKENS_ERROR,
            });
            expect(notifyFailed).toHaveBeenCalledWith(
                'item-1',
                ENUM_KNOWLEDGE_FAILURE_KIND.INGEST
            );
        });
    });
});
