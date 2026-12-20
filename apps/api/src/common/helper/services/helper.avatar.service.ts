import { Injectable } from '@nestjs/common';
import { HELPER_AVATAR_BACKGROUNDS } from 'src/common/helper/constants/helper.avatar.constant';
import { ENUM_HELPER_AVATAR_COLOR } from 'src/common/helper/enums/helper.enum';
import { IHelperAvatarService } from 'src/common/helper/interfaces/helper.avatar-service.interface';

const DICEBEAR_BASE_URL = 'https://api.dicebear.com/10.x';

@Injectable()
export class HelperAvatarService implements IHelperAvatarService {
    // Grayscale thumbs, used for user profile avatars.
    generateUserAvatar(seed: string): string {
        return (
            `${DICEBEAR_BASE_URL}/thumbs/svg?seed=${encodeURIComponent(seed)}` +
            '&backgroundColor=343437,5e5e62,8c8c90,b6b6b9' +
            '&shapeColor=c4c4c8,9a9a9e,6e6e72'
        );
    }

    // Loops, close-up scale, used for workspace avatars. A colour tints the
    // background; without one the artwork keeps its own.
    generateWorkspaceAvatar(
        seed: string,
        color?: ENUM_HELPER_AVATAR_COLOR
    ): string {
        const url = `${DICEBEAR_BASE_URL}/loops/svg?seed=${encodeURIComponent(seed)}&scale=1.4`;

        return color
            ? `${url}&backgroundColor=${HELPER_AVATAR_BACKGROUNDS[color]}`
            : url;
    }

    workspaceAvatarSeed(avatar?: string | null): string | undefined {
        if (!avatar?.startsWith(`${DICEBEAR_BASE_URL}/loops/svg?`)) {
            return undefined;
        }

        try {
            return new URL(avatar).searchParams.get('seed') ?? undefined;
        } catch {
            return undefined;
        }
    }
}
