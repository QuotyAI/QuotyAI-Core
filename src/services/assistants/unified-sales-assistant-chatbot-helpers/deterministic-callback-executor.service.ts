import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { ObjectId } from 'mongodb';
import { DynamicRunnerService } from '../../dynamic-runner.service.js';
import { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import { BusinessEntityDoc } from '../../../collections/businesses.collections.js';
import { CallbackAction, CallbackContext } from '../../../schemas/assistants/sales-assistant-pipeline-steps.schema.js';
import { CallbackSkillResult } from '../../../schemas/assistants/sales-assistant-pipeline-run.schema.js';
import { ISkilledAgentRunContext, IBaseNativeInboxChannelContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import { UnifiedConversationId } from '../../../schemas/common.schema.js';
import { SalesAssistantConversationStateDoc } from '../../../collections/assistants.collections.js';
import { ConversationStateService } from '../sales-assistant-conversation-state.service.js';
import { ConversationStorage } from '../../../storage/omnichannel/conversation-storage.js';
import { IChatAdapter, hasPrivateNoteStorage } from '../inbox-adapters/chat-adapter.interface.js';
import type { CallbackResult } from '../../../schemas/assistants/sales-assistant-pipeline-run.schema.js';
import type { SalesAssistantLoadedSkill } from '../../../collections/assistants.collections.js';

export interface CallbackExecuteParams {
  businessEntity: BusinessEntityDoc;
  callbackSkills: SalesAssistantLoadedSkill[];
  orderInput: Record<string, unknown>;
  aiResponse: string;
  tenantId: ObjectId;
  adapter: IChatAdapter;
  conversationId: UnifiedConversationId;
  runContext: ISkilledAgentRunContext;
  conversationState: SalesAssistantConversationState | undefined;
}

/**
 * Executes deterministic callback instructions (post-AI).
 * Processes actions such as update_state, notify_agent,
 * set_contact_attribute, and set_conversation_attribute.
 */
@injectable()
export class DeterministicCallbackExecutorService {
  private readonly logger = getLogger(DeterministicCallbackExecutorService.name);

  constructor(
    private readonly dynamicRunnerService: DynamicRunnerService,
    private readonly conversationStateService: ConversationStateService,
    private readonly conversationStorage: ConversationStorage,
  ) {}

  async execute(params: CallbackExecuteParams): Promise<CallbackResult> {
    const { businessEntity, callbackSkills, orderInput, aiResponse, tenantId, adapter, conversationId, runContext, conversationState } = params;
    const skillResults: CallbackSkillResult[] = [];
    if (!callbackSkills || callbackSkills.length === 0) return { skillResults };

    const nativeCtx = runContext.channelContext as IBaseNativeInboxChannelContext;
    const contact = 'contact' in nativeCtx ? nativeCtx.contact : undefined;
    const conversation = 'conversation' in nativeCtx ? nativeCtx.conversation : undefined;

    const callbackContext: CallbackContext = {
      order: orderInput,
      aiResponse,
      contact: contact ? {
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        avatarUrl: contact.avatarUrl,
        customAttributes: contact.customAttributes,
        channelIdentifiers: contact.channelIdentifiers?.map((ci) => ({
          channel: ci.channel,
          identifier: ci.identifier,
          username: ci.username,
        })),
      } : undefined,
      conversation: conversation ? {
        channel: conversation.channel,
        externalId: conversation.externalId,
        lastInboundMessage: conversation.lastInboundMessage,
        lastOutboundMessage: conversation.lastOutboundMessage,
        customAttributes: conversation.customAttributes,
      } : undefined,
      state: (conversationState || {}) as Record<string, unknown>,
      business: {
        timezone: runContext.businessEntity?.timezone,
        name: runContext.businessEntity?.name,
        primaryIndustry: runContext.businessEntity?.primaryIndustry ?? undefined,
        secondaryIndustries: runContext.businessEntity?.secondaryIndustries ?? [],
        customAttributes: runContext.businessEntity?.customAttributes,
      },
    };

    for (const skill of callbackSkills) {
      const skillStartTime = Date.now();
      let skillSuccess = true;
      let skillError: string | undefined;
      let actions: CallbackAction[] = [];

      try {
        actions = await this.dynamicRunnerService.executeCallbackFunction(skill.generatedCode, callbackContext);
        for (const action of actions) {
          switch (action.type) {
            case 'update_state':
              await this.handleUpdateState(action, runContext, tenantId, conversationId);
              break;
            case 'notify_agent':
              await this.handleNotifyAgent(action, adapter, conversationId, tenantId, runContext);
              break;
            case 'set_contact_attribute': {
              await this.handleSetContactAttribute(action, runContext, tenantId);
              break;
            }
            case 'set_conversation_attribute': {
              await this.handleSetConversationAttribute(action, runContext, tenantId);
              break;
            }
            case 'noop':
              break;
          }
        }
      } catch (error) {
        skillSuccess = false;
        skillError = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to execute callback skill: ${skillError}`);
      }

      skillResults.push({
        skillId: skill.skillId,
        skillName: skill.skillName,
        skillContent: skill.skillContent,
        generatedCode: skill.generatedCode,
        actions,
        durationMs: Date.now() - skillStartTime,
        success: skillSuccess,
        error: skillError,
      });
    }

    return { skillResults };
  }

  private async handleUpdateState(
    action: Extract<CallbackAction, { type: 'update_state' }>,
    runContext: ISkilledAgentRunContext,
    tenantId: ObjectId,
    conversationId: UnifiedConversationId,
  ): Promise<void> {
    const updatedParams = {
      ...(runContext.conversationState?.latestCustomerOrderInputParameters || {}),
      [action.key]: action.value,
    };
    if (runContext.conversationState) {
      runContext.conversationState.latestCustomerOrderInputParameters = updatedParams;
    } else {
      runContext.conversationState = { latestCustomerOrderInputParameters: updatedParams } as unknown as SalesAssistantConversationStateDoc;
    }
    await this.conversationStateService.updateLatestCustomerOrderInputParameters(
      tenantId, conversationId, updatedParams,
    );
  }

private async handleNotifyAgent(
    action: Extract<CallbackAction, { type: 'notify_agent' }>,
    adapter: IChatAdapter,
    conversationId: UnifiedConversationId,
    tenantId: ObjectId,
    runContext: ISkilledAgentRunContext,
  ): Promise<void> {
    this.logger.info(`Callback notification: ${action.message}`);
    if (hasPrivateNoteStorage(adapter)) {
      const inboxId = 'inbox' in runContext.channelContext && (runContext.channelContext as { inbox?: { _id?: unknown } }).inbox?._id
        ? String((runContext.channelContext as { inbox?: { _id?: unknown } }).inbox!._id)
        : '';
      await adapter.storePrivateNote(
        conversationId, tenantId, inboxId, action.message,
      );
    }
  }

  private async handleSetContactAttribute(
    action: Extract<CallbackAction, { type: 'set_contact_attribute' }>,
    runContext: ISkilledAgentRunContext,
    tenantId: ObjectId,
  ): Promise<void> {
    const channelCtx = runContext.channelContext as IBaseNativeInboxChannelContext;
    const contactId = 'contact' in channelCtx &&
      channelCtx.contact?._id
      ? new ObjectId(channelCtx.contact!._id)
      : undefined;
    if (contactId) {
      await this.conversationStorage.updateContactCustomAttributes(
        tenantId, contactId, { [action.key]: action.value },
      );
    }
  }

  private async handleSetConversationAttribute(
    action: Extract<CallbackAction, { type: 'set_conversation_attribute' }>,
    runContext: ISkilledAgentRunContext,
    tenantId: ObjectId,
  ): Promise<void> {
    const channelCtx = runContext.channelContext as IBaseNativeInboxChannelContext;
    const convId = 'conversation' in channelCtx &&
      channelCtx.conversation?._id
      ? new ObjectId(channelCtx.conversation!._id)
      : undefined;
    if (convId) {
      await this.conversationStorage.updateConversationCustomAttributes(
        tenantId, convId, { [action.key]: action.value },
      );
    }
  }
}