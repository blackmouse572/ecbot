import { PaginationFilterNotNullPipe } from '../../../src/common/pagination/pipes/pagination.filter-not-null.pipe';

describe('PaginationFilterNotNullPipe', () => {
    const Pipe = PaginationFilterNotNullPipe('handoffAt');
    const pipe = new Pipe();

    it('leaves the query unfiltered when the flag is absent or false', () => {
        expect(pipe.transform(undefined)).toBeUndefined();
        expect(pipe.transform('false')).toBeUndefined();
    });

    it('narrows to the rows where the column is set when the flag is present', () => {
        expect(pipe.transform('true')).toEqual({
            handoffAt: { $ne: null },
        });
    });
});
