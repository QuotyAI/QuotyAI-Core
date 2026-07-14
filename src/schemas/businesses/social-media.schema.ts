import { z } from 'zod';

/**
 * Social media data schema
 */
export const SocialMediaDataSchema = z.object({
    scrapedAt: z.string().optional(),
    facebook: z.record(z.string(), z.unknown()).optional(),
    facebookRawData: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).optional(),
    instagram: z.record(z.string(), z.unknown()).optional(),
    instagramRawData: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).optional(),
    tiktok: z.record(z.string(), z.unknown()).optional(),
    tiktokRawData: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).optional(),
}).meta({ ref: 'SocialMediaData' });

/**
 * Scrape social media request schema
 */
export const ScrapeSocialMediaSchema = z.object({
    facebook: z.string().optional(),
    instagram: z.string().optional(),
    tiktok: z.string().optional(),
}).meta({ ref: 'ScrapeSocialMedia' });

/**
 * Scrape result response schema
 */
export const ScrapeResultSchema = z.object({
    success: z.boolean(),
    scrapedData: z.record(z.string(), z.unknown()).optional(),
    errors: z.array(z.string()).optional(),
}).meta({ ref: 'ScrapeResult' });

// Type exports
export type SocialMediaData = z.infer<typeof SocialMediaDataSchema>;
export type ScrapeSocialMedia = z.infer<typeof ScrapeSocialMediaSchema>;
export type ScrapeResult = z.infer<typeof ScrapeResultSchema>;
