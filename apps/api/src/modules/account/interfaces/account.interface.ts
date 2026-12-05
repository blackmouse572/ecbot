import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';
import { AccountEntity } from '../repository/entities/account.entity';
import { Cookie } from '../repository/entities/cookie.entity';
import { Proxy } from '../repository/entities/proxy.entity';

export type IAccountDoc = AccountEntity;

export interface IAccountEntity extends Omit<
    AccountEntity,
    'cookies' | 'proxies'
> {
    cookies: Cookie[];
    proxies: Proxy[];
}

/** An account a link refused because another workspace already has it. */
export interface IAccountSkippedPage {
    externalId: string;
    name: string;
    avatar?: string;
    type: ENUM_ACCOUNT_TYPE;
    /** Display name only: the owning workspace id is not exposed. */
    workspace?: { name: string };
}

export interface IAccountEntityWithPages extends IAccountEntity {
    pages: any;
    skippedPages?: IAccountSkippedPage[];
}
