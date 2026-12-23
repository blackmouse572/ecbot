import { ActivityByFilterPipe } from '../../../../src/modules/activity/pipes/activity.by-filter.pipe';

describe('ActivityByFilterPipe', () => {
    const pipe = new ActivityByFilterPipe();

    it('leaves the list unfiltered without a value', () => {
        expect(pipe.transform(undefined)).toBeUndefined();
        expect(pipe.transform('')).toBeUndefined();
    });

    it('keeps what the bot did (no member) for "bot"', () => {
        expect(pipe.transform('bot')).toEqual({ by: null });
    });

    it('keeps one member for their user id', () => {
        expect(
            pipe.transform(' 5f0c6a3e-1111-4222-8333-944455556666 ')
        ).toEqual({ by: '5f0c6a3e-1111-4222-8333-944455556666' });
    });
});
