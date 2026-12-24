import { BadRequestException, Injectable, mixin, Type } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { CLS_REQ, ClsService } from 'nestjs-cls';
import { IRequestApp } from 'src/common/request/interfaces/request.interface';

/** Takes the query value alone, like the not-null filter, so tests can call
 * `transform` without `ArgumentMetadata`. */
export interface IPaginationFilterUuidInArrayPipe {
    transform(value: string | undefined): Record<string, any> | undefined;
}

/**
 * `?param=<uuid>` narrows to the rows whose uuid[] column holds that id
 * (Postgres `@>`), e.g. the knowledge gaps one conversation asked. A value
 * that is not a uuid is refused here: the database would fail on the cast.
 */
export function PaginationFilterUuidInArrayPipe(
    field: string
): Type<IPaginationFilterUuidInArrayPipe> {
    @Injectable()
    class MixinPaginationFilterUuidInArrayPipe implements IPaginationFilterUuidInArrayPipe {
        constructor(private readonly cls: ClsService) {}

        transform(value: string | undefined): Record<string, any> | undefined {
            if (!value) {
                return undefined;
            }

            if (!isUUID(value)) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: 'request.invalidId',
                });
            }

            const request = this.cls.get<IRequestApp>(CLS_REQ);
            if (request) {
                request.__pagination = {
                    ...request.__pagination,
                    filters: {
                        ...request.__pagination?.filters,
                        [field]: value,
                    },
                };
            }

            return { [field]: { $contains: [value] } };
        }
    }

    return mixin(MixinPaginationFilterUuidInArrayPipe);
}
