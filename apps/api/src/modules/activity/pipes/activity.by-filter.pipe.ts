import { Injectable, PipeTransform } from '@nestjs/common';
import { ACTIVITY_BY_BOT } from 'src/modules/activity/constants/activity.list.constant';

// `?by=` on the workspace activity list: a member's user id, or "bot" for
// what nobody in the workspace did (the bot handing a chat to staff).
@Injectable()
export class ActivityByFilterPipe implements PipeTransform {
    transform(value?: string): Record<string, any> | undefined {
        const by = value?.trim();
        if (!by) return;

        return { by: by === ACTIVITY_BY_BOT ? null : by };
    }
}
