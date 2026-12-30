import { isAxiosError } from 'axios';
import * as Sentry from '@sentry/nestjs';
import { maskKeys, maskText } from './mask.util';

/** What an outside service (Meta, Threads, Zalo, ...) answered to a failed call. */
export interface IProviderFailure {
    method: string;
    host: string;
    /** URL path with ids replaced by `:id`, so one endpoint is one issue. */
    endpoint: string;
    /** HTTP status; absent when the call never got an answer. */
    status?: number;
    /** Network error code (ECONNRESET, ETIMEDOUT, ...) when there was no answer. */
    code?: string;
    /** The provider's error body, secrets masked, cut to BODY_LIMIT characters. */
    body?: string;
}

// Sentry.init's maxValueLength (instrument.ts) cuts every string at 1000
// characters, so a longer body would be cut again there.
const BODY_LIMIT = 1000;
const CAUSE_DEPTH = 3;
const SECRET_KEY = /token|secret|password|code|sign/i;
const ID_SEGMENT = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27}|[A-Za-z0-9_-]{24,})$/i;

/**
 * Finds the outside-service call behind an error: the error itself or one of
 * its causes (a Nest HttpException thrown with `{ cause }`). Only what is safe
 * to send to Sentry is kept: no query string, request body or headers, where
 * client secrets and tokens travel.
 */
export function describeProviderFailure(
    error: unknown
): IProviderFailure | null {
    let current: unknown = error;
    for (let depth = 0; current && depth <= CAUSE_DEPTH; depth++) {
        if (isAxiosError(current)) return fromAxios(current);
        current = (current as { cause?: unknown }).cause;
    }
    return null;
}

function fromAxios(error: {
    config?: { method?: string; url?: string; baseURL?: string };
    response?: { status?: number; data?: unknown };
    code?: string;
}): IProviderFailure {
    const url = parseUrl(error.config?.url, error.config?.baseURL);
    const status = error.response?.status;
    const body = error.response ? stringifyBody(error.response.data) : '';
    return {
        method: (error.config?.method ?? 'get').toUpperCase(),
        host: url?.host ?? 'unknown',
        endpoint: url ? normalizePath(url.pathname) : 'unknown',
        ...(status && { status }),
        ...(!error.response && error.code && { code: error.code }),
        ...(body && { body }),
    };
}

function parseUrl(url?: string, baseURL?: string): URL | null {
    try {
        return new URL(url ?? '', baseURL);
    } catch {
        return null;
    }
}

function normalizePath(path: string): string {
    return path
        .split('/')
        .map(segment =>
            // Telegram puts the bot token in the path: /bot<id>:<secret>/getMe
            /^bot\d+:/.test(segment)
                ? 'bot:token'
                : ID_SEGMENT.test(segment)
                  ? ':id'
                  : segment
        )
        .join('/');
}

function stringifyBody(data: unknown): string {
    if (data === undefined || data === null || data === '') return '';
    // Meta's `error.code` and `error_subcode` are numbers worth keeping.
    const text = maskText(
        typeof data === 'string'
            ? data
            : JSON.stringify(
                  maskKeys(data, SECRET_KEY, { secretStringsOnly: true })
              )
    );

    return text.length > BODY_LIMIT ? `${text.slice(0, BODY_LIMIT)}…` : text;
}

/** Who called the provider; the tags every provider-failure event carries. */
export interface IProviderFailureContext {
    route?: string;
    workspaceId?: string;
}

/** Sentry tags for a provider failure, shared by both exception filters. */
export function providerFailureTags(
    failure: IProviderFailure,
    context: IProviderFailureContext
): Record<string, string> {
    return {
        provider_host: failure.host,
        provider_status: providerAnswer(failure),
        ...(context.route && { route: context.route }),
        ...(context.workspaceId && { workspace_id: context.workspaceId }),
    };
}

/**
 * Sends one provider failure to Sentry as a warning, grouped by endpoint,
 * status and the route that called it, with the provider's answer attached so
 * a changed request or response schema shows up as its own issue.
 */
export function captureProviderFailure(
    failure: IProviderFailure,
    context: IProviderFailureContext
): void {
    const answer = providerAnswer(failure);
    Sentry.captureMessage(
        `Provider ${answer}: ${failure.method} ${failure.host}${failure.endpoint}`,
        {
            level: 'warning',
            fingerprint: [
                'provider-failure',
                failure.host,
                failure.endpoint,
                answer,
                context.route ?? '',
            ],
            tags: providerFailureTags(failure, context),
            contexts: { provider_response: { ...failure } },
        }
    );
}

function providerAnswer(failure: IProviderFailure): string {
    return String(failure.status ?? failure.code ?? 'no answer');
}

/**
 * The workspace a request acted on: the id WorkspaceGuard resolved, else the
 * raw `:workspace` param (a slug or id) when the guard itself refused it.
 */
export function requestWorkspaceId(request: {
    __workspace?: { id?: string };
    params?: Record<string, unknown>;
}): string | undefined {
    const param = request.params?.workspace;
    return (
        request.__workspace?.id ??
        (typeof param === 'string' ? param : undefined)
    );
}

/**
 * Reports an error a service caught (so no exception filter sees it), with
 * the provider's answer attached when the error came from an outside API.
 */
export function captureCaughtError(
    error: unknown,
    {
        tags,
        extra,
        route,
        workspaceId,
    }: IProviderFailureContext & {
        tags: Record<string, string>;
        extra?: Record<string, unknown>;
    }
): void {
    const failure = describeProviderFailure(error);
    Sentry.captureException(error, {
        tags: failure
            ? {
                  ...tags,
                  ...providerFailureTags(failure, { route, workspaceId }),
              }
            : tags,
        extra,
        ...(failure && { contexts: { provider_response: { ...failure } } }),
    });
}
