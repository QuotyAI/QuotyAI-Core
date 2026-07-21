import { NativeInboxConversationDoc } from '../collections/omnichannel.collections.js';

/**
 * Check if AI is enabled for a conversation
 * AI is enabled when:
 * 1. The conversation has an AI assistant assignment with a businessEntityId
 * 2. The conversation is not handed over to a human agent
 */
export function isAiEnabledForConversation(conversation: NativeInboxConversationDoc): boolean {
  return !!conversation.aiReplyAssistantAssignment?.businessEntityId && !conversation.aiReplyAssistantAssignment.handover;
}
