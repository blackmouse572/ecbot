import { registerDecorator, ValidationOptions } from 'class-validator';
import { MARKETING_POST_PLATFORM_LIMIT } from '../constants/marketing-post.constant';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';

/** Each key is a channel, each value non-empty text within that channel's limit. */
export function IsMarketingPostVariants(options?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            name: 'isMarketingPostVariants',
            target: object.constructor,
            propertyName,
            options: {
                message: 'marketingPost.error.variantsInvalid',
                ...options,
            },
            validator: {
                validate(value: unknown) {
                    if (!value || typeof value !== 'object') return false;
                    return Object.entries(value).every(
                        ([platform, text]) =>
                            platform in MARKETING_POST_PLATFORM_LIMIT &&
                            typeof text === 'string' &&
                            text.trim().length > 0 &&
                            text.length <=
                                MARKETING_POST_PLATFORM_LIMIT[
                                    platform as ENUM_MARKETING_POST_PLATFORM
                                ].maxText
                    );
                },
            },
        });
    };
}
