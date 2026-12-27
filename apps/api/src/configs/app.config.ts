import { AppEnvDto } from '@app/app/dtos/app.env.dto';
import { validateUtil } from '@app/app/validate-util.ts';
import { registerAs } from '@nestjs/config';
import { version } from 'package.json';

// process.env values are always strings, so feature flags are compared
// against the literal 'true' rather than coerced with Boolean().
const isFlagOn = (value?: string): boolean => value === 'true';

export default registerAs('app', (): Record<string, any> => {
    validateUtil(process.env, AppEnvDto);

    // Number.parseInt('') is NaN, and an empty string sails through the DTO's
    // @IsOptional/@IsNumber check (class-transformer's Type(() => Number)
    // coerces '' to 0, which passes @Min(0)) — so fall back to 1 for any
    // empty/invalid value rather than trusting the parse blindly.
    const trustProxyHopsParsed = Number.parseInt(
        process.env.APP_TRUST_PROXY_HOPS ?? '1',
        10
    );
    const trustProxyHops = Number.isNaN(trustProxyHopsParsed)
        ? 1
        : trustProxyHopsParsed;

    return {
        name: process.env.APP_NAME,
        env: process.env.APP_ENV,
        timezone: process.env.APP_TIMEZONE,
        version,
        // The commit this image was built from, passed in by the deploy as
        // build args (see Dockerfile). Served at /api/public/build-info.
        build: {
            commit: process.env.GIT_COMMIT_SHA,
            branch: process.env.GIT_BRANCH,
            builtAt: process.env.BUILT_AT,
        },
        globalPrefix: '/api',
        // Origin of this backend as reachable from the public internet
        // (e.g. https://eccho.onrender.com). Used to build absolute URLs for
        // provider-registered webhooks. Distinct from home.url (the frontend).
        backendUrl: process.env.API_BACKEND_URL,
        // The one master key (64 hex chars) that encrypts secrets saved in the
        // database, such as AI provider keys. Unset: saving one is refused.
        secretKey: process.env.SECRET_KEY,

        http: {
            host: process.env.HTTP_HOST,
            port: Number.parseInt(process.env.PORT ?? process.env.HTTP_PORT),
        },
        // Reverse-proxy hops trusted for req.ip (Express `trust proxy`). Behind
        // a load balancer this must be >=1, or every client resolves to the
        // same IP and shares one throttle bucket. Must equal the exact number
        // of proxies in front of the API — a higher value lets clients spoof
        // their IP via X-Forwarded-For and evade rate limits.
        trustProxyHops,
        urlVersion: {
            enable: isFlagOn(process.env.URL_VERSIONING_ENABLE),
            prefix: 'v',
            version: process.env.URL_VERSION,
        },
        localTunnel: {
            enable: isFlagOn(process.env.LOCAL_TUNNEL_ENABLE),
            subdomain: process.env.LOCAL_TUNNEL_SUBDOMAIN,
        },
    };
});
