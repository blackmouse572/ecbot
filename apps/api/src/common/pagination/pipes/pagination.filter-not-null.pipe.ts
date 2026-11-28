import { Injectable, mixin, Type } from '@nestjs/common';

/**
 * The pipe takes no `ArgumentMetadata`: a query flag says everything the
 * filter needs. Named so tests can call `transform` with the flag alone.
 */
export interface IPaginationFilterNotNullPipe {
    transform(value: string | undefined): Record<string, unknown> | undefined;
}

/**
 * `?flag=true` narrows a nullable column to the rows where it is set, e.g.
 * conversations with an unresolved handoff. Absent or `false` leaves the query
 * unfiltered.
 */
export function PaginationFilterNotNullPipe(
    field: string
): Type<IPaginationFilterNotNullPipe> {
    @Injectable()
    class MixinPaginationFilterNotNullPipe implements IPaginationFilterNotNullPipe {
        transform(
            value: string | undefined
        ): Record<string, unknown> | undefined {
            if (!value || value === 'false') {
                return undefined;
            }

            return { [field]: { $ne: null } };
        }
    }

    return mixin(MixinPaginationFilterNotNullPipe);
}
