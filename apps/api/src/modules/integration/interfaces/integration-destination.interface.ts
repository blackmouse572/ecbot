/** Where one event goes: a webhook, or one member's linked chat. */
export type IDestination =
    | { kind: 'WEBHOOK'; integrationId: string }
    | { kind: 'CHAT'; linkId: string };
