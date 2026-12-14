import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class ConversationHandoffBriefResponseDto {
    @Expose()
    @ApiProperty({ description: 'What the customer wants from staff now' })
    needs: string;

    @Expose()
    @ApiProperty({ description: 'Details the customer already gave' })
    given: string;

    @Expose()
    @ApiProperty({
        description: 'What the assistant told the customer staff would do',
    })
    promised: string;

    @Expose()
    @ApiProperty({
        description: 'Customer questions nobody answered yet, newest last',
        type: [String],
    })
    unanswered: string[];

    @Expose()
    @ApiProperty({ description: 'When the brief was written (ISO)' })
    writtenAt: string;

    @Expose()
    @ApiProperty({
        description: 'When the newest message the brief read was sent (ISO)',
    })
    untilAt: string;
}
