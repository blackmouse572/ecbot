import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsDateString,
    IsDefined,
    IsEnum,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    IsUUID,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import { ENUM_INTEGRATION_PROCESS } from '../../enums/integration.enum';
import { ENUM_WORKSPACE_EVENT } from '../../enums/workspace-event.enum';
import { IWorkspaceEvent } from '../../interfaces/workspace-event.interface';

export class WorkspaceEventTaskDto implements IWorkspaceEvent {
    @ApiProperty({ example: 'evt_7c1e2b4a-1d2f-4c3b-9a8e-0f1e2d3c4b5a' })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    id: string;

    @ApiProperty({ enum: ENUM_WORKSPACE_EVENT })
    @IsDefined()
    @IsEnum(ENUM_WORKSPACE_EVENT)
    type: ENUM_WORKSPACE_EVENT;

    @ApiProperty({
        type: String,
        nullable: true,
        description: 'Null for a platform event',
    })
    @ValidateIf(
        ({ workspaceId }: WorkspaceEventTaskDto) => workspaceId !== null
    )
    @IsDefined()
    @IsUUID()
    workspaceId: string | null;

    @ApiProperty({ type: [String] })
    @IsDefined()
    @IsArray()
    @IsString({ each: true })
    recipientIds: string[];

    @ApiProperty()
    @IsDefined()
    @IsString()
    title: string;

    @ApiProperty()
    @IsDefined()
    @IsString()
    message: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    actionUrl?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    actionText?: string;

    @ApiProperty({
        type: 'object',
        additionalProperties: { type: 'string' },
        description: 'Ids and enums only',
    })
    @IsDefined()
    @IsObject()
    data: Record<string, string>;

    @ApiProperty({ format: 'date-time' })
    @IsDefined()
    @IsDateString()
    createdAt: string;
}

export class IntegrationEventTaskDto {
    @ApiProperty({ enum: ENUM_INTEGRATION_PROCESS })
    @IsDefined()
    @IsEnum(ENUM_INTEGRATION_PROCESS)
    jobName: ENUM_INTEGRATION_PROCESS;

    @ApiProperty({ type: WorkspaceEventTaskDto })
    @IsDefined()
    @ValidateNested()
    @Type(() => WorkspaceEventTaskDto)
    event: WorkspaceEventTaskDto;
}
