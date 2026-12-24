export const CLIENT_CREDENTIAL_POLICY_ABILITY_META_KEY =
    'ClientCredentialPolicyAbilityMetaKey';

// "Dùng lần cuối" moves at most this often, so a busy key writes rarely.
export const CLIENT_CREDENTIAL_LAST_USED_STEP_MS = 5 * 60 * 1000;
