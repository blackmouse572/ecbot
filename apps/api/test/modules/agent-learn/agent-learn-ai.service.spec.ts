import { PassThrough } from 'stream';
import { AgentLearnAiService } from '../../../src/modules/agent-learn/services/agent-learn-ai.service';

describe('AgentLearnAiService', () => {
    it('closes the apps/ai response when the reader stops early', async () => {
        const body = new PassThrough();
        body.write('{"type":"step","step":"choose","status":"running"}\n');
        body.write('{"type":"step","step":"extract","status":"running"}\n');
        const http = {
            axiosRef: { post: jest.fn(async () => ({ data: body })) },
        };
        const config = {
            get: jest.fn((key: string) =>
                key === 'ai.backend.url' ? 'http://localhost:8000' : undefined
            ),
        };
        const service = new AgentLearnAiService(http as never, config as never);

        for await (const event of service.learn({
            sources: [],
            questions: {},
            fields: {},
            greeting: null,
        })) {
            expect(event.step).toBe('choose');
            break; // the owner cancelled
        }

        expect(body.destroyed).toBe(true);
    });
});
