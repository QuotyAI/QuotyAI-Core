/**
 * Utility functions for timezone-aware date operations.
 * Uses native JavaScript Intl API for timezone handling.
 */

export const DEFAULT_TIMEZONE = 'UTC';

/**
 * Validates if a timezone string is valid using Intl.DateTimeFormat
 * @param timezone - IANA timezone string (e.g., 'America/New_York', 'Asia/Ho_Chi_Minh')
 * @returns true if timezone is valid, false otherwise
 */
export function validateTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Gets the start and end of a day in a specific timezone
 * @param date - The date to get the range for
 * @param timezone - IANA timezone string
 * @returns Object with startOfDay and endOfDay as Date objects
 */
export function getDateRangeForDay(date: Date, timezone: string = DEFAULT_TIMEZONE): { startOfDay: Date; endOfDay: Date } {
  // Create a date string in the target timezone
  const dateString = date.toLocaleDateString('en-CA', { timeZone: timezone }); // YYYY-MM-DD format
  
  // Parse the start of day in the target timezone
  const startOfDayString = `${dateString}T00:00:00`;
  const endOfDayString = `${dateString}T23:59:59.999`;
  
  // Convert to Date objects
  // We need to create dates that represent these times in the target timezone
  const startOfDay = new Date(new Date(startOfDayString).toLocaleString('en-US', { timeZone: timezone }));
  const endOfDay = new Date(new Date(endOfDayString).toLocaleString('en-US', { timeZone: timezone }));
  
  // Adjust for timezone offset
  const tzOffset = getTimezoneOffset(date, timezone);
  const utcStart = new Date(Date.parse(dateString + 'T00:00:00.000') - tzOffset);
  const utcEnd = new Date(Date.parse(dateString + 'T23:59:59.999') - tzOffset);
  
  return {
    startOfDay: utcStart,
    endOfDay: utcEnd
  };
}

/**
 * Gets the start and end of a month in a specific timezone
 * @param date - The date to get the month range for
 * @param timezone - IANA timezone string
 * @returns Object with startOfMonth and endOfMonth as Date objects
 */
export function getDateRangeForMonth(date: Date, timezone: string = DEFAULT_TIMEZONE): { startOfMonth: Date; endOfMonth: Date } {
  // Get the year and month in the target timezone
  const year = parseInt(date.toLocaleDateString('en-US', { timeZone: timezone, year: 'numeric' }));
  const month = parseInt(date.toLocaleDateString('en-US', { timeZone: timezone, month: 'numeric' }));
  
  // Create start of month (first day at 00:00:00)
  const startDateString = `${year}-${String(month).padStart(2, '0')}-01`;
  
  // Calculate last day of month
  const lastDay = new Date(year, month, 0).getDate();
  const endDateString = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  
  // Get timezone offset
  const startDate = new Date(startDateString);
  const endDate = new Date(endDateString);
  const startTzOffset = getTimezoneOffset(startDate, timezone);
  const endTzOffset = getTimezoneOffset(endDate, timezone);
  
  // Create UTC dates adjusted for timezone
  const utcStart = new Date(Date.parse(startDateString + 'T00:00:00.000') - startTzOffset);
  const utcEnd = new Date(Date.parse(endDateString + 'T23:59:59.999') - endTzOffset);
  
  return {
    startOfMonth: utcStart,
    endOfMonth: utcEnd
  };
}

/**
 * Formats a date for display in a specific timezone
 * @param date - The date to format
 * @param timezone - IANA timezone string
 * @param locale - Locale string (e.g., 'en-US', 'vi-VN')
 * @param options - Intl.DateTimeFormatOptions
 * @returns Formatted date string
 */
export function formatDateInTimezone(
  date: Date,
  timezone: string = DEFAULT_TIMEZONE,
  locale: string = 'en-US',
  options?: Intl.DateTimeFormatOptions
): string {
  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: timezone,
    ...options
  };
  
  return date.toLocaleDateString(locale, defaultOptions);
}

/**
 * Formats a date and time for display in a specific timezone
 * @param date - The date to format
 * @param timezone - IANA timezone string
 * @param locale - Locale string (e.g., 'en-US', 'vi-VN')
 * @returns Formatted date and time string
 */
export function formatDateTimeInTimezone(
  date: Date,
  timezone: string = DEFAULT_TIMEZONE,
  locale: string = 'en-US'
): string {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
    timeZoneName: 'short'
  };
  
  return date.toLocaleString(locale, options);
}

/**
 * Gets the timezone offset in milliseconds for a specific date and timezone
 * @param date - The date to get the offset for
 * @param timezone - IANA timezone string
 * @returns Offset in milliseconds
 */
function getTimezoneOffset(date: Date, timezone: string): number {
  // Get the date string in the target timezone
  const tzDateString = date.toLocaleString('en-US', { timeZone: timezone });
  const tzDate = new Date(tzDateString);
  const utcDate = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
  
  return tzDate.getTime() - utcDate.getTime();
}

/**
 * Gets the current date and time in a specific timezone
 * @param timezone - IANA timezone string
 * @returns Current date in the specified timezone
 */
export function getCurrentDateInTimezone(timezone: string = DEFAULT_TIMEZONE): Date {
  const now = new Date();
  const tzString = now.toLocaleString('en-US', { timeZone: timezone });
  return new Date(tzString);
}
