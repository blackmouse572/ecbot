import { Injectable, PipeTransform } from '@nestjs/common';
import { ENUM_MCP_PROVIDER } from 'src/modules/tool/enums/mcp-provider.enum';
import { ENUM_TOOL_SOURCE_FILTER } from 'src/modules/tool/enums/tool-source-filter.enum';

const STORE_PROVIDERS = [ENUM_MCP_PROVIDER.COMPOSIO, ENUM_MCP_PROVIDER.ECCHO];

// `?source=` on the workspace tool list. HTTP tools have no provider, and SQL
// `NOT IN` drops nulls, so CUSTOM spells the null out. Under `$and` so it
// never collides with the top-level `$or` that `search` builds.
@Injectable()
export class ToolSourceFilterPipe implements PipeTransform {
    transform(value?: string): Record<string, any> | undefined {
        if (value === ENUM_TOOL_SOURCE_FILTER.READY) {
            return { mcpProvider: { $in: STORE_PROVIDERS } };
        }

        if (value === ENUM_TOOL_SOURCE_FILTER.CUSTOM) {
            return {
                $and: [
                    {
                        $or: [
                            { mcpProvider: null },
                            { mcpProvider: { $nin: STORE_PROVIDERS } },
                        ],
                    },
                ],
            };
        }

        return;
    }
}
