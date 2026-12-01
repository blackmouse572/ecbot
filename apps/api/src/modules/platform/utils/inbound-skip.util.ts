import { Logger } from '@nestjs/common';
import { INBOUND_SKIP_EVENT } from '../constants/inbound-drop.constant';
import { IInboundSkip } from '../interfaces/inbound-drop.interface';

/** An inbound message the agent chose not to answer. Info log only. */
export function logInboundSkip(logger: Logger, skip: IInboundSkip): void {
    logger.log(
        { event: INBOUND_SKIP_EVENT, ...skip },
        `inbound message skipped: ${skip.reason}`
    );
}
