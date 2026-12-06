import { ENUM_ACCOUNT_SKIP_REASON } from '../enums/account.enum';
import { IAccountSkippedPage } from '../interfaces/account.interface';

/**
 * The free channels of one connect. Each account new to the workspace takes
 * one, in the order asked; one already connected here takes none, since
 * re-linking only refreshes it. Accounts left without a channel are kept in
 * `skipped` for the connect dialog.
 */
export class AccountChannelSlots {
    readonly skipped: IAccountSkippedPage[] = [];
    private free: number | null;

    constructor(
        private readonly used: number,
        private readonly limit: number | null,
        private readonly existsHere: (externalId: string) => Promise<boolean>,
        private readonly refuseWith: (used: number, limit: number) => never
    ) {
        this.free = limit === null ? null : Math.max(limit - used, 0);
    }

    hasFree(): boolean {
        return this.free === null || this.free > 0;
    }

    /** Takes a channel for `externalId`, or refuses the request (422). */
    async take(externalId: string): Promise<void> {
        if (!(await this.tryTake(externalId))) this.refuse();
    }

    /** Takes a channel for `account`, or records it as skipped. */
    async takeOrSkip(
        account: Omit<IAccountSkippedPage, 'reason' | 'workspace'>
    ): Promise<boolean> {
        if (await this.tryTake(account.externalId)) return true;
        this.skipped.push({
            ...account,
            reason: ENUM_ACCOUNT_SKIP_REASON.PLAN_LIMIT,
        });
        return false;
    }

    refuse(): never {
        return this.refuseWith(this.used, this.limit ?? 0);
    }

    private async tryTake(externalId: string): Promise<boolean> {
        if (this.free === null) return true;
        if (await this.existsHere(externalId)) return true;
        if (this.free <= 0) return false;
        this.free -= 1;
        return true;
    }
}
