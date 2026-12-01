import { Injectable } from '@nestjs/common';
import { compileSkill } from '@repo/agent-blueprint';
import { AwsS3Service } from 'src/modules/aws/services/aws.s3.service';
import { BUILTIN_SKILLS } from 'src/modules/skill/constants/builtin-skills.constant';
import { ENUM_SKILL_FORMAT } from 'src/modules/skill/enums/skill-format.enum';
import { ENUM_SKILL_STATUS } from 'src/modules/skill/enums/skill-status.enum';
import { SkillRepository } from 'src/modules/skill/repository/repositories/skill.repository';
import { MAINTENANCE_S3_PRIVATE } from '../constants/maintenance.constant';
import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';
import {
    IMaintenanceBuiltinSkillCounts,
    IMaintenanceScript,
} from '../interfaces/maintenance.interface';

/** Adds the built-in skill templates a workspace starts a skill from. Only missing slugs are created. */
@Injectable()
export class MaintenanceBuiltinSkillScript implements IMaintenanceScript {
    readonly key = ENUM_MAINTENANCE_SCRIPT.BUILTIN_SKILL;
    readonly supportsDryRun = false;

    constructor(
        private readonly skillRepository: SkillRepository,
        private readonly awsS3Service: AwsS3Service
    ) {}

    async run(): Promise<IMaintenanceBuiltinSkillCounts> {
        const counts = { created: 0, skipped: 0 };

        for (const template of BUILTIN_SKILLS) {
            const existing = await this.skillRepository.findOne({
                slug: template.slug,
                workspace: null,
            });
            if (existing) {
                counts.skipped++;
                continue;
            }

            const body = compileSkill({
                name: template.name,
                guardrails: template.guardrails,
                format: 'STEPS',
                steps: template.steps,
                toolName: () => undefined,
            });
            const buffer = Buffer.from(body, 'utf-8');
            const uploaded = await this.awsS3Service.putItem(
                {
                    key: `skills/builtin/${template.slug}.md`,
                    file: buffer,
                    size: buffer.length,
                },
                MAINTENANCE_S3_PRIVATE
            );

            await this.skillRepository.create({
                workspace: null,
                name: template.name,
                slug: template.slug,
                description: template.description,
                status: ENUM_SKILL_STATUS.ACTIVE,
                format: ENUM_SKILL_FORMAT.STEPS,
                steps: template.steps,
                guardrails: template.guardrails,
                s3: {
                    bucket: uploaded.bucket,
                    key: uploaded.key,
                    completedUrl: uploaded.completedUrl,
                    cdnUrl: uploaded.cdnUrl,
                    mime: uploaded.mime,
                    extension: uploaded.extension,
                    size: uploaded.size,
                },
            });
            counts.created++;
        }

        return counts;
    }
}
