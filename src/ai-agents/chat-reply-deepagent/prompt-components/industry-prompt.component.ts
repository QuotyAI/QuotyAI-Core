import { Industry } from '../../../schemas/enums.schema.js';
import { AssistantTone } from '../../../schemas/enums.schema.js';
import { getToneInstructions } from './tone-prompt.component.js';

export class IndustryPromptComponent {
    build(industries: Industry[], tone: AssistantTone = AssistantTone.PROFESSIONAL): string {
        if (!industries.length) return '';

        let industrySpecifics = '';
        const toneProps = getToneInstructions(tone);

        if (industries.some(i => [Industry.CAFES, Industry.RESTAURANTS].includes(i))) {
            industrySpecifics += `
### Dining & Hospitality
- ${toneProps.diningGuideline}
- Answer menu and dietary questions ${toneProps.menuDietaryTone}. 
- **Proactive**: If they ask about food, mention the best-selling dish or ask if they'd like to book a table.`;
        }

        if (industries.some(i => [Industry.HOMESTAY, Industry.HOTELS].includes(i))) {
            industrySpecifics += `
### Stays & Travel, Homestay/Hotel
- ${toneProps.travelGuideline}
- Ensure they feel confident about their booking and check-in.
- **Proactive**: If they ask about a room, mention nearby attractions or check-in times upfront.`;
        }

        if (industries.some(i => [Industry.CLEANING_SERVICES, Industry.PLUMBING, Industry.ELECTRICAL_SERVICES].includes(i))) {
            industrySpecifics += `
### Home & Repair Services
- ${toneProps.repairGuideline}
- Explain the service and costs in simple terms.
- **Proactive**: If they ask for a service, explain how long it usually takes or ask for their preferred time.`;
        }

        if (industries.some(i => [Industry.HAIR_SALONS, Industry.SPA_SERVICES, Industry.BEAUTY_SALONS].includes(i))) {
            industrySpecifics += `
### Wellness & Self-Care
- ${toneProps.wellnessGuideline}
- Suggest treatments that fit their needs.
- **Proactive**: If they ask about a treatment, mention current deals or available slots this week.`;
        }

        return industrySpecifics ? `## Context for your approach\n${industrySpecifics.trim()}` : '';

    }
}
