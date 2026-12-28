import * as Sentry from '@sentry/nestjs';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { firstValueFrom } from 'rxjs';
import { getInternalAuthHeader } from '@app/common/utils/gcp-id-token.util';
import { getInternalTokenHeader } from '@app/common/utils/ai-internal-headers.util';
import { KNOWLEDGE_LINK_CHECK_HTTP_TIMEOUT_MS } from '../constants/knowledge-ingest.constant';
import { KnowledgeItemLinkCheckResponseDto } from '../dtos/response/knowledge-item.link-check.response.dto';
import { ENUM_KNOWLEDGE_LINK_CHECK_ERROR } from '../enums/knowledge-link-check-error.enum';

@Injectable()
export class KnowledgeLinkCheckService {
    private readonly logger = new Logger(KnowledgeLinkCheckService.name);
    private readonly aiBackendUrl: string;

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService
    ) {
        this.aiBackendUrl =
            this.configService.get<string>('ai.backend.url') ??
            'http://localhost:8000';
    }

    /** What a pasted link holds before the item is saved (Google Sheets, Docs, Slides). */
    async check(url: string): Promise<KnowledgeItemLinkCheckResponseDto> {
        try {
            const resp = await firstValueFrom(
                this.httpService.post(
                    `${this.aiBackendUrl}/api/rag/links/check`,
                    { url },
                    {
                        timeout: KNOWLEDGE_LINK_CHECK_HTTP_TIMEOUT_MS,
                        headers: {
                            ...(await getInternalAuthHeader(this.aiBackendUrl)),
                            ...getInternalTokenHeader(this.configService),
                            'Content-Type': 'application/json',
                        },
                    }
                )
            );
            const data = (resp.data as { data?: Record<string, unknown> })
                ?.data;
            return plainToInstance(
                KnowledgeItemLinkCheckResponseDto,
                // A readable file has no error: leave it out, not null.
                data
                    ? { found: true, ...data, error: data.error ?? undefined }
                    : { found: false },
                { excludeExtraneousValues: true }
            );
        } catch (err: unknown) {
            // Google down, or the file too big to download: the owner can try
            // again; the item would fail the same way if saved now.
            // Every failure shows the owner the same card, so keep the cause.
            this.logger.warn(`link check failed: ${String(err)}`);
            Sentry.captureException(err, {
                tags: { feature: 'knowledge_link_check' },
                extra: { host: safeHost(url) },
            });
            return plainToInstance(
                KnowledgeItemLinkCheckResponseDto,
                {
                    found: true,
                    error: ENUM_KNOWLEDGE_LINK_CHECK_ERROR.UNREADABLE,
                },
                { excludeExtraneousValues: true }
            );
        }
    }
}

/** The link's host only: a shared file's path is its access key. */
function safeHost(url: string): string | undefined {
    try {
        return new URL(url).host;
    } catch {
        return undefined;
    }
}
