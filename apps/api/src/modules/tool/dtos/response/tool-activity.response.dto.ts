import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ToolInvocationStatsResponseDto } from 'src/modules/tool/dtos/response/tool.admin.response.dto';
import { ToolInvocationResponseDto } from 'src/modules/tool/dtos/response/tool-invocation.response.dto';

/** What a tool's page shows before its settings: how it runs and who uses it. */
export class ToolActivityResponseDto {
    @Expose()
    @ApiProperty({
        type: ToolInvocationStatsResponseDto,
        description: 'Runs over the last 7 days, per status',
    })
    @Type(() => ToolInvocationStatsResponseDto)
    stats!: ToolInvocationStatsResponseDto;

    @Expose()
    @ApiProperty({
        type: ToolInvocationResponseDto,
        isArray: true,
        description: 'The newest runs, newest first, without their output',
    })
    @Type(() => ToolInvocationResponseDto)
    recent!: ToolInvocationResponseDto[];

    @Expose()
    @ApiProperty({
        type: String,
        isArray: true,
        description: 'Agents that have the tool turned on',
    })
    chatbotIds!: string[];
}
