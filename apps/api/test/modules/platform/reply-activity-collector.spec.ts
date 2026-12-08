import { ENUM_CONVERSATION_ACTIVITY_KIND } from '../../../src/modules/conversation/enums/conversation-activity.enum';
import { ReplyActivityCollector } from '../../../src/modules/platform/utils/reply-activity-collector';

describe('ReplyActivityCollector', () => {
    it('keeps why the agent ended a turn without a reply', () => {
        const collector = new ReplyActivityCollector();

        collector.observe({
            type: 'tool-input-start',
            toolCallId: 'c1',
            toolName: 'end_without_reply',
        });
        collector.observe({
            type: 'tool-input-available',
            toolCallId: 'c1',
            toolName: 'end_without_reply',
            input: { reason: 'customer said ok' },
        });

        expect(collector.endedWithoutReply).toBe(true);
        expect(collector.activities).toEqual([
            expect.objectContaining({
                kind: ENUM_CONVERSATION_ACTIVITY_KIND.NO_REPLY,
                label: 'customer said ok',
            }),
        ]);
    });

    it('keeps one short line per tool result for later turns', () => {
        const collector = new ReplyActivityCollector();
        const call = (id: string, toolName: string, input: object) => {
            collector.observe({
                type: 'tool-input-start',
                toolCallId: id,
                toolName,
            });
            collector.observe({
                type: 'tool-input-available',
                toolCallId: id,
                toolName,
                input,
            });
        };

        call('c1', 'load_skill', { slug: 'booking' });
        collector.observe({
            type: 'tool-output-available',
            toolCallId: 'c1',
            output: 'steps',
        });
        call('c2', 'create_booking', { time: '19:00', people: 4 });
        collector.observe({
            type: 'tool-output-available',
            toolCallId: 'c2',
            output: [{ text: 'Booked, code MOC-WNF5' }],
        });
        call('c3', 'set_customer_field', { key: 'phone', value: '0909' });
        collector.observe({
            type: 'tool-output-available',
            toolCallId: 'c3',
            output: { ok: true },
        });

        expect(collector.toolNotes).toEqual([
            'create_booking {"time":"19:00","people":4} -> Booked, code MOC-WNF5',
            'set_customer_field {"key":"phone","value":"0909"} -> {"ok":true}',
        ]);
    });

    it('cuts a long tool result', () => {
        const collector = new ReplyActivityCollector();
        collector.observe({
            type: 'tool-input-available',
            toolCallId: 'c1',
            toolName: 'list_menu',
            input: {},
        });
        collector.observe({
            type: 'tool-output-available',
            toolCallId: 'c1',
            output: [{ text: 'x'.repeat(1000) }],
        });

        const [note] = collector.toolNotes;
        expect(note.startsWith('list_menu {} -> xxx')).toBe(true);
        expect(note.endsWith('...')).toBe(true);
        expect(note.length).toBeLessThan(350);
    });

    it('says a failed tool call failed, on one line', () => {
        const collector = new ReplyActivityCollector();
        const run = (id: string, output: unknown) => {
            collector.observe({
                type: 'tool-input-available',
                toolCallId: id,
                toolName: 'create_booking',
                input: {},
            });
            collector.observe({
                type: 'tool-output-available',
                toolCallId: id,
                output,
            });
        };

        run('c1', { ok: false, reason: 'slot taken' });
        run('c2', { error: 'timeout' });
        run('c3', [{ text: 'Booked.\n- code MOC-1' }]);

        expect(collector.toolNotes).toEqual([
            'create_booking {} -> failed: slot taken',
            'create_booking {} -> failed: timeout',
            'create_booking {} -> Booked. - code MOC-1',
        ]);
    });
});
