import { randomUUID } from 'crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
    CUSTOMER_ERASE_MAX_IDS,
    CustomerAdminBatchDeleteRequestDto,
} from 'src/modules/customer/dtos/request/customer.admin-batch-delete.request.dto';

describe('CustomerAdminBatchDeleteRequestDto', () => {
    const ids = (n: number) => Array.from({ length: n }, () => randomUUID());
    const errorsFor = (n: number) =>
        validate(
            plainToInstance(CustomerAdminBatchDeleteRequestDto, { ids: ids(n) })
        );

    it('keeps each erase request small enough to finish in one request', async () => {
        expect(CUSTOMER_ERASE_MAX_IDS).toBe(20);
        expect(await errorsFor(CUSTOMER_ERASE_MAX_IDS)).toHaveLength(0);
        expect(await errorsFor(CUSTOMER_ERASE_MAX_IDS + 1)).not.toHaveLength(0);
    });
});
