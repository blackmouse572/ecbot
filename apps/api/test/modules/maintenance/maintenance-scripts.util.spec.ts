import { mergeMaintenanceScripts } from 'src/modules/maintenance/utils/maintenance-scripts.util';

describe('mergeMaintenanceScripts', () => {
    const script = (key: string) =>
        ({ key, supportsDryRun: false, run: jest.fn() }) as any;
    const core = [script('a'), script('b'), script('c'), script('d')];

    it('keeps the core scripts when no overlay adds any', () => {
        expect(mergeMaintenanceScripts(core, undefined)).toEqual(core);
    });

    it('adds the overlay scripts after the core ones', () => {
        const extra = script('waitlist-resend-contacts');

        expect(mergeMaintenanceScripts(core, [extra]).map(s => s.key)).toEqual([
            'a',
            'b',
            'c',
            'd',
            'waitlist-resend-contacts',
        ]);
    });

    it('refuses to boot when two scripts share a key', () => {
        expect(() => mergeMaintenanceScripts(core, [script('b')])).toThrow(
            'Duplicate maintenance script key: b'
        );
    });
});
