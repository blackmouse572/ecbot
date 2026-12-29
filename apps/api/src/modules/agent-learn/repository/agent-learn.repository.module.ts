import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgentLearnRunEntity } from './entities/agent-learn-run.entity';
import { AgentLearnRunRepository } from './repositories/agent-learn-run.repository';

@Module({
    imports: [MikroOrmModule.forFeature([AgentLearnRunEntity])],
    providers: [AgentLearnRunRepository],
    exports: [AgentLearnRunRepository],
})
export class AgentLearnRepositoryModule {}
