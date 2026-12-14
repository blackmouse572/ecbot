import { HandoffBriefService } from '../../../src/modules/conversation/services/handoff-brief.service';

/**
 * 9b0518ec: staff answered "ok anh" to a handover that held seven unanswered
 * questions, and the customer sent them all again. Staff now get a brief:
 * what the customer wants, what they gave, what the bot promised, what
 * nobody answered.
 */
describe('HandoffBriefService', () => {
    const brief = {
        needs: 'Đổi đơn HX-4821 thành 3 bó, giao 17:00.',
        given: 'Lan, 0901234567.',
        promised: 'Nhân viên sẽ đổi đơn.',
        unanswered: ['Thêm thiệp được không?'],
    };
    const conversation = {
        id: 'conv-1',
        handoffAt: new Date(),
        handoffReason: 'tag_trigger',
        chatbot: {
            id: 'bot-1',
            primaryLanguage: 'vi',
            workspace: { id: 'ws-1' },
        },
    };
    const rows = [
        {
            direction: 'INBOUND',
            authorType: 'CUSTOMER',
            text: 'Đổi thành 3 bó nha',
        },
        {
            direction: 'OUTBOUND',
            authorType: 'BOT',
            text: 'Dạ em chuyển nhân viên ạ',
        },
        { direction: 'OUTBOUND', authorType: 'OPERATOR', text: 'Chị chờ chút' },
        {
            direction: 'OUTBOUND',
            authorType: 'SYSTEM',
            text: '[Handled by staff] …',
            dateSent: new Date('2026-12-14T07:02:00.000Z'),
        },
    ];

    let conversationRepository: any;
    let messageRepository: any;
    let ai: any;
    let tasks: any;
    let email: any;
    let meter: any;
    let service: HandoffBriefService;

    beforeEach(() => {
        conversationRepository = {
            findOneById: jest.fn().mockResolvedValue(conversation),
            saveHandoffBrief: jest.fn().mockResolvedValue(true),
        };
        messageRepository = { findNewest: jest.fn().mockResolvedValue(rows) };
        ai = {
            writeHandoverBrief: jest.fn().mockResolvedValue({
                brief,
                usage: { inputTokens: 900, outputTokens: 80 },
                model: 'm',
            }),
        };
        tasks = { enqueue: jest.fn().mockResolvedValue(undefined) };
        email = { send: jest.fn().mockResolvedValue(undefined) };
        meter = {
            check: jest.fn().mockResolvedValue({ allowed: true }),
            record: jest.fn().mockResolvedValue(undefined),
        };
        service = new HandoffBriefService(
            conversationRepository,
            messageRepository,
            ai,
            tasks,
            email,
            meter
        );
    });

    const job = {
        conversationId: 'conv-1',
        email: true,
        workspaceId: 'ws-1',
        reason: 'tag_trigger',
        language: 'vi',
    };

    it('writes the brief in the agent language from the chat, saves it and emails it', async () => {
        await service.handle(job);

        expect(ai.writeHandoverBrief).toHaveBeenCalledWith({
            language: 'vi',
            reason: 'tag_trigger',
            messages: [
                { role: 'customer', text: 'Đổi thành 3 bó nha' },
                { role: 'bot', text: 'Dạ em chuyển nhân viên ạ' },
                { role: 'staff', text: 'Chị chờ chút' },
                { role: 'note', text: '[Handled by staff] …' },
            ],
        });
        expect(conversationRepository.saveHandoffBrief).toHaveBeenCalledWith(
            'conv-1',
            {
                ...brief,
                writtenAt: expect.any(String),
                // From the newest message it read, so an older job never wins.
                untilAt: '2026-12-14T07:02:00.000Z',
            }
        );
        expect(email.send).toHaveBeenCalledWith(
            'conv-1',
            'ws-1',
            'tag_trigger',
            'vi',
            undefined,
            expect.objectContaining(brief)
        );
        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({
                workspaceId: 'ws-1',
                conversationId: 'conv-1',
            })
        );
    });

    it('still emails, without a brief, when the brief fails', async () => {
        ai.writeHandoverBrief.mockRejectedValue(new Error('timeout'));

        await service.handle(job);

        expect(conversationRepository.saveHandoffBrief).not.toHaveBeenCalled();
        expect(email.send).toHaveBeenCalledWith(
            'conv-1',
            'ws-1',
            'tag_trigger',
            'vi',
            undefined,
            undefined
        );
    });

    it('refreshes the brief without an email while the customer waits', async () => {
        await service.handle({ conversationId: 'conv-1' });

        expect(conversationRepository.saveHandoffBrief).toHaveBeenCalled();
        expect(email.send).not.toHaveBeenCalled();
    });

    it('writes nothing once staff handed the conversation back', async () => {
        conversationRepository.findOneById.mockResolvedValue({
            ...conversation,
            handoffAt: null,
        });

        await service.handle({ conversationId: 'conv-1' });

        expect(ai.writeHandoverBrief).not.toHaveBeenCalled();
    });

    it('writes nothing for a workspace out of tokens', async () => {
        meter.check.mockResolvedValue({ allowed: false });

        await service.handle(job);

        expect(ai.writeHandoverBrief).not.toHaveBeenCalled();
        expect(email.send).toHaveBeenCalled();
    });

    it('queues the job on the memory queue', async () => {
        await service.queue('conv-1', 'msg-9', {
            workspaceId: 'ws-1',
            reason: 'tag_trigger',
            language: 'vi',
        });

        expect(tasks.enqueue).toHaveBeenCalledWith(
            'conversation-memory',
            'handoff_brief',
            {
                conversationId: 'conv-1',
                email: true,
                workspaceId: 'ws-1',
                reason: 'tag_trigger',
                language: 'vi',
            },
            // Named by the moment it covers, so Cloud Tasks dedupes repeats.
            { taskName: 'handoff-brief-conv-1-msg-9' }
        );
    });

    it('emails at once when the job cannot be queued', async () => {
        tasks.enqueue.mockRejectedValue(new Error('queue down'));

        await service.queue('conv-1', 'h1', {
            workspaceId: 'ws-1',
            reason: 'tag_trigger',
        });

        expect(email.send).toHaveBeenCalledWith(
            'conv-1',
            'ws-1',
            'tag_trigger',
            undefined,
            undefined,
            undefined
        );
    });
});
