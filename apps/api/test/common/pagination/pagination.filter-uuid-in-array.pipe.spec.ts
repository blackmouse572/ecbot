import { BadRequestException } from '@nestjs/common';
import { PaginationFilterUuidInArrayPipe } from '../../../src/common/pagination/pipes/pagination.filter-uuid-in-array.pipe';

describe('PaginationFilterUuidInArrayPipe', () => {
    const id = '3ca2b0d4-6a0e-4c84-9b1e-2f5d6c7a8b90';
    const request: Record<string, any> = {};
    const Pipe = PaginationFilterUuidInArrayPipe('askedConversationIds');
    const pipe = new Pipe({ get: () => request } as any);

    it('leaves the query unfiltered without a value', () => {
        expect(pipe.transform(undefined)).toBeUndefined();
    });

    it('narrows to the rows whose uuid[] column holds the id', () => {
        expect(pipe.transform(id)).toEqual({
            askedConversationIds: { $contains: [id] },
        });
        expect(request.__pagination.filters).toEqual({
            askedConversationIds: id,
        });
    });

    it('refuses a value that is not a uuid, before it reaches the database', () => {
        expect(() => pipe.transform('not-a-uuid')).toThrow(BadRequestException);
    });
});
