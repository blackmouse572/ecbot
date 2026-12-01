import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

/**
 * A list's `tag` query fragment as tag ids: a comma list passed raw by the
 * equal pipe. No param is undefined; anything but ids is 400.
 */
export function customerTagIdsFromQuery(
    tag?: Record<string, any>
): string[] | undefined {
    const rawTag: unknown = tag?.tag;
    if (rawTag === undefined) return undefined;

    const tagIds =
        typeof rawTag === 'string'
            ? rawTag.split(',').map(id => id.trim())
            : [];
    if (!tagIds.length || !tagIds.every(id => isUUID(id))) {
        throw new BadRequestException({
            statusCode: 400,
            message: 'request.validation',
        });
    }
    return tagIds;
}
