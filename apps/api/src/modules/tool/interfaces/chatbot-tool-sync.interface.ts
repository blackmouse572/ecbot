import { ChatbotToolEntity } from '../repository/entities/chatbot-tool.entity';

/** The row plus the tool name the activity log should show. */
export interface IChatbotToolSyncResult {
    row?: ChatbotToolEntity;
    toolName: string;
}
