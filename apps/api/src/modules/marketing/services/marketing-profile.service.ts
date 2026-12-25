import { ENUM_CHATBOT_STATUS } from '@app/modules/chatbot/enums/chatbot.enum';
import { ChatbotEntity } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import { ChatbotRepository } from '@app/modules/chatbot/repository/repositories/chatbot.repository';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { DateTime } from 'luxon';
import {
    MARKETING_OCCASION_DAYS,
    MARKETING_PROFILE_ADDRESS_WORDS,
    MARKETING_PROFILE_PILLAR_DAYS,
} from '../constants/marketing-profile.constant';
import { MarketingProfileUpdateRequestDto } from '../dtos/request/marketing-profile.update.request.dto';
import { MarketingOccasionResponseDto } from '../dtos/response/marketing-occasion.response.dto';
import { MarketingProfileGetResponseDto } from '../dtos/response/marketing-profile.get.response.dto';
import {
    IMarketingProfile,
    IMarketingProfileVoice,
} from '../interfaces/marketing-profile.interface';
import { MarketingProfileEntity } from '../repository/entities/marketing-profile.entity';
import { MarketingPostRepository } from '../repository/repositories/marketing-post.repository';
import { MarketingProfileRepository } from '../repository/repositories/marketing-profile.repository';
import {
    marketingProfilePrompt,
    upcomingOccasions,
} from '../utils/marketing-profile.util';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The shop's content profile: what the Bài đăng tabs edit and every
 * marketing writer (Gợi ý, Soạn bài, AI soạn giúp, MCP) reads.
 */
@Injectable()
export class MarketingProfileService {
    constructor(
        private readonly profileRepository: MarketingProfileRepository,
        private readonly postRepository: MarketingPostRepository,
        private readonly chatbotRepository: ChatbotRepository,
        private readonly configService: ConfigService
    ) {}

    async get(
        workspaceId: string,
        now: Date = new Date()
    ): Promise<MarketingProfileGetResponseDto> {
        const [saved, posts] = await Promise.all([
            this.find(workspaceId),
            this.postRepository.countByPillar(
                workspaceId,
                new Date(now.getTime() - MARKETING_PROFILE_PILLAR_DAYS * DAY_MS)
            ),
        ]);
        const agent = saved?.voice ? null : await this.voiceAgent(workspaceId);
        return plainToInstance(
            MarketingProfileGetResponseDto,
            {
                ...this.toProfile(saved),
                pillars: (saved?.pillars ?? []).map(p => ({
                    ...p,
                    posts: posts[p.name] ?? 0,
                })),
                voice: saved?.voice ?? (agent && this.agentVoice(agent)),
                voiceFromAgent: agent?.name ?? null,
                draft: saved?.draft ?? null,
            },
            { excludeExtraneousValues: true }
        );
    }

    /** Saves the parts sent; each part is replaced whole. */
    async update(
        workspaceId: string,
        dto: MarketingProfileUpdateRequestDto
    ): Promise<MarketingProfileGetResponseDto> {
        const parts: Partial<IMarketingProfile> = {
            ...(dto.messages && { messages: dto.messages }),
            ...(dto.pillars && { pillars: dto.pillars }),
            ...(dto.voice && { voice: dto.voice }),
            ...(dto.facts && { facts: dto.facts }),
            ...(dto.competitors && { competitors: dto.competitors }),
            ...(dto.shopDates && { shopDates: dto.shopDates }),
        };
        const saved = await this.find(workspaceId);
        if (saved) {
            Object.assign(saved, parts);
            await this.profileRepository.save(saved);
        } else {
            await this.profileRepository.create({
                workspace: this.profileRepository
                    .getEntityManager()
                    .getReference(WorkspaceEntity, workspaceId),
                ...parts,
            });
        }
        return this.get(workspaceId);
    }

    /** The profile as the writers read it; the agent's voice until one is saved. */
    async read(workspaceId: string): Promise<IMarketingProfile> {
        const saved = await this.find(workspaceId);
        const profile = this.toProfile(saved);
        if (profile.voice) return profile;
        const agent = await this.voiceAgent(workspaceId);
        return { ...profile, voice: agent && this.agentVoice(agent) };
    }

    /** The block a writer adds to its instructions; '' for an empty profile. */
    async prompt(workspaceId: string): Promise<string> {
        return marketingProfilePrompt(await this.read(workspaceId));
    }

    /** Dịp sắp tới: the next 30 days of holidays and shop dates, with posts. */
    async occasions(
        workspaceId: string,
        now: Date = new Date()
    ): Promise<MarketingOccasionResponseDto[]> {
        const zone = this.configService.get<string>('app.timezone');
        const saved = await this.find(workspaceId);
        const days = upcomingOccasions(
            now,
            zone,
            saved?.shopDates ?? [],
            MARKETING_OCCASION_DAYS
        );
        if (!days.length) return [];
        const from = DateTime.fromISO(days[0].date, { zone }).toJSDate();
        const to = DateTime.fromISO(days[days.length - 1].date, { zone })
            .plus({ days: 1 })
            .toJSDate();
        const posts = await this.postRepository.countByDay(
            workspaceId,
            from,
            to,
            zone
        );
        return plainToInstance(
            MarketingOccasionResponseDto,
            days.map(d => ({
                ...d,
                posts: posts[d.date]?.posts ?? 0,
                suggested: posts[d.date]?.suggested ?? 0,
            })),
            { excludeExtraneousValues: true }
        );
    }

    private find(workspaceId: string): Promise<MarketingProfileEntity | null> {
        return this.profileRepository.findOne({
            workspace: { id: workspaceId },
        });
    }

    private toProfile(saved: MarketingProfileEntity | null): IMarketingProfile {
        return {
            messages: saved?.messages ?? [],
            pillars: saved?.pillars ?? [],
            voice: saved?.voice ?? null,
            facts: saved?.facts ?? null,
            competitors: saved?.competitors ?? [],
            shopDates: saved?.shopDates ?? [],
        };
    }

    /** The shop's first active agent that has a voice to lend. */
    private async voiceAgent(
        workspaceId: string
    ): Promise<ChatbotEntity | null> {
        const [agent] = await this.chatbotRepository.find<ChatbotEntity>(
            {
                workspace: workspaceId,
                deletedAt: null,
                status: ENUM_CHATBOT_STATUS.ACTIVE,
                agentProfile: { $ne: null },
            },
            { orderBy: { createdAt: 'ASC' }, limit: 1 }
        );
        return agent ?? null;
    }

    /** Cách nói, read from the agent's profile; words and samples start empty. */
    private agentVoice(agent: ChatbotEntity): IMarketingProfileVoice | null {
        const profile = agent.agentProfile;
        if (!profile) return null;
        const words =
            profile.addressStyle === 'custom'
                ? profile.customAddressStyle
                : MARKETING_PROFILE_ADDRESS_WORDS[profile.addressStyle ?? ''];
        return {
            personality: [...profile.personality],
            formality: profile.formality,
            addressSelf: words?.self ?? null,
            addressCustomer: words?.customer ?? null,
            emoji: profile.emoji,
            use: [],
            avoid: [],
            right: null,
            wrong: null,
            samples: [],
        };
    }
}
