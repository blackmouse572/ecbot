import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsDefined,
    IsIn,
    IsUUID,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import { IDestination } from '../../interfaces/integration-destination.interface';
import { IntegrationEventTaskDto } from './integration-event.task.dto';

const DESTINATION_KINDS: IDestination['kind'][] = ['WEBHOOK', 'CHAT'];

export class IntegrationDestinationTaskDto {
    @ApiProperty({ enum: DESTINATION_KINDS })
    @IsDefined()
    @IsIn(DESTINATION_KINDS)
    kind: IDestination['kind'];

    @ApiPropertyOptional({ description: 'WEBHOOK: the integrations row' })
    @ValidateIf(({ kind }: IntegrationDestinationTaskDto) => kind === 'WEBHOOK')
    @IsDefined()
    @IsUUID()
    integrationId?: string;

    @ApiPropertyOptional({
        description: 'CHAT: the integration_chat_links row',
    })
    @ValidateIf(({ kind }: IntegrationDestinationTaskDto) => kind === 'CHAT')
    @IsDefined()
    @IsUUID()
    linkId?: string;
}

export class IntegrationDeliveryTaskDto extends IntegrationEventTaskDto {
    @ApiProperty({ type: IntegrationDestinationTaskDto })
    @IsDefined()
    @ValidateNested()
    @Type(() => IntegrationDestinationTaskDto)
    destination: IntegrationDestinationTaskDto;
}
