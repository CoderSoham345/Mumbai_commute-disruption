/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Locale } from '../i18n';

interface StationNameRecord {
  mr: string;
  hi: string;
  aliases?: readonly string[];
}

// Keys are the English IDs used by the planner, route URLs and transit data.
export const STATION_NAMES: Readonly<Record<string, StationNameRecord>> = {
  // Central Line
  CSMT: {
    mr: 'छत्रपती शिवाजी महाराज टर्मिनस',
    hi: 'छत्रपति शिवाजी महाराज टर्मिनस',
    aliases: [
      'CST', 'VT', 'Victoria Terminus', 'Bombay VT', 'Chhatrapati Shivaji Terminus',
      'Chhatrapati Shivaji Maharaj Terminus', 'Chatrapati Shivaji Maharaj Terminus',
      'सीएसएमटी', 'सीएसटी', 'व्हीटी', 'वीटी', 'छत्रपती शिवाजी टर्मिनस', 'छत्रपति शिवाजी टर्मिनस',
    ],
  },
  Masjid: { mr: 'मशीद', hi: 'मस्जिद', aliases: ['Masjid Bunder', 'मशीद बंदर', 'मस्जिद बंदर'] },
  'Sandhurst Road': { mr: 'सँडहर्स्ट रोड', hi: 'सैंडहर्स्ट रोड', aliases: ['सॅंडहर्स्ट रोड'] },
  Byculla: { mr: 'भायखळा', hi: 'भायखला' },
  Chinchpokli: { mr: 'चिंचपोकळी', hi: 'चिंचपोकली' },
  'Currey Road': { mr: 'करी रोड', hi: 'करी रोड', aliases: ['Curry Road'] },
  Parel: { mr: 'परळ', hi: 'परेल' },
  Dadar: { mr: 'दादर', hi: 'दादर' },
  Matunga: { mr: 'माटुंगा', hi: 'माटुंगा' },
  Sion: { mr: 'शीव', hi: 'सायन', aliases: ['Shiv'] },
  Kurla: { mr: 'कुर्ला', hi: 'कुर्ला' },
  Vidyavihar: { mr: 'विद्याविहार', hi: 'विद्याविहार', aliases: ['Vidya Vihar'] },
  Ghatkopar: { mr: 'घाटकोपर', hi: 'घाटकोपर', aliases: ['Ghatkopar Station'] },
  Vikhroli: { mr: 'विक्रोळी', hi: 'विक्रोली', aliases: ['Vikhroli W', 'Vikhroli West', 'विखरोली'] },
  Kanjurmarg: {
    mr: 'कांजूरमार्ग', hi: 'कांजुरमार्ग',
    aliases: ['Kanjur', 'Kanjur Marg', 'Kanjurmarg Station', 'कांजूर मार्ग', 'कांजुर मार्ग'],
  },
  Bhandup: { mr: 'भांडुप', hi: 'भांडुप', aliases: ['भांडूप'] },
  Nahur: { mr: 'नाहूर', hi: 'नाहुर' },
  Mulund: { mr: 'मुलुंड', hi: 'मुलुंड' },
  Thane: { mr: 'ठाणे', hi: 'ठाणे', aliases: ['ठाने'] },
  Kalva: { mr: 'कळवा', hi: 'कलवा', aliases: ['Kalwa'] },
  Mumbra: { mr: 'मुंब्रा', hi: 'मुंब्रा', aliases: ['मुम्ब्रा'] },
  Diva: { mr: 'दिवा', hi: 'दिवा' },
  Dombivli: { mr: 'डोंबिवली', hi: 'डोंबिवली', aliases: ['डोम्बिवली', 'Dombivali'] },
  Kalyan: { mr: 'कल्याण', hi: 'कल्याण' },

  // Western Line
  Churchgate: { mr: 'चर्चगेट', hi: 'चर्चगेट', aliases: ['Church Gate', 'चर्च गेट'] },
  'Marine Lines': { mr: 'मरीन लाइन्स', hi: 'मरीन लाइन्स', aliases: ['मरीन लाईन्स'] },
  'Charni Road': { mr: 'चर्नी रोड', hi: 'चर्नी रोड' },
  'Grant Road': { mr: 'ग्रँट रोड', hi: 'ग्रांट रोड' },
  'Mumbai Central': { mr: 'मुंबई सेंट्रल', hi: 'मुंबई सेंट्रल', aliases: ['Bombay Central', 'मुम्बई सेंट्रल'] },
  Mahalaxmi: { mr: 'महालक्ष्मी', hi: 'महालक्ष्मी', aliases: ['Mahalakshmi'] },
  'Lower Parel': { mr: 'लोअर परळ', hi: 'लोअर परेल' },
  Prabhadevi: { mr: 'प्रभादेवी', hi: 'प्रभादेवी', aliases: ['Elphinstone Road'] },
  'Matunga Road': { mr: 'माटुंगा रोड', hi: 'माटुंगा रोड' },
  Mahim: { mr: 'माहीम', hi: 'माहिम' },
  Bandra: {
    mr: 'वांद्रे', hi: 'बांद्रा',
    aliases: ['Vandre', 'Wandre', 'बान्द्रा', 'Bandra E', 'Bandra East', 'Bandra W', 'Bandra West'],
  },
  'Khar Road': { mr: 'खार रोड', hi: 'खार रोड' },
  Santacruz: { mr: 'सांताक्रूझ', hi: 'सांताक्रूज', aliases: ['Santa Cruz', 'सांताक्रुझ', 'सांताक्रुज', 'सांताक्रूज़'] },
  'Vile Parle': { mr: 'विलेपार्ले', hi: 'विले पार्ले' },
  Andheri: { mr: 'अंधेरी', hi: 'अंधेरी' },
  Jogeshwari: { mr: 'जोगेश्वरी', hi: 'जोगेश्वरी' },
  Goregaon: { mr: 'गोरेगाव', hi: 'गोरेगांव' },
  Malad: { mr: 'मालाड', hi: 'मलाड' },
  Kandivali: { mr: 'कांदिवली', hi: 'कांदिवली', aliases: ['Kandivli'] },
  Borivali: { mr: 'बोरीवली', hi: 'बोरिवली', aliases: ['Borivli'] },
  Dahisar: { mr: 'दहिसर', hi: 'दहिसर' },
  'Mira Road': { mr: 'मीरा रोड', hi: 'मीरा रोड', aliases: ['मिरा रोड'] },
  Bhayandar: { mr: 'भाईंदर', hi: 'भायंदर', aliases: ['भयंदर', 'Bhayander'] },
  'Vasai Road': { mr: 'वसई रोड', hi: 'वसई रोड' },
  Virar: { mr: 'विरार', hi: 'विरार' },

  // Harbour and Trans-Harbour
  'Dockyard Road': { mr: 'डॉकयार्ड रोड', hi: 'डॉकयार्ड रोड' },
  'Reay Road': { mr: 'रे रोड', hi: 'रे रोड' },
  'Cotton Green': { mr: 'कॉटन ग्रीन', hi: 'कॉटन ग्रीन' },
  Sewri: { mr: 'शिवडी', hi: 'शिवड़ी', aliases: ['Sewree'] },
  'Wadala Road': { mr: 'वडाळा रोड', hi: 'वडाला रोड', aliases: ['Vadala Road'] },
  'GTB Nagar': {
    mr: 'गुरु तेग बहादूर नगर', hi: 'गुरु तेग बहादुर नगर',
    aliases: ['जीटीबी नगर', 'Guru Tegh Bahadur Nagar'],
  },
  Chunabhatti: { mr: 'चुनाभट्टी', hi: 'चुनाभट्टी' },
  'Tilak Nagar': { mr: 'टिळक नगर', hi: 'तिलक नगर' },
  Chembur: { mr: 'चेंबूर', hi: 'चेंबूर', aliases: ['चेम्बूर'] },
  Govandi: { mr: 'गोवंडी', hi: 'गोवंडी' },
  Mankhurd: { mr: 'मानखुर्द', hi: 'मानखुर्द' },
  Vashi: { mr: 'वाशी', hi: 'वाशी' },
  Sanpada: { mr: 'सानपाडा', hi: 'सानपाड़ा' },
  Juinagar: { mr: 'जुईनगर', hi: 'जुईनगर' },
  Nerul: { mr: 'नेरूळ', hi: 'नेरुल', aliases: ['नेरुळ', 'नेरूल'] },
  'Seawoods-Darave': { mr: 'सीवूड्स-दारावे', hi: 'सीवुड्स-दारावे', aliases: ['Seawoods Darave'] },
  'Belapur CBD': { mr: 'बेलापूर सीबीडी', hi: 'बेलापुर सीबीडी', aliases: ['CBD Belapur', 'सीबीडी बेलापूर', 'सीबीडी बेलापुर'] },
  Kharghar: { mr: 'खारघर', hi: 'खारघर' },
  Mansarovar: { mr: 'मानसरोवर', hi: 'मानसरोवर' },
  Khandeshwar: { mr: 'खांदेश्वर', hi: 'खांदेश्वर' },
  Panvel: { mr: 'पनवेल', hi: 'पनवेल' },
  Airoli: { mr: 'ऐरोली', hi: 'ऐरोली' },

  // BEST stops and additional planner destinations
  'Sion Circle': { mr: 'सायन सर्कल', hi: 'सायन सर्कल', aliases: ['शीव सर्कल'] },
  'Kurla Depot': { mr: 'कुर्ला डेपो', hi: 'कुर्ला डेपो' },
  'Bandra Station (W) Depot': {
    mr: 'वांद्रे स्टेशन (प.) डेपो', hi: 'बांद्रा स्टेशन (प.) डेपो',
    aliases: ['वांद्रे डेपो', 'बांद्रा डेपो'],
  },
  'Powai IIT Main Gate': { mr: 'पवई आयआयटी मुख्य प्रवेशद्वार', hi: 'पवई आईआईटी मुख्य द्वार' },
  'Bhandup Station (W)': { mr: 'भांडुप स्टेशन (प.)', hi: 'भांडुप स्टेशन (प.)', aliases: ['भांडूप स्टेशन (प.)'] },
  Hiranandani: { mr: 'हिरानंदानी', hi: 'हिरानंदानी' },
  Dharavi: { mr: 'धारावी', hi: 'धारावी' },
  BKC: { mr: 'बीकेसी', hi: 'बीकेसी', aliases: ['Bandra Kurla Complex', 'वांद्रे कुर्ला संकुल', 'बांद्रा कुर्ला कॉम्प्लेक्स'] },
  'Andheri Station (E) Agarkar Chowk': { mr: 'अंधेरी स्टेशन (पू.) आगरकर चौक', hi: 'अंधेरी स्टेशन (पू.) आगरकर चौक' },
  'Worli Depot': { mr: 'वरळी डेपो', hi: 'वरली डेपो' },
  'Colaba Bus Station': { mr: 'कुलाबा बस स्थानक', hi: 'कोलाबा बस स्टेशन', aliases: ['कुलाबा बस स्टेशन'] },
  'Lokmanya Tilak Terminus': { mr: 'लोकमान्य टिळक टर्मिनस', hi: 'लोकमान्य तिलक टर्मिनस', aliases: ['LTT', 'एलटीटी'] },
};

export function getLocalizedStationName(canonical: string, locale: Locale): string {
  return locale === 'en' ? canonical : STATION_NAMES[canonical]?.[locale] ?? canonical;
}
