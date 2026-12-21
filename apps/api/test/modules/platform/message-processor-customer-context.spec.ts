import { ValidationPipe } from '@nestjs/common';
import { REQUEST_VALIDATION_PIPE_OPTIONS } from '../../../src/common/request/constants/request.constant';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { ENUM_CONVERSATION_STATUS } from '../../../src/modules/conversation/enums/conversation.enum';
import { PocSystemController } from '../../../src/modules/platform/controllers/poc.system.controller';
import { MessageProcessorService } from '../../../src/modules/platform/services/message-processor.service';
import { PlatformWebhookEvent } from '../../../src/modules/platform/interfaces/platform-adapter.interface';

jest.mock('../../../src/common/utils/fetch-as-base64.util', () => ({
    fetchAsBase64: jest.fn(async (url: string) => `base64:${url}`),
}));

describe('MessageProcessorService — threads customer_id + contact_point_id into the debounced reply job (#174)', () => {
    let processor: MessageProcessorService;

    const accountService = { findOne: jest.fn() };
    const conversationService = {
        findOrCreate: jest.fn(),
        updateSenderProfile: jest.fn(),
        touchLastMessage: jest.fn(),
        reopenIfResolved: jest.fn().mockResolvedValue(undefined),
        updateStatus: jest.fn(),
        detectHandoffKeywords: jest.fn(() => false),
        triggerHandoff: jest.fn(),
        recordFallback: jest.fn(),
        resetFallbackCount: jest.fn(),
    };
    const messageRepository = {
        // The saved inbound row; its id travels with the burst.
        upsertByExternalId: jest.fn().mockResolvedValue({ id: 'm-in' }),
        // The customer has written before, so a fresh stamp is respected.
        findLatestInbound: jest.fn().mockResolvedValue({ id: 'm-older' }),
        insertPendingOutbound: jest.fn(),
        markOutboundSent: jest.fn(),
        markOutboundFailed: jest.fn(),
    };
    const adapterMessaging = {
        sendMessage: jest.fn(),
        fetchSenderProfile: jest.fn(),
        markRead: jest.fn(),
        sendTyping: jest.fn(),
    };
    const registry = {
        get: jest.fn(() => ({ messaging: adapterMessaging })),
    };
    const customerService = {
        resolveContactPoint: jest.fn(),
        updateContactPointProfile: jest.fn(),
        fillCustomerNameIfEmpty: jest.fn(),
    };
    // #170: the processor fire-and-forget schedules the tag classifier.
    const customerTagClassifierService = {
        scheduleAfterMessage: jest.fn().mockResolvedValue(undefined),
    };
    // The AI reply runs in a debounced job; process() only schedules it
    // and threads the customer context through.
    const messageDebounceService = {
        schedule: jest.fn().mockResolvedValue(undefined),
    };
    const chatbotAIService = {
        deleteSession: jest.fn().mockResolvedValue(undefined),
    };
    const lease = {
        bump: jest.fn().mockResolvedValue(1),
        current: jest.fn().mockResolvedValue(0),
        isCurrent: jest.fn().mockResolvedValue(true),
    };

    const baseEvent: PlatformWebhookEvent = {
        kind: 'message',
        accountKey: 'page-external-1',
        senderId: 'sender-fb-1',
        recipientId: 'page-external-1',
        text: 'Hello',
        externalMessageId: 'msg-1',
        timestamp: new Date('2026-06-15T12:00:00Z'),
        raw: {},
    };

    const accountFixture = {
        id: 'account-1',
        externalId: 'page-external-1',
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        chatbot: {
            id: 'chatbot-1',
            workspace: { id: 'workspace-1' },
            handoffKeywords: [],
            handoffFallbackThreshold: 3,
            handoffMessage: null,
            fallbackMessage: null,
            autoRead: false,
            typingIndicator: false,
        },
    };

    beforeEach(() => {
        jest.clearAllMocks();
        const mockModuleRef = { get: jest.fn(() => conversationService) };
        processor = new MessageProcessorService(
            accountService as any,
            messageRepository as any,
            registry as any,
            customerService as any,
            customerTagClassifierService as any,
            messageDebounceService as any,
            {
                dispatch: jest.fn().mockResolvedValue(false),
                register: jest.fn(),
            } as any,
            mockModuleRef as any,
            chatbotAIService as any,
            lease as any,
            { claim: jest.fn().mockResolvedValue(true) } as any,
            {} as any,
            { scheduleCheck: jest.fn().mockResolvedValue(undefined) } as any,
            {
                get: jest.fn().mockResolvedValue(undefined),
                remember: jest.fn(),
            } as any
        );
        processor.onModuleInit();

        accountService.findOne.mockResolvedValue(accountFixture);
        conversationService.recordFallback.mockResolvedValue({
            triggered: false,
            conversation: { id: 'conv-existing' },
        });
        adapterMessaging.fetchSenderProfile.mockResolvedValue({
            id: 'sender-fb-1',
            name: 'Alice',
            avatar: null,
        });
    });

    it('passes the resolved customerId AND contactPoint.id through to the debounced reply job', async () => {
        customerService.resolveContactPoint.mockResolvedValue({
            contactPoint: { id: 'cp-42', customer: { id: 'cust-42' } },
            customerId: 'cust-42',
            created: false,
        });
        conversationService.findOrCreate.mockResolvedValue({
            id: 'conv-existing',
            status: ENUM_CONVERSATION_STATUS.OPEN,
            botEnabled: true,
            senderId: 'sender-fb-1',
            senderName: null,
            senderAvatar: null,
            senderProfileFetchedAt: new Date(), // fresh — skip profile fetch
            contactPoint: { id: 'cp-42' },
            fallbackCount: 0,
        });

        await processor.process(baseEvent);

        expect(messageDebounceService.schedule).toHaveBeenCalledTimes(1);
        // schedule(conversationId, senderId, customerId, contactPointId, text, messageId)
        expect(messageDebounceService.schedule).toHaveBeenCalledWith(
            'conv-existing',
            'sender-fb-1',
            'cust-42',
            'cp-42',
            'Hello',
            'm-in'
        );
    });

    it('threads the freshly-created customerId on a never-seen sender (created=true path)', async () => {
        customerService.resolveContactPoint.mockResolvedValue({
            contactPoint: { id: 'cp-new', customer: { id: 'cust-new' } },
            customerId: 'cust-new',
            created: true,
        });
        conversationService.findOrCreate.mockResolvedValue({
            id: 'conv-new',
            status: ENUM_CONVERSATION_STATUS.OPEN,
            botEnabled: true,
            senderId: 'sender-fb-1',
            senderProfileFetchedAt: new Date(),
            contactPoint: { id: 'cp-new' },
            fallbackCount: 0,
        });

        await processor.process(baseEvent);

        const [, , customerId, contactPointId] =
            messageDebounceService.schedule.mock.calls[0];
        expect(customerId).toBe('cust-new');
        expect(contactPointId).toBe('cp-new');
    });

    it('still replies when the workspace is at its customer limit, recording no customer', async () => {
        customerService.resolveContactPoint.mockResolvedValue({
            contactPoint: null,
            customerId: null,
            created: false,
        });
        conversationService.findOrCreate.mockResolvedValue({
            id: 'conv-capped',
            status: ENUM_CONVERSATION_STATUS.OPEN,
            botEnabled: true,
            senderId: 'sender-fb-1',
            senderProfileFetchedAt: null, // stale: the profile fetch runs
            contactPoint: null,
            fallbackCount: 0,
        });
        registry.get.mockReturnValueOnce({
            messaging: adapterMessaging,
            fetchSenderProfile: adapterMessaging.fetchSenderProfile,
        } as any);

        await processor.process(baseEvent);

        expect(conversationService.findOrCreate).toHaveBeenCalledWith(
            expect.objectContaining({ contactPointId: undefined })
        );
        expect(conversationService.updateSenderProfile).toHaveBeenCalled();
        expect(
            customerService.updateContactPointProfile
        ).not.toHaveBeenCalled();
        expect(customerService.fillCustomerNameIfEmpty).not.toHaveBeenCalled();
        // The edge echoes this no-customer shape to /poc/reply; the flag-ON
        // test below validates that body against PocReplyDto.
        expect(messageDebounceService.schedule).toHaveBeenCalledWith(
            'conv-capped',
            'sender-fb-1',
            null,
            undefined,
            'Hello',
            'm-in'
        );
    });

    // A reply turn ending with nothing to send checks the lease before its
    // fallback line: the message must count as newer from the moment it is
    // received, not only once the slower steps after it are done.
    it('bumps the generation lease before fetching the profile and saving the message', async () => {
        await processor.process(baseEvent);

        expect(lease.bump).toHaveBeenCalledTimes(1);
        expect(lease.bump.mock.invocationCallOrder[0]).toBeLessThan(
            messageRepository.upsertByExternalId.mock.invocationCallOrder[0]
        );
    });

    describe('POC_EDGE_DEBOUNCE_URL flag ON — routes to the edge Worker instead of the in-process debounce', () => {
        const originalEnv = process.env.POC_EDGE_DEBOUNCE_URL;
        const originalSecret = process.env.POC_EDGE_INTERNAL_SECRET;
        const originalFetch = global.fetch;

        afterEach(() => {
            if (originalEnv === undefined) {
                delete process.env.POC_EDGE_DEBOUNCE_URL;
            } else {
                process.env.POC_EDGE_DEBOUNCE_URL = originalEnv;
            }
            if (originalSecret === undefined) {
                delete process.env.POC_EDGE_INTERNAL_SECRET;
            } else {
                process.env.POC_EDGE_INTERNAL_SECRET = originalSecret;
            }
            global.fetch = originalFetch;
        });

        const givenAnOpenConversation = () => {
            customerService.resolveContactPoint.mockResolvedValue({
                contactPoint: { id: 'cp-42', customer: { id: 'cust-42' } },
                customerId: 'cust-42',
                created: false,
            });
            conversationService.findOrCreate.mockResolvedValue({
                id: 'conv-existing',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: true,
                senderId: 'sender-fb-1',
                senderName: null,
                senderAvatar: null,
                senderProfileFetchedAt: new Date(), // fresh, skip profile fetch
                contactPoint: { id: 'cp-42' },
                fallbackCount: 0,
            });
        };

        // A refused or failed hand-off used to be swallowed: the message was
        // saved, the typing indicator started, and the bot never replied.
        it.each([
            [
                'the edge refuses the call (403)',
                () =>
                    jest.fn().mockResolvedValue({
                        ok: false,
                        status: 403,
                    } as Response),
            ],
            [
                'the edge is unreachable',
                () => jest.fn().mockRejectedValue(new Error('fetch failed')),
            ],
        ])(
            'falls back to the in-process debounce when %s',
            async (_case, makeFetch) => {
                process.env.POC_EDGE_DEBOUNCE_URL = 'https://edge.test';
                global.fetch = makeFetch() as any;
                givenAnOpenConversation();

                await processor.process(baseEvent);

                expect(messageDebounceService.schedule).toHaveBeenCalledWith(
                    'conv-existing',
                    'sender-fb-1',
                    'cust-42',
                    'cp-42',
                    'Hello',
                    'm-in'
                );
            }
        );

        it('bumps the generation lease and POSTs the debounce payload to the edge Worker', async () => {
            process.env.POC_EDGE_DEBOUNCE_URL = 'https://edge.test';
            process.env.POC_EDGE_INTERNAL_SECRET = 'top-secret';
            const fetchMock = jest
                .fn()
                .mockResolvedValue({ ok: true } as Response);
            global.fetch = fetchMock as any;

            givenAnOpenConversation();

            await processor.process(baseEvent);

            expect(messageDebounceService.schedule).not.toHaveBeenCalled();
            expect(lease.bump).toHaveBeenCalledWith('conv-existing');
            expect(fetchMock).toHaveBeenCalledWith(
                'https://edge.test/internal/debounce',
                expect.objectContaining({
                    method: 'POST',
                    headers: expect.objectContaining({
                        'x-internal-secret': 'top-secret',
                    }),
                    body: JSON.stringify({
                        conversationId: 'conv-existing',
                        senderId: 'sender-fb-1',
                        customerId: 'cust-42',
                        contactPointId: 'cp-42',
                        text: 'Hello',
                        messageId: 'm-in',
                    }),
                })
            );
        });

        it('sends a body /poc/reply accepts when the sender has no recorded customer (#600)', async () => {
            process.env.POC_EDGE_DEBOUNCE_URL = 'https://edge.test';

            const fetchMock = jest.fn<
                Promise<Response>,
                [RequestInfo | URL, RequestInit?]
            >(() => Promise.resolve(new Response(null, { status: 200 })));

            global.fetch = fetchMock;

            // Workspace at its customer limit: resolveContactPoint records
            // neither a Customer nor a ContactPoint, and the turn must still
            // reach the edge (and the customer).
            customerService.resolveContactPoint.mockResolvedValue({
                contactPoint: null,
                customerId: null,
                created: false,
            });
            conversationService.findOrCreate.mockResolvedValue({
                id: 'conv-capped',
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: true,
                senderId: 'sender-fb-1',
                senderProfileFetchedAt: new Date(),
                contactPoint: null,
                fallbackCount: 0,
            });

            await processor.process(baseEvent);

            const init = fetchMock.mock.calls[0][1];
            const body = init?.body;

            if (typeof body !== 'string') {
                throw new Error('edge debounce body is not a JSON string');
            }

            const job = JSON.parse(body);
            expect(job).toMatchObject({ customerId: null });
            expect(job).not.toHaveProperty('contactPointId');

            // ConversationDebounceDO echoes the job to /poc/reply, turning
            // `text`/`messageId` into the burst arrays. That body must pass
            // the pipe the controller runs, or the reply dies with a 422.
            const replyBody = {
                conversationId: job.conversationId,
                senderId: job.senderId,
                customerId: job.customerId,
                texts: [job.text],
                messageIds: [job.messageId],
            };

            const metatype = Reflect.getMetadata(
                'design:paramtypes',
                PocSystemController.prototype,
                'reply'
            )[0];

            const dto = await new ValidationPipe(
                REQUEST_VALIDATION_PIPE_OPTIONS
            ).transform(replyBody, { type: 'body', metatype });

            expect(dto.customerId).toBeNull();
            expect(dto.contactPointId).toBeUndefined();
        });
    });
});
