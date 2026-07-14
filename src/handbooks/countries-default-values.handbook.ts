import { Country } from './countries.handbook.js';
import { Currency } from './currencies.handbook.js';

export class CountriesDefaultValuesService {
  private readonly countryDefaults: Record<string, { languageCode: string; timezone: string; currency: Currency }> = {
    // North America
    [Country.US]: { languageCode: 'en', timezone: 'America/New_York', currency: Currency.USD },
    [Country.CA]: { languageCode: 'en', timezone: 'America/Toronto', currency: Currency.CAD },
    [Country.MX]: { languageCode: 'es', timezone: 'America/Mexico_City', currency: Currency.MXN },
    [Country.AG]: { languageCode: 'en', timezone: 'America/Antigua', currency: Currency.XCD },
    [Country.AI]: { languageCode: 'en', timezone: 'America/Anguilla', currency: Currency.XCD },
    [Country.AW]: { languageCode: 'nl', timezone: 'America/Aruba', currency: Currency.AWG },
    [Country.BB]: { languageCode: 'en', timezone: 'America/Barbados', currency: Currency.BBD },
    [Country.BM]: { languageCode: 'en', timezone: 'Atlantic/Bermuda', currency: Currency.BMD },
    [Country.BQ]: { languageCode: 'nl', timezone: 'America/Kralendijk', currency: Currency.USD },
    [Country.BS]: { languageCode: 'en', timezone: 'America/Nassau', currency: Currency.BSD },
    [Country.BZ]: { languageCode: 'en', timezone: 'America/Belize', currency: Currency.BZD },
    [Country.CR]: { languageCode: 'es', timezone: 'America/Costa_Rica', currency: Currency.CRC },
    [Country.CU]: { languageCode: 'es', timezone: 'America/Havana', currency: Currency.CUP },
    [Country.CW]: { languageCode: 'nl', timezone: 'America/Curacao', currency: Currency.ANG },
    [Country.DO]: { languageCode: 'es', timezone: 'America/Santo_Domingo', currency: Currency.DOP },
    [Country.GD]: { languageCode: 'en', timezone: 'America/Grenada', currency: Currency.XCD },
    [Country.GT]: { languageCode: 'es', timezone: 'America/Guatemala', currency: Currency.GTQ },
    [Country.HN]: { languageCode: 'es', timezone: 'America/Tegucigalpa', currency: Currency.HNL },
    [Country.HT]: { languageCode: 'fr', timezone: 'America/Port-au-Prince', currency: Currency.HTG },
    [Country.JM]: { languageCode: 'en', timezone: 'America/Jamaica', currency: Currency.JMD },
    [Country.KN]: { languageCode: 'en', timezone: 'America/St_Kitts', currency: Currency.XCD },
    [Country.KY]: { languageCode: 'en', timezone: 'America/Cayman', currency: Currency.KYD },
    [Country.LC]: { languageCode: 'en', timezone: 'America/St_Lucia', currency: Currency.XCD },
    [Country.NI]: { languageCode: 'es', timezone: 'America/Managua', currency: Currency.NIO },
    [Country.PA]: { languageCode: 'es', timezone: 'America/Panama', currency: Currency.PAB },
    [Country.PR]: { languageCode: 'es', timezone: 'America/Puerto_Rico', currency: Currency.USD },
    [Country.SV]: { languageCode: 'es', timezone: 'America/El_Salvador', currency: Currency.USD },
    [Country.TC]: { languageCode: 'en', timezone: 'America/Grand_Turk', currency: Currency.USD },
    [Country.TT]: { languageCode: 'en', timezone: 'America/Port_of_Spain', currency: Currency.TTD },
    [Country.VC]: { languageCode: 'en', timezone: 'America/St_Vincent', currency: Currency.XCD },
    [Country.VG]: { languageCode: 'en', timezone: 'America/Tortola', currency: Currency.USD },
    [Country.VI]: { languageCode: 'en', timezone: 'America/St_Thomas', currency: Currency.USD },

    // South America
    [Country.AR]: { languageCode: 'es', timezone: 'America/Argentina/Buenos_Aires', currency: Currency.ARS },
    [Country.BO]: { languageCode: 'es', timezone: 'America/La_Paz', currency: Currency.BOB },
    [Country.BR]: { languageCode: 'pt', timezone: 'America/Sao_Paulo', currency: Currency.BRL },
    [Country.CL]: { languageCode: 'es', timezone: 'America/Santiago', currency: Currency.CLP },
    [Country.CO]: { languageCode: 'es', timezone: 'America/Bogota', currency: Currency.COP },
    [Country.EC]: { languageCode: 'es', timezone: 'America/Guayaquil', currency: Currency.USD },
    [Country.FK]: { languageCode: 'en', timezone: 'Atlantic/Stanley', currency: Currency.FKP },
    [Country.GF]: { languageCode: 'fr', timezone: 'America/Cayenne', currency: Currency.EUR },
    [Country.GY]: { languageCode: 'en', timezone: 'America/Guyana', currency: Currency.GYD },
    [Country.PE]: { languageCode: 'es', timezone: 'America/Lima', currency: Currency.PEN },
    [Country.PY]: { languageCode: 'es', timezone: 'America/Asuncion', currency: Currency.PYG },
    [Country.SR]: { languageCode: 'nl', timezone: 'America/Paramaribo', currency: Currency.SRD },
    [Country.UY]: { languageCode: 'es', timezone: 'America/Montevideo', currency: Currency.UYU },
    [Country.VE]: { languageCode: 'es', timezone: 'America/Caracas', currency: Currency.VES },

    // Europe
    [Country.AD]: { languageCode: 'ca', timezone: 'Europe/Andorra', currency: Currency.EUR },
    [Country.AL]: { languageCode: 'sq', timezone: 'Europe/Tirane', currency: Currency.ALL },
    [Country.AT]: { languageCode: 'de', timezone: 'Europe/Vienna', currency: Currency.EUR },
    [Country.AX]: { languageCode: 'sv', timezone: 'Europe/Mariehamn', currency: Currency.EUR },
    [Country.BA]: { languageCode: 'bs', timezone: 'Europe/Sarajevo', currency: Currency.BAM },
    [Country.BE]: { languageCode: 'nl', timezone: 'Europe/Brussels', currency: Currency.EUR },
    [Country.BG]: { languageCode: 'bg', timezone: 'Europe/Sofia', currency: Currency.BGN },
    [Country.BY]: { languageCode: 'be', timezone: 'Europe/Minsk', currency: Currency.BYN },
    [Country.CH]: { languageCode: 'de', timezone: 'Europe/Zurich', currency: Currency.CHF },
    [Country.CZ]: { languageCode: 'cs', timezone: 'Europe/Prague', currency: Currency.CZK },
    [Country.DE]: { languageCode: 'de', timezone: 'Europe/Berlin', currency: Currency.EUR },
    [Country.DK]: { languageCode: 'da', timezone: 'Europe/Copenhagen', currency: Currency.DKK },
    [Country.EE]: { languageCode: 'et', timezone: 'Europe/Tallinn', currency: Currency.EUR },
    [Country.ES]: { languageCode: 'es', timezone: 'Europe/Madrid', currency: Currency.EUR },
    [Country.FI]: { languageCode: 'fi', timezone: 'Europe/Helsinki', currency: Currency.EUR },
    [Country.FO]: { languageCode: 'fo', timezone: 'Atlantic/Faroe', currency: Currency.DKK },
    [Country.FR]: { languageCode: 'fr', timezone: 'Europe/Paris', currency: Currency.EUR },
    [Country.GB]: { languageCode: 'en', timezone: 'Europe/London', currency: Currency.GBP },
    [Country.GG]: { languageCode: 'en', timezone: 'Europe/Guernsey', currency: Currency.GBP },
    [Country.GI]: { languageCode: 'en', timezone: 'Europe/Gibraltar', currency: Currency.GIP },
    [Country.GL]: { languageCode: 'kl', timezone: 'America/Godthab', currency: Currency.DKK },
    [Country.GR]: { languageCode: 'el', timezone: 'Europe/Athens', currency: Currency.EUR },
    [Country.HR]: { languageCode: 'hr', timezone: 'Europe/Zagreb', currency: Currency.HRK },
    [Country.HU]: { languageCode: 'hu', timezone: 'Europe/Budapest', currency: Currency.HUF },
    [Country.IE]: { languageCode: 'en', timezone: 'Europe/Dublin', currency: Currency.EUR },
    [Country.IM]: { languageCode: 'en', timezone: 'Europe/Isle_of_Man', currency: Currency.GBP },
    [Country.IS]: { languageCode: 'is', timezone: 'Atlantic/Reykjavik', currency: Currency.ISK },
    [Country.IT]: { languageCode: 'it', timezone: 'Europe/Rome', currency: Currency.EUR },
    [Country.JE]: { languageCode: 'en', timezone: 'Europe/Jersey', currency: Currency.GBP },
    [Country.LI]: { languageCode: 'de', timezone: 'Europe/Vaduz', currency: Currency.CHF },
    [Country.LT]: { languageCode: 'lt', timezone: 'Europe/Vilnius', currency: Currency.EUR },
    [Country.LU]: { languageCode: 'fr', timezone: 'Europe/Luxembourg', currency: Currency.EUR },
    [Country.LV]: { languageCode: 'lv', timezone: 'Europe/Riga', currency: Currency.EUR },
    [Country.MC]: { languageCode: 'fr', timezone: 'Europe/Monaco', currency: Currency.EUR },
    [Country.MD]: { languageCode: 'ro', timezone: 'Europe/Chisinau', currency: Currency.MDL },
    [Country.ME]: { languageCode: 'sr', timezone: 'Europe/Podgorica', currency: Currency.EUR },
    [Country.MK]: { languageCode: 'mk', timezone: 'Europe/Skopje', currency: Currency.MKD },
    [Country.MT]: { languageCode: 'mt', timezone: 'Europe/Malta', currency: Currency.EUR },
    [Country.NL]: { languageCode: 'nl', timezone: 'Europe/Amsterdam', currency: Currency.EUR },
    [Country.NO]: { languageCode: 'no', timezone: 'Europe/Oslo', currency: Currency.NOK },
    [Country.PL]: { languageCode: 'pl', timezone: 'Europe/Warsaw', currency: Currency.PLN },
    [Country.PT]: { languageCode: 'pt', timezone: 'Europe/Lisbon', currency: Currency.EUR },
    [Country.RO]: { languageCode: 'ro', timezone: 'Europe/Bucharest', currency: Currency.RON },
    [Country.RS]: { languageCode: 'sr', timezone: 'Europe/Belgrade', currency: Currency.RSD },
    [Country.RU]: { languageCode: 'ru', timezone: 'Europe/Moscow', currency: Currency.RUB },
    [Country.SE]: { languageCode: 'sv', timezone: 'Europe/Stockholm', currency: Currency.SEK },
    [Country.SI]: { languageCode: 'sl', timezone: 'Europe/Ljubljana', currency: Currency.EUR },
    [Country.SJ]: { languageCode: 'no', timezone: 'Arctic/Longyearbyen', currency: Currency.NOK },
    [Country.SK]: { languageCode: 'sk', timezone: 'Europe/Bratislava', currency: Currency.EUR },
    [Country.SM]: { languageCode: 'it', timezone: 'Europe/San_Marino', currency: Currency.EUR },
    [Country.UA]: { languageCode: 'uk', timezone: 'Europe/Kiev', currency: Currency.UAH },
    [Country.VA]: { languageCode: 'it', timezone: 'Europe/Vatican', currency: Currency.EUR },

    // Asia
    [Country.AE]: { languageCode: 'ar', timezone: 'Asia/Dubai', currency: Currency.AED },
    [Country.AF]: { languageCode: 'ps', timezone: 'Asia/Kabul', currency: Currency.AFN },
    [Country.AM]: { languageCode: 'hy', timezone: 'Asia/Yerevan', currency: Currency.AMD },
    [Country.AZ]: { languageCode: 'az', timezone: 'Asia/Baku', currency: Currency.AZN },
    [Country.BD]: { languageCode: 'bn', timezone: 'Asia/Dhaka', currency: Currency.BDT },
    [Country.BH]: { languageCode: 'ar', timezone: 'Asia/Bahrain', currency: Currency.BHD },
    [Country.BN]: { languageCode: 'ms', timezone: 'Asia/Brunei', currency: Currency.BND },
    [Country.BT]: { languageCode: 'dz', timezone: 'Asia/Thimphu', currency: Currency.BTN },
    [Country.CN]: { languageCode: 'zh', timezone: 'Asia/Shanghai', currency: Currency.CNY },
    [Country.CY]: { languageCode: 'el', timezone: 'Asia/Nicosia', currency: Currency.EUR },
    [Country.GE]: { languageCode: 'ka', timezone: 'Asia/Tbilisi', currency: Currency.GEL },
    [Country.HK]: { languageCode: 'zh', timezone: 'Asia/Hong_Kong', currency: Currency.HKD },
    [Country.ID]: { languageCode: 'id', timezone: 'Asia/Jakarta', currency: Currency.IDR },
    [Country.IL]: { languageCode: 'he', timezone: 'Asia/Jerusalem', currency: Currency.ILS },
    [Country.IN]: { languageCode: 'hi', timezone: 'Asia/Kolkata', currency: Currency.INR },
    [Country.IQ]: { languageCode: 'ar', timezone: 'Asia/Baghdad', currency: Currency.IQD },
    [Country.IR]: { languageCode: 'fa', timezone: 'Asia/Tehran', currency: Currency.IRR },
    [Country.JO]: { languageCode: 'ar', timezone: 'Asia/Amman', currency: Currency.JOD },
    [Country.JP]: { languageCode: 'ja', timezone: 'Asia/Tokyo', currency: Currency.JPY },
    [Country.KG]: { languageCode: 'ky', timezone: 'Asia/Bishkek', currency: Currency.KGS },
    [Country.KH]: { languageCode: 'km', timezone: 'Asia/Phnom_Penh', currency: Currency.KHR },
    [Country.KP]: { languageCode: 'ko', timezone: 'Asia/Pyongyang', currency: Currency.KPW },
    [Country.KR]: { languageCode: 'ko', timezone: 'Asia/Seoul', currency: Currency.KRW },
    [Country.KW]: { languageCode: 'ar', timezone: 'Asia/Kuwait', currency: Currency.KWD },
    [Country.KZ]: { languageCode: 'kk', timezone: 'Asia/Almaty', currency: Currency.KZT },
    [Country.LA]: { languageCode: 'lo', timezone: 'Asia/Vientiane', currency: Currency.LAK },
    [Country.LB]: { languageCode: 'ar', timezone: 'Asia/Beirut', currency: Currency.LBP },
    [Country.LK]: { languageCode: 'si', timezone: 'Asia/Colombo', currency: Currency.LKR },
    [Country.MM]: { languageCode: 'my', timezone: 'Asia/Rangoon', currency: Currency.MMK },
    [Country.MN]: { languageCode: 'mn', timezone: 'Asia/Ulaanbaatar', currency: Currency.MNT },
    [Country.MO]: { languageCode: 'zh', timezone: 'Asia/Macau', currency: Currency.MOP },
    [Country.MV]: { languageCode: 'dv', timezone: 'Indian/Maldives', currency: Currency.MVR },
    [Country.MY]: { languageCode: 'ms', timezone: 'Asia/Kuala_Lumpur', currency: Currency.MYR },
    [Country.NP]: { languageCode: 'ne', timezone: 'Asia/Kathmandu', currency: Currency.NPR },
    [Country.OM]: { languageCode: 'ar', timezone: 'Asia/Muscat', currency: Currency.OMR },
    [Country.PK]: { languageCode: 'ur', timezone: 'Asia/Karachi', currency: Currency.PKR },
    [Country.PH]: { languageCode: 'tl', timezone: 'Asia/Manila', currency: Currency.PHP },
    [Country.PS]: { languageCode: 'ar', timezone: 'Asia/Gaza', currency: Currency.ILS },
    [Country.QA]: { languageCode: 'ar', timezone: 'Asia/Qatar', currency: Currency.QAR },
    [Country.SA]: { languageCode: 'ar', timezone: 'Asia/Riyadh', currency: Currency.SAR },
    [Country.SG]: { languageCode: 'en', timezone: 'Asia/Singapore', currency: Currency.SGD },
    [Country.SY]: { languageCode: 'ar', timezone: 'Asia/Damascus', currency: Currency.SYP },
    [Country.TH]: { languageCode: 'th', timezone: 'Asia/Bangkok', currency: Currency.THB },
    [Country.TJ]: { languageCode: 'tg', timezone: 'Asia/Dushanbe', currency: Currency.TJS },
    [Country.TL]: { languageCode: 'pt', timezone: 'Asia/Dili', currency: Currency.USD },
    [Country.TM]: { languageCode: 'tk', timezone: 'Asia/Ashgabat', currency: Currency.TMT },
    [Country.TR]: { languageCode: 'tr', timezone: 'Europe/Istanbul', currency: Currency.TRY },
    [Country.TW]: { languageCode: 'zh', timezone: 'Asia/Taipei', currency: Currency.TWD },
    [Country.UZ]: { languageCode: 'uz', timezone: 'Asia/Tashkent', currency: Currency.UZS },
    [Country.VN]: { languageCode: 'vi', timezone: 'Asia/Ho_Chi_Minh', currency: Currency.VND },
    [Country.YE]: { languageCode: 'ar', timezone: 'Asia/Aden', currency: Currency.YER },

    // Africa
    [Country.AO]: { languageCode: 'pt', timezone: 'Africa/Luanda', currency: Currency.AOA },
    [Country.BF]: { languageCode: 'fr', timezone: 'Africa/Ouagadougou', currency: Currency.XOF },
    [Country.BI]: { languageCode: 'fr', timezone: 'Africa/Bujumbura', currency: Currency.BIF },
    [Country.BJ]: { languageCode: 'fr', timezone: 'Africa/Porto-Novo', currency: Currency.XOF },
    [Country.BW]: { languageCode: 'en', timezone: 'Africa/Gaborone', currency: Currency.BWP },
    [Country.CD]: { languageCode: 'fr', timezone: 'Africa/Kinshasa', currency: Currency.CDF },
    [Country.CF]: { languageCode: 'fr', timezone: 'Africa/Bangui', currency: Currency.XAF },
    [Country.CG]: { languageCode: 'fr', timezone: 'Africa/Brazzaville', currency: Currency.XAF },
    [Country.CI]: { languageCode: 'fr', timezone: 'Africa/Abidjan', currency: Currency.XOF },
    [Country.CM]: { languageCode: 'fr', timezone: 'Africa/Douala', currency: Currency.XAF },
    [Country.CV]: { languageCode: 'pt', timezone: 'Atlantic/Cape_Verde', currency: Currency.CVE },
    [Country.DJ]: { languageCode: 'fr', timezone: 'Africa/Djibouti', currency: Currency.DJF },
    [Country.DZ]: { languageCode: 'ar', timezone: 'Africa/Algiers', currency: Currency.DZD },
    [Country.EG]: { languageCode: 'ar', timezone: 'Africa/Cairo', currency: Currency.EGP },
    [Country.EH]: { languageCode: 'ar', timezone: 'Africa/El_Aaiun', currency: Currency.MAD },
    [Country.ER]: { languageCode: 'ti', timezone: 'Africa/Asmara', currency: Currency.ERN },
    [Country.ET]: { languageCode: 'am', timezone: 'Africa/Addis_Ababa', currency: Currency.ETB },
    [Country.GA]: { languageCode: 'fr', timezone: 'Africa/Libreville', currency: Currency.XAF },
    [Country.GH]: { languageCode: 'en', timezone: 'Africa/Accra', currency: Currency.GHS },
    [Country.GM]: { languageCode: 'en', timezone: 'Africa/Banjul', currency: Currency.GMD },
    [Country.GN]: { languageCode: 'fr', timezone: 'Africa/Conakry', currency: Currency.GNF },
    [Country.GQ]: { languageCode: 'es', timezone: 'Africa/Malabo', currency: Currency.XAF },
    [Country.GW]: { languageCode: 'pt', timezone: 'Africa/Bissau', currency: Currency.XOF },
    [Country.KE]: { languageCode: 'sw', timezone: 'Africa/Nairobi', currency: Currency.KES },
    [Country.KM]: { languageCode: 'ar', timezone: 'Indian/Comoro', currency: Currency.KMF },
    [Country.LR]: { languageCode: 'en', timezone: 'Africa/Monrovia', currency: Currency.LRD },
    [Country.LS]: { languageCode: 'en', timezone: 'Africa/Maseru', currency: Currency.LSL },
    [Country.LY]: { languageCode: 'ar', timezone: 'Africa/Tripoli', currency: Currency.LYD },
    [Country.MA]: { languageCode: 'ar', timezone: 'Africa/Casablanca', currency: Currency.MAD },
    [Country.MG]: { languageCode: 'mg', timezone: 'Indian/Antananarivo', currency: Currency.MGA },
    [Country.ML]: { languageCode: 'fr', timezone: 'Africa/Bamako', currency: Currency.XOF },
    [Country.MR]: { languageCode: 'ar', timezone: 'Africa/Nouakchott', currency: Currency.MRU },
    [Country.MU]: { languageCode: 'en', timezone: 'Indian/Mauritius', currency: Currency.MUR },
    [Country.MW]: { languageCode: 'en', timezone: 'Africa/Blantyre', currency: Currency.MWK },
    [Country.MZ]: { languageCode: 'pt', timezone: 'Africa/Maputo', currency: Currency.MZN },
    [Country.NA]: { languageCode: 'en', timezone: 'Africa/Windhoek', currency: Currency.NAD },
    [Country.NE]: { languageCode: 'fr', timezone: 'Africa/Niamey', currency: Currency.XOF },
    [Country.NG]: { languageCode: 'en', timezone: 'Africa/Lagos', currency: Currency.NGN },
    [Country.RE]: { languageCode: 'fr', timezone: 'Indian/Reunion', currency: Currency.EUR },
    [Country.RW]: { languageCode: 'rw', timezone: 'Africa/Kigali', currency: Currency.RWF },
    [Country.SC]: { languageCode: 'fr', timezone: 'Indian/Mahe', currency: Currency.SCR },
    [Country.SD]: { languageCode: 'ar', timezone: 'Africa/Khartoum', currency: Currency.SDG },
    [Country.SH]: { languageCode: 'en', timezone: 'Atlantic/St_Helena', currency: Currency.SHP },
    [Country.SL]: { languageCode: 'en', timezone: 'Africa/Freetown', currency: Currency.SLE },
    [Country.SN]: { languageCode: 'fr', timezone: 'Africa/Dakar', currency: Currency.XOF },
    [Country.SO]: { languageCode: 'so', timezone: 'Africa/Mogadishu', currency: Currency.SOS },
    [Country.SS]: { languageCode: 'en', timezone: 'Africa/Juba', currency: Currency.SSP },
    [Country.ST]: { languageCode: 'pt', timezone: 'Africa/Sao_Tome', currency: Currency.STN },
    [Country.SZ]: { languageCode: 'en', timezone: 'Africa/Mbabane', currency: Currency.SZL },
    [Country.TD]: { languageCode: 'fr', timezone: 'Africa/Ndjamena', currency: Currency.XAF },
    [Country.TG]: { languageCode: 'fr', timezone: 'Africa/Lome', currency: Currency.XOF },
    [Country.TN]: { languageCode: 'ar', timezone: 'Africa/Tunis', currency: Currency.TND },
    [Country.TZ]: { languageCode: 'sw', timezone: 'Africa/Dar_es_Salaam', currency: Currency.TZS },
    [Country.UG]: { languageCode: 'en', timezone: 'Africa/Kampala', currency: Currency.UGX },
    [Country.YT]: { languageCode: 'fr', timezone: 'Indian/Mayotte', currency: Currency.EUR },
    [Country.ZA]: { languageCode: 'en', timezone: 'Africa/Johannesburg', currency: Currency.ZAR },
    [Country.ZM]: { languageCode: 'en', timezone: 'Africa/Lusaka', currency: Currency.ZMW },
    [Country.ZW]: { languageCode: 'en', timezone: 'Africa/Harare', currency: Currency.ZWL },

    // Oceania
    [Country.AS]: { languageCode: 'en', timezone: 'Pacific/Pago_Pago', currency: Currency.USD },
    [Country.AU]: { languageCode: 'en', timezone: 'Australia/Sydney', currency: Currency.AUD },
    [Country.CK]: { languageCode: 'en', timezone: 'Pacific/Rarotonga', currency: Currency.NZD },
    [Country.FJ]: { languageCode: 'en', timezone: 'Pacific/Fiji', currency: Currency.FJD },
    [Country.FM]: { languageCode: 'en', timezone: 'Pacific/Pohnpei', currency: Currency.USD },
    [Country.GU]: { languageCode: 'en', timezone: 'Pacific/Guam', currency: Currency.USD },
    [Country.KI]: { languageCode: 'en', timezone: 'Pacific/Tarawa', currency: Currency.AUD },
    [Country.MH]: { languageCode: 'en', timezone: 'Pacific/Majuro', currency: Currency.USD },
    [Country.MP]: { languageCode: 'en', timezone: 'Pacific/Saipan', currency: Currency.USD },
    [Country.NC]: { languageCode: 'fr', timezone: 'Pacific/Noumea', currency: Currency.XPF },
    [Country.NF]: { languageCode: 'en', timezone: 'Pacific/Norfolk', currency: Currency.AUD },
    [Country.NR]: { languageCode: 'en', timezone: 'Pacific/Nauru', currency: Currency.AUD },
    [Country.NU]: { languageCode: 'en', timezone: 'Pacific/Niue', currency: Currency.NZD },
    [Country.NZ]: { languageCode: 'en', timezone: 'Pacific/Auckland', currency: Currency.NZD },
    [Country.PF]: { languageCode: 'fr', timezone: 'Pacific/Tahiti', currency: Currency.XPF },
    [Country.PG]: { languageCode: 'en', timezone: 'Pacific/Port_Moresby', currency: Currency.PGK },
    [Country.PN]: { languageCode: 'en', timezone: 'Pacific/Pitcairn', currency: Currency.NZD },
    [Country.PW]: { languageCode: 'en', timezone: 'Pacific/Palau', currency: Currency.USD },
    [Country.SB]: { languageCode: 'en', timezone: 'Pacific/Guadalcanal', currency: Currency.SBD },
    [Country.TK]: { languageCode: 'en', timezone: 'Pacific/Fakaofo', currency: Currency.NZD },
    [Country.TO]: { languageCode: 'en', timezone: 'Pacific/Tongatapu', currency: Currency.TOP },
    [Country.TV]: { languageCode: 'en', timezone: 'Pacific/Funafuti', currency: Currency.AUD },
    [Country.UM]: { languageCode: 'en', timezone: 'Pacific/Midway', currency: Currency.USD },
    [Country.VU]: { languageCode: 'en', timezone: 'Pacific/Efate', currency: Currency.VUV },
    [Country.WF]: { languageCode: 'fr', timezone: 'Pacific/Wallis', currency: Currency.XPF },
    [Country.WS]: { languageCode: 'en', timezone: 'Pacific/Apia', currency: Currency.WST },

    // Antarctica and other territories
    [Country.AQ]: { languageCode: 'en', timezone: 'Antarctica/McMurdo', currency: Currency.USD },
    [Country.BV]: { languageCode: 'no', timezone: 'Europe/Oslo', currency: Currency.NOK },
    [Country.CC]: { languageCode: 'en', timezone: 'Indian/Cocos', currency: Currency.AUD },
    [Country.CX]: { languageCode: 'en', timezone: 'Indian/Christmas', currency: Currency.AUD },
    [Country.GS]: { languageCode: 'en', timezone: 'Atlantic/South_Georgia', currency: Currency.GBP },
    [Country.HM]: { languageCode: 'en', timezone: 'Indian/Kerguelen', currency: Currency.AUD },
    [Country.IO]: { languageCode: 'en', timezone: 'Indian/Chagos', currency: Currency.USD },
    [Country.MF]: { languageCode: 'fr', timezone: 'America/Marigot', currency: Currency.EUR },
    [Country.MQ]: { languageCode: 'fr', timezone: 'America/Martinique', currency: Currency.EUR },
    [Country.MS]: { languageCode: 'en', timezone: 'America/Montserrat', currency: Currency.XCD },
    [Country.PM]: { languageCode: 'fr', timezone: 'America/Miquelon', currency: Currency.EUR },
    [Country.SX]: { languageCode: 'nl', timezone: 'America/Lower_Princes', currency: Currency.ANG },
    [Country.TF]: { languageCode: 'fr', timezone: 'Indian/Kerguelen', currency: Currency.EUR },
  };

  /**
   * Returns default regional settings for a specific country
   */
  getDefaultsForCountry(country: Country): {
    countryCode: string;
    languageCode: string;
    timezone: string;
    currency: string;
  } {
    const defaults = this.countryDefaults[country];

    if (defaults) {
      return {
        countryCode: country,
        ...defaults
      };
    }

    // Fallback defaults for countries not explicitly defined
    return {
      countryCode: country,
      languageCode: 'en', // Default to English
      timezone: 'UTC', // Default to UTC
      currency: Currency.USD // Default to USD
    };
  }

  /**
   * Returns default regional settings for all countries
   */
  getAllCountryDefaults(): Record<Country, {
    countryCode: string;
    languageCode: string;
    timezone: string;
    currency: string;
  }> {
    const allDefaults: Record<Country, {
      countryCode: string;
      languageCode: string;
      timezone: string;
      currency: string;
    }> = {} as Record<Country, any>;

    // Get all country enum values
    const countries = Object.values(Country);

    for (const country of countries) {
      allDefaults[country] = this.getDefaultsForCountry(country);
    }

    return allDefaults;
  }
}
