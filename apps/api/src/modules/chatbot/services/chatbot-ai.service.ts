import { ChatbotTimezoneService } from './chatbot-timezone.service';
import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import { FeatureFlagService } from '@app/modules/feature-flag/services/feature-flag.service';
import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IncomingMessage } from 'http';
import { getInternalAuthHeader } from '@app/common/utils/gcp-id-token.util';
import { getInternalTokenHeader } from '@app/common/utils/ai-internal-headers.util';
import { ToolSpec } from 'src/modules/tool/interfaces/tool-spec.interface';
import {
    parseWireTokenUsage,
    TokenUsageDelta,
} from '../interfaces/token-usage-wire.interface';
import {
    AI_STREAM_IDLE_TIMEOUT_MS,
    CONVERSATION_MEMORY_HTTP_TIMEOUT_MS,
    PROMISE_CHECK_HTTP_TIMEOUT_MS,
    HANDOVER_BRIEF_HTTP_TIMEOUT_MS,
} from '../constants/chatbot-ai.constant';
import {
    REPLY_ROUTING,
    ReplyRouting,
} from '../interfaces/reply-routing.interface';

export interface AIChatHistoryMessage {
    role: 'user' | 'assistant';
    content: string;
}

interface AIChatStreamParams {
    chatbot_id: string;
    /** Whose plan picks the reply's provider (REPLY_ROUTING); not sent. */
    workspace_id: string;
    user_id: string;
    provider_id: string;
    message: string;
    chat_session_id?: string;
    tools?: ToolSpec[];
    max_tool_iterations?: number;
    conversation_id?: string;
    /** Null on an anonymous channel sender; apps/ai accepts None. */
    customer_id?: string | null;
    contact_point_id?: string | null;
    /** The messages before `history`, summarized. */
    summary?: string;
    history?: AIChatHistoryMessage[];
    trigger_message_id?: string;
    /** The burst's last saved message: newer customer text messages are
     *  steered into the running turn (apps/ai llm/agents/steering.py). */
    steer_after_message_id?: string;
    /** The channel the reply goes out on, so the model writes to fit
     *  (apps/ai `<channel>` note). Left out off-channel (test chat). */
    channel?: AIReplyChannel;
    /** Where the timezones come from; sent to apps/ai resolved (#292). */
    zones: {
        chatbot: { timezone?: string | null };
        conversation?: { timezone?: string | null } | null;
    };
}

/** A channel's reply shape (`AdapterCapabilities.reply`), as apps/ai reads it. */
export interface AIReplyChannel {
    /** The channel's slug (`threads`, `instagram`, ...). */
    name: string;
    audience: 'public' | 'private';
    max_chars: number | null;
    /** Set when the channel chains a longer answer into this many parts. */
    max_parts: number | null;
}

/** A burst's images for apps/ai to describe (stored ones already signed). */
export interface AIDescribeImagesParams {
    chatbot_id: string;
    /** `sticker`: read for what it means, not described like a photo. */
    images: { id: string; url: string; kind?: 'sticker' }[];
}

/** One description per image (null when apps/ai could not make or screen
 *  one), and the vision call's token usage. */
export interface AIDescribedImages {
    images: { id: string; description: string | null }[];
    usage?: TokenUsageDelta;
    /** The vision model that spent `usage`, so it is priced at its rate. */
    model?: string;
}

/** Messages that left a conversation's history window, to fold into its
 *  summary. */
export interface AISummarizeParams {
    /** Whose input guardrail screens the new summary. */
    chatbot_id: string;
    previous_summary?: string;
    messages: { role: 'customer' | 'bot' | 'operator'; text: string }[];
}

/** The new summary ("" when apps/ai could not make one, or when `blocked`:
 *  the input guardrail stopped it) and what it cost. */
export interface AISummary {
    summary: string;
    blocked?: boolean;
    usage?: TokenUsageDelta;
    model?: string;
}

/** A reply the customer already got, with what its tools did this turn. */
export interface AIPromiseCheckParams {
    /** Whose input guardrail screens the correction. */
    chatbot_id: string;
    customer_message?: string;
    reply: string;
    /** The turn's tool notes, one line per call. */
    tool_results: string[];
}

/** What the reply claimed with no tool result behind it. Nothing is flagged
 *  when apps/ai could not check. */
export interface AIPromiseCheck {
    /** It said staff were told or will take over, with no handover. */
    unbackedStaff: boolean;
    /** It said something was done or set up that no tool did. */
    unbackedAction: boolean;
    /** The honest line to send next, in the reply's language ("" for none). */
    correction: string;
    usage?: TokenUsageDelta;
    model?: string;
}

/** The chat apps/ai writes a handover brief from. */
export interface AIHandoverBriefParams {
    /** Staff language: the agent's primary language. */
    language?: string;
    reason?: string;
    /** Newest messages, oldest first. */
    messages: { role: 'customer' | 'bot' | 'staff' | 'note'; text: string }[];
}

export interface AIHandoverBrief {
    /** Null when apps/ai could not write one. */
    brief: {
        needs: string;
        given: string;
        promised: string;
        unanswered: string[];
    } | null;
    usage?: TokenUsageDelta;
    model?: string;
}

