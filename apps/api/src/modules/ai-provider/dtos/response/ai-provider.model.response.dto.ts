import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class AiProviderModelResponseDto {
    @ApiProperty({
        description:
            'The value a model setting saves: a bare OpenRouter id, or `<slug>:<model>`.',
        example: 'claude:claude-sonnet-5-6',
        required: true,
    })
    @Expose()
    id: string;

    @ApiProperty({ example: 'Claude Sonnet 5.6', required: true })
    @Expose()
    name: string;
}
