import { MikroORM } from '@mikro-orm/core';
import {
    CUSTOMER_TAG_CLASSIFIER_DEBOUNCE_MS,
    CUSTOMER_TAG_CLASSIFIER_SWEEP_LIMIT,
    CUSTOMER_TAG_CLASSIFIER_SWEEP_LOOKBACK_DAYS,
} from '../../../src/modules/customer/constants/customer-tag-classifier.constant';
import { CustomerClassifierSweepScheduler } from '../../../src/modules/customer/schedulers/customer-classifier-sweep.scheduler';

// Catches conversations whose queued classifier run never happened or failed
// (a skipped stale run, a model outage), so nobody has to run a command.
describe('CustomerClassifierSweepScheduler', () => {
    const conversationRepository = { findUnclassifiedIds: jest.fn() };
    const classifierService = { scheduleNow: jest.fn() };
    // `fork` is required by the `@ContextualCron` (CreateRequestContext) wrapper.
    const em: any = { name: 'default', fork: jest.fn(() => em) };
    const orm = Object.assign(Object.create(MikroORM.prototype), { em });
    const scheduler = new CustomerClassifierSweepScheduler(
        conversationRepository as any,
        classifierService as any,
        orm
    );

    beforeEach(() => jest.clearAllMocks());

    it('queues every conversation the classifier has not read since the customer last wrote', async () => {
        conversationRepository.findUnclassifiedIds.mockResolvedValue([
            'conv-1',
            'conv-2',
        ]);
        const now = Date.now();

        await scheduler.sweep();

        const [readyBefore, since, limit] =
            conversationRepository.findUnclassifiedIds.mock.calls[0];
        // Only after the 30-minute quiet window the normal run waits for.
        expect(now - readyBefore.getTime()).toBeGreaterThanOrEqual(
            CUSTOMER_TAG_CLASSIFIER_DEBOUNCE_MS - 1000
        );
        expect(Math.round((now - since.getTime()) / 86_400_000)).toBe(
            CUSTOMER_TAG_CLASSIFIER_SWEEP_LOOKBACK_DAYS
        );
        expect(limit).toBe(CUSTOMER_TAG_CLASSIFIER_SWEEP_LIMIT);
        expect(classifierService.scheduleNow.mock.calls).toEqual([
            ['conv-1'],
            ['conv-2'],
        ]);
    });

    it('keeps going when one conversation fails to queue', async () => {
        conversationRepository.findUnclassifiedIds.mockResolvedValue([
            'conv-1',
            'conv-2',
        ]);
        classifierService.scheduleNow.mockRejectedValueOnce(new Error('boom'));

        await scheduler.sweep();

        expect(classifierService.scheduleNow).toHaveBeenCalledWith('conv-2');
    });
});
