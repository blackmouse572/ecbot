import { CustomerService } from '../../../src/modules/customer/services/customer.service';

// A phone the customer typed in chat (read by the classifier) fills an empty
// phone and runs the duplicate check; it never replaces a phone already saved.
describe('CustomerService.fillPhoneIfEmpty', () => {
    let service: CustomerService;
    const customerRepository = {
        findOneById: jest.fn(),
        updateEntity: jest.fn(),
    };

    beforeEach(() => {
        jest.clearAllMocks();
        service = new CustomerService(
            customerRepository as any,
            { updateEntity: jest.fn() } as any,
            { get: jest.fn() } as any
        );
        customerRepository.updateEntity.mockImplementation(
            async (_where, patch) => ({
                id: 'cust-1',
                workspace: { id: 'ws-1' },
                ...patch,
            })
        );
    });

    it('saves the phone and runs the duplicate check when none is saved', async () => {
        customerRepository.findOneById.mockResolvedValue({
            id: 'cust-1',
            workspace: { id: 'ws-1' },
            phone: null,
        });
        const hook = jest.spyOn(service as any, '_onContactFieldChanged');

        await expect(
            service.fillPhoneIfEmpty('cust-1', '0706601021')
        ).resolves.toBe(true);

        expect(customerRepository.updateEntity).toHaveBeenCalledWith(
            { id: 'cust-1' },
            { phone: '0706601021' }
        );
        expect(hook).toHaveBeenCalledWith(
            'cust-1',
            'phone',
            '0706601021',
            'ws-1'
        );
    });

    it('keeps a phone already saved', async () => {
        customerRepository.findOneById.mockResolvedValue({
            id: 'cust-1',
            workspace: { id: 'ws-1' },
            phone: '0912345678',
        });

        await expect(
            service.fillPhoneIfEmpty('cust-1', '0706601021')
        ).resolves.toBe(false);

        expect(customerRepository.updateEntity).not.toHaveBeenCalled();
    });

    it('does nothing for a missing customer or an empty phone', async () => {
        customerRepository.findOneById.mockResolvedValue(null);

        await expect(
            service.fillPhoneIfEmpty('gone', '0706601021')
        ).resolves.toBe(false);
        await expect(service.fillPhoneIfEmpty('cust-1', '')).resolves.toBe(
            false
        );
        expect(customerRepository.updateEntity).not.toHaveBeenCalled();
    });
});
