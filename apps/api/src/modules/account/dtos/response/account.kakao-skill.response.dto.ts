import { ApiProperty } from '@nestjs/swagger';

/** The skill server URL the shop pastes into Kakao i Open Builder. */
export class AccountKakaoSkillResponseDto {
    @ApiProperty({
        description: 'Account id',
        example: '820a8918-85e4-4582-8185-c2c3611d5ab8',
        required: true,
    })
    id: string;

    @ApiProperty({
        description:
            'Skill server URL. It carries a secret, so share it only with Kakao.',
        example:
            'https://api.ecbot.dev/api/v1/public/webhooks/kakao/2c3f0b6e-3a1d-4a2c-9f9d-2a1e5c7b41aa/fLqpaHJMpm6taTdL6MA6jtt6ZIX9Un8g',
        required: true,
    })
    skillUrl: string;
}
