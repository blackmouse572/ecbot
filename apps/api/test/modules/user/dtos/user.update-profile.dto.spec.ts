import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserUpdateProfileRequestDto } from 'src/modules/user/dtos/request/user.update-profile.dto';

// Sign-up never asks for gender, so a profile edit that sends only name and
// country must pass validation.
describe('UserUpdateProfileRequestDto', () => {
    const build = (body: Record<string, unknown>) =>
        plainToInstance(UserUpdateProfileRequestDto, body);

    it('accepts name and country without gender', async () => {
        const errors = await validate(
            build({
                name: 'Lan Nguyen',
                country: '6c178210-85e5-4b5f-b63b-615f959c70a8',
            })
        );

        expect(errors).toEqual([]);
    });

    it('still rejects an unknown gender value', async () => {
        const errors = await validate(
            build({
                name: 'Lan Nguyen',
                country: '6c178210-85e5-4b5f-b63b-615f959c70a8',
                gender: 'OTHER',
            })
        );

        expect(errors.map(e => e.property)).toEqual(['gender']);
    });
});

// The app's preset picker sends a DiceBear "thumbs" URL as `avatar`. Any
// other URL (a tracking pixel, someone else's image host) is refused.
describe('UserUpdateProfileRequestDto avatar', () => {
    const build = (avatar?: string): UserUpdateProfileRequestDto => {
        const dto = new UserUpdateProfileRequestDto();
        dto.name = 'Lan';
        dto.country = 'vn';
        dto.avatar = avatar;
        return dto;
    };
    const avatarError = async (avatar?: string) =>
        (await validate(build(avatar))).find(e => e.property === 'avatar');

    it('accepts a preset face with one colour', async () => {
        expect(
            await avatarError(
                'https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=dbeafe&shapeColor=1d4ed8'
            )
        ).toBeUndefined();
    });

    it('accepts the grey preset (several colours)', async () => {
        expect(
            await avatarError(
                'https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=343437,5e5e62,8c8c90,b6b6b9&shapeColor=c4c4c8,9a9a9e,6e6e72'
            )
        ).toBeUndefined();
    });

    it('accepts no avatar', async () => {
        expect(await avatarError(undefined)).toBeUndefined();
    });

    it('refuses any other URL', async () => {
        expect(
            await avatarError('https://evil.example/pixel.png')
        ).toBeDefined();
        expect(
            await avatarError(
                'https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=dbeafe&shapeColor=1d4ed8&x=<script>'
            )
        ).toBeDefined();
    });
});
