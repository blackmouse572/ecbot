import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { compileSkill } from '@repo/agent-blueprint';
import { ENUM_AWS_S3_ACCESSIBILITY } from 'src/modules/aws/enums/aws.enum';
import { AwsS3Service } from 'src/modules/aws/services/aws.s3.service';
import { BUILTIN_SKILLS } from 'src/modules/skill/constants/builtin-skills.constant';
import { ENUM_SKILL_FORMAT } from 'src/modules/skill/enums/skill-format.enum';
import { ENUM_SKILL_STATUS } from 'src/modules/skill/enums/skill-status.enum';
import { SkillEntity } from 'src/modules/skill/repository/entities/skill.entity';
import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';
import { IMaintenanceScript } from '../interfaces/maintenance.interface';

const S3_PRIVATE = { access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE };

/** Adds the built-in skill templates a workspace starts a skill from. Only missing slugs are created. */
@Injectable()
export class MaintenanceBuiltinSkillScript implements IMaintenanceScript {
    readonly key = ENUM_MAINTENANCE_SCRIPT.BUILTIN_SKILL;
    readonly supportsDryRun = false;

    constructor(
        private readonly em: EntityManager,
        private readonly awsS3Service: AwsS3Service
    ) {}

    async run(): Promise<{ created: number; skipped: number }> {
        const counts = { created: 0, skipped: 0 };
        const em = this.em.fork();
        for (const template of BUILTIN_SKILLS) {
            const existing = await em.findOne(SkillEntity, {
                slug: template.slug,
                workspace: null,
            });
            if (existing) {
                counts.skipped++;
                continue;
            }

            const key = `skills/builtin/${template.slug}.md`;
            const body = compileSkill({
                name: template.name,
                guardrails: template.guardrails,
                format: 'STEPS',
                steps: template.steps,
                toolName: () => undefined,
            });
            const buffer = Buffer.from(body, 'utf-8');
            const uploaded = await this.awsS3Service.putItem(
                { key, file: buffer, size: buffer.length },
                S3_PRIVATE
            );

            const skill = em.create(SkillEntity, {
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
            } as any);
            em.persist(skill);
            counts.created++;
        }
        await em.flush();

        return counts;
    }
}
