import {
    REQUEST_CUSTOM_TIMEOUT_META_KEY,
    REQUEST_CUSTOM_TIMEOUT_VALUE_META_KEY,
} from 'src/common/request/constants/request.constant';
import { POLICY_ROLE_META_KEY } from '@app/modules/policy/constants/policy.constant';
import { ENUM_POLICY_ROLE_TYPE } from '@app/modules/policy/enums/policy.enum';
import { MaintenanceAdminController } from 'src/modules/maintenance/controllers/maintenance.admin.controller';
import { ENUM_MAINTENANCE_SCRIPT } from 'src/modules/maintenance/enums/maintenance.enum';

jest.unmock('@app/modules/user/decorators/user.decorator');

describe('MaintenanceAdminController', () => {
    // These scripts touch every workspace.
    it.each(['list', 'run'] as const)(
        '%s is gated to exactly [SUPER_ADMIN]',
        method => {
            expect(
                Reflect.getMetadata(
                    POLICY_ROLE_META_KEY,
                    MaintenanceAdminController.prototype[method]
                )
            ).toEqual([ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN]);
        }
    );

    it('run outlives the global 30s request timeout', () => {
        expect(
            Reflect.getMetadata(
                REQUEST_CUSTOM_TIMEOUT_META_KEY,
                MaintenanceAdminController.prototype.run
            )
        ).toBe(true);
        expect(
            Reflect.getMetadata(
                REQUEST_CUSTOM_TIMEOUT_VALUE_META_KEY,
                MaintenanceAdminController.prototype.run
            )
        ).toBe('600s');
    });

    it('runs for real when the body leaves dryRun out', async () => {
        const service = { run: jest.fn().mockResolvedValue({}) };
        const user = { id: 'u1' } as any;

        await new MaintenanceAdminController(service as any).run(
            user,
            ENUM_MAINTENANCE_SCRIPT.BUILTIN_SKILL,
            {}
        );

        expect(service.run).toHaveBeenCalledWith(
            ENUM_MAINTENANCE_SCRIPT.BUILTIN_SKILL,
            false,
            user
        );
    });
});
