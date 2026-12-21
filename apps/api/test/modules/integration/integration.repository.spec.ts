import { ENUM_INTEGRATION_STATUS } from '../../../src/modules/integration/enums/integration.enum';
import { IntegrationChatLinkRepository } from '../../../src/modules/integration/repository/repositories/integration-chat-link.repository';
import { IntegrationRepository } from '../../../src/modules/integration/repository/repositories/integration.repository';

describe('IntegrationRepository', () => {
    const em = { count: jest.fn(), find: jest.fn() };
    const repository = new IntegrationRepository(em as any);

    beforeEach(() => jest.clearAllMocks());

    it('existsActive(null) looks for an active platform integration', async () => {
        em.count.mockResolvedValue(1);

        await expect(repository.existsActive(null)).resolves.toBe(true);

        expect(em.count).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                workspace: null,
                status: ENUM_INTEGRATION_STATUS.ACTIVE,
                deleted: false,
            })
        );
    });

    it('existsActive(id) scopes to that workspace and is false when none', async () => {
        em.count.mockResolvedValue(0);

        await expect(repository.existsActive('ws-1')).resolves.toBe(false);

        expect(em.count).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                workspace: 'ws-1',
                status: ENUM_INTEGRATION_STATUS.ACTIVE,
                deleted: false,
            })
        );
    });

    it('findActive filters like existsActive', async () => {
        em.find.mockResolvedValue([{ id: 'i1' }]);

        await expect(repository.findActive('ws-1')).resolves.toEqual([
            { id: 'i1' },
        ]);

        expect(em.find).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                workspace: 'ws-1',
                status: ENUM_INTEGRATION_STATUS.ACTIVE,
                deleted: false,
            }),
            expect.anything()
        );
    });
});

describe('IntegrationChatLinkRepository', () => {
    const em = { find: jest.fn() };
    const repository = new IntegrationChatLinkRepository(em as any);

    beforeEach(() => jest.clearAllMocks());

    it('findActiveByIntegrations returns active links of those integrations', async () => {
        em.find.mockResolvedValue([{ id: 'l1' }]);

        await expect(
            repository.findActiveByIntegrations(['i1', 'i2'])
        ).resolves.toEqual([{ id: 'l1' }]);

        expect(em.find).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                integration: { $in: ['i1', 'i2'] },
                status: 'ACTIVE',
                deleted: false,
            }),
            expect.anything()
        );
    });

    it('skips the query for an empty list', async () => {
        await expect(repository.findActiveByIntegrations([])).resolves.toEqual(
            []
        );
        expect(em.find).not.toHaveBeenCalled();
    });
});
