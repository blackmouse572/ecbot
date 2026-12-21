import { MessageProcessorService } from '../../../src/modules/platform/services/message-processor.service';

/**
 * Staff switch the bot back on without answering the customer's last
 * messages (97459a6b: a combo question left behind). Those messages go to
 * the debounce like new arrivals, so the bot answers them now.
 */
describe('MessageProcessorService.pickUpUnanswered', () => {
    let processor: MessageProcessorService;

    const accountService = { findOne: jest.fn() };
    const conversationService = { findOneById: jest.fn() };
    const messageDebounceService = {
        schedule: jest.fn().mockResolvedValue(undefined),
    };

    const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
    const rows = [
        {
            id: 'm-1',
            text: 'Combo 2 người giá bao nhiêu?',
            dateSent: minutesAgo(30),
        },
        { id: 'm-2', text: 'Có ship không ạ', dateSent: minutesAgo(20) },
    ];
    const account = (over: Record<string, unknown> = {}) => ({
        id: 'account-1',
        repliesPaused: false,
        chatbot: {
            id: 'chatbot-1',
            status: 'active',
            workspace: { id: 'workspace-1', status: 'ACTIVE' },
        },
        ...over,
    });

    beforeEach(() => {
        jest.clearAllMocks();
        delete process.env.POC_EDGE_DEBOUNCE_URL;
        processor = new MessageProcessorService(
            accountService as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            messageDebounceService as any,
            {} as any,
            { get: jest.fn(() => conversationService) } as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {
                get: jest.fn().mockResolvedValue(undefined),
                remember: jest.fn(),
            } as any
        );
        processor.onModuleInit();
        conversationService.findOneById.mockResolvedValue({
            id: 'conv-1',
            senderId: 'sender-1',
            botEnabled: true,
            status: 'OPEN',
            account: { id: 'account-1' },
            contactPoint: { id: 'cp-1', customer: { id: 'cust-1' } },
        });
        accountService.findOne.mockResolvedValue(account());
    });

    it('queues each unanswered message as one burst', async () => {
        await processor.pickUpUnanswered('conv-1', rows as any);

        expect(messageDebounceService.schedule.mock.calls).toEqual([
            ['conv-1', 'sender-1', 'cust-1', 'cp-1', rows[0].text, 'm-1'],
            ['conv-1', 'sender-1', 'cust-1', 'cp-1', rows[1].text, 'm-2'],
        ]);
    });

    it('hands the messages to the edge debounce when it is set', async () => {
        process.env.POC_EDGE_DEBOUNCE_URL = 'https://edge.test';
        const fetchMock = jest
            .spyOn(global, 'fetch')
            .mockResolvedValue({ ok: true } as Response);

        await processor.pickUpUnanswered('conv-1', rows as any);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://edge.test/internal/debounce');
        expect(JSON.parse((init as RequestInit).body as string)).toEqual({
            conversationId: 'conv-1',
            senderId: 'sender-1',
            customerId: 'cust-1',
            contactPointId: 'cp-1',
            text: rows[0].text,
            messageId: 'm-1',
        });
        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
        fetchMock.mockRestore();
        delete process.env.POC_EDGE_DEBOUNCE_URL;
    });

    it('queues nothing past the 24-hour reply window', async () => {
        await processor.pickUpUnanswered('conv-1', [
            { id: 'm-1', text: 'hello', dateSent: minutesAgo(25 * 60) },
        ] as any);

        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    it.each([
        ['replies are paused', account({ repliesPaused: true })],
        [
            'the agent is turned off',
            account({
                chatbot: {
                    status: 'inactive',
                    workspace: { status: 'ACTIVE' },
                },
            }),
        ],
        ['the channel has no agent', account({ chatbot: null })],
    ])('queues nothing when %s', async (_, found) => {
        accountService.findOne.mockResolvedValue(found);

        await processor.pickUpUnanswered('conv-1', rows as any);

        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    it('queues nothing when the bot was switched off again', async () => {
        conversationService.findOneById.mockResolvedValue({
            id: 'conv-1',
            botEnabled: false,
            account: { id: 'account-1' },
        });

        await processor.pickUpUnanswered('conv-1', rows as any);

        expect(messageDebounceService.schedule).not.toHaveBeenCalled();
    });

    it('passes no customer for an anonymous sender', async () => {
        conversationService.findOneById.mockResolvedValue({
            id: 'conv-1',
            senderId: 'anon-1',
            botEnabled: true,
            status: 'OPEN',
            account: { id: 'account-1' },
            contactPoint: null,
        });

        await processor.pickUpUnanswered('conv-1', [rows[1]] as any);

        expect(messageDebounceService.schedule).toHaveBeenCalledWith(
            'conv-1',
            'anon-1',
            null,
            undefined,
            rows[1].text,
            'm-2'
        );
    });
});
