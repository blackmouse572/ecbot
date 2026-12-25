import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { MarketingPostTaskController } from 'src/modules/marketing/controllers/marketing-post.task.controller';
import { MarketingPostTaskDto } from 'src/modules/marketing/dtos/marketing-post.task.dto';
import { ENUM_MARKETING_POST_PROCESS as P } from 'src/modules/marketing/enums/marketing-post.enum';

const ID = '7c1e2b4a-1d2f-4c3b-9a8e-0f1e2d3c4b5a';

function setup() {
    const publish = { publish: jest.fn() };
    const suggest = { suggest: jest.fn() };
    const draft = { run: jest.fn() };
    const controller = new MarketingPostTaskController(
        publish as any,
        suggest as any,
        draft as any
    );
    return { publish, suggest, draft, controller };
}

const errors = (body: object) =>
    validateSync(plainToInstance(MarketingPostTaskDto, body)).map(
        e => e.property
    );

describe('MarketingPostTaskController', () => {
    it('a suggest task writes suggestions for its workspace', async () => {
        const { publish, suggest, controller } = setup();
        await controller.handle({ jobName: P.SUGGEST, workspaceId: ID });
        expect(suggest.suggest).toHaveBeenCalledWith(ID);
        expect(publish.publish).not.toHaveBeenCalled();
    });

    it('a publish task publishes its post', async () => {
        const { publish, suggest, controller } = setup();
        await controller.handle({ jobName: P.PUBLISH, postId: ID });
        expect(publish.publish).toHaveBeenCalledWith(ID);
        expect(suggest.suggest).not.toHaveBeenCalled();
    });

    it('a profile draft task drafts its workspace profile', async () => {
        const { publish, suggest, draft, controller } = setup();
        await controller.handle({ jobName: P.PROFILE_DRAFT, workspaceId: ID });
        expect(draft.run).toHaveBeenCalledWith(ID);
        expect(suggest.suggest).not.toHaveBeenCalled();
        expect(publish.publish).not.toHaveBeenCalled();
    });

    it('each task needs its own id', () => {
        expect(errors({ jobName: P.PROFILE_DRAFT })).toEqual(['workspaceId']);
        expect(errors({ jobName: P.PUBLISH, postId: ID })).toEqual([]);
        expect(errors({ jobName: P.SUGGEST, workspaceId: ID })).toEqual([]);
        expect(errors({ jobName: P.PUBLISH, workspaceId: ID })).toEqual([
            'postId',
        ]);
        expect(errors({ jobName: P.SUGGEST })).toEqual(['workspaceId']);
    });
});
