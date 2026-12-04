import { ApiProperty } from '@nestjs/swagger';

export class AgentBuilderToolPickDto {
    @ApiProperty({
        description: 'Marketplace toolkit slug',
        example: 'kiotviet',
    })
    slug: string;

    @ApiProperty({
        description:
            "What the agent would do with it, in the owner's language; empty when none was written",
    })
    reason: string;
}

export class AgentBuilderSuggestToolsResponseDto {
    @ApiProperty({
        type: [AgentBuilderToolPickDto],
        description: 'At most four, the most useful first',
    })
    tools: AgentBuilderToolPickDto[];
}
