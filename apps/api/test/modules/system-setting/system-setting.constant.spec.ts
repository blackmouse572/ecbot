import { SYSTEM_SETTINGS } from 'src/modules/system-setting/constants/system-setting.constant';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';

// Settings saved here are plain database rows shown in the admin app. A
// secret, a connection string or a URL others call back must stay in env.
const NEVER_EDITABLE =
    /KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL|URL|DSN|DATABASE|REDIS|EMBEDDING/;

// Public addresses Ecbot calls out to, which hold no secret.
const PUBLIC_URLS = [ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL];

describe('SYSTEM_SETTINGS', () => {
    it('defines every key once', () => {
        expect(SYSTEM_SETTINGS.map(setting => setting.key)).toEqual(
            Object.values(ENUM_SYSTEM_SETTING_KEY)
        );
    });

    it.each(
        Object.values(ENUM_SYSTEM_SETTING_KEY).filter(
            key => !PUBLIC_URLS.includes(key)
        )
    )('%s is not a secret, a connection or a data-shape setting', key => {
        expect(key).not.toMatch(NEVER_EDITABLE);
    });
});
