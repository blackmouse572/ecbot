import { ENUM_HELPER_AVATAR_COLOR } from 'src/common/helper/enums/helper.enum';

export interface IHelperAvatarService {
    generateUserAvatar(seed: string): string;
    generateWorkspaceAvatar(
        seed: string,
        color?: ENUM_HELPER_AVATAR_COLOR
    ): string;
    /** The seed behind one of our generated workspace avatars, if it is one. */
    workspaceAvatarSeed(avatar?: string | null): string | undefined;
}
