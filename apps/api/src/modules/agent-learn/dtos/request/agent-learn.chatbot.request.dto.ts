import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AgentLearnChatbotRequestDto {
    @ApiProperty({
        description:
            "The agent the builder made from this run's draft, in the same workspace",
    })
    @IsUUID()
    chatbotId: string;
}