@Injectable()
export class ChatbotAIService {
    private readonly logger = new Logger(ChatbotAIService.name);
    private readonly aiBackendUrl: string;

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly timezoneService: ChatbotTimezoneService,
        private readonly featureFlagService: FeatureFlagService,
        @Optional()
        @Inject(REPLY_ROUTING)
        private readonly routing?: ReplyRouting
    ) {
        this.aiBackendUrl = this.configService.get<string>('ai.backend.url');
    }

    async streamChat(
        params: AIChatStreamParams,
        signal?: AbortSignal
    ): Promise<IncomingMessage> {
        const headers = await this.buildHeaders();
        // apps/ai binds X-Request-ID to its logs and Sentry scope (#87).
        if (params.conversation_id) {
            headers['X-Request-ID'] = params.conversation_id;
        }
        const { zones, workspace_id, ...body } = params;
        const resolved = this.timezoneService.resolve(
            zones.chatbot,
            zones.conversation
        );
        const [providerSort, ordersEnabled] = await Promise.all([
            this.providerSort(workspace_id),
            this.featureFlagService.isEnabled(
                ENUM_FEATURE_FLAG.ORDERS,
                workspace_id
            ),
        ]);
        const response = await this.httpService.axiosRef.post(
            `${this.aiBackendUrl}/api/chat/stream`,
            {
                ...body,
                agent_timezone: resolved.agent,
                customer_timezone: resolved.customer,
                ...(providerSort ? { provider_sort: providerSort } : {}),
                // Off: apps/ai leaves out record_order and its prompt lines.
                orders_enabled: ordersEnabled,
            },
            {
                responseType: 'stream',
                signal,
                headers,
                timeout: AI_STREAM_IDLE_TIMEOUT_MS,
            }
        );
        return response.data as IncomingMessage;
    }

    /** Routing only speeds a reply up: a failed lookup keeps the default. */
    private async providerSort(workspaceId: string) {
        if (!this.routing) {
            return null;
        }
        try {
            return await this.routing.providerSort(workspaceId);
        } catch (error: unknown) {
            this.logger.warn(
                `Reply routing lookup failed for workspace ${workspaceId}: ${String(error)}`
            );
            return null;
        }
    }

    async describeImages(
        params: AIDescribeImagesParams
    ): Promise<AIDescribedImages> {
        const headers = await getInternalAuthHeader(this.aiBackendUrl);
        const response = await this.httpService.axiosRef.post<{
            data: {
                images: AIDescribedImages['images'];
                usage?: unknown;
                model?: string;
            };
        }>(`${this.aiBackendUrl}/api/chat/describe`, params, { headers });
        const { images, usage, model } = response.data.data;
        return {
            images,
            usage: parseWireTokenUsage(usage) ?? undefined,
            model,
        };
    }

    async summarizeConversation(params: AISummarizeParams): Promise<AISummary> {
        const response = await this.httpService.axiosRef.post<{
            data: {
                summary: string;
                blocked?: boolean;
                usage?: unknown;
                model?: string;
            };
        }>(`${this.aiBackendUrl}/api/chat/summarize`, params, {
            headers: await this.buildHeaders(),
            timeout: CONVERSATION_MEMORY_HTTP_TIMEOUT_MS,
        });
        const { summary, blocked, usage, model } = response.data.data;
        return {
            summary,
            blocked,
            usage: parseWireTokenUsage(usage) ?? undefined,
            model,
        };
    }

    async checkPromises(params: AIPromiseCheckParams): Promise<AIPromiseCheck> {
        const response = await this.httpService.axiosRef.post<{
            data: {
                unbacked_staff: boolean;
                unbacked_action: boolean;
                correction: string;
                usage?: unknown;
                model?: string;
            };
        }>(`${this.aiBackendUrl}/api/chat/check-promises`, params, {
            headers: await this.buildHeaders(),
            timeout: PROMISE_CHECK_HTTP_TIMEOUT_MS,
        });
        const data = response.data.data;
        return {
            unbackedStaff: data.unbacked_staff,
            unbackedAction: data.unbacked_action,
            correction: data.correction,
            usage: parseWireTokenUsage(data.usage) ?? undefined,
            model: data.model,
        };
    }

    async writeHandoverBrief(
        params: AIHandoverBriefParams
    ): Promise<AIHandoverBrief> {
        const response = await this.httpService.axiosRef.post<{
            data: {
                brief: AIHandoverBrief['brief'];
                usage?: unknown;
                model?: string;
            };
        }>(`${this.aiBackendUrl}/api/chat/handover-brief`, params, {
            headers: await this.buildHeaders(),
            timeout: HANDOVER_BRIEF_HTTP_TIMEOUT_MS,
        });
        const data = response.data.data;
        return {
            brief: data.brief,
            usage: parseWireTokenUsage(data.usage) ?? undefined,
            model: data.model,
        };
    }

    async deleteSession(sessionId: string): Promise<void> {
        const headers = await this.buildHeaders();
        await this.httpService.axiosRef.delete(
            `${this.aiBackendUrl}/api/chat/session/${sessionId}`,
            { headers }
        );
    }

    private async buildHeaders(): Promise<Record<string, string>> {
        return {
            ...(await getInternalAuthHeader(this.aiBackendUrl)),
            ...getInternalTokenHeader(this.configService),
        };
    }
}
