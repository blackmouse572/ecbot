import { of, throwError } from 'rxjs';
import * as Sentry from '@sentry/nestjs';
import { ENUM_CONVERSATION_STATUS } from '../../../src/modules/conversation/enums/conversation.enum';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
} from '../../../src/modules/conversation/enums/message.enum';
import {
    CUSTOMER_TAG_CLASSIFIER_MAX_ATTEMPTS,
    CUSTOMER_TAG_CLASSIFIER_SENTRY_QUEUE,
    ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS,
} from '../../../src/modules/customer/constants/customer-tag-classifier.constant';
import { ENUM_AI_USAGE_SOURCE } from '../../../src/app/ai-usage-meter.interface';
import { CustomerTagClassifierTaskService } from '../../../src/modules/customer/services/customer-tag-classifier-task.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));
jest.mock('@app/common/utils/gcp-id-token.util', () => ({
    getInternalAuthHeader: jest
        .fn()
        .mockResolvedValue({ Authorization: 'Bearer gcp-id-token' }),
}));

describe('CustomerTagClassifierTaskService (#170 — Cloud Tasks handler)', () => {
    let service: CustomerTagClassifierTaskService;

    const conversationRepository = { findOneById: jest.fn() };
    const messageRepository = {
        findByConversation: jest.fn(),
        findByConversationSince: jest.fn(),
        findLatestInbound: jest.fn(),
    };
    const customerRepository = { updateEntity: jest.fn() };
    const customerTagService = { findAllByWorkspace: jest.fn() };
    const customerTagAssignmentService = {
        listByCustomer: jest.fn(),
        apply: jest.fn(),
        remove: jest.fn(),
    };
    const classifierService = {
        buildSnapshotKeyFor: jest.fn(
            (date: Date | undefined, status: string) =>
                `${date ? date.toISOString() : 'null'}:${status}`
        ),
    };
    const marketingSignalService = {
        listProductGroups: jest.fn(),
        apply: jest.fn(),
        listToolCalls: jest.fn(),
        applyPurchases: jest.fn(),
        applyChatSale: jest.fn(),
    };
    const httpService = { post: jest.fn() };
    const configService = {
        get: jest.fn((key: string) =>
            key === 'ai.internalToken' ? 'test-token' : 'http://ai-test'
        ),
    };

    const lastMessageAt = new Date('2026-06-15T12:00:00Z');
    const snapshotKey = `${lastMessageAt.toISOString()}:${ENUM_CONVERSATION_STATUS.RESOLVED}`;

    const dto = () => ({
        jobName: ENUM_CUSTOMER_TAG_CLASSIFIER_PROCESS.CLASSIFY,
        conversationId: 'conv-1',
        snapshotKey,
    });

    const knowledgeGapRepository = { recordAsked: jest.fn() };
    const factService = {
        classifierInput: jest.fn(),
        applyClassifierChanges: jest.fn(),
    };
    const customerService = { fillPhoneIfEmpty: jest.fn() };
    const nudge = { consider: jest.fn() };
    const moduleRef = { get: jest.fn(() => nudge) };

    function liveConversation(overrides: Partial<any> = {}) {
        return {
            id: 'conv-1',
            lastMessageAt,
            status: ENUM_CONVERSATION_STATUS.RESOLVED,
            contactPoint: { customer: { id: 'cust-1' } },
            chatbot: { workspace: { id: 'ws-1' } },
            ...overrides,
        };
    }

    function classifierResponse(body: Record<string, unknown>) {
        return of({ data: { status: 200, msg: 'OK', data: body } });
    }

    beforeEach(() => {
        jest.clearAllMocks();
        configService.get.mockImplementation((key: string) =>
            key === 'ai.internalToken' ? 'test-token' : 'http://ai-test'
        );
        conversationRepository.findOneById.mockResolvedValue(
            liveConversation()
        );
        messageRepository.findByConversation.mockResolvedValue([
            {
                authorType: ENUM_MESSAGE_AUTHOR.USER,
                direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                text: 'Hello',
                dateSent: new Date('2026-06-15T11:55:00Z'),
            },
        ]);
        messageRepository.findLatestInbound.mockResolvedValue({
            dateSent: lastMessageAt,
        });
        customerTagService.findAllByWorkspace.mockResolvedValue([]);
        customerTagAssignmentService.listByCustomer.mockResolvedValue([]);
        marketingSignalService.listProductGroups.mockResolvedValue([]);
        marketingSignalService.apply.mockResolvedValue(0);
        marketingSignalService.listToolCalls.mockResolvedValue([]);
        marketingSignalService.applyPurchases.mockResolvedValue(0);
        marketingSignalService.applyChatSale.mockResolvedValue(0);
        nudge.consider.mockResolvedValue(null);
        factService.classifierInput.mockResolvedValue({
            current_facts: [],
            removed_facts: [],
        });
        factService.applyClassifierChanges.mockResolvedValue(0);
        customerService.fillPhoneIfEmpty.mockResolvedValue(false);
        httpService.post.mockReturnValue(
            classifierResponse({
                tags_to_add: [],
                tags_to_remove: [],
                profile_summary: '',
            })
        );
        service = new CustomerTagClassifierTaskService(
            conversationRepository as any,
            messageRepository as any,
            customerRepository as any,
            customerTagService as any,
            customerTagAssignmentService as any,
            classifierService as any,
            marketingSignalService as any,
            httpService as any,
            configService as any,
            knowledgeGapRepository as any,
            factService as any,
            customerService as any,
            moduleRef as any
        );
    });

    it('hands what it found to the "asked price, didn\'t buy" nudge', async () => {
        const signal = { kind: 'asked_price', message_index: 0 };
        httpService.post.mockReturnValue(
            classifierResponse({
                marketing_signals: [signal],
                followup_hour: 20,
                customer_upset: false,
            })
        );
        marketingSignalService.applyPurchases.mockResolvedValue(1);

        await service.handle(dto() as any, 0);

        expect(nudge.consider).toHaveBeenCalledWith({
            conversationId: 'conv-1',
            customerId: 'cust-1',
            signals: [signal],
            messages: [
                expect.objectContaining({
                    direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                }),
            ],
            followupHour: 20,
            customerUpset: false,
            purchases: 1,
        });
    });

    it('keeps the tags and labels when the nudge fails', async () => {
        nudge.consider.mockRejectedValue(new Error('boom'));

        await expect(service.handle(dto() as any, 0)).resolves.toBeUndefined();
        expect(marketingSignalService.apply).toHaveBeenCalled();
    });

    it('sends the GCP ID token and internal token headers on the classify call', async () => {
        await service.handle(dto() as any, 0);

        const [, , options] = httpService.post.mock.calls[0];
        expect(options.headers).toEqual({
            Authorization: 'Bearer gcp-id-token',
            'X-Internal-Token': 'test-token',
            'Content-Type': 'application/json',
        });
    });

    // The ai side tries its model and then a fallback, 20 s each: the api
    // must wait longer than both, or it gives up on an answer that comes.
    it('waits 90 s for the classify call', async () => {
        await service.handle(dto() as any, 0);

        const [, , options] = httpService.post.mock.calls[0];
        expect(options.timeout).toBe(90_000);
    });

    // #500: marketing signals come back from the same call.
    it('sends the product groups and applies the signals against the messages sent', async () => {
        const sentAt = new Date('2026-06-15T11:55:00Z');
        messageRepository.findByConversation.mockResolvedValue([
            {
                id: 'msg-1',
                authorType: ENUM_MESSAGE_AUTHOR.USER,
                direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                text: 'serum để sau nha',
                dateSent: sentAt,
            },
        ]);
        marketingSignalService.listProductGroups.mockResolvedValue([
            { id: 'pg-serum', name: 'Serum' },
        ]);
        const signals = [
            {
                kind: 'later',
                product_group: 'Serum',
                product_group_id: 'pg-serum',
                defer_days: 60,
                message_index: 0,
                quote: 'serum để sau nha',
            },
        ];
        httpService.post.mockReturnValue(
            classifierResponse({ marketing_signals: signals })
        );

        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.product_groups).toEqual([
            { id: 'pg-serum', name: 'Serum' },
        ]);
        expect(marketingSignalService.listProductGroups).toHaveBeenCalledWith(
            'ws-1'
        );
        expect(marketingSignalService.apply).toHaveBeenCalledWith(
            {
                customerId: 'cust-1',
                workspaceId: 'ws-1',
                conversationId: 'conv-1',
                messages: [{ id: 'msg-1', dateSent: sentAt }],
            },
            signals
        );
    });

    it('applies no signals when an older AI service returns none', async () => {
        await service.handle(dto() as any, 0);

        expect(marketingSignalService.apply).toHaveBeenCalledWith(
            expect.anything(),
            []
        );
    });

    // A booking or order tool call that succeeded moves the customer to
    // Mua 1 lần: the classifier reads the tool calls, the API records it.
    it('sends the tool calls that succeeded and records the purchases read from them', async () => {
        const ranAt = new Date('2026-06-15T11:56:00Z');
        const toolCalls = [
            {
                id: 'inv-1',
                createdAt: ranAt,
                name: 'create_reservation',
                input: '{"partySize":10}',
                output: '{"code":"MOC-WNF5"}',
            },
        ];
        marketingSignalService.listToolCalls.mockResolvedValue(toolCalls);
        const purchases = [
            { tool_call_index: 0, code: 'MOC-WNF5', summary: 'Đặt bàn' },
        ];
        httpService.post.mockReturnValue(classifierResponse({ purchases }));

        await service.handle(dto() as any, 0);

        expect(marketingSignalService.listToolCalls).toHaveBeenCalledWith(
            'conv-1'
        );
        const [, body] = httpService.post.mock.calls[0];
        expect(body.tool_calls).toEqual([
            {
                name: 'create_reservation',
                input: '{"partySize":10}',
                output: '{"code":"MOC-WNF5"}',
                ts: ranAt.toISOString(),
            },
        ]);
        expect(marketingSignalService.applyPurchases).toHaveBeenCalledWith(
            'cust-1',
            'conv-1',
            toolCalls,
            purchases
        );
    });

    // Most shops take orders by hand: a sale closed in chat counts too.
    it('records a sale closed in chat when no tool placed one', async () => {
        const sale = {
            message_index: 0,
            confidence: 'clear',
            summary: '2 hộp serum',
        };
        httpService.post.mockReturnValue(
            classifierResponse({ chat_purchase: sale })
        );
        marketingSignalService.applyChatSale.mockResolvedValue(1);

        await service.handle(dto() as any, 0);

        expect(marketingSignalService.applyChatSale).toHaveBeenCalledWith(
            'cust-1',
            'conv-1',
            [expect.objectContaining({ text: 'Hello' })],
            sale
        );
        expect(nudge.consider).toHaveBeenCalledWith(
            expect.objectContaining({ purchases: 1 })
        );
    });

    // Customers type their number to staff: it fills an empty phone.
    it('saves the phone the customer typed in chat', async () => {
        httpService.post.mockReturnValue(
            classifierResponse({
                customer_phone: { message_index: 0, phone: '0706601021' },
            })
        );

        await service.handle(dto() as any, 0);

        expect(customerService.fillPhoneIfEmpty).toHaveBeenCalledWith(
            'cust-1',
            '0706601021'
        );
    });

    it('finishes the classification when the phone cannot be saved', async () => {
        httpService.post.mockReturnValue(
            classifierResponse({
                customer_phone: { message_index: 0, phone: '0706601021' },
            })
        );
        customerService.fillPhoneIfEmpty.mockRejectedValue(
            new Error('db down')
        );

        await expect(service.handle(dto() as any, 0)).resolves.not.toThrow();
        expect(nudge.consider).toHaveBeenCalled();
    });

    it('saves no phone when the classifier found none', async () => {
        await service.handle(dto() as any, 0);

        expect(customerService.fillPhoneIfEmpty).not.toHaveBeenCalled();
    });

    it('leaves the chat sale alone when a tool placed the purchase', async () => {
        marketingSignalService.applyPurchases.mockResolvedValue(1);

        await service.handle(dto() as any, 0);

        expect(marketingSignalService.applyChatSale).not.toHaveBeenCalled();
    });

    // A transfer receipt the customer sent is the proof of the sale.
    it("sends a customer's photo as what it shows", async () => {
        messageRepository.findByConversation.mockResolvedValue([
            {
                id: 'm1',
                authorType: ENUM_MESSAGE_AUTHOR.USER,
                direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                text: 'chuyển rồi nha',
                attachments: [
                    {
                        type: 'image',
                        description: 'a bank transfer receipt, 420.000 VND',
                    },
                ],
                dateSent: new Date('2026-06-15T11:55:00Z'),
            },
        ]);

        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.recent_messages[0].text).toContain('chuyển rồi nha');
        expect(body.recent_messages[0].text).toContain(
            'a bank transfer receipt, 420.000 VND'
        );
    });

    it('records no purchases when an older AI service returns none', async () => {
        await service.handle(dto() as any, 0);

        expect(marketingSignalService.applyPurchases).toHaveBeenCalledWith(
            'cust-1',
            'conv-1',
            [],
            []
        );
    });

    // "Thiếu kiến thức" on the dashboard: questions the bot could not
    // answer, merged per agent.
    it("records each unanswered question for the conversation's agent", async () => {
        conversationRepository.findOneById.mockResolvedValue(
            liveConversation({
                chatbot: { id: 'bot-1', workspace: { id: 'ws-1' } },
            })
        );
        httpService.post.mockReturnValue(
            classifierResponse({
                unanswered_questions: [
                    { message_index: 0, question: 'Ship ra Phú Quốc không?' },
                    { message_index: 0, question: 'Có xuất VAT không?' },
                ],
            })
        );

        await service.handle(dto() as any, 0);

        expect(knowledgeGapRepository.recordAsked).toHaveBeenCalledTimes(2);
        expect(knowledgeGapRepository.recordAsked).toHaveBeenCalledWith({
            workspaceId: 'ws-1',
            chatbotId: 'bot-1',
            conversationId: 'conv-1',
            question: 'Ship ra Phú Quốc không?',
        });
    });

    it('keeps the rest of the run when a question fails to save', async () => {
        knowledgeGapRepository.recordAsked.mockRejectedValueOnce(
            new Error('db down')
        );
        httpService.post.mockReturnValue(
            classifierResponse({
                unanswered_questions: [
                    { message_index: 0, question: 'a?' },
                    { message_index: 0, question: 'b?' },
                ],
            })
        );

        await expect(service.handle(dto() as any, 0)).resolves.toBeUndefined();
        expect(knowledgeGapRepository.recordAsked).toHaveBeenCalledTimes(2);
        expect(marketingSignalService.apply).toHaveBeenCalled();
    });

    // "Ghi nhớ": what the shop remembers about the customer.
    it('sends the remembered facts and saves what the classifier changed', async () => {
        const input = {
            current_facts: [
                {
                    id: 'f1',
                    kind: 'PREFERENCE',
                    text: 'Không ăn cay',
                    locked: false,
                },
            ],
            removed_facts: ['Ngồi ngoài trời'],
        };
        factService.classifierInput.mockResolvedValue(input);
        messageRepository.findByConversation.mockResolvedValue([
            {
                id: 'm0',
                authorType: ENUM_MESSAGE_AUTHOR.USER,
                direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                text: 'Bé dị ứng đậu phộng',
                dateSent: new Date('2026-06-15T11:55:00Z'),
            },
        ]);
        const change = {
            action: 'add',
            kind: 'ALLERGY_DIET',
            text: 'Dị ứng đậu phộng',
            message_index: 0,
        };
        httpService.post.mockReturnValue(
            classifierResponse({ fact_changes: [change] })
        );

        await service.handle(dto() as any, 0);

        expect(factService.classifierInput).toHaveBeenCalledWith(
            'cust-1',
            'ws-1'
        );
        expect(httpService.post.mock.calls[0][1]).toEqual(
            expect.objectContaining(input)
        );
        expect(factService.applyClassifierChanges).toHaveBeenCalledWith(
            'cust-1',
            'ws-1',
            [expect.objectContaining({ id: 'm0' })],
            [change]
        );
    });

    it('keeps the rest of the run when the facts fail', async () => {
        factService.classifierInput.mockRejectedValue(new Error('db down'));
        factService.applyClassifierChanges.mockRejectedValue(
            new Error('db down')
        );
        httpService.post.mockReturnValue(
            classifierResponse({
                profile_summary: 'Khách quen',
                fact_changes: [
                    {
                        action: 'add',
                        kind: 'OTHER',
                        text: 'x',
                        message_index: 0,
                    },
                ],
            })
        );

        await expect(service.handle(dto() as any, 0)).resolves.toBeUndefined();
        expect(httpService.post.mock.calls[0][1]).toEqual(
            expect.objectContaining({ current_facts: [], removed_facts: [] })
        );
        expect(customerRepository.updateEntity).toHaveBeenCalled();
        expect(marketingSignalService.apply).toHaveBeenCalled();
    });

    it('records no questions when an older AI service returns none', async () => {
        await service.handle(dto() as any, 0);

        expect(knowledgeGapRepository.recordAsked).not.toHaveBeenCalled();
    });

    // #500: the 90-day backfill reads marketing labels only.
    describe('classifyMarketing', () => {
        const since = new Date('2026-03-17T00:00:00Z');
        const sentAt = new Date('2026-05-01T09:00:00Z');

        beforeEach(() => {
            messageRepository.findByConversationSince.mockResolvedValue([
                {
                    id: 'msg-9',
                    authorType: ENUM_MESSAGE_AUTHOR.USER,
                    direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                    text: 'serum giá sao shop',
                    dateSent: sentAt,
                },
            ]);
            marketingSignalService.listProductGroups.mockResolvedValue([
                { id: 'pg-serum', name: 'Serum' },
            ]);
        });

        it('sends only the messages in the window, with no tags, and applies the signals', async () => {
            const signals = [
                {
                    kind: 'asked_price',
                    product_group_id: 'pg-serum',
                    message_index: 0,
                    quote: 'serum giá sao shop',
                },
            ];
            httpService.post.mockReturnValue(
                classifierResponse({
                    tags_to_add: ['VIP'],
                    profile_summary: 'Old news.',
                    marketing_signals: signals,
                })
            );

            await service.classifyMarketing('conv-1', since);

            expect(
                messageRepository.findByConversationSince
            ).toHaveBeenCalledWith('conv-1', since, 50);
            const [, body] = httpService.post.mock.calls[0];
            expect(body).toMatchObject({
                available_tags: [],
                current_tags: [],
                product_groups: [{ id: 'pg-serum', name: 'Serum' }],
            });
            expect(body.recent_messages).toEqual([
                {
                    role: 'user',
                    text: 'serum giá sao shop',
                    ts: sentAt.toISOString(),
                },
            ]);
            expect(marketingSignalService.apply).toHaveBeenCalledWith(
                {
                    customerId: 'cust-1',
                    workspaceId: 'ws-1',
                    conversationId: 'conv-1',
                    messages: [{ id: 'msg-9', dateSent: sentAt }],
                },
                signals
            );
            // An old conversation never overwrites tags or the summary.
            expect(customerTagAssignmentService.apply).not.toHaveBeenCalled();
            expect(customerRepository.updateEntity).not.toHaveBeenCalled();
        });

        it('skips a conversation with no message in the window', async () => {
            messageRepository.findByConversationSince.mockResolvedValue([]);

            await service.classifyMarketing('conv-1', since);

            expect(httpService.post).not.toHaveBeenCalled();
        });
    });

    it('skips all classifier side effects when the live snapshot is stale', async () => {
        // This live check is the final guard for the intentionally non-atomic
        // list/delete/enqueue scheduling sequence: the customer wrote again.
        messageRepository.findLatestInbound.mockResolvedValue({
            dateSent: new Date('2026-06-15T12:30:00Z'),
        });

        await service.handle(dto() as any, 0);

        expect(httpService.post).not.toHaveBeenCalled();
        expect(customerTagAssignmentService.apply).not.toHaveBeenCalled();
        expect(customerTagAssignmentService.remove).not.toHaveBeenCalled();
        expect(customerRepository.updateEntity).not.toHaveBeenCalled();
        expect(marketingSignalService.apply).not.toHaveBeenCalled();
    });

    // The bot answers seconds after the customer, which moves lastMessageAt.
    // Only a new customer message makes the queued run stale.
    it('still runs after a bot or staff reply moved lastMessageAt', async () => {
        conversationRepository.findOneById.mockResolvedValue(
            liveConversation({
                lastMessageAt: new Date('2026-06-15T12:00:09Z'),
            })
        );

        await service.handle(dto() as any, 0);

        expect(messageRepository.findLatestInbound).toHaveBeenCalledWith(
            'conv-1'
        );
        expect(httpService.post).toHaveBeenCalled();
    });

    it('filters handoff tags before calling the classifier and never assigns them', async () => {
        const catalog = [
            {
                id: 'tag-vip',
                name: 'VIP',
                emoji: '⭐',
                description: 'Big spender',
                triggersHandoff: false,
            },
            {
                id: 'tag-handoff',
                name: 'NEEDS_HUMAN',
                emoji: null,
                description: 'Escalate',
                triggersHandoff: true,
            },
        ];
        customerTagService.findAllByWorkspace.mockResolvedValue(catalog);
        httpService.post.mockReturnValue(
            classifierResponse({
                tags_to_add: ['VIP', 'NEEDS_HUMAN'],
                tags_to_remove: [],
                profile_summary: '',
            })
        );

        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.available_tags.map((tag: any) => tag.name)).toEqual([
            'VIP',
        ]);
        expect(customerTagAssignmentService.apply).toHaveBeenCalledWith(
            'cust-1',
            'tag-vip',
            undefined,
            expect.objectContaining({ actor: 'CLASSIFIER' })
        );
        expect(customerTagAssignmentService.apply).toHaveBeenCalledTimes(1);
    });

    // #288 review: a notify-only tag (Order placed) tells the team, so only
    // the agent may apply it; the classifier must neither add nor drop it.
    it('keeps notify-only tags out of the classifier, both ways', async () => {
        customerTagService.findAllByWorkspace.mockResolvedValue([
            {
                id: 'tag-vip',
                name: 'VIP',
                emoji: null,
                description: '',
                triggersHandoff: false,
                notifiesTeam: false,
            },
            {
                id: 'tag-order',
                name: 'Order placed',
                emoji: null,
                description: '',
                triggersHandoff: false,
                notifiesTeam: true,
            },
        ]);
        customerTagAssignmentService.listByCustomer.mockResolvedValue([
            { tag: { id: 'tag-order', name: 'Order placed' } },
        ]);
        httpService.post.mockReturnValue(
            classifierResponse({
                tags_to_add: ['Order placed'],
                tags_to_remove: ['Order placed'],
                profile_summary: '',
            })
        );

        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.available_tags.map((tag: any) => tag.name)).toEqual([
            'VIP',
        ]);
        expect(customerTagAssignmentService.apply).not.toHaveBeenCalled();
        expect(customerTagAssignmentService.remove).not.toHaveBeenCalled();
    });

    it('applies only catalog-known additions and currently assigned removals', async () => {
        const tagVip = {
            id: 'tag-vip',
            name: 'VIP',
            emoji: null,
            description: '',
            triggersHandoff: false,
        };
        customerTagService.findAllByWorkspace.mockResolvedValue([tagVip]);
        customerTagAssignmentService.listByCustomer.mockResolvedValue([
            { tag: { id: 'tag-vip', name: 'VIP' } },
        ]);
        httpService.post.mockReturnValue(
            classifierResponse({
                tags_to_add: ['VIP', 'UNKNOWN'],
                tags_to_remove: ['VIP', 'NOT_ASSIGNED'],
                profile_summary: '',
            })
        );

        await service.handle(dto() as any, 0);

        expect(customerTagAssignmentService.apply).toHaveBeenCalledWith(
            'cust-1',
            'tag-vip',
            undefined,
            expect.objectContaining({ actor: 'CLASSIFIER' })
        );
        expect(customerTagAssignmentService.remove).toHaveBeenCalledWith(
            'cust-1',
            'tag-vip',
            undefined,
            expect.objectContaining({ actor: 'CLASSIFIER' })
        );
        expect(customerTagAssignmentService.apply).toHaveBeenCalledTimes(1);
        expect(customerTagAssignmentService.remove).toHaveBeenCalledTimes(1);
    });

    // Vietnamese default tags carry diacritics, which have two Unicode forms
    // (precomposed NFC and decomposed NFD). A model may answer in the other
    // form than the catalog stores; the names still have to match.
    it('matches tag names whatever Unicode form the classifier returns', async () => {
        const returning = {
            id: 'tag-returning',
            name: 'Khách quay lại'.normalize('NFC'),
            emoji: null,
            description: '',
            triggersHandoff: false,
        };
        customerTagService.findAllByWorkspace.mockResolvedValue([returning]);
        customerTagAssignmentService.listByCustomer.mockResolvedValue([
            { tag: { id: 'tag-returning', name: returning.name } },
        ]);
        httpService.post.mockReturnValue(
            classifierResponse({
                tags_to_add: ['Khách quay lại'.normalize('NFD')],
                tags_to_remove: ['Khách quay lại'.normalize('NFD')],
                profile_summary: '',
            })
        );

        await service.handle(dto() as any, 0);

        expect(customerTagAssignmentService.apply).toHaveBeenCalledWith(
            'cust-1',
            'tag-returning',
            undefined,
            expect.objectContaining({ actor: 'CLASSIFIER' })
        );
        expect(customerTagAssignmentService.remove).toHaveBeenCalledWith(
            'cust-1',
            'tag-returning',
            undefined,
            expect.objectContaining({ actor: 'CLASSIFIER' })
        );
    });

    it('sends the current profile summary so staff style notes carry over', async () => {
        conversationRepository.findOneById.mockResolvedValue(
            liveConversation({
                contactPoint: {
                    customer: {
                        id: 'cust-1',
                        profileSummary: 'Staff call her cô.',
                    },
                },
            })
        );

        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.current_summary).toBe('Staff call her cô.');
    });

    // The recent messages are only the newest 50: the summary of the older
    // ones keeps a long conversation's early facts in the profile.
    it('sends the conversation summary so early facts reach the profile', async () => {
        conversationRepository.findOneById.mockResolvedValue(
            liveConversation({ memorySummary: 'Ordered 2 red shirts.' })
        );

        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.conversation_summary).toBe('Ordered 2 red shirts.');
    });

    it('sends an empty conversation summary when there is none', async () => {
        await service.handle(dto() as any, 0);

        const [, body] = httpService.post.mock.calls[0];
        expect(body.conversation_summary).toBe('');
    });

    it('writes a trimmed profile summary', async () => {
        httpService.post.mockReturnValue(
            classifierResponse({ profile_summary: '  Loyal buyer.  ' })
        );

        await service.handle(dto() as any, 0);

        expect(customerRepository.updateEntity).toHaveBeenCalledWith(
            { id: 'cust-1' },
            { profileSummary: 'Loyal buyer.' }
        );
    });

    it('does not mutate tags or summary after a malformed classifier response', async () => {
        httpService.post.mockReturnValue(
            of({ data: { data: { unexpected: true } } })
        );

        await expect(service.handle(dto() as any, 0)).resolves.toBeUndefined();
        expect(customerTagAssignmentService.apply).not.toHaveBeenCalled();
        expect(customerTagAssignmentService.remove).not.toHaveBeenCalled();
        expect(customerRepository.updateEntity).not.toHaveBeenCalled();
    });

    it('skips conversations without a customer or conversations that were deleted', async () => {
        conversationRepository.findOneById.mockResolvedValueOnce(
            liveConversation({ contactPoint: { customer: null } })
        );
        await expect(service.handle(dto() as any, 0)).resolves.toBeUndefined();
        expect(httpService.post).not.toHaveBeenCalled();

        conversationRepository.findOneById.mockResolvedValueOnce(null);
        await expect(service.handle(dto() as any, 0)).resolves.toBeUndefined();
        expect(httpService.post).not.toHaveBeenCalled();
    });

    it('throws classifier failures before the final Cloud Tasks attempt', async () => {
        const error = new Error('apps/ai 500');
        httpService.post.mockReturnValue(throwError(() => error));

        await expect(
            service.handle(
                dto() as any,
                CUSTOMER_TAG_CLASSIFIER_MAX_ATTEMPTS - 2
            )
        ).rejects.toBe(error);
        expect(Sentry.captureException).not.toHaveBeenCalled();
    });

    // A throw here let Cloud Tasks retry past the limit, an LLM call each
    // time (same as #170); the final attempt is acknowledged instead.
    it('captures Sentry and stops retrying on the final attempt', async () => {
        const error = new Error('apps/ai 500');
        httpService.post.mockReturnValue(throwError(() => error));

        await expect(
            service.handle(
                dto() as any,
                CUSTOMER_TAG_CLASSIFIER_MAX_ATTEMPTS - 1
            )
        ).resolves.toBeUndefined();
        expect(Sentry.captureException).toHaveBeenCalledWith(error, {
            tags: {
                queue: CUSTOMER_TAG_CLASSIFIER_SENTRY_QUEUE,
                conversation_id: 'conv-1',
            },
        });
    });

    // #250: the classifier's model call is metered like a reply.
    describe('usage meter', () => {
        const meter = { check: jest.fn(), record: jest.fn() };

        beforeEach(() => {
            meter.record.mockResolvedValue(undefined);
            conversationRepository.findOneById.mockResolvedValue(
                liveConversation({
                    chatbot: { id: 'bot-1', workspace: { id: 'ws-1' } },
                })
            );
            service = new CustomerTagClassifierTaskService(
                conversationRepository as any,
                messageRepository as any,
                customerRepository as any,
                customerTagService as any,
                customerTagAssignmentService as any,
                classifierService as any,
                marketingSignalService as any,
                httpService as any,
                configService as any,
                knowledgeGapRepository as any,
                factService as any,
                customerService as any,
                moduleRef as any,
                meter as any
            );
        });

        it('records what the classification spent', async () => {
            meter.check.mockResolvedValue({ allowed: true });
            httpService.post.mockReturnValue(
                classifierResponse({
                    profile_summary: 'Buyer.',
                    usage: {
                        input_tokens: 300,
                        output_tokens: 40,
                        total_tokens: 340,
                    },
                    model: 'google/gemini-2.5-flash',
                })
            );

            await service.handle(dto() as any, 0);

            expect(meter.check).toHaveBeenCalledWith(
                'ws-1',
                expect.objectContaining({ id: 'bot-1' })
            );
            expect(meter.record).toHaveBeenCalledWith({
                workspaceId: 'ws-1',
                usage: { inputTokens: 300, outputTokens: 40, totalTokens: 340 },
                source: ENUM_AI_USAGE_SOURCE.TAG_CLASSIFIER,
                chatbotId: 'bot-1',
                model: 'google/gemini-2.5-flash',
                conversationId: 'conv-1',
            });
        });

        it('still applies the tags and summary when recording the usage fails', async () => {
            meter.check.mockResolvedValue({ allowed: true });
            meter.record.mockRejectedValue(new Error('db down'));
            httpService.post.mockReturnValue(
                classifierResponse({
                    profile_summary: 'Buyer.',
                    usage: {
                        input_tokens: 1,
                        output_tokens: 1,
                        total_tokens: 2,
                    },
                })
            );

            await expect(
                service.handle(dto() as any, 0)
            ).resolves.toBeUndefined();

            expect(customerRepository.updateEntity).toHaveBeenCalled();
        });

        it('skips the classification silently when the workspace is out of tokens', async () => {
            meter.check.mockResolvedValue({
                allowed: false,
                reason: 'QUOTA_EXHAUSTED',
            });

            await expect(
                service.handle(dto() as any, 0)
            ).resolves.toBeUndefined();

            expect(httpService.post).not.toHaveBeenCalled();
            expect(meter.record).not.toHaveBeenCalled();
            expect(customerRepository.updateEntity).not.toHaveBeenCalled();
        });
    });
});
