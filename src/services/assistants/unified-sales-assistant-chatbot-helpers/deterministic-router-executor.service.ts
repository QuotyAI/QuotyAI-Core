import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { DynamicRunnerService } from '../../dynamic-runner.service.js';
import { RouterAction, RouterContext } from '../../../schemas/assistants/sales-assistant-pipeline-steps.schema.js';
import { ISkilledAgentRunContext, IBaseNativeInboxChannelContext } from '../../../ai-agents/chat-reply-deepagent/sales-skills/sales-skill-channel-contexts.interfaces.js';
import type { RouterSkillResult } from '../../../schemas/assistants/sales-assistant-pipeline-run.schema.js';
import type { SalesAssistantConversationState } from '../../../schemas/assistants/sales-assistants.schema.js';
import type { SalesAssistantLoadedSkill } from '../../../collections/assistants.collections.js';

export interface RouterExecuteParams {
  routerSkills: SalesAssistantLoadedSkill[];
  orderInput: Record<string, unknown>;
  rawMessage: string;
  conversationState: SalesAssistantConversationState | undefined;
  runContext: ISkilledAgentRunContext;
}

export interface RouterResult {
  actions: RouterAction[];
  skillResults: RouterSkillResult[];
  shortCircuited: boolean;
}

@injectable()
export class DeterministicRouterExecutorService {
  private readonly logger = getLogger(DeterministicRouterExecutorService.name);

  constructor(
    private readonly dynamicRunnerService: DynamicRunnerService,
  ) {}

  async execute(params: RouterExecuteParams): Promise<RouterResult> {
    const { routerSkills, orderInput, rawMessage, conversationState, runContext } = params;

    if (!routerSkills || routerSkills.length === 0) {
      return { actions: [{ type: 'noop' as const }], skillResults: [], shortCircuited: false };
    }

    const nativeCtx = runContext.channelContext as IBaseNativeInboxChannelContext;
    const contact = 'contact' in nativeCtx ? nativeCtx.contact : undefined;
    const conversation = 'conversation' in nativeCtx ? nativeCtx.conversation : undefined;

    const context: RouterContext = {
      order: orderInput,
      message: rawMessage,
      state: (conversationState || {}) as Record<string, unknown>,
      business: {
        timezone: runContext.businessEntity?.timezone,
        name: runContext.businessEntity?.name,
        primaryIndustry: runContext.businessEntity?.primaryIndustry,
        secondaryIndustries: runContext.businessEntity?.secondaryIndustries,
        customAttributes: runContext.businessEntity?.customAttributes,
      },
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
      now: new Date(),
    };

    const allActions: RouterAction[] = [];
    const skillResults: RouterSkillResult[] = [];

    for (const skill of routerSkills) {
      const skillStartTime = Date.now();
      let skillActions: RouterAction[] = [];
      let skillSuccess = true;
      let skillError: string | undefined;

      try {
        skillActions = await this.dynamicRunnerService.executeRouterContextFunction(
          skill.generatedCode, context, 'route',
        );
        allActions.push(...skillActions);
      } catch (error) {
        skillSuccess = false;
        skillError = error instanceof Error ? error.message : String(error);
        this.logger.error(`Router skill ${skill.skillName} failed — skipping: ${skillError}`, { error });
      }

      skillResults.push({
        skillId: skill.skillId,
        skillName: skill.skillName,
        skillContent: skill.skillContent,
        generatedCode: skill.generatedCode,
        actions: skillActions,
        durationMs: Date.now() - skillStartTime,
        success: skillSuccess,
        error: skillError,
      });

      if (skillActions.some(a => a.type === 'short_circuit')) {
        return {
          actions: allActions,
          skillResults,
          shortCircuited: true,
        };
      }
    }

    return {
      actions: allActions,
      skillResults,
      shortCircuited: false,
    };
  }
}
