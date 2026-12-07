import type { ToolInvocationResponseDto } from 'src/modules/tool/dtos/response/tool-invocation.response.dto';

/** One page of a tool's runs and how many runs it has in all. */
export interface IToolRunPage {
    runs: ToolInvocationResponseDto[];
    total: number;
}
