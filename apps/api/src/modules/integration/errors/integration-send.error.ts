export type IntegrationSendErrorKind =
    'RETRY' | 'RECIPIENT_GONE' | 'CREDENTIAL_INVALID';

export class IntegrationSendError extends Error {
    constructor(
        readonly kind: IntegrationSendErrorKind,
        message: string
    ) {
        super(message);
        this.name = 'IntegrationSendError';
    }
}
