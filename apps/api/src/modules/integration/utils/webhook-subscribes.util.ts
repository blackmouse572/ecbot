import { ENUM_INTEGRATION_PROVIDER } from '../enums/integration.enum';
import { ENUM_WORKSPACE_EVENT } from '../enums/workspace-event.enum';
import { IntegrationEntity } from '../repository/entities/integration.entity';

/** Whether this integration is a webhook that asked for the event type. */
export function webhookSubscribes(
    integration: Pick<IntegrationEntity, 'provider' | 'config'>,
    type: ENUM_WORKSPACE_EVENT
): boolean {
    const { events } = integration.config;

    return (
        integration.provider === ENUM_INTEGRATION_PROVIDER.WEBHOOK &&
        Array.isArray(events) &&
        events.includes(type)
    );
}
