import { injectable } from 'tsyringe';
import { getLogger } from '@logtape/logtape';
import {
  SocialMediaUrls,
  ScrapeResultDto,
  FacebookData,
  InstagramData,
  TikTokData,
} from '../../schemas/businesses/business-entities.schema.js';
import { socialMediaConfig } from '../../config/social-media.config.js';
import { BusinessStorage } from '../../storage/businesses/business-storage.js';
import { SocialMediaPlatform } from '../../schemas/enums.schema.js';
import { ObjectId } from 'mongodb';

@injectable()
export class SocialMediaScraperService {
  private readonly logger = getLogger(SocialMediaScraperService.name);

  constructor(
    private readonly businessStorage: BusinessStorage,
  ) {
  }

  async scrapeSocialMediaData(
    tenantId: ObjectId,
    businessEntityId: ObjectId,
    socialUrls: SocialMediaUrls
  ): Promise<ScrapeResultDto> {
    this.logger.info(`Starting social media scraping for business entity: ${businessEntityId}, tenant: ${tenantId}`);

    const result: ScrapeResultDto = {
      success: false,
      attemptedPlatforms: [],
      successfulPlatforms: [],
      data: {
        scrapedAt: new Date().toISOString(),
      },
    };

    // Scrape Facebook data
    if (socialUrls.facebook) {
      result.attemptedPlatforms!.push('facebook');

      try {
        const platformResult = await this.scrapeFacebookData(socialUrls.facebook);

        if (platformResult && platformResult.data && result.data) {
          result.data.facebook = platformResult.data;
          result.data.facebookRawData = platformResult.raw;
          result.successfulPlatforms!.push('facebook');
          result.success = true;

          // Save raw data
          await this.businessStorage.saveRawSocialMediaData(
            tenantId,
            businessEntityId,
            'facebook' as SocialMediaPlatform,
            socialUrls.facebook,
            this.extractHandleFromUrl(socialUrls.facebook, 'facebook'),
            platformResult.raw,
            platformResult.data
          );
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to scrape facebook data: ${errMsg}`);
      }
    }

    // Scrape Instagram data
    if (socialUrls.instagram) {
      result.attemptedPlatforms!.push('instagram');

      try {
        const platformResult = await this.scrapeInstagramData(socialUrls.instagram);

        if (platformResult && platformResult.data && result.data) {
          result.data.instagram = platformResult.data;
          result.data.instagramRawData = platformResult.raw;
          result.successfulPlatforms!.push('instagram');
          result.success = true;

          // Save raw data
          await this.businessStorage.saveRawSocialMediaData(
            tenantId,
            businessEntityId,
            'instagram' as SocialMediaPlatform,
            socialUrls.instagram,
            this.extractHandleFromUrl(socialUrls.instagram, 'instagram'),
            platformResult.raw,
            platformResult.data
          );
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to scrape instagram data: ${errMsg}`);
      }
    }

    // Scrape TikTok data
    if (socialUrls.tiktok) {
      result.attemptedPlatforms!.push('tiktok');

      try {
        const platformResult = await this.scrapeTikTokData(socialUrls.tiktok);

        if (platformResult && platformResult.data && result.data) {
          result.data.tiktok = platformResult.data;
          result.data.tiktokRawData = platformResult.raw;
          result.successfulPlatforms!.push('tiktok');
          result.success = true;

          // Save raw data
          await this.businessStorage.saveRawSocialMediaData(
            tenantId,
            businessEntityId,
            'tiktok' as SocialMediaPlatform,
            socialUrls.tiktok,
            this.extractHandleFromUrl(socialUrls.tiktok, 'tiktok'),
            platformResult.raw,
            platformResult.data
          );
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to scrape tiktok data: ${errMsg}`);
      }
    }



    this.logger.info(`Completed scraping for business entity ${businessEntityId}: ${result.successfulPlatforms?.length || 0} platforms successful`);
    return result;
  }



  async scrapeFacebookData(url: string): Promise<{ raw: any; data: FacebookData }> {
    const handle = this.extractHandleFromUrl(url, 'facebook');

    try {
      // Try new Facebook Pages Scraper 2 API first
      const newApiUrl = `https://${socialMediaConfig.facebookPagesScraperHost2}/get_facebook_pages_details`;
      const urlObj = new URL(newApiUrl);
      urlObj.searchParams.append('link', url);
      const response = await fetch(urlObj.toString(), {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': socialMediaConfig.rapidApiKey,
          'X-RapidAPI-Host': socialMediaConfig.facebookPagesScraperHost2!,
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const apiResponse = (await response.json()) as any;

      if (apiResponse?.[0]) {
        const page = apiResponse[0];
        const data: FacebookData = {
          pageId: page.ad_page_id || page.user_id,
          name: page.title,
          description: page.description || page.about_me_text_content || page.bio,
          followersCount: page.followers_count || 0,
          categories: page.category ? (Array.isArray(page.category) ? page.category : [page.category]) : [],
          profilePicture: page.image,
          coverPhoto: page.cover_photo,
          website: page.website,
        };
        return { raw: apiResponse, data };
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`New Facebook API failed: ${errMsg}`);
    }

    // Fallback API: Facebook Scraper3
    try {
      const fallbackUrl = `https://${socialMediaConfig.facebookScraper3Host}/page/details`;
      const urlObj = new URL(fallbackUrl);
      urlObj.searchParams.append('url', url);
      const response = await fetch(urlObj.toString(), {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': socialMediaConfig.rapidApiKey,
          'X-RapidAPI-Host': socialMediaConfig.facebookScraper3Host!,
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const fallbackResponse = (await response.json()) as any;

      if (fallbackResponse?.name) {
        const data: FacebookData = {
          name: fallbackResponse.name,
          description: fallbackResponse.about || fallbackResponse.description,
          followersCount: fallbackResponse.followers || fallbackResponse.subscribers || 0,
          categories: fallbackResponse.category ? [fallbackResponse.category] : [],
          profilePicture: fallbackResponse.profile_picture,
          coverPhoto: fallbackResponse.cover_photo,
          website: fallbackResponse.website,
        };
        return { raw: fallbackResponse, data };
      }
    } catch (error) {
      this.logger.error(`Fallback Facebook API also failed {*}`, { error });
      throw new Error(`Failed to scrape Facebook data for ${handle}`);
    }

    throw new Error(`No Facebook data found for ${handle}`);
  }

  async scrapeInstagramData(url: string): Promise<{ raw: any; data: InstagramData }> {
    const handle = this.extractHandleFromUrl(url, 'instagram');

    try {
      // Primary API: Instagram120
      const primaryUrl = `https://${socialMediaConfig.instagram120Host}/api/v1/user/info`;
      const urlObj = new URL(primaryUrl);
      urlObj.searchParams.append('username', handle);
      const response = await fetch(urlObj.toString(), {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': socialMediaConfig.rapidApiKey,
          'X-RapidAPI-Host': socialMediaConfig.instagram120Host!,
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const primaryResponse = (await response.json()) as any;

      if (primaryResponse?.data) {
        const user = primaryResponse.data;
        const data: InstagramData = {
          username: user.username,
          displayName: user.full_name || user.username,
          bio: user.biography,
          followersCount: user.follower_count || 0,
          postsCount: user.media_count || 0,
          profilePicture: user.profile_pic_url,
          isBusiness: user.is_business_account,
          externalUrl: user.external_url,
        };
        return { raw: primaryResponse, data };
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Primary Instagram API failed: ${errMsg}`);
    }

    // Fallback API: Instagram Looter2
    try {
      const fallbackUrl = `https://${socialMediaConfig.instagramLooter2Host}/`;
      const urlObj = new URL(fallbackUrl);
      urlObj.searchParams.append('username', handle);
      const response = await fetch(urlObj.toString(), {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': socialMediaConfig.rapidApiKey,
          'X-RapidAPI-Host': socialMediaConfig.instagramLooter2Host!,
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const fallbackResponse = (await response.json()) as any;

      if (fallbackResponse?.username) {
        const data: InstagramData = {
          username: fallbackResponse.username,
          displayName: fallbackResponse.full_name || fallbackResponse.username,
          bio: fallbackResponse.biography,
          followersCount: fallbackResponse.followers || 0,
          postsCount: fallbackResponse.posts || 0,
          profilePicture: fallbackResponse.profile_pic_url,
          isBusiness: fallbackResponse.is_business,
          externalUrl: fallbackResponse.external_url,
        };
        return { raw: fallbackResponse, data };
      }
    } catch (error) {
      this.logger.error(`Fallback Instagram API also failed {*}`, { error });
      throw new Error(`Failed to scrape Instagram data for ${handle}`);
    }

    throw new Error(`No Instagram data found for ${handle}`);
  }

  async scrapeTikTokData(url: string): Promise<{ raw: any; data: TikTokData }> {
    const handle = this.extractHandleFromUrl(url, 'tiktok');

    try {
      // Primary API: TikTok API23
      const primaryUrl = `https://${socialMediaConfig.tiktokApi23Host}/api/user/info`;
      const urlObj = new URL(primaryUrl);
      urlObj.searchParams.append('username', handle);
      const response = await fetch(urlObj.toString(), {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': socialMediaConfig.rapidApiKey,
          'X-RapidAPI-Host': socialMediaConfig.tiktokApi23Host!,
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const primaryResponse = (await response.json()) as any;

      if (primaryResponse?.data) {
        const user = primaryResponse.data;
        const data: TikTokData = {
          username: user.unique_id || user.username,
          displayName: user.nickname || user.username,
          bio: user.signature,
          followersCount: user.follower_count || 0,
          videosCount: user.video_count || 0,
          profilePicture: user.avatar_larger,
          isVerified: user.verified,
          likesCount: user.total_favorited || user.heart_count,
        };
        return { raw: primaryResponse, data };
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Primary TikTok API failed: ${errMsg}`);
    }

    // Fallback API: TikTok Scraper7
    try {
      const fallbackUrl = `https://${socialMediaConfig.tiktokScraper7Host}/api/user/info`;
      const urlObj = new URL(fallbackUrl);
      urlObj.searchParams.append('username', handle);
      const response = await fetch(urlObj.toString(), {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': socialMediaConfig.rapidApiKey,
          'X-RapidAPI-Host': socialMediaConfig.tiktokScraper7Host!,
        },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const fallbackResponse = (await response.json()) as any;

      if (fallbackResponse?.data) {
        const user = fallbackResponse.data;
        const data: TikTokData = {
          username: user.unique_id || user.username,
          displayName: user.nickname || user.username,
          bio: user.signature,
          followersCount: user.follower_count || 0,
          videosCount: user.video_count || 0,
          profilePicture: user.avatar,
          isVerified: user.verified,
          likesCount: user.like_count || user.heart,
        };
        return { raw: fallbackResponse, data };
      }
    } catch (error) {
      this.logger.error(`Fallback TikTok API also failed {*}`, { error });
      throw new Error(`Failed to scrape TikTok data for ${handle}`);
    }

    throw new Error(`No TikTok data found for ${handle}`);
  }





  private extractHandleFromUrl(url: string, platform: string): string {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;

      switch (platform) {
        case 'facebook':
          // Facebook URLs: https://www.facebook.com/page-name or https://www.facebook.com/pages/page-name/id
          const fbMatch = pathname.match(/^\/([^\/]+)/);
          return fbMatch ? fbMatch[1] : url;

        case 'instagram':
          // Instagram URLs: https://www.instagram.com/username/
          const igMatch = pathname.match(/^\/([^\/]+)/);
          return igMatch ? igMatch[1] : url;

        case 'tiktok':
          // TikTok URLs: https://www.tiktok.com/@username or https://www.tiktok.com/user/username
          const ttMatch = pathname.match(/^\/@([^\/]+)/) || pathname.match(/^\/user\/([^\/]+)/);
          return ttMatch ? ttMatch[1] : url;

        default:
          return url;
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to parse URL ${url} for platform ${platform}: ${errMsg}`);
      return url; // Return original URL if parsing fails
    }
  }
}
