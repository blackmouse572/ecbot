import { Injectable } from '@nestjs/common';
import {
    ECCHO_TOOLKITS,
    EcchoToolkitDef,
} from 'src/modules/tool/constants/eccho-toolkits.constant';
import {
    ComposioToolkit,
    ComposioToolkitPage,
} from 'src/modules/tool/interfaces/composio.interface';
import { ToolkitOverrideEntity } from 'src/modules/tool/repository/entities/toolkit-override.entity';
import { ToolkitOverrideRepository } from 'src/modules/tool/repository/repositories/toolkit-override.repository';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';
import { SystemSettingRepository } from 'src/modules/system-setting/repository/repositories/system-setting.repository';

export type MergedEcchoToolkit = EcchoToolkitDef & {
    disabled: boolean;
    /** Created by an admin, not defined in code. */
    custom: boolean;
};

@Injectable()
export class EcchoCatalogService {
    constructor(
        private readonly overrides: ToolkitOverrideRepository,
        private readonly settings: SystemSettingRepository
    ) {}

    /**
     * What workspaces see: admin edits applied, disabled toolkits and ones
     * with no server URL (nowhere to install from) left out.
     */
    async getToolkits(params: {
        category?: string;
        search?: string;
        limit: number;
        offset: number;
    }): Promise<ComposioToolkitPage> {
        let items = (await this.listMerged())
            .filter(t => !t.disabled && !!t.baseUrl)
            .map(EcchoCatalogService.toComposioToolkit);

        if (params.category) {
            items = items.filter(t =>
                t.categories?.some(c => c.id === params.category)
            );
        }
        if (params.search) {
            const q = params.search.toLowerCase();
            items = items.filter(
                t =>
                    t.name.toLowerCase().includes(q) ||
                    (t.description ?? '').toLowerCase().includes(q)
            );
        }

        const total = items.length;
        return {
            items: items.slice(params.offset, params.offset + params.limit),
            total,
        };
    }

    /** The code definition, ignoring admin edits (server URL, paths). */
    findBySlug(slug: string): EcchoToolkitDef | undefined {
        return ECCHO_TOOLKITS.find(t => t.slug === slug);
    }

    /** The code definition with its commerce server address filled in. */
    async findDefaultBySlug(
        slug: string
    ): Promise<EcchoToolkitDef | undefined> {
        const def = this.findBySlug(slug);
        if (!def) return undefined;
        return EcchoCatalogService.resolve(def, await this.commerceServer());
    }

    /** Merged definition for admins, disabled or not. */
    async findMergedBySlug(
        slug: string
    ): Promise<MergedEcchoToolkit | undefined> {
        const [override, server] = await Promise.all([
            this.overrides.findBySlug(slug),
            this.commerceServer(),
        ]);
        const def =
            this.findBySlug(slug) ?? EcchoCatalogService.custom(override);
        if (!def) return undefined;
        return EcchoCatalogService.merge(
            EcchoCatalogService.resolve(def, server),
            override
        );
    }

    async listMerged(): Promise<MergedEcchoToolkit[]> {
        const [overrides, server] = await Promise.all([
            this.overrides.findAllBySlug(),
            this.commerceServer(),
        ]);
        const customs = [...overrides.values()].flatMap(row =>
            this.findBySlug(row.slug) ? [] : [EcchoCatalogService.custom(row)]
        );
        return [...ECCHO_TOOLKITS, ...customs.filter(def => !!def)].map(def =>
            EcchoCatalogService.merge(
                EcchoCatalogService.resolve(def, server),
                overrides.get(def.slug)
            )
        );
    }

    /** The saved system setting, then env; empty when neither is set. */
    private async commerceServer(): Promise<string> {
        const row = await this.settings.findByKey(
            ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL
        );
        // Saved only after SystemSettingService checked it is an https address.
        const saved = row ? String(row.value) : '';

        return (
            saved ||
            process.env[ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL] ||
            ''
        ).replace(/\/+$/, '');
    }

    private static resolve(
        def: EcchoToolkitDef,
        server: string
    ): EcchoToolkitDef {
        if (!def.commercePath) return def;
        return {
            ...def,
            baseUrl: server ? `${server}/${def.commercePath}` : '',
        };
    }

    async getCategories(): Promise<{ id: string; name: string }[]> {
        const seen = new Set<string>();
        const result: { id: string; name: string }[] = [];
        for (const t of (await this.listMerged()).filter(
            t => !t.disabled && !!t.baseUrl
        )) {
            for (const c of t.categories) {
                if (!seen.has(c.id)) {
                    seen.add(c.id);
                    result.push(c);
                }
            }
        }
        return result;
    }

    /** An override row with no code toolkit behind it, if it is complete. */
    private static custom(
        row?: ToolkitOverrideEntity | null
    ): EcchoToolkitDef | undefined {
        if (!row?.name || !row.serverUrl) return undefined;
        return {
            slug: row.slug,
            name: row.name,
            description: '',
            categories: [],
            baseUrl: '',
            mcpPath: '/mcp',
            authorizePath: '/authorize',
        };
    }

    private static merge(
        def: EcchoToolkitDef,
        override?: ToolkitOverrideEntity | null
    ): MergedEcchoToolkit {
        return {
            ...def,
            custom: !ECCHO_TOOLKITS.some(t => t.slug === def.slug),
            name: override?.name || def.name,
            description: override?.description || def.description,
            logo: override?.logo || def.logo,
            categories: override?.categories ?? def.categories,
            baseUrl: override?.serverUrl?.replace(/\/+$/, '') || def.baseUrl,
            disabled: override?.disabled ?? false,
        };
    }

    private static toComposioToolkit(def: EcchoToolkitDef): ComposioToolkit {
        return {
            slug: def.slug,
            name: def.name,
            description: def.description,
            logo: def.logo,
            categories: def.categories,
        };
    }
}
