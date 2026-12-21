import {
    ENUM_INTEGRATION_CAPABILITY,
    ENUM_INTEGRATION_PROVIDER,
} from '../enums/integration.enum';
import { IntegrationEntity } from '../repository/entities/integration.entity';
import { IConnectedIntegration } from './connected-integration.interface';

export interface IIntegrationProvider {
    readonly type: ENUM_INTEGRATION_PROVIDER;
    readonly capabilities: ENUM_INTEGRATION_CAPABILITY[];
    /** No outside side effects. */
    validate(input: unknown): Promise<IConnectedIntegration>;
    /** e.g. register the bot's webhook. */
    activate(integration: IntegrationEntity): Promise<void>;
    /** Best effort, never throws. */
    disconnect(integration: IntegrationEntity): Promise<void>;
}
