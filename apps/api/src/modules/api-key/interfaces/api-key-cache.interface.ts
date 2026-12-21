import { ApiKeyEntity } from 'src/modules/api-key/repository/entities/api-key.entity';

/**
 * The API key fields ApiKeyXApiKeyGuard checks, as kept in the shared cache.
 * `hash` is the stored sha256 of key and secret, the same value the database
 * holds; it cannot be used to sign in.
 */
export type IApiKeyCached = Pick<
    ApiKeyEntity,
    | 'id'
    | 'name'
    | 'key'
    | 'type'
    | 'hash'
    | 'isActive'
    | 'startDate'
    | 'endDate'
>;
