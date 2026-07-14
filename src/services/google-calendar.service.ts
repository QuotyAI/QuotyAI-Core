import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import { calendar, auth } from '@googleapis/calendar';
import { Credentials } from 'google-auth-library';
import { ObjectId } from 'mongodb';
import { BusinessStorage } from '../storage/businesses/business-storage.js';
import { GoogleCalendarIntegrationSettingsDoc } from '../collections/businesses.collections.js';
import { IntegrationType } from '../schemas/enums.schema.js';
import { env } from '../config/env.config.js';

@injectable()
export class GoogleCalendarService {
    private readonly logger = getLogger(GoogleCalendarService.name);

    constructor(
        private businessStorage: BusinessStorage,
    ) { }

    private createOAuth2Client() {
        return new auth.OAuth2(
            env('GOOGLE_CLIENT_ID'),
            env('GOOGLE_CLIENT_SECRET'),
            env('GOOGLE_REDIRECT_URL'),
        );
    }

    async getAuthUrl(businessEntityId: ObjectId) {
        this.logger.info(`Generating Google OAuth URL for business entity: ${businessEntityId}`);
        const oauth2Client = this.createOAuth2Client();
        const scopes = [
            'https://www.googleapis.com/auth/calendar',
        ];

        const authUrl = oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: scopes,
            prompt: 'consent'
        });
        this.logger.info(`Generated OAuth URL for business entity ${businessEntityId}: ${authUrl}`);
        return authUrl;
    }

    async handleCallback(code: string, businessEntityId: ObjectId): Promise<{ tokens: any; integrationId: ObjectId }> {
        this.logger.info(`Handling Google OAuth callback for business entity: ${businessEntityId}`);
        const oauth2Client = this.createOAuth2Client();
        this.logger.debug(`Exchanging code for tokens for business entity ${businessEntityId}`);
        const { tokens } = await oauth2Client.getToken(code);
        this.logger.debug(`Received tokens for business entity ${businessEntityId}: access_token present: ${!!tokens.access_token}, refresh_token present: ${!!tokens.refresh_token}, expiry_date: ${tokens.expiry_date}`);

        const settings: GoogleCalendarIntegrationSettingsDoc = {
            accessToken: tokens.access_token || undefined,
            refreshToken: tokens.refresh_token || undefined,
            expiryDate: tokens.expiry_date || undefined,
        };

        this.logger.debug(`Saving Google Calendar settings for business entity ${businessEntityId}`);
        const integration = await this.businessStorage.createIntegration(
            businessEntityId,
            {
                integrationType: IntegrationType.GOOGLE_CALENDAR,
                settings,
            },
        );
        this.logger.info(`Successfully saved Google Calendar tokens for business entity: ${businessEntityId}, integration ID: ${integration._id}`);
        return { tokens, integrationId: integration._id };
    }



    async getAllIntegrations(businessEntityId: ObjectId) {
        this.logger.debug(`Retrieving all Google Calendar integrations for business entity: ${businessEntityId}`);
        const integrations = await this.businessStorage.findAllIntegrationsByBusinessEntityAndType(businessEntityId, IntegrationType.GOOGLE_CALENDAR);
        this.logger.debug(`Found ${integrations.length} Google Calendar integrations for business entity ${businessEntityId}`);
        return integrations;
    }

    async getIntegrationSettings(integrationId: ObjectId): Promise<GoogleCalendarIntegrationSettingsDoc | null> {
        this.logger.debug(`Retrieving Google Calendar settings for integration: ${integrationId}`);
        const integration = await this.businessStorage.findIntegrationById(integrationId);
        if (integration && integration.integrationType === IntegrationType.GOOGLE_CALENDAR) {
            this.logger.debug(`Settings retrieved for integration ${integrationId}: found`);
            return integration.settings;
        }
        this.logger.debug(`Settings retrieved for integration ${integrationId}: not found or not Google Calendar type`);
        return null;
    }

    private async getAuthenticatedClient(integrationId: ObjectId) {
        this.logger.debug(`Creating authenticated Google OAuth client for integration: ${integrationId}`);
        const settings = await this.getIntegrationSettings(integrationId);
        if (!settings) {
            this.logger.error(`Google Calendar not connected for integration: ${integrationId}`);
            throw new Error('Google Calendar not connected');
        }

        const oauth2Client = this.createOAuth2Client();
        oauth2Client.setCredentials({
            access_token: settings.accessToken,
            refresh_token: settings.refreshToken,
            expiry_date: settings.expiryDate,
        });

        // Handle token refresh if needed
        oauth2Client.on('tokens', async (tokens: Credentials) => {
            this.logger.info(`Token refresh triggered for integration: ${integrationId}`);
            const integration = await this.businessStorage.findIntegrationById(integrationId);
            if (integration && integration.integrationType === IntegrationType.GOOGLE_CALENDAR) {
                const updatedSettings = { ...settings };
                if (tokens.refresh_token) {
                    this.logger.debug(`Updating refresh token for integration ${integrationId}`);
                    updatedSettings.refreshToken = tokens.refresh_token;
                }
                this.logger.debug(`Updating access token and expiry for integration ${integrationId}`);
                updatedSettings.accessToken = tokens.access_token || undefined;
                updatedSettings.expiryDate = tokens.expiry_date || undefined;

                await this.businessStorage.updateIntegration(integration._id!, { settings: updatedSettings });
                this.logger.info(`Tokens updated successfully for integration: ${integrationId}`);
            }
        });

        this.logger.debug(`Authenticated client created for integration: ${integrationId}`);
        return oauth2Client;
    }

    async listCalendars(integrationId: ObjectId) {
        this.logger.info(`Listing calendars for integration: ${integrationId}`);
        const auth = await this.getAuthenticatedClient(integrationId);
        const calendarClient = calendar({ version: 'v3', auth });
        this.logger.debug(`Fetching calendar list from Google API for integration ${integrationId}`);
        const response = await calendarClient.calendarList.list();
        const calendars = response.data.items;
        this.logger.info(`Retrieved ${calendars?.length || 0} calendars for integration: ${integrationId}`);
        return calendars;
    }

    async selectCalendar(integrationId: ObjectId, calendarId: string) {
        this.logger.info(`Selecting calendar ${calendarId} for integration: ${integrationId}`);
        const integration = await this.businessStorage.findIntegrationById(integrationId);
        if (integration && integration.integrationType === IntegrationType.GOOGLE_CALENDAR) {
            const currentIds = integration.settings.selectedCalendarIds || [];
            const updatedIds = currentIds.includes(calendarId)
                ? currentIds.filter(id => id !== calendarId) // Remove if already selected
                : [...currentIds, calendarId]; // Add if not selected
            const updatedSettings = { ...integration.settings, selectedCalendarIds: updatedIds };
            await this.businessStorage.updateIntegration(integration._id!, { settings: updatedSettings });
            this.logger.info(`Calendar ${calendarId} selection toggled successfully for integration: ${integrationId}`);
        } else {
            throw new Error('Google Calendar integration not found');
        }
    }

    async updateSettings(integrationId: ObjectId, selectedCalendarIds?: string[], aiInstructions?: string) {
        this.logger.info(`Updating Google Calendar settings for integration: ${integrationId}`);
        const integration = await this.businessStorage.findIntegrationById(integrationId);
        if (integration && integration.integrationType === IntegrationType.GOOGLE_CALENDAR) {
            const updatedSettings = { ...integration.settings };
            if (selectedCalendarIds !== undefined) {
                updatedSettings.selectedCalendarIds = selectedCalendarIds;
            }
            if (aiInstructions !== undefined) {
                updatedSettings.aiInstructions = aiInstructions;
            }
            await this.businessStorage.updateIntegration(integration._id!, { settings: updatedSettings });
            this.logger.info(`Google Calendar settings updated successfully for integration: ${integrationId}`);
        } else {
            throw new Error('Google Calendar integration not found');
        }
    }

    async checkAvailabilityInFirstCalendar(businessEntityId: ObjectId, timeMin: string, timeMax: string) {
        this.logger.info(`Checking availability for integration ${businessEntityId} from ${timeMin} to ${timeMax}`);
        const allGoogleCalendarSettings = await this.getAllIntegrations(businessEntityId);
        const googleCalendarIntegration = allGoogleCalendarSettings.length > 0 ? allGoogleCalendarSettings[0] : null;

        if (!googleCalendarIntegration || !googleCalendarIntegration.settings.selectedCalendarIds || googleCalendarIntegration.settings.selectedCalendarIds.length === 0) {
            this.logger.error(`No calendars selected for business entity: ${businessEntityId}`);
            throw new Error('No calendars selected');
        }

        const auth = await this.getAuthenticatedClient(googleCalendarIntegration._id);
        const calendarClient = calendar({ version: 'v3', auth });

        // Check availability across all selected calendars
        for (const calendarId of googleCalendarIntegration.settings.selectedCalendarIds) {
            this.logger.debug(`Querying events for calendar ${calendarId} from ${timeMin} to ${timeMax} for business entity ${businessEntityId}`);
            const response = await calendarClient.events.list({
                calendarId,
                timeMin,
                timeMax,
                singleEvents: true,
                orderBy: 'startTime',
            });

            const events = response.data.items || [];
            if (events.length > 0) {
                // If any calendar has events in this time slot, it's not available
                this.logger.info(`Availability check for integration ${googleCalendarIntegration._id}: not available (events found in calendar ${calendarId})`);
                return false;
            }
        }

        this.logger.info(`Availability check for integration ${googleCalendarIntegration._id}: available (no events found in any selected calendar)`);
        return true;
    }

    async checkCalendarAvailability(integraitonId: ObjectId, calendarId: string, timeMin: string, timeMax: string) {
        const auth = await this.getAuthenticatedClient(integraitonId);
        const calendarClient = calendar({ version: 'v3', auth });

        this.logger.debug(`Querying events for calendar ${calendarId} from ${timeMin} to ${timeMax} for integration ${integraitonId}`);
        const response = await calendarClient.events.list({
            calendarId,
            timeMin,
            timeMax,
            singleEvents: true,
            orderBy: 'startTime',
        });

        const events = response.data.items || [];
        if (events.length > 0) {
            // If any calendar has events in this time slot, it's not available
            this.logger.info(`Availability check for integration ${integraitonId}: not available (events found in calendar ${calendarId})`);
            return false;
        }

        this.logger.info(`Availability check for integration ${integraitonId}: available (no events found in any selected calendar)`);
        return true;
    }

    async createReservation(integrationId: ObjectId, details: { summary: string; start: string; end: string; description?: string }) {
        this.logger.info(`Creating reservation for integration ${integrationId}: ${details.summary} from ${details.start} to ${details.end}`);
        const settings = await this.getIntegrationSettings(integrationId);
        if (!settings || !settings.selectedCalendarIds || settings.selectedCalendarIds.length === 0) {
            this.logger.error(`No calendars selected for integration: ${integrationId}`);
            throw new Error('No calendars selected');
        }

        const auth = await this.getAuthenticatedClient(integrationId);
        const calendarClient = calendar({ version: 'v3', auth });

        // For now, use the first selected calendar. This could be enhanced to choose based on AI instructions
        const calendarId = settings.selectedCalendarIds[0];

        this.logger.debug(`Inserting event into calendar ${calendarId} for integration ${integrationId}`);
        const response = await calendarClient.events.insert({
            calendarId,
            requestBody: {
                summary: details.summary,
                description: details.description,
                start: { dateTime: details.start },
                end: { dateTime: details.end },
            },
        });

        this.logger.info(`Reservation created successfully for integration ${integrationId}: event ID ${response.data.id}`);
        return response.data;
    }

    async disconnect(integrationId: ObjectId): Promise<boolean> {
        this.logger.info(`Disconnecting Google Calendar integration: ${integrationId}`);
        const integration = await this.businessStorage.findIntegrationById(integrationId);
        if (!integration || integration.integrationType !== IntegrationType.GOOGLE_CALENDAR) {
            this.logger.warn(`Google Calendar integration not found: ${integrationId}`);
            return false;
        }

        const deleted = await this.businessStorage.deleteIntegration(integration._id!);
        this.logger.info(`Google Calendar integration disconnected: ${deleted}`);
        return deleted;
    }
}
