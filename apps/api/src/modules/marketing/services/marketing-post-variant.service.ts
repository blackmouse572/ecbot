import { ENUM_AI_USAGE_STATUS_CODE_ERROR } from '@app/app/enums/ai-usage.status-code.enum';
import { AiDecisionService } from '@app/modules/agent-builder/services/ai-decision.service';
import {
    HttpStatus,
    Inject,
    Injectable,
    Logger,
    Optional,
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from 'src/app/ai-usage-meter.interface';
import {
    MARKETING_POST_PLATFORM_LIMIT,
    MARKETING_POST_WRITE_TIMEOUT_MS,
} from '../constants/marketing-post.constant';
import { MarketingPostVariantsRequestDto } from '../dtos/request/marketing-post.variants.request.dto';
import { MarketingPostVariantsResponseDto } from '../dtos/response/marketing-post.variants.response.dto';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';
import { IMarketingPostVariants } from '../interfaces/marketing-post.interface';
import { marketingPostVariantPrompt } from '../utils/marketing-post-variant-prompt.util';

/** Soạn bài: writes the shop's post once per channel, metered as its tokens. */
@Injectable()
export class MarketingPostVariantService {
    private readonly logger = new Logger(MarketingPostVariantService.name);

    constructor(
        private readonly ai: AiDecisionService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    async write(
        workspaceId: string,
        shopName: string,
        dto: MarketingPostVariantsRequestDto
    ): Promise<MarketingPostVariantsResponseDto> {
        // No meter is the public build: allowed, and nothing recorded below.
        const budget = (await this.meter?.check(workspaceId)) ?? {
            allowed: true,
        };
        if (!budget.allowed) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_AI_USAGE_STATUS_CODE_ERROR.QUOTA_EXHAUSTED,
                message: 'tokenUsage.error.quotaExhausted',
                errors: { reason: budget.reason },
            });
        }

        const platforms = [...new Set(dto.platforms)];
        const written = await Promise.all(
            platforms.map(platform =>
                this.writeOne(workspaceId, shopName, platform, dto)
            )
        );
        const variants: IMarketingPostVariants = {};
        platforms.forEach((platform, i) => {
            if (written[i]) variants[platform] = written[i];
        });
        if (!Object.keys(variants).length) {
            throw new ServiceUnavailableException({
                statusCode: HttpStatus.SERVICE_UNAVAILABLE,
                message: 'marketingPost.error.variantsFailed',
            });
        }
        return plainToInstance(
            MarketingPostVariantsResponseDto,
            { variants },
            { excludeExtraneousValues: true }
        );
    }

    private async writeOne(
        workspaceId: string,
        shopName: string,
        platform: ENUM_MARKETING_POST_PLATFORM,
        dto: MarketingPostVariantsRequestDto
    ): Promise<string> {
        const { instructions, state } = marketingPostVariantPrompt(
            shopName,
            platform,
            dto
        );
        const written = await this.ai
            .write(instructions, state, MARKETING_POST_WRITE_TIMEOUT_MS)
            .catch((err: unknown) => {
                this.logger.warn(
                    `marketing post ${platform} version failed: ${err}`
                );
                return null;
            });
        if (written?.usage) {
            await this.meter
                ?.record({
                    workspaceId,
                    usage: written.usage,
                    source: ENUM_AI_USAGE_SOURCE.MARKETING_DRAFT,
                    model: written.model,
                })
                .catch((err: unknown) =>
                    this.logger.warn(
                        `marketing post usage not recorded: ${err}`
                    )
                );
        }
        return (written?.text ?? '')
            .replace(/\s*[—–]\s*/g, ', ')
            .trim()
            .slice(0, MARKETING_POST_PLATFORM_LIMIT[platform].maxText);
    }
}
