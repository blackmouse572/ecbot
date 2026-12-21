import { Injectable } from '@nestjs/common';
import { ENUM_INTEGRATION_PROVIDER } from '../enums/integration.enum';
import { IAlertCapable } from '../interfaces/alert-capable.interface';
import { IIntegrationProvider } from '../interfaces/integration-provider.interface';
import { WebhookIntegrationProvider } from '../providers/webhook.integration-provider';

@Injectable()
export class IntegrationProviderRegistry {
    private readonly providers: Map<
        ENUM_INTEGRATION_PROVIDER,
        IIntegrationProvider & IAlertCapable
    >;

    constructor(webhook: WebhookIntegrationProvider) {
        this.providers = new Map([[webhook.type, webhook]]);
    }

    get(type: ENUM_INTEGRATION_PROVIDER): IIntegrationProvider & IAlertCapable {
        const provider = this.providers.get(type);

        if (!provider) {
            throw new Error(`No integration provider for ${type}`);
        }

        return provider;
    }
}
