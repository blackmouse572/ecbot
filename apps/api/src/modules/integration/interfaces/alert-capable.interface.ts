import { IntegrationEntity } from '../repository/entities/integration.entity';
import { IWorkspaceEvent } from './workspace-event.interface';

export interface IAlertCapable {
    sendAlert(
        integration: IntegrationEntity,
        chatId: string | null,
        event: IWorkspaceEvent,
        url?: string
    ): Promise<void>;
}
