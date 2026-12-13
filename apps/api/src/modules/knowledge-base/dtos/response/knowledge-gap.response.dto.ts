import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';

export class KnowledgeGapResponseDto {
    @Expose()
    @ApiProperty({ format: 'uuid' })
    id: string;

    @Expose()
    @ApiProperty({
        description: 'The customer question the agent could not answer',
        example: 'Shop có giao hàng ra Phú Quốc không?',
    })
    question: string;

    @Expose()
    @ApiProperty({ description: 'How many conversations asked it' })
    askCount: number;

    @Expose()
    @ApiProperty()
    lastAskedAt: Date;

    @Expose()
    @Transform(({ obj }) => obj.chatbot?.id)
    @ApiProperty({
        format: 'uuid',
        description: 'The agent that got the question',
    })
    chatbotId: string;
}
