import { ENUM_MARKETING_STEP_TYPE as T } from 'src/modules/marketing/enums/marketing-journey.enum';
import { IMarketingStep } from 'src/modules/marketing/interfaces/marketing-step.interface';
import {
    marketingBranchPath,
    marketingNextPath,
    marketingStepAt,
    marketingStepsError,
} from 'src/modules/marketing/utils/marketing-step.util';

// Chờ 2 giờ, Tin 1, Chờ 6 giờ, Nếu đã trả lời: có (dừng) / chưa (Tin 2, Gắn nhãn, Chuyển), rồi Gắn nhãn.
const steps: IMarketingStep[] = [
    { type: T.WAIT, hours: 2 },
    { type: T.SEND, message: 0 },
    { type: T.WAIT, hours: 6 },
    {
        type: T.IF_REPLIED,
        yes: [],
        no: [
            { type: T.SEND, message: 1 },
            { type: T.TAG, tagId: 'tag1' },
            { type: T.HANDOVER },
        ],
    },
    { type: T.TAG, tagId: 'tag2' },
];

describe('marketing steps', () => {
    it('finds a step at the top level and inside a branch', () => {
        expect(marketingStepAt(steps, [1])).toEqual({
            type: T.SEND,
            message: 0,
        });
        expect(marketingStepAt(steps, [3, 1, 2])).toEqual({
            type: T.HANDOVER,
        });
        expect(marketingStepAt(steps, [9])).toBeUndefined();
    });

    it('moves to the next step, leaving a branch after its last step', () => {
        expect(marketingNextPath(steps, [0])).toEqual([1]);
        expect(marketingNextPath(steps, [3, 1, 0])).toEqual([3, 1, 1]);
        expect(marketingNextPath(steps, [3, 1, 2])).toEqual([4]);
        expect(marketingNextPath(steps, [4])).toBeNull();
    });

    it('enters the branch the answer picks, or skips past an empty one', () => {
        expect(marketingBranchPath(steps, [3], false)).toEqual([3, 1, 0]);
        expect(marketingBranchPath(steps, [3], true)).toEqual([4]);
    });

    describe('marketingStepsError', () => {
        it('accepts steps that send each message it has', () => {
            expect(marketingStepsError(steps, 2)).toBeNull();
        });

        it('needs at least one Gửi tin', () => {
            expect(marketingStepsError([{ type: T.WAIT, hours: 2 }], 1)).toBe(
                'marketingSend.error.stepsNoSend'
            );
        });

        it('refuses a message the send does not have', () => {
            expect(marketingStepsError([{ type: T.SEND, message: 2 }], 2)).toBe(
                'marketingSend.error.stepsInvalid'
            );
        });

        it('refuses a branch inside a branch', () => {
            expect(
                marketingStepsError(
                    [
                        { type: T.SEND, message: 0 },
                        {
                            type: T.IF_REPLIED,
                            yes: [{ type: T.IF_REPLIED, yes: [], no: [] }],
                            no: [],
                        },
                    ],
                    1
                )
            ).toBe('marketingSend.error.stepsInvalid');
        });

        it('refuses a wait outside 1 to 720 hours', () => {
            for (const hours of [0, 721, 1.5]) {
                expect(
                    marketingStepsError(
                        [
                            { type: T.WAIT, hours },
                            { type: T.SEND, message: 0 },
                        ],
                        1
                    )
                ).toBe('marketingSend.error.stepsInvalid');
            }
        });

        it('refuses more than 20 steps, branches counted', () => {
            const many: IMarketingStep[] = Array.from({ length: 21 }, () => ({
                type: T.SEND,
                message: 0,
            }));
            expect(marketingStepsError(many, 1)).toBe(
                'marketingSend.error.stepsInvalid'
            );
        });
    });
});
