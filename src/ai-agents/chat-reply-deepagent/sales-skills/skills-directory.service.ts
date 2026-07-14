import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { QuotationSkill } from './quotation.skill.js';
import { SchedulingSkill } from './scheduling.skill.js';
import { OrderSkill } from './order.skill.js';
import { OfferingsSkill } from './offerings.skill.js';
import { FaqFactsSkill } from './faq-facts.skill.js';
import { AttachmentSkill } from './attachment.skill.js';
import { HandoverSkill } from './handover.skill.js';
import { StructuredTool } from '@langchain/core/tools';
import { BaseSkill } from './base-skill.abstract.js';
import { ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { LivekitTool } from './simplified-order-input-tools.handler.js';

@injectable()
export class SkillsDirectoryService {
    private readonly logger = getLogger(SkillsDirectoryService.name);
    private readonly skills: BaseSkill[];

    constructor(
        private readonly pricingSkill: QuotationSkill,
        private readonly schedulingSkill: SchedulingSkill,
        private readonly orderSkill: OrderSkill,
        private readonly offeringsSkill: OfferingsSkill,
        private readonly faqSkill: FaqFactsSkill,
        private readonly attachmentSkill: AttachmentSkill,
        private readonly handoverSkill: HandoverSkill
    ) {
        this.skills = [
            this.pricingSkill,
            this.schedulingSkill,
            this.orderSkill,
            this.offeringsSkill,
            this.faqSkill,
            this.attachmentSkill,
            this.handoverSkill
        ];
    }

    async getLangchainTools(context: ISkilledAgentRunContext): Promise<StructuredTool[]> {
        const activeSkillsFiltered: BaseSkill[] = [];
        for (const skill of this.skills) {
            const isActive = await skill.isActive(context);
            if (isActive) {
                activeSkillsFiltered.push(skill);
            } else {
                //this.logger.info(`Skill ${skill.constructor.name} is not active`);
            }
        }
        const tools: StructuredTool[][] = [];
        for (const skill of activeSkillsFiltered) {
            const skillTools = await skill.getLangchainTools(context);
            tools.push(skillTools);
        }
        const flattenedTools = tools.flat();

        this.logger.info(`Generated ${flattenedTools.length} ${flattenedTools.map(tool => tool.name).join(', ')} tools from ${activeSkillsFiltered.length} active skills ${activeSkillsFiltered.map(skill => skill.constructor.name).join(', ')}`);
        return flattenedTools;
    }

    async getLivekitTools(context: ISkilledAgentRunContext): Promise<LivekitTool[]> {
        const activeSkillsFiltered: BaseSkill[] = [];
        for (const skill of this.skills) {
            const isActive = await skill.isActive(context);
            if (isActive) {
                activeSkillsFiltered.push(skill);
            } else {
                //this.logger.info(`Skill ${skill.constructor.name} is not active`);
            }
        }
        const tools: LivekitTool[][] = [];
        for (const skill of activeSkillsFiltered) {
            const skillTools = await skill.getLivekitTools(context);
            tools.push(skillTools);
        }
        const flattenedTools = tools.flat();

        this.logger.info(`Generated ${flattenedTools.length} ${flattenedTools.map(tool => tool.name).join(', ')} tools from ${activeSkillsFiltered.length} active skills ${activeSkillsFiltered.map(skill => skill.constructor.name).join(', ')}`);
        return flattenedTools;
    }

    /**
     * Aggregates instructions from all active skills.
     */
    async getSkillsInstructions(context: ISkilledAgentRunContext): Promise<string> {
        const activeSkillsResults = await Promise.all(this.skills.map(skill => skill.isActive(context)));
        const activeSkills = this.skills.filter((_, index) => activeSkillsResults[index]);
        this.logger.info('getSkillsInstructions: {count} active skills from {total}', {
            count: activeSkills.length,
            total: this.skills.length,
        });
        const instructions = await Promise.all(activeSkills.map(skill => skill.getInstructions(context)));
        return instructions
            .filter(instruction => !!instruction)
            .join('\n\n');
    }

    /**
     * Get skill information for frontend display
     * Returns metadata about all available skills
     */
    async getSkillsInfo(): Promise<Array<{
        id: string;
        name: string;
        description: string;
        category: string;
        isEnabled: boolean;
    }>> {
        this.logger.info('getSkillsInfo: returning info for {count} skills', { count: this.skills.length });
        const skillsInfo = this.skills.map(skill => ({
            id: this.getSkillId(skill.constructor.name),
            name: this.getSkillDisplayName(skill.constructor.name),
            description: this.getSkillDescription(skill.constructor.name),
            category: this.getSkillCategory(skill.constructor.name),
            isEnabled: true // Will be determined by context in actual use
        }));

        return skillsInfo;
    }

    /**
     * Get skill ID from class name
     */
    private getSkillId(className: string): string {
        return className.replace('Skill', '').toLowerCase();
    }

    /**
     * Get display name for a skill
     */
    private getSkillDisplayName(className: string): string {
        const names: Record<string, string> = {
            'QuotationSkill': 'Pricing & Quotes',
            'SchedulingSkill': 'Calendar & Scheduling',
            'OrderSkill': 'Order Processing',
            'OfferingsSkill': 'Products & Services',
            'FaqFactsSkill': 'FAQ & Facts',
            'AttachmentSkill': 'File Attachments',
            'HandoverSkill': 'Human Handoff',
            'EvolutionSkill': 'AI Learning'
        };
        return names[className] || className;
    }

    /**
     * Get description for a skill
     */
    private getSkillDescription(className: string): string {
        const descriptions: Record<string, string> = {
            'QuotationSkill': 'Provides pricing information and generates quotes based on customer requirements',
            'SchedulingSkill': 'Checks availability and schedules appointments or reservations',
            'OrderSkill': 'Processes and manages customer orders',
            'OfferingsSkill': 'Provides information about products and services',
            'FaqFactsSkill': 'Answers frequently asked questions using business facts',
            'AttachmentSkill': 'Sends file attachments to customers',
            'HandoverSkill': 'Transfers conversation to a human agent',
            'EvolutionSkill': 'Learns from conversation to improve AI responses'
        };
        return descriptions[className] || '';
    }

    /**
     * Get category for a skill
     */
    private getSkillCategory(className: string): string {
        const categories: Record<string, string> = {
            'QuotationSkill': 'sales',
            'SchedulingSkill': 'scheduling',
            'OrderSkill': 'sales',
            'OfferingsSkill': 'sales',
            'FaqFactsSkill': 'support',
            'AttachmentSkill': 'utility',
            'HandoverSkill': 'support',
            'EvolutionSkill': 'learning'
        };
        return categories[className] || 'general';
    }
}
