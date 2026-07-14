import { injectable } from 'tsyringe';
import { IntegrationType } from '../../../schemas/enums.schema.js';
import { DynamicRunnerService } from '../../../services/dynamic-runner.service.js';
import { GoogleCalendarService } from '../../../services/google-calendar.service.js';
import { CheckAvailabilityResult, ReservationResult, ISkilledAgentRunContext } from './sales-skill-channel-contexts.interfaces.js';
import { getLogger } from '@logtape/logtape';

@injectable()
export class CalendarHandler {
    private readonly logger = getLogger(CalendarHandler.name);
    
    constructor(
        private readonly dynamicRunnerService: DynamicRunnerService,
        private readonly googleCalendarService: GoogleCalendarService
    ) {}

    /**
     * Extracts Google Calendar integration from context
     */
    getGoogleCalendar(context: ISkilledAgentRunContext) {
        this.logger.debug('Getting Google Calendar integration from context');
        const googleIntegrations = context.integrations?.filter(i => i.integrationType === IntegrationType.GOOGLE_CALENDAR);
        this.logger.debug(`Found ${googleIntegrations?.length || 0} Google Calendar integrations`);
        
        if (!googleIntegrations?.length) {
            this.logger.debug('No Google Calendar integrations found');
            return null;
        }

        const selectedCalendarIds = googleIntegrations[0].settings?.selectedCalendarIds;
        this.logger.debug(`Found ${selectedCalendarIds?.length || 0} selected calendar IDs`);
        
        if (!selectedCalendarIds?.length) {
            this.logger.debug('No selected calendar IDs found');
            return null;
        }

        const result = { 
            integrationId: googleIntegrations[0]._id, 
            calendarId: selectedCalendarIds[0] 
        };
        this.logger.debug('Successfully retrieved Google Calendar integration', result);
        return result;
    }

    /**
     * Checks calendar availability after transformation
     */
    async checkAvailability(
        context: ISkilledAgentRunContext, 
        orderInput: any,
        transformationFunction: string,
        orderTsSchema: string
    ): Promise<CheckAvailabilityResult> {
        this.logger.debug('Starting checkAvailability', { orderInput });
        
        const calendar = this.getGoogleCalendar(context);
        if (!calendar) {
            this.logger.debug('CheckAvailability failed: No Google Calendar integration found');
            return {
                available: false,
                timeRange: { start: '', end: '' },
                message: "No Google Calendar integration found"
            };
        }

        this.logger.debug('Executing scheduling transformation function');
        const transformationResult = await this.dynamicRunnerService.executeSchedulingTransformationFunction(
            transformationFunction,
            orderTsSchema,
            orderInput
        );
        if (!!transformationResult.errors || !transformationResult.params) {
            return {
                schedulingTransformationResult: transformationResult
            };
        }
        this.logger.debug('Transformation result');

        this.logger.debug('Checking calendar availability', {
            integrationId: calendar.integrationId,
            calendarId: calendar.calendarId,
            timeMin: transformationResult.params?.timeMin,
            timeMax: transformationResult.params?.timeMax
        });
        const availabilityResult = await this.googleCalendarService.checkCalendarAvailability(
            calendar.integrationId!,
            calendar.calendarId!,
            transformationResult.params.timeMin,
            transformationResult.params.timeMax
        );
        this.logger.debug('Availability check result', { available: availabilityResult });

        const result = {
            available: availabilityResult,
            timeRange: {
                start: transformationResult.params.timeMin,
                end: transformationResult.params.timeMax
            },
            message: availabilityResult
                ? "Slots are available for the requested time range."
                : "No slots are available for the requested time range. Please try different dates or times."
        };
        this.logger.debug('CheckAvailability completed', result);
        return result;
    }

    /**
     * Creates calendar reservation after transformation
     */
    async makeReservation(
        context: ISkilledAgentRunContext,
        orderInput: any,
        summary: string,
        description: string,
        transformationFunction: string,
        orderTsSchema: string
    ): Promise<ReservationResult> {
        this.logger.debug('Starting makeReservation', { orderInput, summary });
        
        const calendar = this.getGoogleCalendar(context);
        if (!calendar) {
            this.logger.debug('MakeReservation failed: No Google Calendar integration found');
            return {
                eventCreated: false
            };
        }

        this.logger.debug('Executing scheduling transformation function for reservation');
        const transformationResult = await this.dynamicRunnerService.executeSchedulingTransformationFunction(
            transformationFunction,
            orderTsSchema,
            orderInput
        );
        
        if (!!transformationResult.errors || !transformationResult.params) {
            return {
                eventCreated: false,
                schedulingTransformationResult: transformationResult
            };
        }

        this.logger.debug('Transformation result for reservation');

        const eventDetails = {
            summary,
            start: transformationResult.params.timeMin,
            end: transformationResult.params.timeMax,
            description
        };
        this.logger.debug('Creating calendar event with details', eventDetails);

        const event = await this.googleCalendarService.createReservation(
            calendar.integrationId!,
            eventDetails
        );
        this.logger.debug('Event created');

        const result = {
            eventCreated: true,
            schedulingTransformationResult: transformationResult
        };
        this.logger.debug('MakeReservation completed', result);
        return result;
    }
}
