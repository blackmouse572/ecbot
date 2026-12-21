import { registerAs } from '@nestjs/config';

export default registerAs('wechat', (): Record<string, any> => ({
    apiUrl: process.env.WECHAT_API_URL || 'https://api.weixin.qq.com',
    // The fixed IPs this API calls WeChat from. A shop adds them to its
    // Official Account's IP whitelist, so the connect guide shows them.
    egressIps: (process.env.WECHAT_EGRESS_IPS ?? '')
        .split(',')
        .map(ip => ip.trim())
        .filter(Boolean),
}));
