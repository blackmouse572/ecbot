import { Injectable, mixin, Type } from '@nestjs/common';
import { PipeTransform } from '@nestjs/common/interfaces';

/**
 * `?flag=true` narrows a nullable column to the rows where it is set, e.g.
 * conversations with an unresolved handoff. Absent or `false` leaves the query
 * unfiltered.
 */
export function PaginationFilterNotNullPipe(
    field: string
): Type<PipeTransform> {
    @Injectable()
    class MixinPaginationFilterNotNullPipe implements PipeTransform {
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
