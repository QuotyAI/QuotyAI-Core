export interface SocialMediaConfig {
  rapidApiKey: string;
  facebookPagesScraperHost2?: string;
  instagram120Host?: string;
  tiktokApi23Host?: string;
  facebookScraper3Host?: string;
  instagramLooter2Host?: string;
  tiktokScraper7Host?: string;
}

export const socialMediaConfig: SocialMediaConfig = {
  rapidApiKey: process.env.RAPIDAPI_KEY || '',
  facebookPagesScraperHost2: process.env.RAPIDAPI_HOST_FACEBOOK_PAGES_SCRAPER2 || 'facebook-pages-scraper2.p.rapidapi.com',
  instagram120Host: process.env.RAPIDAPI_HOST_INSTAGRAM120 || 'instagram120.p.rapidapi.com',
  tiktokApi23Host: process.env.RAPIDAPI_HOST_TIKTOK_API23 || 'tiktok-api23.p.rapidapi.com',
  facebookScraper3Host: process.env.RAPIDAPI_HOST_FACEBOOK_SCRAPER3 || 'facebook-scraper3.p.rapidapi.com',
  instagramLooter2Host: process.env.RAPIDAPI_HOST_INSTAGRAM_LOOTER2 || 'instagram-looter2.p.rapidapi.com',
  tiktokScraper7Host: process.env.RAPIDAPI_HOST_TIKWM_TIKTOK_SCRAPER7 || 'tikwm-tiktok-scraper7.p.rapidapi.com',
};
