import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getInternalTokenHeader } from '@app/common/utils/ai-internal-headers.util';
import { getInternalAuthHeader } from '@app/common/utils/gcp-id-token.util';
import type { SystemOneQuestion } from '@repo/agent-blueprint';
import { createInterface } from 'readline';
import type { Readable } from 'stream';
import { AGENT_LEARN_AI_TIMEOUT_MS } from '../constants/agent-learn.constant';
import type {
    IAgentLearnAiEvent,
    IAgentLearnSourcePayload,
} from '../interfaces/agent-learn.interface';

export interface IAgentLearnAiRequest {
    sources: IAgentLearnSourcePayload[];
    questions: Record<string, SystemOneQuestion>;
    fields: Record<string, string>;
    greeting: string | null;
}

/** Calls apps/ai `/decision/learn` and reads its NDJSON events as they come. */
@Injectable()
export class AgentLearnAiService {
    private readonly baseUrl: string;

    constructor(
        private readonly http: HttpService,
        private readonly config: ConfigService
    ) {
        this.baseUrl =
            this.config.get<string>('ai.backend.url') ??
            'http://localhost:8000';
    }

    async *learn(
        body: IAgentLearnAiRequest
    ): AsyncGenerator<IAgentLearnAiEvent> {
        const authHeaders = await getInternalAuthHeader(this.baseUrl);
        const resp = await this.http.axiosRef.post<Readable>(
            `${this.baseUrl}/api/decision/learn`,
            body,
            {
                responseType: 'stream',
                timeout: AGENT_LEARN_AI_TIMEOUT_MS,
                headers: {
                    ...authHeaders,
                    ...getInternalTokenHeader(this.config),
                    'Content-Type': 'application/json',
                },
            }
        );
        const lines = createInterface({
            input: resp.data,
            crlfDelay: Infinity,
        });
        try {
            for await (const line of lines) {
                if (!line.trim()) continue;
                try {
                    yield JSON.parse(line) as IAgentLearnAiEvent;
                } catch {
                    // A cut-off last line: the run ends without a result.
                }
            }
        } finally {
            // A cancelled run stops reading early: close the response so
            // apps/ai stops its workflow (and its model calls) too.
            lines.close();
            resp.data.destroy();
        }
    }
}
