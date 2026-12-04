import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ToolModule } from 'src/modules/tool/tool.module';
import { AgentBuilderToolsService } from './services/agent-builder-tools.service';
import { AgentBuilderService } from './services/agent-builder.service';
import { AiDecisionService } from './services/ai-decision.service';

@Module({
    imports: [HttpModule, ToolModule],
    providers: [
        AiDecisionService,
        AgentBuilderService,
        AgentBuilderToolsService,
    ],
    exports: [AgentBuilderService, AgentBuilderToolsService, AiDecisionService],
    controllers: [], // per project convention, controllers register in routes.{access}.module.ts
})
export class AgentBuilderModule {}
