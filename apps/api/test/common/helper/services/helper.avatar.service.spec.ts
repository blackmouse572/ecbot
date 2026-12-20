import { ENUM_HELPER_AVATAR_COLOR } from '../../../../src/common/helper/enums/helper.enum';
import { HelperAvatarService } from '../../../../src/common/helper/services/helper.avatar.service';

describe('HelperAvatarService workspace avatars', () => {
    const service = new HelperAvatarService();

    it('keeps the plain URL when no colour is picked', () => {
        expect(service.generateWorkspaceAvatar('aurora')).toBe(
            'https://api.dicebear.com/10.x/loops/svg?seed=aurora&scale=1.4'
        );
    });

    it('tints the background with the picked colour', () => {
        expect(
            service.generateWorkspaceAvatar(
                'aurora',
                ENUM_HELPER_AVATAR_COLOR.BLUE
            )
        ).toBe(
            'https://api.dicebear.com/10.x/loops/svg?seed=aurora&scale=1.4&backgroundColor=dbeafe'
        );
    });

    it('reads the seed back from one of its own URLs, with or without a colour', () => {
        const plain = service.generateWorkspaceAvatar('aurora');
        const tinted = service.generateWorkspaceAvatar(
            'aurora',
            ENUM_HELPER_AVATAR_COLOR.PINK
        );

        expect(service.workspaceAvatarSeed(plain)).toBe('aurora');
        expect(service.workspaceAvatarSeed(tinted)).toBe('aurora');
    });

    it('reads no seed from an uploaded image or an empty avatar', () => {
        expect(
            service.workspaceAvatarSeed('https://cdn.example.com/logo.png')
        ).toBeUndefined();
        expect(service.workspaceAvatarSeed('')).toBeUndefined();
        expect(service.workspaceAvatarSeed(undefined)).toBeUndefined();
    });
});
